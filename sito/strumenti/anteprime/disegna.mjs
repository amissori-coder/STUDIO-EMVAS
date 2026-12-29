// Le immagini di anteprima: quello che si vede quando si condivide il collegamento di una circolare o delle notizie del giorno.
//   import { anteprima, nomeAnteprima } from "./strumenti/anteprime/disegna.mjs";
//   anteprima({ sopra: "Circolare n. 55/2026", titolo: "Tasso di interesse legale", sotto: "20 dicembre 2026 · www.emvas.tax" }) → PNG
// Usa solo Node: il fondo (blu, logo, la «V») e la forma delle lettere stanno in disegno.bin, preparato una volta con prepara.cjs.
// Qui si sceglie la misura del titolo, si va a capo, si posano le lettere sul fondo e si scrive il PNG.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { createHash } from "node:crypto";

export const LARGA = 1200, ALTA = 630;
// dove sta il testo: a sinistra come il logo; il titolo più stretto, per lasciare aria a destra
const X = 90, LARGO_TITOLO = 960, LARGO_RIGA = 1020, CENTRO = 350, PRIMA_RIGA = 212, PIEDE = 536;
const COLORI = { titolo: [255, 255, 255], sopra: [140, 195, 247], sotto: [197, 221, 245] };
// le misure del titolo, dalla più grande, e quante righe può occupare ognuna; la data delle notizie del giorno è più grande
const TITOLI = [[60, 3], [52, 3], [46, 4], [40, 5], [34, 6]], GRANDE = 84, INTERLINEA = 1.17;
const STRETTO = -0.022, LARGO = 0.14; // spazio tra le lettere, in parti del corpo: titoli più stretti, riga sopra più larga
const ALTEZZA_MAIUSCOLA = { T: 0.7, E: 0.727, P: 0.727 };
const SIMILI = { "\u2010": "-", "\u2011": "-", "\u2212": "-", "\u2032": "’", "\u02bc": "’", "`": "’", "\u2033": "”" };

let M = null;
function materiale() {
	if (M) return M;
	const tutto = zlib.inflateSync(fs.readFileSync(path.join(import.meta.dirname, "disegno.bin"))), lunga = tutto.readUInt32BE(0);
	const indice = JSON.parse(tutto.toString("utf8", 4, 4 + lunga));
	if (indice.larga !== LARGA || indice.alta !== ALTA) throw new Error("disegno.bin non è di questa misura: rifarlo con prepara.cjs");
	M = { ...indice, punti: tutto.subarray(4 + lunga), ha: Object.fromEntries(Object.entries(indice.lettere).map(([s, l]) => [s, new Set(l)])), impronta: createHash("sha256").update(tutto).digest("hex").slice(0, 8) };
	return M;
}

/** Il testo con le sole lettere che la scrittura ha: le altre perdono l'accento, oppure cadono. */
export function pulito(testo, scrittura) {
	const ha = materiale().ha[scrittura];
	let r = "";
	for (const l of String(testo ?? "").normalize("NFC")) {
		if (ha.has(l)) r += l;
		else if (/\s/u.test(l)) r += " ";
		else if (SIMILI[l] && ha.has(SIMILI[l])) r += SIMILI[l];
		else for (const b of l.normalize("NFD").replace(/\p{M}/gu, "")) if (ha.has(b)) r += b;
	}
	return r.replace(/ +/g, " ").trim();
}

/** Quanto è larga una riga. m = una misura di disegno.bin, spazio = punti in più tra le lettere. */
function larga(testo, m, spazio) {
	const accosta = M.accosta[m.scrittura];
	let x = 0, prima = "";
	for (const l of testo) { x += ((accosta[prima + l] ?? 0) * m.corpo) / 1000 + m.forme[l][5] + spazio; prima = l; }
	return testo ? x - spazio : 0;
}

