import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  SCOPE_SERVIZIO,
  haServizio,
  leggiServizi,
  scopePerServizi,
  scopeSenzaServizi,
  serviziConDipendenze,
  serviziDaScope,
} from "../../src/lib/google/servizi";
import { eventoScadenza, giornoDopo, improntaDati, personaGoogle, pianoRiconciliazione, voce } from "../../src/lib/google/riconcilia";

describe("servizi Google: permessi", () => {
  it("l'identità da sola non attiva nessun servizio", () => {
    assert.deepEqual(serviziDaScope("openid email profile"), []);
    assert.deepEqual(serviziDaScope(null), []);
    assert.equal(haServizio("openid email profile", "gmail"), false);
  });

  it("riconosce i servizi dai permessi concessi, separati da spazi o virgole", () => {
    const scope = `openid email ${SCOPE_SERVIZIO.calendario} ${SCOPE_SERVIZIO.contatti}`;
    assert.deepEqual(serviziDaScope(scope), ["calendario", "contatti"]);
    assert.deepEqual(serviziDaScope(`${SCOPE_SERVIZIO.gmail},${SCOPE_SERVIZIO.drive}`), ["gmail", "drive"]);
    assert.equal(haServizio(scope, "calendario"), true);
    assert.equal(haServizio(scope, "gmail"), false);
  });

  it("un permesso simile non vale per un altro servizio (gmail.send non è lettura)", () => {
    assert.equal(haServizio(SCOPE_SERVIZIO.invio, "gmail"), false);
    assert.equal(haServizio("https://www.googleapis.com/auth/calendar.readonly", "calendario"), false);
    assert.equal(haServizio("https://www.googleapis.com/auth/drive", "drive"), false);
  });

  it("chiede a Google solo i permessi dei servizi indicati, senza doppioni", () => {
    assert.deepEqual(scopePerServizi([]), ["openid", "email", "profile"]);
    assert.deepEqual(scopePerServizi(["calendario", "calendario"]), ["openid", "email", "profile", SCOPE_SERVIZIO.calendario]);
    assert.equal(scopePerServizi(["contatti"]).includes(SCOPE_SERVIZIO.gmail), false);
  });

  it("scarta i servizi sconosciuti passati nell'indirizzo", () => {
    assert.deepEqual(leggiServizi("calendario,contatti"), ["calendario", "contatti"]);
    assert.deepEqual(leggiServizi("calendario,admin,../x"), ["calendario"]);
    assert.deepEqual(leggiServizi(""), []);
    assert.deepEqual(leggiServizi(null), []);
  });

  it("l'invio porta con sé la lettura", () => {
    assert.deepEqual(serviziConDipendenze(["invio"]), ["gmail", "invio"]);
    assert.deepEqual(serviziConDipendenze(["calendario"]), ["calendario"]);
  });

  it("spegnere un servizio toglie solo il suo permesso", () => {
    const scope = `openid email ${SCOPE_SERVIZIO.gmail} ${SCOPE_SERVIZIO.invio} ${SCOPE_SERVIZIO.calendario}`;
    assert.deepEqual(serviziDaScope(scopeSenzaServizi(scope, ["gmail", "invio"])), ["calendario"]);
    assert.deepEqual(serviziDaScope(scopeSenzaServizi(scope, ["calendario"])), ["gmail", "invio"]);
    assert.deepEqual(serviziDaScope(scopeSenzaServizi(SCOPE_SERVIZIO.contatti, ["contatti"])), []);
  });
});

describe("riconciliazione con Google", () => {
  it("crea ciò che manca, aggiorna ciò che è cambiato, elimina ciò che non serve più", () => {
    const desiderate = [voce("task:a", { t: "A" }), voce("task:b", { t: "B nuovo" }), voce("task:c", { t: "C" })];
    const esistenti = [
      { chiave: "task:a", googleId: "g1", hash: improntaDati({ t: "A" }) },
      { chiave: "task:b", googleId: "g2", hash: improntaDati({ t: "B vecchio" }) },
      { chiave: "task:z", googleId: "g9", hash: "x" },
    ];
    const piano = pianoRiconciliazione(desiderate, esistenti);
    assert.deepEqual(piano.crea.map((v) => v.chiave), ["task:c"]);
    assert.deepEqual(piano.aggiorna.map((v) => [v.chiave, v.googleId]), [["task:b", "g2"]]);
    assert.deepEqual(piano.elimina.map((c) => c.googleId), ["g9"]);
    assert.equal(piano.invariate, 1);
  });

  it("una seconda esecuzione senza cambiamenti non scrive nulla", () => {
    const desiderate = [voce("task:a", { t: "A" }), voce("task:b", { t: "B" })];
    const esistenti = desiderate.map((v, i) => ({ chiave: v.chiave, googleId: `g${i}`, hash: v.hash }));
    const piano = pianoRiconciliazione(desiderate, esistenti);
    assert.equal(piano.crea.length + piano.aggiorna.length + piano.elimina.length, 0);
    assert.equal(piano.invariate, 2);
  });

  it("senza voci desiderate svuota tutto (attività chiuse o riassegnate)", () => {
    const piano = pianoRiconciliazione([], [{ chiave: "task:a", googleId: "g1", hash: "h" }]);
    assert.deepEqual(piano.elimina.map((c) => c.chiave), ["task:a"]);
  });

  it("l'impronta dipende solo dal contenuto", () => {
    assert.equal(improntaDati({ a: 1, b: "x" }), improntaDati({ a: 1, b: "x" }));
    assert.notEqual(improntaDati({ a: 1 }), improntaDati({ a: 2 }));
  });
});

