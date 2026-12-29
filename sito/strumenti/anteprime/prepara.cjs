#!/usr/bin/env node
// Prepara il materiale delle immagini di anteprima: node strumenti/anteprime/prepara.cjs
// Serve solo quando cambiano il fondo, il logo, i caratteri o le loro misure: apre prepara.html in Chromium (Playwright), ne
// ricava il fondo punto per punto e la forma di ogni lettera nelle misure elencate qui sotto, e riscrive disegno.bin.
// Le pubblicazioni non lo eseguono: disegna.mjs legge disegno.bin e non ha bisogno di nient'altro che Node.
const { chromium } = require("playwright");
const fs = require("node:fs"), path = require("node:path"), zlib = require("node:zlib");

const QUI = __dirname, LARGA = 1200, ALTA = 630;
// il fondo: la sfumatura del sito (linear-gradient(115deg,#04182f,#063058)), la «V» in #2f7fd0 al 16% e il logo in alto a sinistra
const SFUMATURA = { gradi: 90, da: [0x04, 0x18, 0x2f], a: [0x06, 0x30, 0x58] }, V = { colore: [0x2f, 0x7f, 0xd0], forza: 0.16 }, LOGO = { x: 90, y: 90 };
// famiglia e peso di ogni scrittura; le misure (in punti dell'immagine) in cui serve
const SCRITTURE = { T: ["Titoli", 600], E: ["Corpo", 600], P: ["Corpo", 400] };
const MISURE = [["T", 84], ["T", 60], ["T", 52], ["T", 46], ["T", 40], ["T", 34], ["E", 23], ["P", 25]];
const LETTERE = [...Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)), ...Array.from({ length: 95 }, (_, i) => String.fromCharCode(161 + i)), ..."ŒœŠšŽžŸ‘’‚“”„•…‹›€™–—"].join("");

// un PNG a 8 bit senza interlacciamento (quello delle schermate) → punti RGB
function daPng(png) {
	let p = 8, larga = 0, alta = 0, tipo = 0; const pezzi = [];
	while (p < png.length) {
		const lunga = png.readUInt32BE(p), nome = png.toString("latin1", p + 4, p + 8), dati = png.subarray(p + 8, p + 8 + lunga);
		if (nome === "IHDR") { larga = dati.readUInt32BE(0); alta = dati.readUInt32BE(4); tipo = dati[9]; if (dati[8] !== 8 || dati[12] !== 0 || (tipo !== 2 && tipo !== 6)) throw new Error("PNG di un tipo non previsto"); }
		if (nome === "IDAT") pezzi.push(dati);
		p += 12 + lunga;
	}
	const n = tipo === 6 ? 4 : 3, riga = larga * n, grezzo = zlib.inflateSync(Buffer.concat(pezzi)), punti = Buffer.alloc(larga * alta * n);
	for (let y = 0; y < alta; y++) {
		const f = grezzo[y * (riga + 1)], da = y * (riga + 1) + 1, a = y * riga;
		for (let x = 0; x < riga; x++) {
			const sx = x >= n ? punti[a + x - n] : 0, su = y ? punti[a + x - riga] : 0, susx = y && x >= n ? punti[a + x - riga - n] : 0;
			let v = grezzo[da + x];
			if (f === 1) v += sx; else if (f === 2) v += su; else if (f === 3) v += (sx + su) >> 1;
			else if (f === 4) { const q = sx + su - susx, pa = Math.abs(q - sx), pb = Math.abs(q - su), pc = Math.abs(q - susx); v += pa <= pb && pa <= pc ? sx : pb <= pc ? su : susx; }
			punti[a + x] = v & 255;
		}
	}
	if (n === 3) return { larga, alta, punti, pieno: null };
	const rgb = Buffer.alloc(larga * alta * 3), pieno = Buffer.alloc(larga * alta); // pieno = quanto è opaco ogni punto
	for (let i = 0, j = 0, k = 0; i < punti.length; i += 4, j += 3, k++) { rgb[j] = punti[i]; rgb[j + 1] = punti[i + 1]; rgb[j + 2] = punti[i + 2]; pieno[k] = punti[i + 3]; }
	return { larga, alta, punti: rgb, pieno };
}