/** Posa una riga sul foglio: x = dove comincia, y = la linea su cui poggiano le lettere. */
function scrivi(foglio, testo, x, y, m, colore, spazio) {
	const accosta = M.accosta[m.scrittura], [r, g, b] = colore;
	let penna = x, prima = "";
	for (const l of testo) {
		penna += ((accosta[prima + l] ?? 0) * m.corpo) / 1000;
		const [da, w, h, dx, dy, avanti] = m.forme[l], x0 = Math.round(penna) + dx, y0 = y + dy;
		for (let j = 0; j < h; j++) {
			const yy = y0 + j;
			if (yy < 0 || yy >= ALTA) continue;
			for (let i = 0; i < w; i++) {
				const a = M.punti[m.da + da + j * w + i], xx = x0 + i;
				if (!a || xx < 0 || xx >= LARGA) continue;
				const q = (yy * LARGA + xx) * 3;
				foglio[q] += Math.round(((r - foglio[q]) * a) / 255); foglio[q + 1] += Math.round(((g - foglio[q + 1]) * a) / 255); foglio[q + 2] += Math.round(((b - foglio[q + 2]) * a) / 255);
			}
		}
		penna += avanti + spazio; prima = l;
	}
}

/** Va a capo tra le parole; una parola più larga della riga si spezza. */
function aCapo(testo, m, spazio, largo) {
	const righe = [];
	let riga = "";
	for (let parola of testo.split(" ")) {
		while (larga(parola, m, spazio) > largo) { // spezzata lettera per lettera: capita solo con parole lunghissime
			if (riga) { righe.push(riga); riga = ""; }
			let n = parola.length; while (n > 1 && larga(parola.slice(0, n), m, spazio) > largo) n--;
			righe.push(parola.slice(0, n)); parola = parola.slice(n);
		}
		const insieme = riga ? `${riga} ${parola}` : parola;
		if (!riga || larga(insieme, m, spazio) <= largo) riga = insieme; else { righe.push(riga); riga = parola; }
	}
	if (riga) righe.push(riga);
	return righe;
}

/** Le righe del titolo: la misura più grande che sta nelle righe concesse, con le righe di lunghezza simile. */
function titolo(testo, grande) {
	const misure = grande ? [[GRANDE, 1], ...TITOLI] : TITOLI;
	let m, spazio, righe, quante;
	for (const [corpo, massimo] of misure) {
		m = M.misure[`T${corpo}`]; spazio = STRETTO * corpo; quante = massimo;
		righe = aCapo(testo, m, spazio, LARGO_TITOLO);
		if (righe.length <= massimo) break;
	}
	if (righe.length > quante) { // troppo lungo anche nella misura più piccola: si tronca con i puntini
		righe.length = quante;
		let ultima = righe[quante - 1];
		while (ultima && larga(`${ultima}…`, m, spazio) > LARGO_TITOLO) ultima = ultima.slice(0, -1).trimEnd();
		righe[quante - 1] = `${ultima.replace(/[\s,;:.–—-]+$/u, "")}…`;
	} else if (righe.length > 1) { // la larghezza più stretta che dà lo stesso numero di righe: niente ultima riga di una parola sola
		let stretto = Math.ceil(Math.max(...testo.split(" ").map((p) => larga(p, m, spazio)))), ampio = LARGO_TITOLO;
		while (stretto < ampio) { const meta = (stretto + ampio) >> 1; if (aCapo(testo, m, spazio, meta).length <= righe.length) ampio = meta; else stretto = meta + 1; }
		righe = aCapo(testo, m, spazio, ampio);
	}
	return { m, spazio, righe };
}

/** Una riga sola: se non ci sta, si tronca con i puntini. */
function unaRiga(testo, m, spazio, largo) {
	if (larga(testo, m, spazio) <= largo) return testo;
	while (testo && larga(`${testo}…`, m, spazio) > largo) testo = testo.slice(0, -1).trimEnd();
	return `${testo}…`;
}

