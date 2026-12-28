#!/usr/bin/env node
// Prende i bandi da Next Generation Business e li scrive in contenuti/bandi.json, da cui genera.mjs fa le pagine /bandi/.
//   node strumenti/bandi/importa.mjs                 legge dal sito (l'indirizzo è in contenuti/studio.json, «bandi.dati»)
//   node strumenti/bandi/importa.mjs --da=dati.js    legge da un file già scaricato (o da un altro indirizzo)
//   --comunque                                       accetta anche un elenco molto più corto di quello di prima
// Lo esegue da solo, ogni martedì mattina, .github/workflows/pubblica.yml.
// Il file letto non viene MAI eseguito (vedi leggi-dati.mjs) e ogni scheda viene controllata campo per campo: se qualcosa
// non torna il programma esce con 1 e bandi.json resta com'era, così sul sito restano i bandi dell'ultima lettura buona.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { leggiDati } from "./leggi-dati.mjs";

const QUI = path.dirname(fileURLToPath(import.meta.url));
const CONTENUTI = path.join(QUI, "../../contenuti");
const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

class NonValido extends Error {}

const giorno = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;

/** Dai valori letti a quello che finisce in bandi.json: solo i campi previsti, del tipo previsto. Lancia NonValido con il perché. */
export function controlla({ TIPOLOGIE, FINALITA, BANDI }) {
	const voci = (o, nome) => {
		if (!o || typeof o !== "object" || Array.isArray(o) || !Object.keys(o).length) throw new NonValido(`${nome} non è un elenco di voci`);
		for (const [k, v] of Object.entries(o)) if (!ID.test(k) || typeof v !== "string" || !v.trim() || v.length > 80) throw new NonValido(`${nome}: voce «${k}» non valida`);
		return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.trim()]));
	};
	const tipologie = voci(TIPOLOGIE, "TIPOLOGIE"), finalita = voci(FINALITA, "FINALITA");
	if (!Array.isArray(BANDI)) throw new NonValido("BANDI non è un elenco");
	if (BANDI.length < 5) throw new NonValido(`i bandi sono solo ${BANDI.length}: sembra un file incompleto`);
	if (BANDI.length > 1000) throw new NonValido(`i bandi sono ${BANDI.length}: troppi`);
	const visti = new Set(), note = [];
	const bandi = BANDI.map((b, n) => {
		const chi = `bando n. ${n + 1}${b && typeof b.id === "string" ? ` («${b.id.slice(0, 60)}»)` : ""}`;
		const male = (che) => { throw new NonValido(`${chi}: ${che}`); };
		if (!b || typeof b !== "object" || Array.isArray(b)) male("non è una scheda");
		const testo = (k, max, obbligatorio = true) => {
			const v = b[k];
			if (v === undefined && !obbligatorio) return undefined;
			if (typeof v !== "string" || !v.trim()) male(`manca «${k}»`);
			if (v.length > max) male(`«${k}» è più lungo di ${max} caratteri`);
			return v.replace(/[\u0000-\u0008\u000b-\u001f]/g, "").replace(/[ \t]+/g, " ").trim();
		};
		const data = (k) => { if (b[k] === undefined) return undefined; if (!giorno(b[k])) male(`«${k}» non è una data AAAA-MM-GG`); return b[k]; };
		const chiavi = (k, ammesse) => {
			const v = b[k];
			if (!Array.isArray(v) || !v.length) male(`«${k}» deve avere almeno una voce`);
			for (const x of v) if (typeof x !== "string" || !Object.hasOwn(ammesse, x)) male(`«${k}»: voce sconosciuta «${String(x).slice(0, 40)}»`);
			return [...new Set(v)];
		};
		const righe = (v, dove) => {
			if (v === undefined) return undefined;
			if (!Array.isArray(v) || v.some((x) => typeof x !== "string" || !x.trim() || x.length > 4000)) male(`${dove}: i paragrafi devono essere testi`);
			return v.map((x) => x.replace(/[\u0000-\u0008\u000b-\u001f]/g, "").replace(/[ \t]+/g, " ").trim());
		};
		const id = testo("id", 80);
		if (!ID.test(id)) male("l'identificativo ammette solo minuscole, cifre e trattini");
		if (visti.has(id)) male("identificativo ripetuto");
		visti.add(id);
		if (!Array.isArray(b.sezioni) || !b.sezioni.length || b.sezioni.length > 30) male("«sezioni» deve avere da 1 a 30 parti");
		const sezioni = b.sezioni.map((s, i) => {
			if (!s || typeof s !== "object" || typeof s.t !== "string" || !s.t.trim() || s.t.length > 200) male(`sezione ${i + 1}: manca il titolo`);
			const p = righe(s.p, `sezione ${i + 1}`), l = righe(s.l, `sezione ${i + 1}`);
			if (!p?.length && !l?.length) male(`sezione ${i + 1}: è vuota`);
			return { t: s.t.trim(), ...(p?.length && { p }), ...(l?.length && { l }) };
		});
		if (b.soloIn !== undefined && (!Array.isArray(b.soloIn) || !b.soloIn.length || b.soloIn.some((x) => typeof x !== "string" || !x.trim() || x.length > 40))) male("«soloIn» deve essere un elenco di regioni");
		if (b.procedura !== undefined && b.procedura !== "sportello" && b.procedura !== "graduatoria") male("«procedura» può essere solo sportello o graduatoria");
		if (b.revisore !== undefined && b.revisore !== true && b.revisore !== false && (typeof b.revisore !== "string" || !b.revisore.trim() || b.revisore.length > 600)) male("«revisore» può essere true oppure una frase");
		if (b.atteso !== undefined && typeof b.atteso !== "boolean") male("«atteso» può essere solo true o false");
		const apertura = data("apertura"), chiusura = data("chiusura"), aggiornata = data("aggiornata");
		if (!aggiornata) male("manca «aggiornata»");
		if (apertura && chiusura && chiusura < apertura) male("la chiusura viene prima dell'apertura");
		for (const k of Object.keys(b)) if (!CAMPI.has(k)) note.push(`${id}: campo «${k}» non previsto, lasciato da parte`);
		return {
			id, titolo: testo("titolo", 200), ente: testo("ente", 300), regione: testo("regione", 40), ...(b.soloIn && { soloIn: b.soloIn.map((x) => x.trim()) }),
			tipologie: chiavi("tipologie", tipologie), finalita: chiavi("finalita", finalita), beneficiari: testo("beneficiari", 400), importo: testo("importo", 400), sintesi: testo("sintesi", 1200),
			...(apertura && { apertura }), ...(chiusura && { chiusura }), scadenza: testo("scadenza", 600), ...(b.procedura && { procedura: b.procedura }), sezioni,
			...(b.revisore && { revisore: typeof b.revisore === "string" ? b.revisore.trim() : true }), ...(b.atteso && { atteso: true }), aggiornata,
		};
	});
	return { tipologie, finalita, bandi, note };
}
const CAMPI = new Set(["id", "titolo", "ente", "regione", "soloIn", "tipologie", "finalita", "beneficiari", "importo", "sintesi", "apertura", "chiusura", "scadenza", "procedura", "sezioni", "pdf", "aggiornata", "revisore", "atteso"]);

