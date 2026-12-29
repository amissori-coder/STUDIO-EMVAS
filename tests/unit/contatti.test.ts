import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { conNome, descriviFiltro, emailComunicazione, emailRichiestaRicevuta, emailValida, filtroDaParametri, FILTRO_TUTTI, leggiFiltro, parametriDaFiltro, perCuiNo, rientra, testoInHtml, unisciRubrica, type DatiRubrica } from "../../src/lib/contatti-regole";

const cliente = (id: string, email: string | null, altro: Partial<DatiRubrica["clienti"][number]> = {}) => ({ id, denominazione: `Ditta ${id}`, attivo: true, tipoSoggetto: "SRL", regimeFiscale: "ORDINARIO", periodicitaIva: "MENSILE", haDipendenti: false, referenteId: null, email, telefono: null, ...altro });
const contatto = (email: string, altro: Partial<DatiRubrica["contatti"][number]> = {}) => ({ id: `c-${email}`, email, nome: null, azienda: null, telefono: null, origine: "SITO", iscrizione: "ISCRITTO", iscrittoIl: null, disiscrittoIl: null, categorie: [], ...altro });
const rubrica = (d: Partial<DatiRubrica>) => unisciRubrica({ clienti: [], referenti: [], accessi: [], contatti: [], ...d });

describe("rubrica unica", () => {
  it("la stessa email in anagrafica, nel portale e fra gli iscritti è una persona sola", () => {
    const [p, ...altri] = rubrica({
      clienti: [cliente("1", " Mario@Rossi.it "), cliente("2", null)],
      referenti: [{ clientId: "2", nome: "Mario (referente)", email: "mario@rossi.it", telefono: "06 1" }],
      accessi: [{ nome: "Mario Rossi", email: "mario@rossi.it", clientIds: ["1"] }],
      contatti: [contatto("mario@rossi.it", { nome: "mario", categorie: [{ id: "k", nome: "VIP" }] })],
    });
    assert.deepEqual(altri, []);
    assert.partialDeepStrictEqual(p, { email: "mario@rossi.it", nome: "Mario Rossi", nomeVero: true, accesso: true, clienteAttivo: true, iscrizione: "ISCRITTO", telefono: "06 1" });
    assert.deepEqual(p.clienti.map((c) => c.id), ["1", "2"]);
    assert.deepEqual(p.categorie, [{ id: "k", nome: "VIP" }]);
  });
  it("senza nome resta l'indirizzo, che non si usa nei saluti", () => {
    assert.partialDeepStrictEqual(rubrica({ contatti: [contatto("a@b.it")] })[0], { nome: "a@b.it", nomeVero: false });
  });
  it("un'annotazione su chi non è più in anagrafica non diventa un contatto", () => {
    assert.deepEqual(rubrica({ contatti: [contatto("a@b.it", { origine: "STUDIO", iscrizione: null })] }), []);
    assert.equal(rubrica({ contatti: [contatto("a@b.it", { origine: "STUDIO", iscrizione: "DISISCRITTO" })] }).length, 1);
  });
  it("scarta gli indirizzi a cui non si può scrivere", () => {
    assert.equal(emailValida("a@b.it, c@d.it"), null);
    assert.equal(emailValida("a@b"), null);
    assert.equal(emailValida('"x"<a@b.it>'), null);
    assert.equal(emailValida(" A@B.it "), "a@b.it");
  });
});

describe("filtro", () => {
  const persone = rubrica({
    clienti: [cliente("1", "srl@x.it", { haDipendenti: true }), cliente("2", "forf@x.it", { tipoSoggetto: "PROFESSIONISTA", regimeFiscale: "FORFETTARIO", periodicitaIva: "NESSUNA" }), cliente("3", "ex@x.it", { attivo: false }), cliente("4", "due@x.it", { regimeFiscale: "FORFETTARIO" }), cliente("5", "due@x.it", { haDipendenti: true })],
    contatti: [contatto("sito@x.it", { categorie: [{ id: "bar", nome: "Bar" }] }), contatto("basta@x.it", { iscrizione: "DISISCRITTO" }), contatto("srl@x.it", { origine: "STUDIO", iscrizione: "DISISCRITTO", categorie: [{ id: "bar", nome: "Bar" }] })],
  });
  const chi = (f: Partial<typeof FILTRO_TUTTI>) => persone.filter((p) => rientra(p, { ...FILTRO_TUTTI, ...f })).map((p) => p.email).sort();

  it("per gruppo e per categoria", () => {
    assert.deepEqual(chi({ chi: "clienti" }), ["due@x.it", "forf@x.it", "srl@x.it"]);
    assert.deepEqual(chi({ chi: "iscritti" }), ["sito@x.it"]);
    assert.deepEqual(chi({ chi: "altri" }), ["basta@x.it", "ex@x.it"]);
    assert.deepEqual(chi({ categorie: ["bar", "altra"] }), ["sito@x.it", "srl@x.it"]);
    assert.deepEqual(chi({ categorie: ["eliminata"] }), []);
  });
  it("le caratteristiche devono valere per una stessa azienda", () => {
    assert.deepEqual(chi({ chi: "clienti", regime: "FORFETTARIO" }), ["due@x.it", "forf@x.it"]);
    assert.deepEqual(chi({ chi: "clienti", regime: "FORFETTARIO", dipendenti: true }), []);
  });
  it("va e torna dalla barra degli indirizzi; valori inventati non passano", () => {
    const f = filtroDaParametri({ chi: "clienti", categoria: ["a", "b"], regime: "FORFETTARIO", tipo: "constructor", dipendenti: "1" });
    assert.partialDeepStrictEqual(f, { chi: "clienti", categorie: ["a", "b"], regime: "FORFETTARIO", dipendenti: true });
    assert.equal(f.tipo, undefined);
    assert.equal(parametriDaFiltro(f).toString(), "chi=clienti&categoria=a&categoria=b&regime=FORFETTARIO&dipendenti=1");
    assert.deepEqual(filtroDaParametri({ chi: "iscritti", regime: "FORFETTARIO" }), { chi: "iscritti", categorie: [] });
  });
  it("un filtro illeggibile non diventa «tutti»", () => {
    assert.deepEqual(persone.filter((p) => rientra(p, leggiFiltro("{rotto"))), []);
  });
  it("si legge in parole", () => {
    const nomi = { categorie: new Map([["bar", "Bar"]]), referenti: new Map([["u", "Anna"]]) };
    assert.equal(descriviFiltro({ chi: "clienti", categorie: ["bar", "x"], regime: "FORFETTARIO", referente: "u" }, nomi), "Clienti · Regime forfettario · seguiti da Anna · categorie Bar o eliminata");
    assert.equal(descriviFiltro(FILTRO_TUTTI, nomi), "Clienti e iscritti");
  });
});