// --- il PNG ---------------------------------------------------------------
const TAVOLA = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
function controllo(b) { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = TAVOLA[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function pezzo(nome, dati) {
	const b = Buffer.alloc(12 + dati.length); b.writeUInt32BE(dati.length, 0); b.write(nome, 4, "latin1"); dati.copy(b, 8);
	b.writeUInt32BE(controllo(b.subarray(4, 8 + dati.length)), 8 + dati.length);
	return b;
}
/** Punti RGB → PNG. Ogni riga è scritta come differenza dalla riga sopra: il fondo sfumato così si comprime quasi a zero. */
export function png(punti, larghezza = LARGA, altezza = ALTA) {
	const riga = larghezza * 3, grezzo = Buffer.alloc((riga + 1) * altezza);
	for (let y = 0; y < altezza; y++) {
		const a = y * (riga + 1), da = y * riga;
		grezzo[a] = y ? 2 : 0;
		if (!y) { punti.copy(grezzo, 1, 0, riga); continue; }
		for (let x = 0; x < riga; x++) grezzo[a + 1 + x] = (punti[da + x] - punti[da + x - riga]) & 255;
	}
	const testa = Buffer.alloc(13); testa.writeUInt32BE(larghezza, 0); testa.writeUInt32BE(altezza, 4); testa[8] = 8; testa[9] = 2;
	return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), pezzo("IHDR", testa), pezzo("IDAT", zlib.deflateSync(grezzo, { level: 7 })), pezzo("IEND", Buffer.alloc(0))]);
}

/** I punti dell'immagine (RGB) e il riquadro occupato dal testo, per le prove. v: { sopra, titolo, sotto, grande } */
export function disegno(v) {
	materiale();
	const foglio = Buffer.from(M.punti.subarray(0, LARGA * ALTA * 3));
	const E = M.misure.E23, P = M.misure.P25;
	const sopra = unaRiga(pulito(v.sopra, "E").toLocaleUpperCase("it"), E, LARGO * E.corpo, LARGO_RIGA);
	const t = titolo(pulito(v.titolo, "T"), v.grande === true), sotto = unaRiga(pulito(v.sotto, "P"), P, 0, LARGO_RIGA);
	// il blocco «riga sopra + titolo» sta a metà tra il logo e il piede; se è alto parte subito sotto il logo
	const maiuscolaSopra = sopra ? Math.round(ALTEZZA_MAIUSCOLA.E * E.corpo) : 0, stacco = sopra ? 26 : 0;
	const maiuscola = Math.round(ALTEZZA_MAIUSCOLA.T * t.m.corpo), passo = Math.round(t.m.corpo * INTERLINEA);
	const alto = maiuscolaSopra + stacco + maiuscola + (t.righe.length - 1) * passo, inizio = Math.max(PRIMA_RIGA, Math.round(CENTRO - alto / 2));
	if (sopra) scrivi(foglio, sopra, X, inizio + maiuscolaSopra, E, COLORI.sopra, LARGO * E.corpo);
	t.righe.forEach((r, i) => scrivi(foglio, r, X, inizio + maiuscolaSopra + stacco + maiuscola + i * passo, t.m, COLORI.titolo, t.spazio));
	if (sotto) scrivi(foglio, sotto, X, PIEDE, P, COLORI.sotto, 0);
	return { punti: foglio, corpo: t.m.corpo, righe: t.righe, sopra, sotto, inizio, fine: inizio + alto };
}

/** L'immagine di anteprima, in PNG. */
export function anteprima(v) { return png(disegno(v).punti); }

/** Poche lettere che cambiano quando cambia il testo o il disegno: nel nome del file, così chi tiene in memoria le immagini prende quella nuova. */
export function impronta(v) {
	return createHash("sha256").update(JSON.stringify([materiale().impronta, v.sopra ?? "", v.titolo ?? "", v.sotto ?? "", v.grande === true])).digest("hex").slice(0, 10);
}