describe("evento di calendario per una scadenza", () => {
  const base = { id: "t1", titolo: "Liquidazione IVA", giorno: "2026-12-16", cliente: "Rossi Impianti S.r.l.", priorita: "MEDIA", stato: "DA_FARE", note: null };

  it("è un evento di un giorno intero che non occupa l'agenda", () => {
    const e = eventoScadenza(base, "https://studio.example/");
    assert.deepEqual(e.start, { date: "2026-12-16" });
    assert.deepEqual(e.end, { date: "2026-12-17" });
    assert.equal(e.transparency, "transparent");
    assert.equal(e.summary, "Liquidazione IVA · Rossi Impianti S.r.l.");
    assert.equal(e.source.url, "https://studio.example/attivita/t1");
    assert.match(e.description, /Cliente: Rossi Impianti/);
    assert.equal("colorId" in e, false);
  });

  it("segnala la priorità alta e funziona senza cliente", () => {
    const e = eventoScadenza({ ...base, cliente: null, priorita: "ALTA" }, "https://studio.example");
    assert.equal(e.summary, "Liquidazione IVA");
    assert.equal(e.colorId, "11");
    assert.match(e.description, /Priorità alta/);
  });

  it("il giorno dopo attraversa mesi e anni", () => {
    assert.equal(giornoDopo("2026-12-31"), "2027-01-01");
    assert.equal(giornoDopo("2028-02-28"), "2028-02-29");
    assert.equal(giornoDopo("2027-02-28"), "2027-03-01");
  });

  it("cambia impronta se cambia la scadenza, non se resta uguale", () => {
    const a = voce("task:t1", eventoScadenza(base, "https://s"));
    const b = voce("task:t1", eventoScadenza({ ...base }, "https://s"));
    const c = voce("task:t1", eventoScadenza({ ...base, giorno: "2026-12-17" }, "https://s"));
    assert.equal(a.hash, b.hash);
    assert.notEqual(a.hash, c.hash);
  });
});

describe("contatto per la rubrica Google", () => {
  it("mette il cliente nel gruppo dedicato con email e telefono", () => {
    const p = personaGoogle({ nome: "Mario Rossi", azienda: "Rossi Impianti S.r.l.", ruolo: "Amministratore", email: "mario@rossi.it", telefono: "06 1234567" }, "contactGroups/abc");
    assert.deepEqual(p.names, [{ unstructuredName: "Mario Rossi" }]);
    assert.deepEqual(p.organizations, [{ name: "Rossi Impianti S.r.l.", title: "Amministratore" }]);
    assert.deepEqual(p.emailAddresses, [{ value: "mario@rossi.it", type: "work" }]);
    assert.deepEqual(p.memberships, [{ contactGroupMembership: { contactGroupResourceName: "contactGroups/abc" } }]);
  });

  it("omette i campi vuoti", () => {
    const p = personaGoogle({ nome: "Laura Verdi", azienda: null, ruolo: null, email: null, telefono: "333 1234567" }, "contactGroups/abc");
    assert.equal("organizations" in p, false);
    assert.equal("emailAddresses" in p, false);
    assert.deepEqual(p.phoneNumbers, [{ value: "333 1234567", type: "work" }]);
  });
});

describe("indirizzi delle API Google", () => {
  it("usa gli indirizzi veri, e quelli finti solo se puntano a questo computer", async () => {
    const { indirizzoApi } = await import("../../src/lib/google/indirizzi");
    const prima = process.env.GOOGLE_API_BASE;
    try {
      delete process.env.GOOGLE_API_BASE;
      assert.equal(indirizzoApi("token"), "https://oauth2.googleapis.com/token");
      process.env.GOOGLE_API_BASE = "http://127.0.0.1:4010/";
      assert.equal(indirizzoApi("calendar"), "http://127.0.0.1:4010/calendar/v3");
      process.env.GOOGLE_API_BASE = "https://finto.example.com";
      assert.equal(indirizzoApi("token"), "https://oauth2.googleapis.com/token");
      process.env.GOOGLE_API_BASE = "non un indirizzo";
      assert.equal(indirizzoApi("gmail"), "https://gmail.googleapis.com/gmail/v1");
    } finally {
      if (prima === undefined) delete process.env.GOOGLE_API_BASE;
      else process.env.GOOGLE_API_BASE = prima;
    }
  });
});
