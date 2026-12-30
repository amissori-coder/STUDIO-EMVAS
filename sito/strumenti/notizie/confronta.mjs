// Confronta le notizie del giorno con il testo del giornale da cui sono tratte.
//
//   node strumenti/notizie/confronta.mjs giornale.txt contenuti/notizie/2026/2026-12-28-*.html
//
// Risponde a due domande, che sono le due regole delle notizie:
//   1. c'è qualcosa di inventato? Ogni numero (importi, date, articoli, sentenze) della
//      notizia deve trovarsi anche nel giornale;
//   2. c'è qualcosa di copiato? Nessuna sequenza di parole uguale al giornale può superare
//      il limite qui sotto. Riferimenti in fondo, tabelle e nomi degli uffici non contano.
//
// Non sostituisce la rilettura: un numero giusto può stare nella frase sbagliata.
// Il testo del giornale resta fuori dall'archivio: è di Eutekne.
import fs from "node:fs";

const COPIA_MASSIMA = 9;
// nomi ufficiali lunghi: solo questi si possono riportare per intero
const NOMI = ["Dipartimento per le Politiche in favore delle persone con disabilità"];

const [, , giornale, ...file] = process.argv;
if (!giornale || !file.length) {
  console.error("Uso: node strumenti/notizie/confronta.mjs giornale.txt notizia.html [altre…]");
  process.exit(2);
}

const ENTITA = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&nbsp;": " ", "&quot;": "\"" };
const pulisci = t => t
  .replace(/&(amp|lt|gt|nbsp|quot);/g, e => ENTITA[e])
  .replace(/[‘’`´]/g, "'").replace(/[«»“”]/g, "\"").replace(/[–—‑]/g, "-")
  .replace(/­/g, "").replace(/\s+/g, " ");
const parole = t => pulisci(t).toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
// 1.000 e 1000 sono lo stesso numero; 29,5 resta intero
const numeri = t => (pulisci(t).match(/\d+(?:[.,]\d+)*/g) || [])
  .map(n => /^\d{1,3}(\.\d{3})+(,\d+)?$/.test(n) ? n.replace(/\./g, "") : n);

const fonte = fs.readFileSync(giornale, "utf8").replace(/(\p{L})-\n(\p{Ll})/gu, "$1$2");
const numeriFonte = new Set(numeri(fonte).flatMap(n => [n, n.replace(/,0+$/, ""), ...n.split(/[.,]/)]));
const paroleFonte = parole(fonte);
const posti = new Map();
paroleFonte.forEach((p, i) => { if (!posti.has(p)) posti.set(p, []); posti.get(p).push(i); });

let guasti = 0;
for (const f of file) {
  const html = fs.readFileSync(f, "utf8");
  const [, testa, corpo] = html.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/) || [];
  if (!corpo) { console.log(`✗ ${f}: manca l'intestazione`); guasti++; continue; }
  const titolo = (testa.match(/^titolo:\s*(.*)$/m) || [])[1] || "";
  const pulito = h => titolo + ". " + h.replace(/<!--[\s\S]*?-->/g, " ").replace(/<\/?(em|strong|a)\b[^>]*>/g, "").replace(/<[^>]+>/g, " . ");
  const testo = pulito(corpo);
  const note = [];

  const estranei = [...new Set(numeri(testo))].filter(n => !numeriFonte.has(n) && !numeriFonte.has(n.replace(/,0+$/, "")));
  if (estranei.length) note.push(`numeri che nel giornale non ci sono: ${estranei.join(", ")}`);

  // la sequenza comune più lunga che parte da ogni parola; non i riferimenti in fondo, le tabelle e i
  // nomi degli uffici, perché una legge, una data o un ufficio si scrivono in un modo solo
  const p = parole(NOMI.reduce((x, nome) => x.replaceAll(nome, " . "), pulito(corpo.replace(/<table\b[\s\S]*?<\/table>/g, " . "))).replace(/Riferimenti:[\s\S]*$/, ""));
  for (let i = 0; i < p.length;) {
    let lunga = 0;
    for (const j of posti.get(p[i]) || []) {
      let k = 0;
      while (i + k < p.length && p[i + k] === paroleFonte[j + k]) k++;
      if (k > lunga) lunga = k;
    }
    if (lunga > COPIA_MASSIMA) { note.push(`${lunga} parole di fila uguali: «${p.slice(i, i + lunga).join(" ")}»`); i += lunga; }
    else i++;
  }
  if (/[–—]/.test(testo)) note.push("c'è un trattino lungo");
  if (/eutekne/i.test(testo)) note.push("il giornale è nominato nel testo: sul sito non va nominato, né nel testo né altrove");

  console.log(`${note.length ? "✗" : "✓"} ${f.split("/").pop()} (${p.length} parole)`);
  for (const n of note) console.log("    " + n);
  guasti += note.length;
}
console.log(guasti ? `\n${guasti} cose da guardare` : "\ntutto a posto");
process.exit(guasti ? 1 : 0);
