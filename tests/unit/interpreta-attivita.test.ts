import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { interpretaAttivita } from "../../src/modules/attivita/interpreta";

const OGGI = new Date(2026, 11, 12, 10, 30); // sabato 12 dicembre 2026
const CLIENTI = [
  { id: "rossi", denominazione: "Rossi Impianti S.r.l." },
  { id: "alfa", denominazione: "Alfa Costruzioni S.r.l." },
  { id: "verdi", denominazione: "Laura Verdi" },
  { id: "tecno", denominazione: "Tecno Servizi S.r.l.s." },
  { id: "bar", denominazione: "Bar Centrale di Neri Paolo" },
];
const UTENTI = [
  { id: "marco", nome: "Marco Bianchi" },
  { id: "giulia", nome: "Giulia Neri" },
];
const capisci = (t: string, ignora?: Set<"scadenza" | "cliente" | "assegnatario" | "priorita">) => interpretaAttivita(t, OGGI, CLIENTI, UTENTI, ignora);
const giorno = (a: number, m: number, g: number) => new Date(a, m - 1, g, 12);

describe("aggiunta rapida: capire una frase scritta di getto", () => {
  it("«F24 per Rossi Impianti venerdì»: titolo, cliente e scadenza", () => {
    assert.deepEqual(capisci("F24 per Rossi Impianti venerdì"), { titolo: "F24", scadenza: giorno(2026, 12, 18), clientId: "rossi", assigneeId: null, priorita: null });
  });

  it("il nome di un cliente scritto con la maiuscola lo identifica e resta nel titolo", () => {
    const r = capisci("Chiamare Verdi domani");
    assert.equal(r.titolo, "Chiamare Verdi");
    assert.equal(r.clientId, "verdi");
    assert.deepEqual(r.scadenza, giorno(2026, 12, 13));
  });

  it("una parola comune in minuscolo non diventa un cliente", () => {
    assert.equal(capisci("chiamare verdi domani").clientId, null);
    const r = capisci("Fatturare servizi di novembre");
    assert.deepEqual(r, { titolo: "Fatturare servizi di novembre", scadenza: null, clientId: null, assigneeId: null, priorita: null });
  });

  it("il nome per esteso vale anche in minuscolo, con la forma giuridica e, per le persone, al contrario", () => {
    assert.equal(capisci("inviare cu a alfa costruzioni").clientId, "alfa");
    assert.equal(capisci("Sollecito Tecno Servizi S.r.l.s. per fatture").clientId, "tecno");
    const r = capisci("Verdi Laura: firma mandato lunedì");
    assert.equal(r.clientId, "verdi");
    assert.deepEqual(r.scadenza, giorno(2026, 12, 14));
  });

  it("se la parola è di due clienti non sceglie a caso", () => {
    const due = [...CLIENTI, { id: "rossi2", denominazione: "Mario Rossi" }];
    assert.equal(interpretaAttivita("Sentire Rossi", OGGI, due, UTENTI).clientId, null);
    assert.equal(interpretaAttivita("Sentire Mario Rossi", OGGI, due, UTENTI).clientId, "rossi2");
    assert.equal(interpretaAttivita("Sentire Rossi Impianti", OGGI, due, UTENTI).clientId, "rossi");
  });

  it("assegnatario con la chiocciola e priorità con «urgente»", () => {
    const r = capisci("Bilancio 2025 entro il 30/04 @marco urgente");
    assert.deepEqual(r, { titolo: "Bilancio 2025", scadenza: giorno(2027, 4, 30), clientId: null, assigneeId: "marco", priorita: "ALTA" });
    assert.equal(capisci("Scrivere a info@example.com").assigneeId, null, "un indirizzo email non è una persona");
    assert.equal(capisci("Sentire @nessuno").titolo, "Sentire @nessuno");
    assert.equal(capisci("Deposito bilancio !!").priorita, "ALTA");
  });

  it("le date in tutti i modi in cui si scrivono", () => {
    const data = (t: string) => capisci(t).scadenza;
    assert.deepEqual(data("Riunione oggi"), giorno(2026, 12, 12));
    assert.deepEqual(data("Riunione dopodomani"), giorno(2026, 12, 14));
    assert.deepEqual(data("Riunione sabato"), giorno(2026, 12, 19), "il giorno di oggi vuol dire la settimana prossima");
    assert.deepEqual(data("Riunione lunedì prossimo"), giorno(2026, 12, 14));
    assert.deepEqual(data("Riunione il 16/12"), giorno(2026, 12, 16));
    assert.deepEqual(data("Riunione 5/1"), giorno(2027, 1, 5), "senza anno: la prossima volta che capita");
    assert.deepEqual(data("Riunione 16/12/2027"), giorno(2027, 12, 16));
    assert.deepEqual(data("Invio CU il 16 marzo"), giorno(2027, 3, 16));
    assert.deepEqual(data("Invio CU 1° feb 2028"), giorno(2028, 2, 1));
    assert.deepEqual(data("Riunione tra due settimane"), giorno(2026, 12, 26));
    assert.deepEqual(data("Riunione fra 3 giorni"), giorno(2026, 12, 15));
    assert.deepEqual(data("Riunione tra un mese"), giorno(2027, 1, 12));
    assert.deepEqual(data("Chiusura entro fine mese"), giorno(2026, 12, 31));
    assert.deepEqual(data("Chiusura fine anno"), giorno(2026, 12, 31));
    assert.deepEqual(data("Sentire banca la settimana prossima"), giorno(2026, 12, 14));
    assert.deepEqual(data("Liquidazione IVA entro il 16"), giorno(2026, 12, 16));
    assert.deepEqual(data("Liquidazione IVA entro il 5"), giorno(2027, 1, 5), "il giorno è già passato: mese prossimo");
    assert.deepEqual(data("Pagare il 20"), giorno(2026, 12, 20));
  });

  it("la data sparisce dal titolo insieme a «entro», «per il», «il»", () => {
    assert.equal(capisci("Liquidazione IVA entro il 16").titolo, "Liquidazione IVA");
    assert.equal(capisci("Domani chiamare la banca").titolo, "Chiamare la banca");
    assert.equal(capisci("Deposito bilancio per il 30/04/2027, con nota").titolo, "Deposito bilancio, con nota");
  });

  it("i numeri che non sono date restano nel titolo", () => {
    for (const t of ["Versare il 5 per mille", "Modello 730 di Bianchi", "Bilancio 2025", "Ravvedimento 31/02", "Aliquota 22%"]) {
      const r = capisci(t);
      assert.equal(r.scadenza, null, t);
      assert.equal(r.titolo, t);
    }
  });

  it("una parte tolta a mano non viene più interpretata e torna nel titolo", () => {
    const r = capisci("Chiamare Verdi domani", new Set(["scadenza"]));
    assert.equal(r.scadenza, null);
    assert.equal(r.titolo, "Chiamare Verdi domani");
    assert.equal(capisci("F24 per Rossi Impianti", new Set(["cliente"])).titolo, "F24 per Rossi Impianti");
  });

  it("se resta solo il cliente o la data, il titolo è la frase intera", () => {
    assert.equal(capisci("per Rossi Impianti domani").titolo, "Per Rossi Impianti domani");
  });
});
