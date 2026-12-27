import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { celle, leggiElenco, tipoDalNome } from "../../src/lib/contatti-importa";

describe("contatti da un file", () => {
  it("il file scaricato da Mailchimp: virgole, virgolette, data del consenso", () => {
    const r = leggiElenco('\uFEFF"Email Address","First Name","Last Name",Company,OPTIN_TIME\r\nAnna@Rossi.IT,Anna,Rossi,"Rossi, Verdi & C.","2021-03-04 10:11:12"\r\nbeppe@verdi.it,,,,\r\n');
    assert.deepEqual(r.righe[0], { email: "anna@rossi.it", nome: "Anna Rossi", azienda: "Rossi, Verdi & C.", telefono: null, iscrittoIl: new Date("2021-03-04T10:11:00Z") });
    assert.deepEqual(r.righe[1], { email: "beppe@verdi.it", nome: null, azienda: null, telefono: null, iscrittoIl: null });
    assert.deepEqual([r.righe.length, r.senzaEmail, r.ripetute], [2, 0, 0]);
  });
  it("un foglio di Excel in italiano: punto e virgola, colonne in altro ordine", () => {
    const r = leggiElenco("Ragione sociale;Telefono;Nome;E-mail;Data iscrizione\nBar Sport;06 1234;Ugo;ugo@bar.it;4/3/2021\n;;;ugo@bar.it;\nSenza;;;niente;\n;;;;\n");
    assert.deepEqual(r.righe, [{ email: "ugo@bar.it", nome: "Ugo", azienda: "Bar Sport", telefono: "06 1234", iscrittoIl: new Date("2021-03-04T12:00:00Z") }]);
    assert.deepEqual([r.senzaEmail, r.ripetute], [1, 1]);
  });
  it("una semplice colonna di indirizzi, senza titolo", () => {
    assert.deepEqual(leggiElenco("a@b.it\nc@d.it\n").righe.map((r) => r.email), ["a@b.it", "c@d.it"]);
  });
  it("titoli non riconosciuti: vale la cella che contiene un indirizzo", () => {
    assert.deepEqual(leggiElenco("Chi,Dove\nAnna,anna@rossi.it\n").righe.map((r) => r.email), ["anna@rossi.it"]);
  });
  it("virgolette, a capo e separatori dentro una cella", () => {
    assert.deepEqual(celle('a,b\n"x ""y"", z","riga 1\nriga 2"'), [["a", "b"], ['x "y", z', "riga 1\nriga 2"]]);
  });
  it("il nome del file dice chi sono", () => {
    assert.equal(tipoDalNome("subscribed_members_export_abc.csv"), "ISCRITTI");
    assert.equal(tipoDalNome("unsubscribed_members_export_abc.csv"), "CANCELLATI");
    assert.equal(tipoDalNome("cleaned_members_export_abc.csv"), "CANCELLATI");
    assert.equal(tipoDalNome("clienti.csv"), null);
  });
});
