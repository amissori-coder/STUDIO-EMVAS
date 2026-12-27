import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { conFrazioni, trascrivi, type Linea, type Pagina, type Pezzo } from "../../src/lib/trascrizione";

/** Pagine finte con le misure vere delle circolari dello studio: A4, corpo 11, margini di circa 57 punti. */
const riga = (y: number, testo: string, o: Partial<Pezzo> = {}): Pezzo => ({ testo, x: 57, y, larghezza: testo.length * 5.2, corpo: 11, grassetto: false, corsivo: false, ...o });
const pagina = (pezzi: Pezzo[], linee: Linea[] = []): Pagina => ({ larghezza: 595, altezza: 842, pezzi, linee });
const grassetto = { grassetto: true };
const piede = (n: number) => [riga(30, "CIRCOLARI PER LA CLIENTELA NUMERO 55 - 18 DICEMBRE 2026", { corpo: 8 }), riga(30, String(n), { x: 530, corpo: 8, larghezza: 6 })];
const copertina = pagina([riga(600, "TASSO DI INTERESSE LEGALE", { corpo: 24, grassetto: true }), riga(570, "AUMENTO DAL 2027", { corpo: 24, grassetto: true }), ...piede(1)]);
const pieno = (y: number, testo: string) => riga(y, testo.padEnd(92, " x"), { larghezza: 480 });

