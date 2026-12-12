import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { descriviRicerca, interpretaGiorno, interpretaRicerca, nuovaRicerca, ricercaVuota, scriviRicerca } from "../../src/modules/email/ricerca";

const OGGI = new Date(2026, 11, 12, 10, 30); // sabato 12 dicembre 2026

describe("ricerca della Posta: operatori come in Gmail", () => {
  it("senza operatori sono parole che devono comparire tutte; le virgolette tengono insieme una frase", () => {
    const r = interpretaRicerca('f24 "saldo iva" rossi', OGGI);
    assert.deepEqual(r.parole, ["f24", "saldo iva", "rossi"]);
    assert.equal(ricercaVuota(r), false);
    assert.equal(ricercaVuota(interpretaRicerca("   ", OGGI)), true);
  });

  it("capisce gli operatori di Gmail e i corrispondenti in italiano", () => {
    const en = interpretaRicerca("from:rossi to:studio subject:fattura has:attachment is:unread is:starred", OGGI);
    const it = interpretaRicerca("da:rossi a:studio oggetto:fattura ha:allegato is:da-leggere is:speciali", OGGI);
    assert.deepEqual(en, it);
    assert.deepEqual(en.da, ["rossi"]);
    assert.deepEqual(en.a, ["studio"]);
    assert.deepEqual(en.oggetto, ["fattura"]);
    assert.equal(en.conAllegati, true);
    assert.equal(en.daLeggere, true);
    assert.equal(en.speciali, true);
    assert.equal(interpretaRicerca("is:read", OGGI).daLeggere, false);
  });

  it("un operatore può avere un valore tra virgolette; cliente: e filename: sono in più rispetto a Gmail", () => {
    const r = interpretaRicerca('from:"mario rossi" cliente:"rossi impianti" filename:f24.pdf', OGGI);
    assert.deepEqual(r.da, ["mario rossi"]);
    assert.deepEqual(r.cliente, ["rossi impianti"]);
    assert.deepEqual(r.allegato, ["f24.pdf"]);
  });

  it("il meno esclude una parola", () => {
    const r = interpretaRicerca("fattura -newsletter", OGGI);
    assert.deepEqual(r.parole, ["fattura"]);
    assert.deepEqual(r.escluse, ["newsletter"]);
  });

  it("le date: after/before nei formati di Gmail e in quello italiano, e gli intervalli relativi", () => {
    const r = interpretaRicerca("after:2026/12/01 before:2026/12/10", OGGI);
    assert.deepEqual(r.dal, new Date(2026, 11, 1));
    assert.deepEqual(r.al, new Date(2026, 11, 10));
    assert.deepEqual(interpretaRicerca("dopo:01/12/2026", OGGI).dal, new Date(2026, 11, 1));
    assert.deepEqual(interpretaRicerca("dal:1/12", OGGI).dal, new Date(2026, 11, 1), "senza anno vale l'anno corrente");
    assert.deepEqual(interpretaRicerca("newer_than:7d", OGGI).dal, new Date(2026, 11, 5));
    assert.deepEqual(interpretaRicerca("older_than:1m", OGGI).al, new Date(2026, 10, 12));
    assert.deepEqual(interpretaGiorno("ieri", OGGI), new Date(2026, 11, 11));
    assert.equal(interpretaGiorno("31/02/2026", OGGI), null, "un giorno che non esiste non è una data");
  });

  it("ciò che sembra un operatore ma non lo è resta testo da cercare", () => {
    assert.deepEqual(interpretaRicerca("riunione 12:30", OGGI).parole, ["riunione", "12:30"]);
    assert.deepEqual(interpretaRicerca("https://example.com/x", OGGI).parole, ["https://example.com/x"]);
    assert.deepEqual(interpretaRicerca("re: fattura", OGGI).parole, ["re:", "fattura"]);
    assert.deepEqual(interpretaRicerca("has:qualcosa after:boh", OGGI).parole, ["has:qualcosa", "after:boh"]);
  });

  it("riscritta e riletta, una ricerca resta la stessa", () => {
    const testi = ['from:"mario rossi" to:studio subject:f24 cliente:rossi filename:cu.pdf has:attachment is:unread is:starred after:2026/12/01 before:2026/12/10 saldo "secondo acconto" -spam', "is:read bilancio"];
    for (const t of testi) {
      const r = interpretaRicerca(t, OGGI);
      assert.deepEqual(interpretaRicerca(scriviRicerca(r), OGGI), r);
    }
    assert.equal(scriviRicerca(nuovaRicerca()), "");
    assert.equal(scriviRicerca({ ...nuovaRicerca(), da: ["mario rossi"], conAllegati: true, parole: ["f24"] }), 'from:"mario rossi" has:attachment f24');
  });

  it("dice in parole com'è stata capita", () => {
    assert.deepEqual(descriviRicerca(interpretaRicerca("from:rossi has:attachment after:2026/12/01 f24", OGGI)), ["contiene «f24»", "da «rossi»", "con allegati", "dal 01/12/2026"]);
  });
});
