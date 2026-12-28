// Legge il file dei bandi di Next Generation Business (bandi/dati.js) SENZA eseguirlo: il file contiene solo valori
// scritti (testi fra apici, numeri, true/false, elenchi e schede) e qui si leggono quelli, niente altro. Se dentro
// c'è qualcosa di diverso (una variabile, una somma, una funzione) la lettura si ferma con un errore.

/** I valori assegnati con «var NOME = …» nel testo: { TIPOLOGIE, FINALITA, BANDI }. */
export function leggiDati(testo) {
	const esito = {};
	for (const nome of ["TIPOLOGIE", "FINALITA", "BANDI"]) {
		const l = new Lettore(testo, dopoVar(testo, nome));
		esito[nome] = l.valore();
		l.spazi();
		if (testo[l.i] !== ";") throw l.errore("dopo il valore mi aspettavo «;»");
	}
	return esito;
}

/** Dove comincia il valore di «var NOME =», senza farsi ingannare da commenti e testi che contengono le stesse parole. */
function dopoVar(testo, nome) {
	const cerca = new RegExp(`var\\s+${nome}\\s*=`, "y");
	for (let i = 0; i < testo.length; i++) {
		const c = testo[i];
		if (c === "/" && testo[i + 1] === "*") { const f = testo.indexOf("*/", i + 2); if (f < 0) break; i = f + 1; }
		else if (c === "/" && testo[i + 1] === "/") { const f = testo.indexOf("\n", i); if (f < 0) break; i = f; }
		else if (c === "'" || c === '"') { for (i++; i < testo.length && testo[i] !== c && testo[i] !== "\n"; i++) if (testo[i] === "\\") i++; }
		else if (c === "v" && !/[\w$.]/.test(testo[i - 1] ?? "")) { cerca.lastIndex = i; const m = cerca.exec(testo); if (m) return i + m[0].length; }
	}
	throw new Error(`nel file manca «var ${nome} =»`);
}

class Lettore {
	constructor(testo, i) { this.t = testo; this.i = i; }
	errore(che) { const riga = this.t.slice(0, this.i).split("\n").length; return new Error(`riga ${riga}: ${che}`); }
	spazi() {
		for (;;) {
			const c = this.t[this.i];
			if (c === " " || c === "\t" || c === "\n" || c === "\r") this.i++;
			else if (c === "/" && this.t[this.i + 1] === "/") { const f = this.t.indexOf("\n", this.i); this.i = f < 0 ? this.t.length : f; }
			else if (c === "/" && this.t[this.i + 1] === "*") { const f = this.t.indexOf("*/", this.i + 2); if (f < 0) throw this.errore("commento non chiuso"); this.i = f + 2; }
			else return;
		}
	}
	valore() {
		this.spazi();
		const c = this.t[this.i];
		if (c === "{") return this.scheda();
		if (c === "[") return this.elenco();
		if (c === "'" || c === '"') return this.testo();
		const m = /^(true|false|null|-?\d+(?:\.\d+)?)(?![\w$.])/.exec(this.t.slice(this.i, this.i + 40));
		if (m) { this.i += m[0].length; return m[1] === "true" ? true : m[1] === "false" ? false : m[1] === "null" ? null : Number(m[1]); }
		throw this.errore(`qui c'è qualcosa che non è un valore scritto: «${this.t.slice(this.i, this.i + 30).replace(/\s+/g, " ")}»`);
	}
	testo() {
		const apice = this.t[this.i++]; let s = "";
		for (;;) {
			const c = this.t[this.i++];
			if (c === undefined || c === "\n") throw this.errore("testo non chiuso");
			if (c === apice) return s;
			if (c !== "\\") { s += c; continue; }
			const d = this.t[this.i++];
			if (d === "n") s += "\n"; else if (d === "t") s += "\t";
			else if (d === "u") { const h = this.t.slice(this.i, this.i + 4); if (!/^[0-9a-fA-F]{4}$/.test(h)) throw this.errore("\\u non valido"); s += String.fromCharCode(parseInt(h, 16)); this.i += 4; }
			else if (d === "'" || d === '"' || d === "\\" || d === "/") s += d;
			else throw this.errore(`sequenza «\\${d}» non prevista`);
		}
	}
	elenco() {
		this.i++; const a = [];
		for (;;) {
			this.spazi();
			if (this.t[this.i] === "]") { this.i++; return a; }
			a.push(this.valore()); this.spazi();
			if (this.t[this.i] === ",") this.i++; else if (this.t[this.i] !== "]") throw this.errore("in un elenco mi aspettavo «,» o «]»");
		}
	}
	scheda() {
		this.i++; const o = Object.create(null);
		for (;;) {
			this.spazi();
			if (this.t[this.i] === "}") { this.i++; return { ...o }; }
			let chiave;
			if (this.t[this.i] === "'" || this.t[this.i] === '"') chiave = this.testo();
			else { const m = /^[A-Za-z_$][\w$]*/.exec(this.t.slice(this.i, this.i + 60)); if (!m) throw this.errore("mi aspettavo il nome di un campo"); chiave = m[0]; this.i += chiave.length; }
			if (chiave === "__proto__" || chiave === "constructor" || chiave === "prototype") throw this.errore(`campo «${chiave}» non ammesso`);
			this.spazi(); if (this.t[this.i++] !== ":") throw this.errore(`dopo «${chiave}» mi aspettavo «:»`);
			o[chiave] = this.valore(); this.spazi();
			if (this.t[this.i] === ",") this.i++; else if (this.t[this.i] !== "}") throw this.errore("in una scheda mi aspettavo «,» o «}»");
		}
	}
}
