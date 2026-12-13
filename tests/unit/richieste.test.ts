import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { daSollecitareDaSola, fraseScadenza, sollecitabileAMano } from "../../src/lib/richieste-stato";

const giorno = (n: number) => new Date(Date.UTC(2026, 11, 1 + n, 9, 0, 0));
/** la scadenza è salvata alla fine del suo giorno */
const fineGiorno = (n: number) => new Date(Date.UTC(2026, 11, 1 + n, 22, 59, 59));
const richiesta = (p: Partial<{ stato: string; scadenza: Date | null; solleciti: number; sollecitoAt: Date | null }> = {}) => ({ stato: "APERTA", scadenza: fineGiorno(10), solleciti: 0, sollecitoAt: null, ...p });

describe("richieste di documenti: solleciti automatici", () => {
  it("non parte prima della scadenza né il giorno stesso", () => {
    assert.equal(daSollecitareDaSola(richiesta(), giorno(5)), false);
    assert.equal(daSollecitareDaSola(richiesta(), giorno(10)), false);
  });

  it("parte dal giorno dopo la scadenza", () => {
    assert.equal(daSollecitareDaSola(richiesta(), giorno(11)), true);
  });

  it("senza scadenza non parte mai da solo: decide lo studio", () => {
    assert.equal(daSollecitareDaSola(richiesta({ scadenza: null }), giorno(60)), false);
  });

  it("solo per le richieste ancora aperte", () => {
    for (const stato of ["CONSEGNATA", "CHIUSA", "ANNULLATA"]) assert.equal(daSollecitareDaSola(richiesta({ stato }), giorno(20)), false, stato);
  });

  it("lascia passare tre giorni dal sollecito precedente, anche se l'ha mandato una persona", () => {
    assert.equal(daSollecitareDaSola(richiesta({ solleciti: 1, sollecitoAt: giorno(11) }), giorno(13)), false);
    assert.equal(daSollecitareDaSola(richiesta({ solleciti: 1, sollecitoAt: giorno(11) }), giorno(14)), true);
  });

  it("al massimo due volte, poi basta", () => {
    assert.equal(daSollecitareDaSola(richiesta({ solleciti: 2, sollecitoAt: giorno(14) }), giorno(40)), false);
  });
});

describe("richieste di documenti: sollecito a mano", () => {
  it("si può sollecitare una richiesta aperta, ma non due volte nello stesso giorno", () => {
    assert.equal(sollecitabileAMano(richiesta(), giorno(2)), true);
    assert.equal(sollecitabileAMano(richiesta({ sollecitoAt: giorno(2) }), new Date(giorno(2).getTime() + 3_600_000)), false);
    assert.equal(sollecitabileAMano(richiesta({ sollecitoAt: giorno(2) }), giorno(3)), true);
  });

  it("una richiesta consegnata o chiusa non si sollecita", () => {
    assert.equal(sollecitabileAMano(richiesta({ stato: "CONSEGNATA" }), giorno(2)), false);
    assert.equal(sollecitabileAMano(richiesta({ stato: "CHIUSA" }), giorno(2)), false);
  });
});

describe("richieste di documenti: la scadenza a parole", () => {
  it("dice quanto manca o da quanto è scaduta", () => {
    assert.equal(fraseScadenza(0), "scade oggi");
    assert.equal(fraseScadenza(1), "scade domani");
    assert.equal(fraseScadenza(5), "entro 5 giorni");
    assert.equal(fraseScadenza(-1), "scaduta da ieri");
    assert.equal(fraseScadenza(-4), "scaduta da 4 giorni");
  });
});
