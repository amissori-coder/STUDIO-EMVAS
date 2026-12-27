import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  emailCircolare,
  indirizzoDelSito,
  leggiArticolo,
  oraDiAvvisare,
  partenza,
  quandoParte,
  sommarioDi,
  statoIniziale,
  testoPulito,
  titoloLeggibile,
} from "../../src/lib/circolari-regole";

const SITO = "https://www.emvas.it";
/** Com'è davvero un articolo del sito: titolo maiuscolo, riassunto in una citazione, PDF nel visualizzatore. */
const ARTICOLO = {
  id: 75722,
  date_gmt: "2026-12-19T23:52:48",
  link: `${SITO}/tasso-di-interesse-legale-4/`,
  title: { rendered: "OMESSO VERSAMENTO IVA &#8211; RILEVANZA PENALE" },
  content: {
    rendered: `<blockquote><p>La presente Circolare analizza gli effetti dell&#8217;aumento dall&#8217;1,6% al 3,4% del tasso di interesse legale.<br />
<p>#FISCO #CONTRIBUTI<!--more--></p></blockquote><h1>PREMESSA</h1><p>Circolare n. 1 dell'Agenzia</p>
<div id="df_75719">CIRCOLARE N 55</div><script>window.option_df_75719 = {"outline":[],"source":"https:\\/\\/www.emvas.it\\/wp-content\\/uploads\\/2026\\/12\\/55_tasso_di_interesse_legale.pdf","wpOptions":"true"};</script>`,
  },
};

describe("circolari: lettura di un articolo del sito", () => {
  it("prende titolo leggibile, sommario, PDF, numero e data", () => {
    const c = leggiArticolo(ARTICOLO, SITO)!;
    assert.equal(c.titolo, "Omesso versamento IVA – Rilevanza penale");
    assert.equal(c.sommario, "Gli effetti dell’aumento dall’1,6% al 3,4% del tasso di interesse legale.");
    assert.equal(c.pdf, `${SITO}/wp-content/uploads/2026/12/55_tasso_di_interesse_legale.pdf`);
    assert.equal(c.numero, 55, "il numero è quello del PDF, non una circolare dell'Agenzia citata nel testo");
    assert.equal(c.pubblicataIl.toISOString(), "2026-12-19T23:52:48.000Z");
  });

  it("scarta ciò che non è un articolo utilizzabile", () => {
    for (const x of [null, "testo", {}, { ...ARTICOLO, id: "1" }, { ...ARTICOLO, title: { rendered: " " } }, { ...ARTICOLO, date_gmt: "ieri" }]) assert.equal(leggiArticolo(x, SITO), null);
  });

  it("accetta solo indirizzi del sito dello studio", () => {
    assert.equal(leggiArticolo({ ...ARTICOLO, link: "https://altrove.example/x" }, SITO), null);
    for (const u of ["https://emvas.it.altrove.example/x", "https://altrove.example/emvas.it.pdf", "javascript:alert(1)", "//altrove.example/a.pdf", 12]) assert.equal(indirizzoDelSito(u, SITO), null);
    assert.equal(indirizzoDelSito("http://emvas.it/a.pdf", SITO), "https://www.emvas.it/a.pdf");
  });

  it("non lascia passare HTML dal sito alle email", () => {
    assert.equal(testoPulito('<b>Prova</b><script>alert(1)</script> &lt;img src=x&gt;&nbsp;fine'), "Prova <img src=x> fine");
    const m = emailCircolare({ titolo: 'A <img src=x onerror="1">', numero: null, sommario: "<b>x</b>", link: SITO, pdf: null }, { nome: "Rossi & <i>C.</i>", cliente: true, preferenze: null, disiscrizione: "https://app.example/d/1" });
    assert.ok(!/<img|<i>|<b>/.test(m.html));
    assert.ok(m.html.includes("Rossi &amp; &lt;i&gt;C.&lt;/i&gt;"));
  });

  it("un titolo già scritto normalmente resta com'è, quello maiuscolo tiene le sigle", () => {
    assert.equal(titoloLeggibile("Riforma del terzo settore: novità"), "Riforma del terzo settore: novità");
    assert.equal(titoloLeggibile("ACCONTO IVA 2026"), "Acconto IVA 2026");
    assert.equal(titoloLeggibile("NOVITA’ PER L’IMU"), "Novità per l’IMU");
  });

  it("un sommario lungo si ferma alla fine di una voce", () => {
    const s = sommarioDi(`<p>In questa circolare vengono analizzati: ${"una voce abbastanza lunga da riempire la riga; ".repeat(9)}</p>`)!;
    assert.ok(s.length <= 261 && s.endsWith("riga…"), s);
  });
});

