import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  MAX_DOCUMENTI,
  MAX_PASSAGGI,
  NESSUNA_RICHIESTA,
  avanzamento,
  contaRichieste,
  documentiArrivati,
  esitoRaccolta,
  leggiDocumenti,
  leggiPassaggi,
  passaggiDelModello,
  passaggiEffettivi,
  raccoltaCompleta,
  validaPassaggi,
  type RigaPassaggio,
} from "../../src/lib/adempimenti/passaggi";
import { PASSAGGI_PROPOSTI } from "../../src/lib/adempimenti/passaggi-proposti";
import { CATALOGO_ADEMPIMENTI } from "../../src/lib/adempimenti/catalogo";
import { chiavePeriodo, hrefTabella } from "../../src/modules/passaggi/indirizzi";

const riga = (p: Partial<RigaPassaggio> & { id: string; ordine: number }): RigaPassaggio => ({ nome: `Passaggio ${p.id}`, tipo: "NORMALE", documenti: "[]", chiave: p.id, fattoAt: null, automatico: false, ...p });

describe("passaggi: l'elenco scritto nel catalogo", () => {
  it("accetta un elenco normale e tiene gli identificativi", () => {
    const esito = validaPassaggi([
      { id: "raccolta", nome: "  Raccolta   documenti ", tipo: "DOCUMENTI", documenti: ["Estratti conto", "  ", "Estratti conto", "Inventario"] },
      { id: "invio", nome: "Invio telematico", tipo: "NORMALE", documenti: ["ignorato"] },
    ]);
    assert.ok("passaggi" in esito);
    assert.deepEqual(esito.passaggi, [
      { id: "raccolta", nome: "Raccolta documenti", tipo: "DOCUMENTI", documenti: ["Estratti conto", "Inventario"] },
      { id: "invio", nome: "Invio telematico", tipo: "NORMALE", documenti: [] },
    ]);
  });

  it("dà un identificativo nuovo a chi non ce l'ha, senza doppioni", () => {
    const esito = validaPassaggi([{ nome: "Primo" }, { id: "p1", nome: "Secondo" }, { id: "p1", nome: "Terzo" }, { id: "Non Valido!", nome: "Quarto" }]);
    assert.ok("passaggi" in esito);
    const ids = esito.passaggi.map((p) => p.id);
    assert.equal(new Set(ids).size, 4, ids.join(","));
    assert.ok(ids.every((id) => /^[a-z0-9][a-z0-9_-]*$/.test(id)));
  });

  it("un passaggio nuovo messo in cima non ruba l'identificativo a uno che c'era già", () => {
    // gli identificativi sono scritti sulle pratiche avviate: se cambiassero, la tabella perderebbe le colonne
    const esito = validaPassaggi([{ nome: "Nuovo in cima" }, { id: "p1", nome: "C'era già" }, { id: "p2", nome: "Anche questo" }]);
    assert.ok("passaggi" in esito);
    assert.deepEqual(
      esito.passaggi.map((p) => [p.id, p.nome]),
      [
        ["p3", "Nuovo in cima"],
        ["p1", "C'era già"],
        ["p2", "Anche questo"],
      ],
    );
  });

  it("rifiuta nomi vuoti, doppi e troppi passaggi, dicendo quale", () => {
    const vuoto = validaPassaggi([{ nome: "Ok" }, { nome: " " }]);
    assert.ok("error" in vuoto && vuoto.error.includes("Passaggio 2"));
    const doppio = validaPassaggi([{ nome: "Invio" }, { nome: "invio" }]);
    assert.ok("error" in doppio && doppio.error.includes("«invio»"));
    const troppi = validaPassaggi(Array.from({ length: MAX_PASSAGGI + 1 }, (_, i) => ({ nome: `Passaggio ${i}` })));
    assert.ok("error" in troppi && troppi.error.includes(String(MAX_PASSAGGI)));
    assert.ok("error" in validaPassaggi("non un elenco"));
  });

  it("un tipo sconosciuto diventa lavoro dello studio", () => {
    const esito = validaPassaggi([{ nome: "Qualcosa", tipo: "ALTRO" }]);
    assert.ok("passaggi" in esito && esito.passaggi[0].tipo === "NORMALE");
  });

  it("i documenti: righe corte e doppioni via, al massimo dodici, anche da testo a righe", () => {
    assert.deepEqual(leggiDocumenti("CU\nSpese sanitarie\n\nspese sanitarie\nMutuo"), ["Spese sanitarie", "Mutuo"]);
    assert.equal(leggiDocumenti(Array.from({ length: 30 }, (_, i) => `Documento ${i}`)).length, MAX_DOCUMENTI);
    assert.deepEqual(leggiDocumenti(null), []);
  });
});

