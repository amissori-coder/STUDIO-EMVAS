#!/usr/bin/env node
// Controlla il sito già generato: ogni collegamento interno porta a un file che esiste, ogni pagina ha titolo e
// un solo h1, nessun indirizzo è ripetuto, i contenitori sono chiusi bene e niente si carica da altri siti. Con --senza-file non pretende PDF e immagini delle circolari.
//   node prova.mjs [cartella]
import fs from "node:fs";
import path from "node:path";

const radice = path.resolve(process.argv.slice(2).find((a) => !a.startsWith("--")) ?? "pubblico");
const senzaFile = process.argv.includes("--senza-file");
const pagine = fs.readdirSync(radice, { recursive: true }).map(String).filter((f) => f.endsWith(".html"));
const testo = new Map(pagine.map((f) => [f, fs.readFileSync(path.join(radice, f), "utf8")]));
const ancore = new Map([...testo].map(([f, h]) => [f, new Set([...h.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]))]));
const guai = new Map();
const guaio = (cosa, dove) => guai.set(cosa, [...(guai.get(cosa) ?? []), dove]);
let collegamenti = 0;

for (const [f, h] of testo) {
	const rimando = h.includes('http-equiv="refresh"');
	if (!/<title>[^<]{3,}<\/title>/.test(h)) guaio("pagina senza titolo", f);
	if (!rimando && (h.match(/<h1[ >]/g) ?? []).length !== 1) guaio("la pagina non ha un solo h1", f);
	// contenitori aperti e chiusi, nell'ordine giusto: uno di troppo sposta tutto quello che segue
	const pila = [];
	for (const [, chiude, x] of h.replace(/<(script|style)\b[\s\S]*?<\/\1>/g, "").matchAll(/<(\/?)(div|section|article|ul|ol|table|main|nav|form|dl|figure)\b[^>]*>/g)) {
		if (!chiude) pila.push(x);
		else if (pila.pop() !== x) { pila.push("!"); break; }
	}
	if (pila.length) guaio("contenitori aperti o chiusi male", f);
	// il sito non chiama nessun altro: niente immagini, script o riquadri presi da fuori
	for (const [, x] of h.matchAll(/<(?:img|script|iframe|source|video|audio|embed)\b[^>]*\bsrc="((?:https?:)?\/\/[^"]*)"/g)) guaio(`caricato da un altro sito: ${x.slice(0, 80)}`, f);
	// il calendario delle notizie è una tabella di sette colonne strette, che sta sempre nello schermo: non ha bisogno di scorrere
	if ((h.match(/<table\b(?! class="calendario-giorni")/g) ?? []).length > (h.match(/<div class="tabella/g) ?? []).length) guaio("tabella che non scorre sul telefono", f);
	const id = [...h.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
	for (const x of new Set(id.filter((v, i) => id.indexOf(v) !== i))) guaio(`id ripetuto «${x}»`, f);
	for (const [, u0] of h.matchAll(/\b(?:href|src|action)="([^"]*)"/g)) {
		const u = u0.replace(/&amp;/g, "&");
		if (/^(https?:|mailto:|tel:|data:)/.test(u)) continue;
		collegamenti++;
		const [, p, , ancora] = u.match(/^([^?#]*)(\?[^#]*)?(?:#(.*))?$/);
		let arrivo = f;
		if (p) {
			try {
				arrivo = path.join(p.startsWith("/") ? "" : path.dirname(f), decodeURI(p));
			} catch {
				guaio(`indirizzo scritto male «${u}»`, f);
				continue;
			}
			const vero = path.join(radice, arrivo);
			if (arrivo === "." || p.endsWith("/") || (fs.existsSync(vero) && fs.statSync(vero).isDirectory())) arrivo = path.join(arrivo, "index.html");
			if (senzaFile && /(^|\/)(wp-content|documenti)\//.test(arrivo)) continue;
			if (!testo.has(arrivo) && !fs.existsSync(path.join(radice, arrivo))) {
				guaio(`manca «${arrivo}»`, f);
				continue;
			}
		}
		if (ancora && testo.has(arrivo) && !ancore.get(arrivo).has(decodeURIComponent(ancora))) guaio(`manca il punto «#${ancora}» in ${arrivo}`, f);
	}
}
for (const [cosa, dove] of [...guai].slice(0, 40)) console.error(`${cosa}: ${dove.length > 1 ? `${dove.length} pagine, per esempio ` : ""}${dove[0]}`);
console.log(`${pagine.length} pagine, ${collegamenti} collegamenti interni, ${guai.size ? `${guai.size} errori` : "tutto a posto"}`);
process.exit(guai.size ? 1 : 0);