describe("a chi si può scrivere", () => {
  it("informative: clienti e iscritti, mai chi ha detto basta", () => {
    assert.equal(perCuiNo({ clienteAttivo: true, iscrizione: null }, "INFORMATIVA"), null);
    assert.equal(perCuiNo({ clienteAttivo: false, iscrizione: "ISCRITTO" }, "INFORMATIVA"), null);
    assert.equal(perCuiNo({ clienteAttivo: true, iscrizione: "DISISCRITTO" }, "INFORMATIVA"), "DISISCRITTO");
    assert.equal(perCuiNo({ clienteAttivo: false, iscrizione: null }, "INFORMATIVA"), "SENZA_CONSENSO");
  });
  it("di servizio: solo i clienti, anche se non vogliono le informative", () => {
    assert.equal(perCuiNo({ clienteAttivo: true, iscrizione: "DISISCRITTO" }, "SERVIZIO"), null);
    assert.equal(perCuiNo({ clienteAttivo: false, iscrizione: "ISCRITTO" }, "SERVIZIO"), "NON_CLIENTE");
    assert.equal(perCuiNo({ clienteAttivo: true, iscrizione: "ERRATA" }, "SERVIZIO"), "ERRATA");
  });
});

describe("email", () => {
  it("il nome, o un saluto che regge senza", () => {
    assert.equal(conNome("Gentile {nome}, ecco", "Anna"), "Gentile Anna, ecco");
    assert.equal(conNome("Gentile {nome}, ecco", null), "Buongiorno, ecco");
    assert.equal(conNome("Novità per {nome}!", null), "Novità per!");
  });
  it("paragrafi, elenchi, grassetto e collegamenti, senza far passare HTML", () => {
    assert.equal(testoInHtml("Uno\ndue\n\nEcco:\n- **a**\n- b\nfine"), "<p>Uno<br>due</p>\n<p>Ecco:</p>\n<ul><li><strong>a</strong></li><li>b</li></ul>\n<p>fine</p>");
    assert.equal(testoInHtml('<b>x</b> https://a.it/?a=1&b=2.'), '<p>&lt;b&gt;x&lt;/b&gt; <a href="https://a.it/?a=1&amp;b=2" style="color:#0355a3">https://a.it/?a=1&amp;b=2</a>.</p>');
  });
  it("in fondo dice perché arriva e come non riceverne più; quella di servizio no", () => {
    const m = emailComunicazione({ oggetto: "Per {nome}", testo: "Ciao {nome}, **importante**" }, { nome: "Anna", cliente: false, disiscrizione: "https://app.test/d/1" });
    assert.equal(m.oggetto, "Per Anna");
    assert.equal(m.testo, "Ciao Anna, importante\n\n--\nRicevi questa email perché ti sei iscritto alle comunicazioni dello studio. Per non riceverne più: https://app.test/d/1");
    assert.ok(m.html.includes('<a href="https://app.test/d/1"'));
    assert.ok(emailComunicazione({ oggetto: "a", testo: "b" }, { nome: null, cliente: true, disiscrizione: null }).testo.includes("comunicazione di servizio"));
  });
});

describe("copia della richiesta di appuntamento", () => {
  it("riporta argomento, bando e telefono, e saluta per nome", () => {
    const m = emailRichiestaRicevuta({ nome: "Rita  Richiesta", argomento: "Bandi e agevolazioni", riferimento: "Bando: Voucher <2027>", telefono: "06 555 0100" });
    assert.equal(m.oggetto, "Abbiamo ricevuto la vostra richiesta di appuntamento");
    assert.ok(m.testo.startsWith("Gentile Rita Richiesta,\n\nabbiamo ricevuto"));
    assert.ok(m.testo.includes("Argomento: Bandi e agevolazioni\nBando: Voucher <2027>\nTelefono: 06 555 0100"));
    assert.ok(m.html.includes("Bando: Voucher &lt;2027&gt;") && !m.html.includes("<2027>"));
  });
  it("non riporta nomi e riferimenti che contengono un collegamento o un indirizzo: il modulo non serve a scrivere a terzi", () => {
    for (const nome of ["Vinci su www.premi.test", "apri https://x.test/a", "scrivi a tizio@x.test", "vai su premi.test/vinci"]) {
      const m = emailRichiestaRicevuta({ nome, argomento: "Altro", riferimento: "Bando: http://x.test", telefono: "06 555 0100 <b>" });
      assert.ok(m.testo.startsWith("Buongiorno,"), nome);
      assert.ok(!/x\.test|premi/.test(m.testo + m.html), nome);
      assert.ok(m.testo.includes("Telefono: 06 555 0100") && !m.html.includes("<b>"));
    }
  });
});