describe("passaggi: lettura di ciò che è salvato", () => {
  it("non cade su JSON rotto o voci strane", () => {
    assert.deepEqual(leggiPassaggi(null), []);
    assert.deepEqual(leggiPassaggi("{non json"), []);
    assert.deepEqual(leggiPassaggi('{"a":1}'), []);
    assert.deepEqual(
      leggiPassaggi(JSON.stringify([null, 3, { nome: "" }, { id: "a", nome: "Valido" }])).map((p) => p.nome),
      ["Valido"],
    );
  });

  it("mai toccati (null): valgono quelli proposti per il codice; elenco vuoto salvato: nessuno", () => {
    assert.deepEqual(passaggiDelModello({ codice: "MODELLO_770", passaggi: null }), PASSAGGI_PROPOSTI.MODELLO_770);
    assert.deepEqual(passaggiDelModello({ codice: "MODELLO_770", passaggi: "[]" }), []);
    assert.deepEqual(passaggiDelModello({ codice: "SCONOSCIUTO", passaggi: null }), []);
    assert.deepEqual(
      passaggiDelModello({ codice: "MODELLO_770", passaggi: JSON.stringify([{ id: "x", nome: "Solo questo" }]) }).map((p) => p.nome),
      ["Solo questo"],
    );
  });
});

describe("passaggi proposti", () => {
  it("ogni codice proposto esiste nel catalogo", () => {
    const codici = new Set(CATALOGO_ADEMPIMENTI.map((t) => t.codice));
    for (const codice of Object.keys(PASSAGGI_PROPOSTI)) assert.ok(codici.has(codice), codice);
  });

  it("ogni proposta passa i controlli dell'editor così com'è", () => {
    for (const [codice, proposti] of Object.entries(PASSAGGI_PROPOSTI)) {
      const esito = validaPassaggi(proposti);
      assert.ok("passaggi" in esito, `${codice}: ${"error" in esito ? esito.error : ""}`);
      assert.deepEqual(esito.passaggi, proposti, codice);
    }
  });

  it("la raccolta documenti ha sempre che cosa chiedere", () => {
    for (const [codice, proposti] of Object.entries(PASSAGGI_PROPOSTI)) {
      for (const p of proposti) if (p.tipo === "DOCUMENTI") assert.ok(p.documenti.length > 0, `${codice} / ${p.nome}`);
    }
  });

  it("c'è il percorso «Avvio di una nuova SRL», una tantum e su richiesta", () => {
    const voce = CATALOGO_ADEMPIMENTI.find((t) => t.codice === "AVVIO_SRL");
    assert.ok(voce);
    assert.equal(voce.ricorrenza, "UNA_TANTUM");
    assert.equal(voce.soloSuRichiesta, true);
    assert.ok(PASSAGGI_PROPOSTI.AVVIO_SRL.length >= 8);
  });
});

describe("passaggi di una pratica", () => {
  const modello = PASSAGGI_PROPOSTI.MODELLO_770;

  it("senza righe sue segue il modello, tutto da fare", () => {
    const p = passaggiEffettivi(false, [], modello);
    assert.deepEqual(p.map((x) => x.rif), ["modello:raccolta", "modello:quadratura", "modello:invio", "modello:ricevuta"]);
    assert.ok(p.every((x) => !x.fatto && x.id === null));
    assert.deepEqual(avanzamento(p), { fatti: 0, totale: 4, prossimo: { rif: "modello:raccolta", chiave: "raccolta", nome: "Raccolta documenti", tipo: "DOCUMENTI" } });
  });

  it("con righe sue non guarda più il modello, e le mette in ordine", () => {
    const righe = [riga({ id: "b", ordine: 1 }), riga({ id: "a", ordine: 0, fattoAt: new Date(), automatico: true, tipo: "DOCUMENTI", documenti: '["Estratti conto"]' }), riga({ id: "c", ordine: 2, chiave: null })];
    const p = passaggiEffettivi(true, righe, modello);
    assert.deepEqual(p.map((x) => x.rif), ["a", "b", "c"]);
    assert.deepEqual(p[0].documenti, ["Estratti conto"]);
    assert.equal(p[0].automatico, true);
    assert.equal(p[2].chiave, null);
    const a = avanzamento(p);
    assert.equal(a.fatti, 1);
    assert.equal(a.prossimo?.rif, "b");
  });

  it("righe sue vuote: nessun passaggio, anche se il modello ne ha", () => {
    assert.deepEqual(passaggiEffettivi(true, [], modello), []);
    assert.deepEqual(avanzamento([]), { fatti: 0, totale: 0, prossimo: null });
  });

  it("tutti fatti: non c'è un prossimo", () => {
    const p = passaggiEffettivi(true, [riga({ id: "a", ordine: 0, fattoAt: new Date() })], modello);
    assert.equal(avanzamento(p).prossimo, null);
  });

  it("documenti salvati male non fanno cadere la pagina", () => {
    assert.deepEqual(passaggiEffettivi(true, [riga({ id: "a", ordine: 0, tipo: "DOCUMENTI", documenti: "{rotto" })], [])[0].documenti, []);
  });
});