(async () => {
	const b = await chromium.launch(), p = await b.newPage({ viewport: { width: LARGA, height: ALTA }, deviceScaleFactor: 1 });
	await p.goto("file://" + path.join(QUI, "prepara.html"));
	await p.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode())]));
	if (!(await p.evaluate(() => document.fonts.check("600 20px Titoli") && document.fonts.check("400 20px Corpo")))) throw new Error("i caratteri del sito non si sono caricati");
	const v = daPng(await p.locator("#fondo").screenshot({ type: "png" })), logo = daPng(await p.locator("#logo").screenshot({ type: "png", omitBackground: true }));
	if (v.larga !== LARGA || v.alta !== ALTA) throw new Error(`fondo di ${v.larga}×${v.alta}`);
	// La sfumatura si calcola qui, punto per punto, e non si prende dalla schermata: il browser ci aggiunge una grana fine che
	// non si vede ma rende ogni immagine dieci volte più pesante. Stessa geometria di linear-gradient nei fogli di stile.
	const fondo = { punti: Buffer.alloc(LARGA * ALTA * 3) }, rad = (SFUMATURA.gradi * Math.PI) / 180, dx = Math.sin(rad), dy = -Math.cos(rad), tratto = LARGA * Math.abs(dx) + ALTA * Math.abs(dy);
	for (let y = 0; y < ALTA; y++) for (let x = 0; x < LARGA; x++) {
		const t = Math.min(1, Math.max(0, ((x + 0.5 - LARGA / 2) * dx + (y + 0.5 - ALTA / 2) * dy) / tratto + 0.5)), q = (y * LARGA + x) * 3, coperto = (v.punti[q] / 255) * V.forza;
		for (let k = 0; k < 3; k++) { const c = SFUMATURA.da[k] + (SFUMATURA.a[k] - SFUMATURA.da[k]) * t; fondo.punti[q + k] = Math.round(c + (V.colore[k] - c) * coperto); }
	}
	for (let y = 0; y < logo.alta; y++) for (let x = 0; x < logo.larga; x++) { // il logo ha parti trasparenti: si posa sopra la sfumatura
		const a = (logo.pieno ? logo.pieno[y * logo.larga + x] : 255) / 255, q = ((LOGO.y + y) * LARGA + LOGO.x + x) * 3, l = (y * logo.larga + x) * 3;
		for (let k = 0; k < 3; k++) fondo.punti[q + k] = Math.round(fondo.punti[q + k] + (logo.punti[l + k] - fondo.punti[q + k]) * a);
	}

	const fatto = await p.evaluate(({ SCRITTURE, MISURE, LETTERE }) => {
		const tela = document.createElement("canvas"), c = tela.getContext("2d", { willReadFrequently: true });
		const esito = { lettere: {}, misure: [], accosta: {} };
		// le lettere che il carattere ha davvero: se cambiano al cambiare del carattere di riserva, non sono sue
		const larga = (f, t) => { c.font = f; return c.measureText(t).width; };
		for (const [s, [famiglia, peso]] of Object.entries(SCRITTURE)) esito.lettere[s] = [...LETTERE].filter((l) => l === " " || (larga(`${peso} 200px ${famiglia}, monospace`, l) === larga(`${peso} 200px ${famiglia}, serif`, l) && larga(`${peso} 200px ${famiglia}, monospace`, l + l) === larga(`${peso} 200px ${famiglia}, cursive`, l + l))).join("");
		// quanto si avvicinano o si allontanano due lettere vicine, in millesimi del corpo
		for (const [s, [famiglia, peso]] of Object.entries(SCRITTURE)) {
			c.font = `${peso} 1000px ${famiglia}`; c.fontKerning = "normal";
			const sole = Object.fromEntries([...esito.lettere[s]].map((l) => [l, c.measureText(l).width])), coppie = {};
			for (const a of esito.lettere[s]) for (const z of esito.lettere[s]) { const k = Math.round(c.measureText(a + z).width - sole[a] - sole[z]); if (Math.abs(k) >= 4) coppie[a + z] = k; }
			esito.accosta[s] = coppie;
		}
		for (const [s, corpo] of MISURE) {
			const [famiglia, peso] = SCRITTURE[s], font = `${peso} ${corpo}px ${famiglia}`, forme = {}, pezzi = [];
			let lunga = 0;
			for (const l of esito.lettere[s]) {
				c.font = font; const m = c.measureText(l);
				const sx = Math.ceil(m.actualBoundingBoxLeft) + 2, dx = Math.ceil(m.actualBoundingBoxRight) + 2, su = Math.ceil(m.actualBoundingBoxAscent) + 2, giu = Math.ceil(m.actualBoundingBoxDescent) + 2;
				if (l === " " || sx + dx <= 4) { forme[l] = [0, 0, 0, 0, 0, +m.width.toFixed(3)]; continue; }
				tela.width = sx + dx; tela.height = su + giu; c.font = font; c.textBaseline = "alphabetic"; c.fillStyle = "#000"; c.fillText(l, sx, su);
				const d = c.getImageData(0, 0, tela.width, tela.height).data;
				let x0 = tela.width, x1 = -1, y0 = tela.height, y1 = -1;
				for (let y = 0; y < tela.height; y++) for (let x = 0; x < tela.width; x++) if (d[(y * tela.width + x) * 4 + 3]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
				if (x1 < 0) { forme[l] = [0, 0, 0, 0, 0, +m.width.toFixed(3)]; continue; }
				const w = x1 - x0 + 1, h = y1 - y0 + 1, forma = new Uint8Array(w * h);
				for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) forma[y * w + x] = d[((y + y0) * tela.width + x + x0) * 4 + 3];
				forme[l] = [lunga, w, h, x0 - sx, y0 - su, +m.width.toFixed(3)]; pezzi.push(forma); lunga += w * h;
			}
			const tutto = new Uint8Array(lunga); let q = 0; for (const f of pezzi) { tutto.set(f, q); q += f.length; }
			let testo = ""; for (let i = 0; i < tutto.length; i += 32768) testo += String.fromCharCode(...tutto.subarray(i, i + 32768));
			esito.misure.push({ scrittura: s, corpo, forme, dati: btoa(testo) });
		}
		return esito;
	}, { SCRITTURE, MISURE, LETTERE });
	await b.close();

	// un solo file compresso: lunghezza dell'indice, indice (JSON), poi i punti (il fondo e, di seguito, le forme delle lettere)
	const pezzi = [fondo.punti], indice = { larga: LARGA, alta: ALTA, lettere: fatto.lettere, accosta: fatto.accosta, misure: {} };
	let da = fondo.punti.length;
	for (const m of fatto.misure) { const dati = Buffer.from(m.dati, "base64"); indice.misure[`${m.scrittura}${m.corpo}`] = { corpo: m.corpo, scrittura: m.scrittura, da, forme: m.forme }; pezzi.push(dati); da += dati.length; }
	const testa = Buffer.from(JSON.stringify(indice)), lunga = Buffer.alloc(4); lunga.writeUInt32BE(testa.length);
	const file = zlib.deflateSync(Buffer.concat([lunga, testa, ...pezzi]), { level: 9 });
	fs.writeFileSync(path.join(QUI, "disegno.bin"), file);
	console.log(`disegno.bin: ${Math.round(file.length / 1024)} KB · lettere: ${Object.entries(fatto.lettere).map(([s, l]) => `${s} ${[...l].length}`).join(", ")} · accostamenti: ${Object.entries(fatto.accosta).map(([s, a]) => `${s} ${Object.keys(a).length}`).join(", ")} · misure: ${Object.keys(indice.misure).join(" ")}`);
})().catch((e) => { console.error(e.message); process.exit(1); });
