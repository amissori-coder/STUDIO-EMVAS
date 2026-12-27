// Genera le icone dell'applicazione da public/icons/icona.svg (la «E» del logo su fondo blu).
// Uso: npm run icons   (richiede il browser di Playwright, come i test end-to-end)
import { chromium } from "playwright";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const svg = readFileSync("public/icons/icona.svg", "utf8");
// senza angoli arrotondati: Android e iPhone ritagliano da soli l'icona e la vogliono piena
const pieno = svg.replace(/ rx="[^"]*"/, "");

const exePath = "/opt/pw-browsers/chromium";
const browser = await chromium.launch({ executablePath: existsSync(exePath) ? exePath : undefined });
const page = await browser.newPage();
async function png(contenuto, lato) {
  await page.setViewportSize({ width: lato, height: lato });
  await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:${lato}px;height:${lato}px}</style>${contenuto}`);
  return page.screenshot({ omitBackground: true });
}

/** Un file .ico con dentro delle immagini PNG, una per misura. */
function ico(immagini) {
  const testa = Buffer.alloc(6 + 16 * immagini.length);
  testa.writeUInt16LE(1, 2);
  testa.writeUInt16LE(immagini.length, 4);
  let posizione = testa.length;
  immagini.forEach(({ lato, dati }, i) => {
    const o = 6 + 16 * i;
    testa.writeUInt8(lato, o);
    testa.writeUInt8(lato, o + 1);
    testa.writeUInt16LE(1, o + 4);
    testa.writeUInt16LE(32, o + 6);
    testa.writeUInt32LE(dati.length, o + 8);
    testa.writeUInt32LE(posizione, o + 12);
    posizione += dati.length;
  });
  return Buffer.concat([testa, ...immagini.map((x) => x.dati)]);
}

writeFileSync("public/icons/icon-192.png", await png(svg, 192));
writeFileSync("public/icons/icon-512.png", await png(svg, 512));
writeFileSync("public/icons/icon-maskable-512.png", await png(pieno, 512));
writeFileSync("public/icons/apple-touch-icon.png", await png(pieno, 180));
const piccole = [];
for (const lato of [16, 32, 48]) piccole.push({ lato, dati: await png(svg, lato) });
writeFileSync("src/app/favicon.ico", ico(piccole));
await browser.close();
console.log("Icone generate in public/icons/ e src/app/favicon.ico");