describe("raccolta documenti: il passaggio segue le richieste", () => {
  it("conta per stato e ignora le annullate", () => {
    const c = contaRichieste([
      { stato: "APERTA", n: 2 },
      { stato: "CONSEGNATA", n: 1 },
      { stato: "CHIUSA", n: 1 },
      { stato: "ANNULLATA", n: 5 },
    ]);
    assert.deepEqual(c, { aperte: 2, consegnate: 1, chiuse: 1 });
    assert.deepEqual(documentiArrivati(c), { arrivati: 2, totale: 4 });
  });

  it("senza richieste non si chiude da sola", () => {
    assert.equal(raccoltaCompleta(NESSUNA_RICHIESTA), false);
    assert.equal(esitoRaccolta({ fatto: false, automatico: false }, NESSUNA_RICHIESTA), null);
  });

  it("si chiude quando nessuna richiesta aspetta più il cliente", () => {
    assert.equal(esitoRaccolta({ fatto: false, automatico: false }, { aperte: 1, consegnate: 3, chiuse: 0 }), null);
    assert.equal(esitoRaccolta({ fatto: false, automatico: false }, { aperte: 0, consegnate: 3, chiuse: 1 }), "chiudi");
    assert.equal(esitoRaccolta({ fatto: false, automatico: false }, { aperte: 0, consegnate: 0, chiuse: 2 }), "chiudi");
  });

  it("solo annullate: come se non fosse stato chiesto nulla", () => {
    assert.equal(esitoRaccolta({ fatto: false, automatico: false }, contaRichieste([{ stato: "ANNULLATA", n: 3 }])), null);
  });

  it("«manca ancora»: si riapre da sola solo se si era chiusa da sola", () => {
    const manca = { aperte: 1, consegnate: 2, chiuse: 0 };
    assert.equal(esitoRaccolta({ fatto: true, automatico: true }, manca), "riapri");
    assert.equal(esitoRaccolta({ fatto: true, automatico: false }, manca), null);
    assert.equal(esitoRaccolta({ fatto: true, automatico: true }, { aperte: 0, consegnate: 2, chiuse: 0 }), null);
  });
});

describe("tabella dell'adempimento: il periodo nell'indirizzo", () => {
  const periodi: [number | null, string | null][] = [
    [2026, "Novembre 2026"],
    [2026, "3° trimestre 2026"],
    [2026, "Anno 2026"],
    [2027, "Anno d'imposta 2026 – società"],
    [2026, null],
    [null, null],
  ];

  it("la chiave non ha caratteri da codificare", () => {
    for (const [anno, periodo] of periodi) {
      const chiave = chiavePeriodo(anno, periodo);
      assert.match(chiave, /^[a-z0-9]+\.[a-z0-9]+(-[a-z0-9]+)*$/, `${anno} ${periodo} -> ${chiave}`);
      // un indirizzo codificato (%, +) lascia appeso il precaricamento della pagina stessa
      const href = hrefTabella("abc", { p: chiave, fase: "f24", chi: true });
      assert.ok(!/[%+~ ]/.test(href), href);
    }
    assert.equal(chiavePeriodo(2026, "Novembre 2026"), "2026.novembre-2026");
    assert.equal(chiavePeriodo(2026, "3° trimestre 2026"), "2026.3-trimestre-2026");
  });

  it("periodi diversi hanno chiavi diverse, e lo stesso periodo sempre la stessa", () => {
    const chiavi = periodi.map(([a, p]) => chiavePeriodo(a, p));
    assert.equal(new Set(chiavi).size, chiavi.length);
    assert.equal(chiavePeriodo(2026, "Novembre 2026"), chiavePeriodo(2026, "Novembre 2026"));
    assert.notEqual(chiavePeriodo(2026, "Dicembre 2026"), chiavePeriodo(2027, "Dicembre 2026"));
  });

  it("l'indirizzo porta solo i filtri scelti", () => {
    assert.equal(hrefTabella("abc"), "/adempimenti/abc/avanzamento");
    assert.equal(hrefTabella("abc", { p: "2026.novembre-2026", chi: true }), "/adempimenti/abc/avanzamento?p=2026.novembre-2026&chi=me");
  });
});