describe("circolari: quando si avvisa", () => {
  const giorno = (ora: number, minuti = 0, g = 28) => new Date(2026, 11, g, ora, minuti);

  it("quello che c'era prima dell'accensione non avvisa nessuno", () => {
    assert.equal(statoIniziale(giorno(9), giorno(10), false, giorno(11)), "ARCHIVIO");
    assert.equal(statoIniziale(giorno(11), giorno(10), false, giorno(11, 5)), "IN_ATTESA");
    assert.equal(statoIniziale(giorno(11), giorno(10), true, giorno(11, 5)), "DA_CONFERMARE");
  });

  it("scoperta dopo giorni di piattaforma spenta: si chiede allo studio", () => {
    assert.equal(statoIniziale(giorno(11, 0, 10), giorno(10, 0, 1), false, giorno(11, 0, 18)), "DA_CONFERMARE");
  });

  it("lascia un quarto d'ora per correggere e non scrive di notte", () => {
    assert.deepEqual(partenza(giorno(10)), giorno(10, 15));
    assert.deepEqual(partenza(giorno(23, 52)), giorno(8, 0, 29));
    assert.deepEqual(partenza(giorno(19, 50)), giorno(8, 0, 29));
    assert.deepEqual(partenza(giorno(3)), giorno(8));
    assert.equal(oraDiAvvisare({ vistaIl: giorno(10), subito: false }, giorno(10, 14)), false);
    assert.equal(oraDiAvvisare({ vistaIl: giorno(10), subito: false }, giorno(10, 15)), true);
    assert.equal(oraDiAvvisare({ vistaIl: giorno(23, 52), subito: false }, giorno(7, 55, 29)), false);
    assert.equal(oraDiAvvisare({ vistaIl: giorno(23, 52), subito: false }, giorno(8, 5, 29)), true);
  });

  it("se l'ora buona è passata a piattaforma spenta aspetta comunque il giorno", () => {
    assert.equal(oraDiAvvisare({ vistaIl: giorno(10), subito: false }, giorno(22)), false);
  });

  it("«Avvisa adesso» vale a qualunque ora", () => {
    assert.equal(oraDiAvvisare({ vistaIl: giorno(23), subito: true }, giorno(23)), true);
  });

  it("dice quando parte", () => {
    assert.equal(quandoParte(giorno(15, 25), giorno(15, 30)), "oggi dalle 15:40");
    assert.equal(quandoParte(giorno(23, 52), giorno(23, 55)), "domani dalle 8:00");
    assert.equal(quandoParte(giorno(10), giorno(22)), "domani dalle 8:00");
    assert.equal(quandoParte(giorno(10), giorno(12)), "oggi dalle 12:00");
  });
});

describe("circolari: l'email", () => {
  it("porta all'articolo pubblico e dice sempre come non riceverne più", () => {
    const c = { titolo: "IMU", numero: 48, sommario: null, link: `${SITO}/imu/`, pdf: null };
    const conAccesso = emailCircolare(c, { nome: "Anna", cliente: true, preferenze: "https://app.example/portale/avvisi", disiscrizione: "https://app.example/d/1" });
    assert.equal(conAccesso.oggetto, "Circolare n. 48: IMU");
    assert.ok(conAccesso.testo.includes(`${SITO}/imu/`) && conAccesso.testo.includes("https://app.example/portale/avvisi"));
    assert.ok(!conAccesso.testo.includes("null") && !conAccesso.html.includes("null") && !conAccesso.html.includes("PDF"));
    const senza = emailCircolare(c, { nome: "Rossi srl", cliente: true, preferenze: null, disiscrizione: "https://app.example/d/1" });
    assert.ok(senza.testo.includes("sei cliente dello studio. Non voglio più riceverne: https://app.example/d/1"));
    const iscritto = emailCircolare(c, { nome: null, cliente: false, preferenze: null, disiscrizione: "https://app.example/d/1" });
    assert.ok(iscritto.testo.startsWith("Buongiorno,") && iscritto.testo.includes("ti sei iscritto") && iscritto.html.includes('href="https://app.example/d/1"'));
  });
});
