#!/usr/bin/env node
// Le immagini di anteprima sono fatte bene e ci sono tutte? node strumenti/anteprime/prova.mjs [radice dell'archivio]
// Prima parte: il disegno (il testo sta nel suo spazio, il PNG si rilegge uguale, i titoli lunghissimi e le lettere strane non
// lo rompono). Seconda parte, dopo genera.mjs: ogni circolare, pubblicazione e notizia ha la sua immagine, quella delle notizie
// del giorno e quella di ogni giorno passato portano la loro data, e non ne avanza nessuna. Con --solo-disegno si ferma alla prima parte.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { anteprima, disegno, impronta, pulito, LARGA, ALTA } from "./disegna.mjs";

const argomenti = process.argv.slice(2), radice = path.resolve(argomenti.find((a) => !a.startsWith("--")) ?? path.join(import.meta.dirname, "../..")), sito = path.join(radice, "pubblico");
const errori = [];
let prove = 0;
const v = (nome, bene, nota = "") => { prove++; if (!bene) errori.push(`${nome}${nota ? `: ${nota}` : ""}`); };

/** Un PNG a colori pieni, 8 bit, senza interlacciamento → { larga, alta, punti RGB }. */
function daPng(png) {
	if (png.subarray(0, 8).toString("latin1") !== "\x89PNG\r\n\x1a\n") throw new Error("non è un PNG");
	let p = 8, larga = 0, alta = 0; const pezzi = [];
	while (p < png.length) {
		const lunga = png.readUInt32BE(p), nome = png.toString("latin1", p + 4, p + 8), dati = png.subarray(p + 8, p + 8 + lunga);
		if (zlib.crc32(png.subarray(p + 4, p + 8 + lunga)) !== png.readUInt32BE(p + 8 + lunga)) throw new Error(`controllo sbagliato nel pezzo ${nome}`);
		if (nome === "IHDR") { larga = dati.readUInt32BE(0); alta = dati.readUInt32BE(4); if (dati[8] !== 8 || dati[9] !== 2 || dati[12] !== 0) throw new Error("PNG di un tipo non previsto"); }
		if (nome === "IDAT") pezzi.push(dati);
		p += 12 + lunga;
	}
	const riga = larga * 3, grezzo = zlib.inflateSync(Buffer.concat(pezzi)), punti = Buffer.alloc(riga * alta);
	if (grezzo.length !== (riga + 1) * alta) throw new Error("PNG di lunghezza sbagliata");
	for (let y = 0; y < alta; y++) {
		const f = grezzo[y * (riga + 1)], da = y * (riga + 1) + 1, a = y * riga;
		for (let x = 0; x < riga; x++) {
			const sx = x >= 3 ? punti[a + x - 3] : 0, su = y ? punti[a + x - riga] : 0, susx = y && x >= 3 ? punti[a + x - riga - 3] : 0;
			let q = grezzo[da + x];
			if (f === 1) q += sx; else if (f === 2) q += su; else if (f === 3) q += (sx + su) >> 1;
			else if (f === 4) { const t = sx + su - susx, pa = Math.abs(t - sx), pb = Math.abs(t - su), pc = Math.abs(t - susx); q += pa <= pb && pa <= pc ? sx : pb <= pc ? su : susx; }
			punti[a + x] = q & 255;
		}
	}
	return { larga, alta, punti };
}

