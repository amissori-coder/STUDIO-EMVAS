import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { leggiCircolareDelSito } from "../../src/lib/circolari-regole";
import { fileArticolo, indirizzoArticolo, introduzioneProposta, nomeFilePdf, pulisciTesto } from "../../src/lib/circolari-testo";

describe("pulisciTesto", () => {
  it("lascia com'è quello che produce la trascrizione, anche ripassandolo", () => {
    const html = '<h2>Premessa</h2>\n<p>La <em>prima</em> rata &amp; la <strong>seconda</strong>.</p>\n<ul><li>uno<ul><li>sotto</li></ul></li><li>due</li></ul>\n<table><tbody><tr><th colspan="2">Codici</th></tr><tr><td>IMU</td><td>3918</td></tr></tbody></table>';
    assert.equal(pulisciTesto(html), html);
    assert.equal(pulisciTesto(pulisciTesto(html)), html);
  });
  it("porta alle etichette del sito quello che scrive l'editor del browser", () => {
    assert.equal(pulisciTesto('<div>Ciao <b>mondo</b></div><div><i style="color:red">a</i><br></div>'), "<p>Ciao <strong>mondo</strong></p>\n<p><em>a</em></p>");
    assert.equal(pulisciTesto("testo sciolto<h1>Titolo</h1>altro"), "<p>testo sciolto</p>\n<h2>Titolo</h2>\n<p>altro</p>");
    assert.equal(pulisciTesto("<strong>forte</strong> inizio"), "<p><strong>forte</strong> inizio</p>");
  });
  it("butta via script, gestori di eventi e indirizzi pericolosi", () => {
    assert.equal(pulisciTesto('<p onclick="x()">a<script>alert(1)</script><img src=x onerror=alert(1)>b</p>'), "<p>ab</p>");
    assert.equal(pulisciTesto('<p><a href="javascript:alert(1)">a</a> <a href="jav&#x61;script:alert(1)">b</a> <a href="https://www.inps.it" onclick="x">c</a></p>'), '<p>a b <a href="https://www.inps.it">c</a></p>');
    assert.equal(pulisciTesto("<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>"), "<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>");
    assert.doesNotMatch(pulisciTesto("<scr<script>ipt>alert(1)</script>"), /<script/i);
    assert.equal(pulisciTesto("<p>a<!-- <b>x</b> -->b</p><style>p{}"), "<p>ab</p>");
    assert.equal(pulisciTesto("<p>3 < 4 e 5 > 2</p>"), "<p>3 &lt; 4 e 5 &gt; 2</p>");
  });
  it("chiude quello che resta aperto e non mescola celle, voci e paragrafi", () => {
    assert.equal(pulisciTesto("<p>uno<p>due"), "<p>uno</p>\n<p>due</p>");
    assert.equal(pulisciTesto("<ul><li>uno<li>due</ul>"), "<ul><li>uno</li><li>due</li></ul>");
    assert.equal(pulisciTesto("<table><tr><td><p>a</p><p>b</p><td>c</table>"), "<table><tr><td>a<br>b</td><td>c</td></tr></table>");
    assert.equal(pulisciTesto("<p>uno <strong>due<ul><li>tre</li></ul>"), "<p>uno <strong>due</strong></p>\n<ul><li>tre</li></ul>");
    assert.equal(pulisciTesto("<li>orfana</li>"), "<p>orfana</p>");
    assert.equal(pulisciTesto("<p></p><h2> </h2><p><strong></strong><br></p>"), "");
  });
});

describe("articolo per il sito", () => {
  it("sceglie un indirizzo breve con le parole che contano", () => {
    assert.equal(indirizzoArticolo("Tasso di interesse legale - Aumento al 3,4% dal 2027 - Effetti ai fini fiscali e contributivi"), "tasso-interesse-legale-aumento-3-4-2027-effetti-fini-fiscali");
    assert.equal(indirizzoArticolo("L’IMU è già da versare?"), "imu-gia-versare");
    assert.equal(indirizzoArticolo("—"), "circolare");
    assert.equal(nomeFilePdf(55, "Tasso di interesse"), "55_tasso_interesse.pdf");
    assert.equal(nomeFilePdf(null, "Tasso di interesse"), "tasso_interesse.pdf");
  });
  it("scrive il file dell'articolo come lo vuole il sito, senza che un titolo possa aggiungere righe", () => {
    const f = fileArticolo(
      { titolo: "Tasso legale:\nnumero: 9", numero: 55, introduzione: "Il tasso sale al 3,4% <dal 2027>.", html: '<h2 onclick="x">Premessa</h2><p>Testo.</p><!-- testo --><script>x</script>' },
      { id: 7, data: new Date("2026-12-27T17:04:00Z"), modificato: null, pdf: "/documenti/2026/55_tasso.pdf", riassunto: "Il tasso sale." },
    );
    assert.equal(
      f,
      "---\ntitolo: Tasso legale: numero: 9\ndata: 2026-12-27 18:04\nnumero: 55\ncategorie: circolari-di-studio\npdf: /documenti/2026/55_tasso.pdf | Circolare n. 55\nriassunto: Il tasso sale.\nid: 7\n---\n<!-- sommario -->\n<p>Il tasso sale al 3,4% &lt;dal 2027&gt;.</p>\n<!-- testo -->\n<h2>Premessa</h2>\n<p>Testo.</p>\n",
    );
  });
  it("rilegge le circolari dall'elenco del sito, e scarta quello che non è dello stesso sito", () => {
    const voce = { id: 1, titolo: "Tasso legale", data: "2026-12-27T17:04:00.000Z", numero: 55, testo: "La presente Circolare analizza gli effetti dell’aumento del tasso legale & altro.", indirizzo: "https://www.studio.test/tasso/", pdf: "https://www.studio.test/documenti/2026/55.pdf" };
    const c = leggiCircolareDelSito(voce, "https://www.studio.test");
    assert.deepEqual(c, { wpId: 1, titolo: "Tasso legale", numero: 55, sommario: "Gli effetti dell’aumento del tasso legale & altro.", link: voce.indirizzo, pdf: voce.pdf, pubblicataIl: new Date(voce.data) });
    assert.equal(leggiCircolareDelSito({ ...voce, indirizzo: "https://altrove.test/tasso/" }, "https://www.studio.test"), null);
    assert.equal(leggiCircolareDelSito({ ...voce, pdf: "javascript:alert(1)" }, "https://www.studio.test")?.pdf, null);
    assert.equal(leggiCircolareDelSito({ ...voce, data: "ieri" }, "https://www.studio.test"), null);
  });
  it("propone un'introduzione solo se c'è un paragrafo adatto, tagliando a fine frase", () => {
    assert.equal(introduzioneProposta("<h2>Titolo</h2><p>Breve.</p>"), "");
    const lungo = `Il decreto ha aumentato il tasso di interesse legale dal primo gennaio con effetti su molti istituti. ${"Seconda frase molto lunga ".repeat(12)}.`;
    assert.equal(introduzioneProposta(`<p>${lungo}</p>`), "Il decreto ha aumentato il tasso di interesse legale dal primo gennaio con effetti su molti istituti.");
  });
});
