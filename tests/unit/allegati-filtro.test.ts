import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { IMMAGINE_MINUSCOLA, LOGO_MASSIMO, daSalvareAncora, motivoEsclusione } from "../../src/lib/allegati-filtro";

const regole = { maxBytes: 25 * 1024 * 1024, tipoConsentito: (nome: string) => !/\.(exe|bat|js)$/i.test(nome) };
const allegato = (filename: string, size: number, mimeType = "application/octet-stream", inline = false) => ({ filename, size, mimeType, ...(inline ? { inline: true } : {}) });
const motivo = (...a: Parameters<typeof allegato>) => motivoEsclusione(allegato(...a), regole);

describe("allegati della posta: che cosa si salva da solo", () => {
  it("i documenti veri si salvano", () => {
    assert.equal(motivo("fattura 12.pdf", 180_000, "application/pdf"), null);
    assert.equal(motivo("estratto conto.xlsx", 40_000), null);
    assert.equal(motivo("contratto.pdf.p7m", 300_000, "application/pkcs7-mime"), null);
    assert.equal(motivo("FatturaElettronica.xml", 9_000, "application/xml"), null);
    // il contenuto di una PEC: ha valore, si tiene
    assert.equal(motivo("postacert.eml", 60_000, "message/rfc822"), null);
  });

  it("la foto di uno scontrino fatta col telefono si salva, anche se il programma di posta la incorpora nel testo", () => {
    assert.equal(motivo("IMG_2041.jpeg", 2_400_000, "image/jpeg", true), null);
    assert.equal(motivo("image001.jpg", 1_800_000, "image/jpeg", true), null);
  });

  it("i loghi della firma restano nell'email", () => {
    assert.equal(motivo("image001.png", 8_000, "image/png", true), "firma");
    assert.equal(motivo("logo.png", 45_000, "image/png", true), "firma"); // incorporata e piccola
    assert.equal(motivo("Outlook-abc123.png", 60_000, "image/png"), "firma"); // il nome che dà Outlook
    assert.equal(motivo("facebook.gif", 1_200, "image/gif"), "firma"); // un'icona, comunque arrivi
  });

  it("un'immagine allegata apposta, anche piccola, si salva se non è un'icona", () => {
    assert.equal(motivo("tessera sanitaria.png", 45_000, "image/png"), null);
    assert.equal(motivo("scansione.jpg", LOGO_MASSIMO, "image/jpeg", true), null);
    assert.equal(motivo("scansione.jpg", IMMAGINE_MINUSCOLA, "image/jpeg"), null);
  });

  it("la dimensione sconosciuta non fa scartare nulla", () => {
    assert.equal(motivo("image001.png", 0, "image/png", true), null);
  });

  it("i file tecnici della posta restano nell'email", () => {
    assert.equal(motivo("smime.p7s", 5_000, "application/pkcs7-signature"), "tecnico");
    assert.equal(motivo("daticert.xml", 900, "application/xml"), "tecnico");
    assert.equal(motivo("invite.ics", 2_000, "text/calendar"), "tecnico");
    assert.equal(motivo("Mario Rossi.vcf", 400, "text/vcard"), "tecnico");
    assert.equal(motivo("winmail.dat", 12_000), "tecnico");
    assert.equal(motivo("ATT00001.htm", 300, "text/html"), "tecnico");
  });

  it("tipi non consentiti e file troppo grandi non si salvano, e il motivo lo dice", () => {
    assert.equal(motivo("programma.exe", 10_000), "tipo");
    assert.equal(motivo("video.mp4", 26 * 1024 * 1024, "video/mp4"), "grande");
  });
});

describe("allegati della posta: niente doppioni", () => {
  const a = { filename: "fattura.pdf" };
  const b = { filename: "scansione.pdf" };
  const c = { filename: "scansione.pdf" };

  it("senza documenti già salvati si salvano tutti", () => {
    assert.deepEqual(daSalvareAncora([a, b, c], []), [a, b, c]);
  });

  it("quel che è già tra i documenti non si salva una seconda volta", () => {
    assert.deepEqual(daSalvareAncora([a, b], ["fattura.pdf"]), [b]);
    assert.deepEqual(daSalvareAncora([a, b], ["fattura.pdf", "scansione.pdf"]), []);
  });

  it("due allegati diversi con lo stesso nome: ne manca uno, se ne salva uno", () => {
    assert.deepEqual(daSalvareAncora([a, b, c], ["scansione.pdf"]), [a, c]);
    assert.deepEqual(daSalvareAncora([b, c], ["scansione.pdf", "scansione.pdf"]), []);
  });

  it("un documento con un altro nome non c'entra", () => {
    assert.deepEqual(daSalvareAncora([a], ["altro.pdf"]), [a]);
  });
});