// ---------------------------------------------------------------------------
// 1. Il disegno
// ---------------------------------------------------------------------------
const fondo = disegno({ titolo: "" }).punti;
/** Il riquadro dei punti cambiati rispetto al fondo: lì c'è il testo. */
function riquadro(punti) {
	let x0 = LARGA, x1 = -1, y0 = ALTA, y1 = -1, quanti = 0;
	for (let y = 0; y < ALTA; y++) for (let x = 0; x < LARGA; x++) {
		const q = (y * LARGA + x) * 3;
		if (punti[q] !== fondo[q] || punti[q + 1] !== fondo[q + 1] || punti[q + 2] !== fondo[q + 2]) { quanti++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
	}
	return { x0, x1, y0, y1, quanti };
}
const LUNGO = "Invio all’Agenzia delle Entrate dei dati relativi alle fatture, alle liquidazioni IVA, alle operazioni con l’estero e agli interventi condominiali – Proroga dei termini e chiarimenti dell’Amministrazione";
const casi = {
	"una circolare": { sopra: "Circolare n. 55/2026", titolo: "Tasso di interesse legale", sotto: "20 dicembre 2026 · www.emvas.tax" },
	"un titolo di tre righe": { sopra: "Circolare n. 51/2026", titolo: "Applicazione in misura ridotta della ritenuta d’acconto sulle provvigioni", sotto: "4 dicembre 2026 · www.emvas.tax" },
	"il titolo più lungo dell'archivio": { sopra: "Circolare n. 12/2019", titolo: LUNGO, sotto: "28 febbraio 2019 · www.emvas.tax" },
	"un titolo che non finisce più": { sopra: "Circolare n. 1/2030", titolo: `${LUNGO} ${LUNGO} ${LUNGO}`, sotto: "1° gennaio 2030 · www.emvas.tax" },
	"una parola sola lunghissima": { sopra: "8 marzo 2027", titolo: "Precipitevolissimevolmente".repeat(6), sotto: "www.emvas.tax" },
	"le notizie del giorno": { sopra: "Notizie del giorno", titolo: "29 dicembre 2026", sotto: "12 notizie su fisco, lavoro e impresa · www.emvas.tax", grande: true },
	"una data che in grande non ci sta": { sopra: "Notizie del giorno", titolo: "Mercoledì 30 settembre 2027, edizione straordinaria", sotto: "www.emvas.tax", grande: true },
	"una notizia": { sopra: "Notizie del 29 dicembre 2026 · Fisco", titolo: "Usufrutto e rendite: i nuovi coefficienti dal 1° gennaio 2027", sotto: "www.emvas.tax" },
	"lettere che il carattere non ha": { sopra: "Čapek · 東京 · 😀", titolo: "Łódź, Škoda e l’€ al 3,4% «tra virgolette» ‑ con ő, ž e 😀", sotto: "ελληνικά · www.emvas.tax" },
	"righe sopra e sotto troppo lunghe": { sopra: `Notizie ${"del giorno ".repeat(12)}`, titolo: "Titolo", sotto: "www.emvas.tax · ".repeat(12) },
	"senza righe sopra e sotto": { titolo: "Solo il titolo" },
};
for (const [nome, caso] of Object.entries(casi)) {
	let d, file, letto;
	try { d = disegno(caso); file = anteprima(caso); letto = daPng(file); } catch (e) { v(nome, false, e.message); continue; }
	v(`${nome}: il PNG si rilegge ed è di ${LARGA}×${ALTA}`, letto.larga === LARGA && letto.alta === ALTA && letto.punti.equals(d.punti));
	const r = riquadro(d.punti);
	v(`${nome}: il testo c'è`, r.quanti > 300, `${r.quanti} punti`);
	v(`${nome}: il testo sta nel suo spazio`, r.x0 >= 84 && r.x1 <= 1116 && r.y0 >= 196 && r.y1 <= 548, `da ${r.x0},${r.y0} a ${r.x1},${r.y1}`);
	v(`${nome}: il titolo sta tra il logo e il piede`, d.inizio >= 205 && d.fine <= 500 && d.righe.length <= 6, `da ${d.inizio} a ${d.fine}, ${d.righe.length} righe`);
	v(`${nome}: pesa il giusto`, file.length > 20_000 && file.length < 200_000, `${Math.round(file.length / 1024)} KB`);
}
const corpo = (n) => disegno(casi[n]).corpo, righe = (n) => disegno(casi[n]).righe;
v("un titolo corto è scritto in grande, su una riga", corpo("una circolare") === 60 && righe("una circolare").length === 1);
v("la data delle notizie del giorno è più grande di un titolo", corpo("le notizie del giorno") === 84 && righe("le notizie del giorno").length === 1);
v("una data che in grande non ci sta scende alla misura dei titoli", corpo("una data che in grande non ci sta") <= 60);
v("il titolo più lungo dell'archivio ci sta tutto, più piccolo", corpo("il titolo più lungo dell'archivio") < 60 && righe("il titolo più lungo dell'archivio").join(" ") === LUNGO);
v("un titolo che non finisce più si tronca con i puntini", righe("un titolo che non finisce più").at(-1).endsWith("…") && !righe("un titolo che non finisce più").at(-1).endsWith(" …"));
v("le righe di un titolo hanno lunghezza simile", (() => { const r = righe("un titolo di tre righe").map((x) => x.length); return Math.min(...r) / Math.max(...r) > 0.6; })(), righe("un titolo di tre righe").join(" | "));
v("la riga sopra è in maiuscolo", disegno(casi["una circolare"]).sopra === "CIRCOLARE N. 55/2026");
v("le righe troppo lunghe finiscono con i puntini", disegno(casi["righe sopra e sotto troppo lunghe"]).sopra.endsWith("…") && disegno(casi["righe sopra e sotto troppo lunghe"]).sotto.endsWith("…"));
v("le lettere che mancano perdono l'accento o cadono", pulito("Łódź, Škoda ‑ ő ž 😀 東京", "T") === "Lodz, Skoda - o z" || pulito("Łódź, Škoda ‑ ő ž 😀 東京", "T") === "ódz, Skoda - o z", pulito("Łódź, Škoda ‑ ő ž 😀 東京", "T"));
v("lo stesso testo dà la stessa immagine e lo stesso nome", anteprima(casi["una notizia"]).equals(anteprima(casi["una notizia"])) && impronta(casi["una notizia"]) === impronta({ ...casi["una notizia"] }));
v("un testo diverso dà un nome diverso", new Set(Object.values(casi).map(impronta)).size === Object.keys(casi).length && /^[0-9a-f]{10}$/.test(impronta(casi["una notizia"])));

// ---------------------------------------------------------------------------
// 2. Le immagini del sito
// ---------------------------------------------------------------------------
const note = [];
if (!argomenti.includes("--solo-disegno")) {
	const leggi = (...f) => { try { return fs.readFileSync(path.join(...f), "utf8"); } catch { return ""; } };
	const htmlIn = (d) => (fs.existsSync(d) ? fs.readdirSync(d, { recursive: true }).map(String).filter((f) => f.endsWith(".html")) : []);
	const titoloDi = (testo) => testo.match(/^titolo:\s*(.*)$/m)?.[1].trim() ?? "";
	const deiSocial = (pagina, voce) => pagina.match(new RegExp(`<meta property="og:${voce}" content="([^"]*)"`))?.[1] ?? "";
	const oggi = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
	const articoli = htmlIn(path.join(radice, "contenuti/articoli")).map((f) => ({ file: path.join(radice, "contenuti/articoli", f), pagina: path.basename(f, ".html").replace(/^\d{4}-\d{2}-\d{2}-/, "") }));
	const notizie = htmlIn(path.join(radice, "contenuti/notizie")).map((f) => ({ file: path.join(radice, "contenuti/notizie", f), pagina: `notizie/${path.basename(f, ".html")}`, giorno: path.basename(f).slice(0, 10) })).filter((n) => n.giorno <= oggi);
	if (!fs.existsSync(path.join(sito, "index.html"))) errori.push("manca la cartella pubblico: prima va eseguito genera.mjs");
	else {
		const usate = new Set(), senza = [], rotte = [], lettere = new Set(pulito(Array.from({ length: 0x250 }, (_, i) => String.fromCodePoint(i + 32)).join("") + "‘’“”–—…•€™", "T"));
		const strane = new Set();
		const controlla = (pagina, atteso) => {
			const html = leggi(sito, pagina, "index.html"), indirizzo = deiSocial(html, "image"), rel = indirizzo.replace(/^https?:\/\/[^/]+\//, "");
			if (!html) return; // che la pagina ci sia lo guardano le altre prove
			if (!atteso.test(rel)) { senza.push(pagina); return; }
			usate.add(path.basename(rel));
			const f = path.join(sito, rel);
			if (!fs.existsSync(f)) { rotte.push(`${pagina} (manca ${rel})`); return; }
			const testa = fs.readFileSync(f).subarray(0, 24);
			if (testa.toString("latin1", 1, 4) !== "PNG" || testa.readUInt32BE(16) !== LARGA || testa.readUInt32BE(20) !== ALTA) rotte.push(`${pagina} (${rel} non è un PNG di ${LARGA}×${ALTA})`);
			if (deiSocial(html, "image:width") !== String(LARGA) || deiSocial(html, "image:height") !== String(ALTA) || !deiSocial(html, "image:alt")) rotte.push(`${pagina} (mancano le misure o il testo dell'immagine)`);
		};
		for (const a of articoli) { controlla(a.pagina, /^anteprime\/[a-z0-9-]+-[0-9a-f]{10}\.png$/); for (const l of titoloDi(leggi(a.file))) if (!lettere.has(l) && l !== " ") strane.add(l); }
		for (const n of notizie) { controlla(n.pagina, /^anteprime\/\d{4}-\d{2}-\d{2}-[a-z0-9-]+-[0-9a-f]{10}\.png$/); for (const l of titoloDi(leggi(n.file))) if (!lettere.has(l) && l !== " ") strane.add(l); }
		v("ogni circolare, pubblicazione e notizia ha la sua immagine di anteprima", !senza.length, `${senza.length} senza, per esempio ${senza.at(-1)}`);
		v("le immagini di anteprima indicate ci sono e sono PNG della misura giusta", !rotte.length, `${rotte.length}, per esempio ${rotte.at(-1)}`);
		if (notizie.length) {
			const ultimo = notizie.map((n) => n.giorno).sort().at(-1), html = leggi(sito, "notizie", "index.html"), [a, m, g] = ultimo.split("-").map(Number);
			controlla("notizie", new RegExp(`^anteprime/notizie-${ultimo}-[0-9a-f]{10}\\.png$`));
			// ogni giorno ha la sua pagina, con la sua data nell'immagine: le notizie di ieri si condividono con la data di ieri
			const giorni = [...new Set(notizie.map((n) => n.giorno))], senzaGiorno = giorni.filter((g) => { controlla(`notizie/${g}`, new RegExp(`^anteprime/notizie-${g}-[0-9a-f]{10}\\.png$`)); return !new RegExp(`/anteprime/notizie-${g}-`).test(deiSocial(leggi(sito, "notizie", g, "index.html"), "image")); });
			v("la pagina di ogni giorno ha l'immagine con la sua data", !senzaGiorno.length, `${senzaGiorno.length} senza, per esempio ${senzaGiorno.at(-1)}`);
			v("l'immagine delle notizie del giorno porta la data dell'ultimo giorno", new RegExp(`/anteprime/notizie-${ultimo}-`).test(deiSocial(html, "image")), deiSocial(html, "image"));
			v("anche il titolo dell'anteprima delle notizie porta quella data", new RegExp(`^Notizie del ${g === 1 ? "1°" : g} \\S+ ${a}$`).test(deiSocial(html, "title")) && m >= 1, deiSocial(html, "title"));
		}
		// la pagina del podcast, se c'è, ha la sua immagine con il titolo dell'ultima puntata
		if (leggi(sito, "podcast", "index.html")) { const prima = senza.length; controlla("podcast", /^anteprime\/podcast-[0-9a-f]{10}\.png$/); v("la pagina del podcast ha la sua immagine di anteprima", senza.length === prima); }
		const cartella = path.join(sito, "anteprime"), presenti = fs.existsSync(cartella) ? fs.readdirSync(cartella) : [];
		v("non avanzano immagini che nessuna pagina usa", presenti.every((f) => usate.has(f)), `${presenti.filter((f) => !usate.has(f)).length} in più`);
		// tutte le altre pagine indicano un'immagine che esiste (quella dello studio); le pagine di solo rimando non hanno anteprima
		const perse = htmlIn(sito).filter((f) => f.endsWith("index.html")).filter((f) => { const html = leggi(sito, f), u = deiSocial(html, "image"); return deiSocial(html, "title") && (!u || !fs.existsSync(path.join(sito, u.replace(/^https?:\/\/[^/]+\//, "")))); });
		v("ogni pagina del sito indica un'immagine di anteprima che esiste", !perse.length, `${perse.length}, per esempio ${perse.at(-1)}`);
		if (strane.size) note.push(`lettere dei titoli che il carattere non ha (nell'immagine perdono l'accento o cadono): ${[...strane].join(" ")}`);
		note.push(`${presenti.length} immagini, ${Math.round(presenti.reduce((s, f) => s + fs.statSync(path.join(cartella, f)).size, 0) / 1048576)} MB`);
	}
}

if (errori.length) { console.error(`Anteprime: ${errori.length} cose da correggere su ${prove} prove\n  ${errori.join("\n  ")}`); process.exit(1); }
console.log(`Anteprime: ${prove} prove${note.length ? `, ${note.join("; ")}` : ""}, tutto a posto`);