describe("trascrizione di un PDF", () => {
  it("prende titolo e numero dalla copertina e toglie intestazioni e piè di pagina", () => {
    const t = trascrivi([copertina, pagina([riga(760, "1", grassetto), riga(760, "PREMESSA", { ...grassetto, x: 85 }), pieno(735, "Il tasso cambia"), riga(720, "dal 2027."), ...piede(2)]), pagina([pieno(760, "Altro testo"), riga(745, "finale."), ...piede(3)])]);
    assert.equal(t.titolo.startsWith("Tasso di interesse legale"), true);
    assert.equal(t.numero, 55);
    assert.match(t.html, /^<h2>Premessa<\/h2>/);
    assert.doesNotMatch(t.html, /CLIENTELA/i);
    assert.deepEqual(t.mancanti, []);
  });
  it("ricompone le parole spezzate a fine riga e tiene grassetto e corsivo", () => {
    const t = trascrivi([copertina, pagina([riga(700, "Il contribuente che si avvale del ravvedi-", { larghezza: 480 }), riga(686, "mento paga "), riga(686, "meno", { ...grassetto, x: 120, larghezza: 25 }), riga(686, ".", { x: 145, larghezza: 3 }), ...piede(2)])]);
    assert.match(t.html, /ravvedimento paga <strong>meno\.?<\/strong>/);
    assert.deepEqual(t.mancanti, []);
  });
  it("riconosce il pallino scritto insieme alla voce", () => {
    const t = trascrivi([copertina, pagina([riga(760, "Il tasso vale per:"), riga(742, "•  il ravvedimento;", { x: 71 }), riga(728, "• le rate.", { x: 71 }), ...piede(2)])]);
    assert.match(t.html, /<ul>\s*<li>il ravvedimento;<\/li>\s*<li>le rate\.<\/li>\s*<\/ul>/);
    assert.deepEqual(t.mancanti, []);
  });
  it("riconosce gli elenchi e il loro livello", () => {
    const voce = (y: number, x: number, segno: string, testo: string) => [riga(y, segno, { x, larghezza: 5 }), riga(y, testo, { x: x + 14 })];
    const t = trascrivi([copertina, pagina([riga(760, "Il tasso vale per:"), ...voce(742, 57, "•", "il ravvedimento;"), ...voce(724, 57, "•", "le rate:"), ...voce(706, 75, "–", "INPS;"), ...voce(688, 75, "–", "INAIL."), ...piede(2)])]);
    assert.match(t.html.replace(/\s*\n\s*/g, ""), /<ul><li>il ravvedimento;<\/li><li>le rate:<ul><li>INPS;<\/li><li>INAIL\.<\/li><\/ul><\/li><\/ul>/);
  });

  const o = (y: number, x0 = 57, x1 = 537): Linea => ({ x0, y0: y, x1, y1: y });
  const v = (x: number, y0: number, y1: number): Linea => ({ x0: x, y0, x1: x, y1 });
  const testata = (y: number) => [riga(y, "Tributo", { ...grassetto, x: 62 }), riga(y, "Codice", { ...grassetto, x: 310 })];
  const dati = (y: number, a: string, b: string) => [riga(y, a, { x: 62 }), riga(y, b, { x: 310 })];

  it("ricostruisce le tabelle dai bordi, anche se manca quello in fondo", () => {
    const t = trascrivi([copertina, pagina([...testata(705), ...dati(685, "IMU terreni", "3914"), ...dati(665, "IMU aree", "3916"), ...piede(2)], [o(720), o(700), o(680), v(57, 660, 720), v(300, 660, 720), v(537, 660, 720)])]);
    assert.ok(t.html.includes("<tr><th>Tributo</th><th>Codice</th></tr><tr><td>IMU terreni</td><td>3914</td></tr><tr><td>IMU aree</td><td>3916</td></tr>"), t.html);
    assert.deepEqual(t.mancanti, []);
  });
  it("unisce la tabella che continua a pagina nuova senza ripetere i titoli, e non lo segnala come testo perso", () => {
    const bordi = (su: number, giu: number, righe: number[]) => [...righe.map((y) => o(y)), v(57, giu, su), v(300, giu, su), v(537, giu, su)];
    const t = trascrivi([
      copertina,
      pagina([riga(780, "Codici tributo"), ...testata(105), ...dati(85, "IMU terreni", "3914"), ...piede(2)], bordi(120, 80, [120, 100, 80])),
      pagina([...testata(765), ...dati(745, "IMU aree", "3916"), ...piede(3)], bordi(780, 740, [780, 760, 740])),
    ]);
    assert.equal(t.html.match(/<table>/g)?.length, 1, t.html);
    assert.equal(t.html.match(/Tributo/g)?.length, 1);
    assert.ok(t.html.includes("3914") && t.html.includes("3916"));
    assert.deepEqual(t.mancanti, []);
  });
  it("scrive in linea le frazioni dell'IMU, che nel PDF stanno su due piani", () => {
    assert.equal(conFrazioni("<p><em>105 VC = RC × × M 100</em> dove:</p>"), "<p><em>VC = RC × 105/100 × M</em> dove:</p>");
    assert.equal(conFrazioni("<p>125 V = RD × × 135 100 dove:</p>"), "<p>V = RD × 125/100 × 135 dove:</p>");
    assert.equal(conFrazioni("<p>V = RC × 105 × M 100 dove:</p>"), "<p>V = RC × 105/100 × M dove:</p>");
    const calcolo = "<p>IMU 2024 = 500,00 euro × 1,05 × 160 × 1,06% = 890,40 euro</p>";
    assert.equal(conFrazioni(calcolo), calcolo);
  });
  it("rimette le lettere accentate nei PDF che le scambiano con altri segni", () => {
    const t = trascrivi([copertina, pagina([riga(760, "La deducibilit‡ Ë ammessa, perchÈ si puÚ, pi˘ avanti, cosÏ."), ...piede(2)])]);
    assert.match(t.html, /La deducibilità è ammessa, perché si può, più avanti, così\./);
    const giusto = trascrivi([copertina, pagina([riga(760, "È ammessa anche la società."), ...piede(2)])]);
    assert.match(giusto.html, /È ammessa anche la società\./);
  });
  it("unisce i paragrafi con l'interlinea larga e quelli che continuano con la minuscola", () => {
    const t = trascrivi([copertina, pagina([pieno(760, "Prima riga di un testo largo"), pieno(742, "seconda riga"), pieno(724, "terza riga"), pieno(706, "quarta riga"), riga(688, "fine."), riga(650, "Altro paragrafo."), ...piede(2)])]);
    assert.equal(t.html.match(/<p>/g)?.length, 2);
  });
  it("lascia le sigle come le scrive il documento anche nei titoli tutti maiuscoli", () => {
    const t = trascrivi([copertina, pagina([riga(760, "1", grassetto), riga(760, "CALCOLO DELL’IMU", { ...grassetto, x: 85 }), pieno(735, "L’IMU si paga in due rate"), riga(720, "ogni anno."), ...piede(2)])]);
    assert.match(t.html, /<h2>Calcolo dell’IMU<\/h2>/);
    const codici = trascrivi([copertina, pagina([riga(760, "2", grassetto), riga(760, "ABITAZIONI IN A/1 E MODELLO F24 DOPO IL DL “RISTORI”", { ...grassetto, x: 85 }), pieno(735, "Il versamento si fa"), riga(720, "a dicembre."), ...piede(2)])]);
    assert.match(codici.html, /<h2>Abitazioni in A\/1 e modello F24 dopo il DL “Ristori”<\/h2>/);
  });
  it("scrive i numerini delle note come esponenti, non attaccati alla parola", () => {
    const t = trascrivi([copertina, pagina([riga(760, "Codice RF02", { larghezza: 60 }), riga(764, "3", { x: 117, corpo: 7, larghezza: 4 }), riga(760, "invariato.", { x: 125 }), ...piede(2)])]);
    assert.match(t.html, /Codice RF02<sup>3<\/sup> invariato\./);
    assert.deepEqual(t.mancanti, []);
  });
  it("in una casella fa gli elenchi e stacca i titoletti in grassetto", () => {
    const cella = [riga(685, "Bonus casa", { x: 62 }), riga(685, "La detrazione è fissata:", { x: 310 }), riga(671, "•", { x: 310, larghezza: 4 }), riga(671, "al 36% nel 2026;", { x: 322 }), riga(657, "•", { x: 310, larghezza: 4 }), riga(657, "al 30% nel 2027.", { x: 322 }), riga(643, "Limite di spesa", { ...grassetto, x: 310 }), riga(629, "Il limite è di 96.000 euro.", { x: 310 })];
    const t = trascrivi([copertina, pagina([...testata(705), ...cella, ...piede(2)], [o(720), o(700), o(620), v(57, 620, 720), v(300, 620, 720), v(537, 620, 720)])]);
    assert.match(t.html, /<td>La detrazione è fissata:<ul><li>al 36% nel 2026;<\/li><li>al 30% nel 2027\.<\/li><\/ul><strong>Limite di spesa<\/strong><br>Il limite è di 96\.000 euro\.<\/td>/);
    assert.deepEqual(t.mancanti, []);
  });
  it("ricuce la riga divisa tra due pagine invece di scrivere «segue»", () => {
    const bordi = [o(720), o(700), o(40), v(57, 40, 720), v(300, 40, 720), v(537, 40, 720)];
    const dopo = [o(800), o(780), o(760), v(57, 760, 800), v(300, 760, 800), v(537, 760, 800)];
    const t = trascrivi([copertina, pagina([...testata(705), ...dati(685, "IMU terreni", "Il versamento va fatto entro il"), ...piede(2)], bordi), pagina([...dati(785, "segue", "16 dicembre."), ...dati(765, "TARI", "Decide il Comune."), ...piede(3)], dopo)]);
    assert.match(t.html, /<td>IMU terreni<\/td><td>Il versamento va fatto entro il 16 dicembre\.<\/td><\/tr><tr><td>TARI/);
    assert.doesNotMatch(t.html, /segue/);
    assert.deepEqual(t.mancanti, []);
  });
  it("non fa passare HTML scritto nel PDF", () => {
    assert.ok(trascrivi([copertina, pagina([riga(700, "a <script>x</script> & b"), ...piede(2)])]).html.includes("a &lt;script&gt;x&lt;/script&gt; &amp; b"));
  });
});
