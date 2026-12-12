import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { ATTESA_BREVE, buildTaskQuery, daQuanto, parseTaskFilters } from "../../src/modules/attivita/lib";
import { ATTESE_TASK } from "../../src/lib/constants";

const giorniFa = (n: number) => new Date(Date.now() - n * 86_400_000);

describe("filtri delle attività: chi ha la palla", () => {
  it("senza parametro non filtra", () => {
    assert.equal(parseTaskFilters({}).attesa, "");
  });

  it("accetta solo i valori previsti", () => {
    for (const valore of Object.keys(ATTESE_TASK)) assert.equal(parseTaskFilters({ attesa: valore }).attesa, valore);
    assert.equal(parseTaskFilters({ attesa: "PIPPO" }).attesa, "");
    assert.equal(parseTaskFilters({ attesa: "cliente" }).attesa, "", "le chiavi sono maiuscole");
    assert.equal(parseTaskFilters({ attesa: ["ENTE", "CLIENTE"] }).attesa, "ENTE", "di un parametro ripetuto vale il primo");
  });

  it("il filtro finisce nell'indirizzo e si rilegge uguale", () => {
    const query = buildTaskQuery({ assegnatario: "me", periodo: "settimana", attesa: "CLIENTE" });
    assert.equal(query, "?assegnatario=me&periodo=settimana&attesa=CLIENTE");
    const riletti = parseTaskFilters(Object.fromEntries(new URLSearchParams(query)));
    assert.equal(riletti.attesa, "CLIENTE");
    assert.equal(riletti.assegnatario, "me");
    assert.equal(riletti.periodo, "settimana");
  });

  it("senza filtro l'indirizzo resta pulito", () => {
    assert.equal(buildTaskQuery({ attesa: "" }), "");
    assert.equal(buildTaskQuery({ periodo: "tutte", stato: "aperte", ordina: "scadenza" }), "");
  });
});

describe("da quanto un'attività è ferma", () => {
  it("senza data non dice nulla", () => {
    assert.equal(daQuanto(null), "");
    assert.equal(daQuanto(undefined), "");
  });

  it("conta i giorni di calendario", () => {
    assert.equal(daQuanto(new Date()), "da oggi");
    assert.equal(daQuanto(giorniFa(1)), "da ieri");
    assert.equal(daQuanto(giorniFa(5)), "da 5 giorni");
  });

  it("ogni attesa diversa dallo studio ha il suo nome corto per gli elenchi", () => {
    for (const valore of Object.keys(ATTESE_TASK)) {
      if (valore === "STUDIO") continue;
      assert.ok(ATTESA_BREVE[valore], `manca il nome corto di ${valore}`);
    }
  });
});
