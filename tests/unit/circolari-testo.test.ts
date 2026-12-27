import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { leggiArticolo, sommarioDi } from "../../src/lib/circolari-regole";
import { contenutoArticolo, indirizzoArticolo, introduzioneProposta, nomeFilePdf, pulisciTesto } from "../../src/lib/circolari-testo";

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
  it("si rilegge dal sito con numero, PDF e introduzione giusti: gli avvisi ai clienti funzionano da soli", () => {
    const introduzione = "Dal 2027 il tasso legale sale al 3,4%: che cosa cambia per ravvedimento, rateazioni e usufrutto.";
    const contenuto = contenutoArticolo({ numero: 55, introduzione, html: "<h2>Premessa</h2><p>Testo.</p>" }, "https://www.studio.test/wp-content/uploads/55_tasso.pdf");
    const a = leggiArticolo({ id: 1, date_gmt: "2026-12-27T10:00:00", link: "https://www.studio.test/tasso/", title: { rendered: "Tasso legale" }, content: { rendered: contenuto } }, "https://www.studio.test");
    assert.partialDeepStrictEqual(a, { numero: 55, pdf: "https://www.studio.test/wp-content/uploads/55_tasso.pdf", sommario: introduzione });
    assert.equal(sommarioDi(contenuto), introduzione);
  });
  it("propone un'introduzione solo se c'è un paragrafo adatto, tagliando a fine frase", () => {
    assert.equal(introduzioneProposta("<h2>Titolo</h2><p>Breve.</p>"), "");
    const lungo = `Il decreto ha aumentato il tasso di interesse legale dal primo gennaio con effetti su molti istituti. ${"Seconda frase molto lunga ".repeat(12)}.`;
    assert.equal(introduzioneProposta(`<p>${lungo}</p>`), "Il decreto ha aumentato il tasso di interesse legale dal primo gennaio con effetti su molti istituti.");
  });
});