/** Che cosa è cambiato fra due letture: gli identificativi nuovi, quelli tolti, le schede ritoccate. */
export function confronta(prima, dopo) {
	const vecchi = new Map((prima?.bandi ?? []).map((b) => [b.id, JSON.stringify(b)]));
	const nuovi = dopo.bandi.filter((b) => !vecchi.has(b.id)).map((b) => b.id);
	const cambiati = dopo.bandi.filter((b) => vecchi.has(b.id) && vecchi.get(b.id) !== JSON.stringify(b)).map((b) => b.id);
	const ora = new Set(dopo.bandi.map((b) => b.id));
	const tolti = [...vecchi.keys()].filter((id) => !ora.has(id));
	const voci = JSON.stringify([prima?.tipologie, prima?.finalita]) !== JSON.stringify([dopo.tipologie, dopo.finalita]);
	return { nuovi, tolti, cambiati, uguale: !nuovi.length && !tolti.length && !cambiati.length && !voci && Boolean(prima) };
}

async function scarica(indirizzo) {
	let ultimo;
	for (let prova = 1; prova <= 3; prova++) {
		try {
			const r = await fetch(indirizzo, { signal: AbortSignal.timeout(30_000), headers: { Accept: "application/javascript, text/javascript, */*;q=0.5" }, redirect: "follow" });
			if (!r.ok) throw new Error(`il sito ha risposto ${r.status}`);
			const testo = await r.text();
			if (testo.length > 5_000_000) throw new NonValido("il file è più grande di 5 MB");
			return testo;
		} catch (x) {
			if (x instanceof NonValido) throw x;
			ultimo = x;
			if (prova < 3) await new Promise((ok) => setTimeout(ok, 5000 * prova));
		}
	}
	throw new Error(`non riesco a leggere ${indirizzo}: ${ultimo?.message ?? ultimo}`);
}

async function principale() {
	const opzione = (n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3);
	const studio = JSON.parse(fs.readFileSync(path.join(CONTENUTI, "studio.json"), "utf8"));
	if (!studio.bandi?.dati) throw new NonValido("in contenuti/studio.json manca «bandi.dati»: l'indirizzo del file dei bandi");
	const da = opzione("da") ?? studio.bandi.dati;
	const testo = /^https?:\/\//.test(da) ? await scarica(da) : fs.readFileSync(da, "utf8");
	const { note, ...letti } = controlla(leggiDati(testo));
	const file = path.join(CONTENUTI, "bandi.json");
	const prima = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : null;
	if (prima && letti.bandi.length < prima.bandi.length / 2 && !process.argv.includes("--comunque")) {
		throw new NonValido(`i bandi letti sono ${letti.bandi.length}, prima erano ${prima.bandi.length}: meno della metà. Se è giusto così, ripetere con --comunque`);
	}
	const d = confronta(prima, letti);
	const oggi = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
	// «letto» è il giorno dell'ultima lettura andata a buon fine: la pagina lo mostra come data di aggiornamento
	fs.writeFileSync(file, `${JSON.stringify({ letto: oggi, ...letti }, null, "\t")}\n`);
	const pezzi = [d.nuovi.length && `${d.nuovi.length} ${d.nuovi.length === 1 ? "nuovo" : "nuovi"}`, d.tolti.length && `${d.tolti.length} ${d.tolti.length === 1 ? "tolto" : "tolti"}`, d.cambiati.length && `${d.cambiati.length} ${d.cambiati.length === 1 ? "aggiornato" : "aggiornati"}`].filter(Boolean);
	const riassunto = `Bandi: ${letti.bandi.length} schede, ${d.uguale ? "nessuna novità" : pezzi.join(", ") || "prima lettura"}`;
	console.log(riassunto);
	for (const [nome, ids] of [["nuovi", d.nuovi], ["tolti", d.tolti], ["aggiornati", d.cambiati]]) if (ids.length) console.log(`  ${nome}: ${ids.join(", ")}`);
	for (const n of note.slice(0, 20)) console.log(`  nota: ${n}`);
	if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `riassunto=${riassunto}\n`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	principale().catch((x) => {
		console.error(`Bandi non aggiornati: ${x.message}`);
		process.exit(1);
	});
}
