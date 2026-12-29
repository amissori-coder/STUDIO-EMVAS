#!/usr/bin/env node
// Crea il sito nella cartella «pubblico»: pagine già pronte, senza database e senza programmi da installare.
//   node genera.mjs                 il sito da pubblicare
//   node genera.mjs --anteprima     da aprire con un doppio clic su index.html, senza server (i PDF si aprono dal sito in linea)
// Ogni pubblicazione lo esegue da sola (.github/workflows/pubblica.yml). Opzioni: --uscita=cartella, --file=cartella (PDF e immagini delle circolari, normalmente in «file»).
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import * as M from "./modelli.mjs";
import { anteprima as disegna, impronta as improntaAnteprima } from "./strumenti/anteprime/disegna.mjs";

const QUI = path.dirname(fileURLToPath(import.meta.url));
const opzione = (n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3);
const ANTEPRIMA = process.argv.includes("--anteprima");
const USCITA = path.resolve(opzione("uscita") ?? path.join(QUI, "pubblico"));
const FILE = path.resolve(opzione("file") ?? path.join(QUI, "file"));
const C = path.join(QUI, "contenuti");
const errori = [];

// ---------------------------------------------------------------------------
// Lettura
// ---------------------------------------------------------------------------
const json = (f) => JSON.parse(fs.readFileSync(path.join(C, f), "utf8"));

/** Un file di contenuto: righe «chiave: valore» fra due «---», poi l'HTML. «pdf» e «iscrizione» si possono ripetere. */
function leggi(file) {
	const [, sopra, corpo] = fs.readFileSync(file, "utf8").match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/) ?? [];
	if (sopra === undefined) throw new Error(`${file}: manca l'intestazione fra «---»`);
	const d = { pdf: [], iscrizione: [], corpo: corpo.trim() };
	for (const r of sopra.split(/\r?\n/)) {
		const i = r.indexOf(":");
		if (i < 1) continue;
		const k = r.slice(0, i).trim(), v = r.slice(i + 1).trim();
		if (Array.isArray(d[k])) d[k].push(v);
		else d[k] = v;
	}
	return d;
}

/** Separa ciò che sta fra «<!-- nome -->» e «<!-- testo -->». */
function stacca(corpo, nome) {
	const m = corpo.match(new RegExp(`^<!-- ${nome} -->\\s*([\\s\\S]*?)\\s*<!-- testo -->\\s*([\\s\\S]*)$`));
	return m ? [m[1], m[2]] : ["", corpo];
}

/** «<h2>titolo</h2> testo» ripetuto diventa un elenco di voci; senza titoli, una voce per paragrafo. */
function voci(corpo) {
	if (!/<h2>/.test(corpo)) return corpo.split(/\n+/).filter(Boolean).map((testo) => ({ titolo: "", testo }));
	return corpo.split(/<h2>/).slice(1).map((x) => ({ titolo: x.split("</h2>")[0], testo: x.split("</h2>").slice(1).join("</h2>").trim() }));
}

const entita = (t) => t.replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#0?39;/g, "’").replace(/&amp;/g, "&");
const semplice = (t) => entita(t.replace(/<sup>\d+<\/sup>|<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
/** Tabelle «argomento | testo» lunghe: dal telefono le due colonne vanno una sotto l'altra. */
const argomenti = (t) => {
	const righe = [...t.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map((r) => [...r[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/g)].map((c) => semplice(c[1]).length));
	return righe.every((r) => r.length < 3) && righe.reduce((s, r) => s + (r[1] ?? 0), 0) / righe.length > 200;
};
const accorcia = (t, n) => (t.length <= n ? t : `${t.slice(0, t.lastIndexOf(" ", n)).replace(/[\s,;:.]+$/, "")}…`);
const slug = (t) => semplice(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);

function pdfDi(riga) {
	const [percorso, nome] = riga.split(" | ");
	const file = path.join(FILE, percorso);
	const byte = fs.existsSync(file) ? fs.statSync(file).size : 0;
	return { percorso, indirizzo: encodeURI(percorso), nome: nome ?? "Documento", peso: byte ? (byte > 1e6 ? `${(byte / 1048576).toLocaleString("it-IT", { maximumFractionDigits: 1 })}\u00a0MB` : `${Math.max(1, Math.round(byte / 1024))}\u00a0KB`) : "" };
}

/** Le tabelle larghe scorrono da sole, con il dito o con la tastiera, senza spostare la pagina. */
const conTabelle = (corpo) => corpo.replace(/(<div class="tabella"[^>]*>\s*)?(<table\b[\s\S]*?<\/table>)/g, (_, fuori, tabella) => `<div class="tabella${argomenti(tabella) ? " tabella--argomenti" : ""}">${tabella}${fuori ? "" : "</div>"}`)
	.replace(/<div class="(tabella[^"]*)">/g, '<div class="$1" role="region" aria-label="Tabella" tabindex="0">');

function articoloDa(file) {
	const d = leggi(file);
	const nome = path.basename(file, ".html").replace(/^\d{4}-\d{2}-\d{2}-/, "");
	let [sommario, corpo] = stacca(d.corpo, "sommario");
	// le copertine del vecchio sito ripetono il titolo o sono fotografie generiche: senza descrizione non si mostrano
	corpo = corpo.replace(/^((?:\s|<(?:p|div|figure|a|span|strong|em|i|b)\b[^>]*>)*)<img\b[^>]*\balt=""[^>]*>/, "$1").replace(/^(?:\s*<(p|div|figure)\b[^>]*>(?:\s|<\/?(?:a|span|strong|em|i|b)\b[^>]*>)*<\/\1>)+/, "");
	for (let prima = ""; prima !== corpo; ) { prima = corpo; corpo = corpo.replace(/<(p|li|h[2-6]|strong|em|i|b|u|span|figure)\b[^>]*>(?:\s|&nbsp;|<br\s*\/?>)*<\/\1>/g, ""); }
	// in alcune circolari il testo comincia ripetendo il titolo
	const primo = corpo.match(/^\s*<h2>([\s\S]*?)<\/h2>\s*/);
	if (primo && slug(primo[1]) === slug(d.titolo ?? "")) corpo = corpo.slice(primo[0].length);
	corpo = conTabelle(corpo);
	// ogni titolo ha un indirizzo, così l'indice lo raggiunge
	let n = 0;
	const indice = [];
	corpo = corpo.replace(/<h([2-4])((?:\s[^>]*)?)>([\s\S]*?)<\/h\1>/g, (_, livello, attributi, dentro) => {
		n++;
		const id = attributi.match(/\bid="([^"]+)"/)?.[1] ?? `p${n}-${slug(dentro)}`;
		if (!/^continua la lettura/i.test(dentro)) indice.push({ id, livello: Number(livello), testo: dentro.replace(/<[^>]+>/g, "") });
		return `<h${livello} id="${id}">${dentro}</h${livello}>`;
	});
	for (const k of ["titolo", "data", "categorie"]) if (!d[k]) errori.push(`${path.relative(QUI, file)}: manca «${k}»`);
	if (d.avviso && !["si", "no"].includes(d.avviso)) errori.push(`${path.relative(QUI, file)}: «avviso» può essere solo «si» o «no»`);
	// «id» è il numero con cui la piattaforma riconosce l'articolo
	return {
		slug: nome, indirizzo: `/${nome}/`, titolo: d.titolo, data: d.data, modificato: d.modificato ?? d.data, numero: Number(d.numero) || 0,
		categorie: (d.categorie ?? "").split(",").map((x) => x.trim()).filter(Boolean), pdf: d.pdf.map(pdfDi), riassunto: accorcia(d.riassunto || semplice(sommario || corpo), 230),
		id: Number(d.id) || createHash("sha256").update(nome).digest().readUInt32BE() >>> 2, sommario, corpo, indice,
		avviso: d.avviso !== "no", // «avviso: no»: sul sito sì, ma la piattaforma non la riceve e non scrive ai clienti
	};
}

/** Larghezza e altezza di un JPEG, lette dal file. */
function misure(file) {
	const b = fs.readFileSync(file);
	for (let i = 2; i < b.length; i += 2 + b.readUInt16BE(i + 2)) if (b[i] === 0xff && b[i + 1] >= 0xc0 && b[i + 1] <= 0xc3) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
	throw new Error(`${file}: non è un JPEG`);
}

const cartella = (d) => fs.readdirSync(path.join(C, d)).filter((f) => f.endsWith(".html")).map((f) => ({ ...leggi(path.join(C, d, f)), slug: f.slice(0, -5) })).sort((a, b) => (Number(a.ordine) || 99) - (Number(b.ordine) || 99));

const studio = json("studio.json");
const oggi = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
const articoli = fs.readdirSync(path.join(C, "articoli"), { recursive: true }).filter((f) => String(f).endsWith(".html")).map((f) => articoloDa(path.join(C, "articoli", String(f)))).sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : b.id - a.id));
const categorie = json("categorie.json"); // «circolari-di-studio» decide che cosa arriva alla piattaforma; sul sito non si vedono
const societa = leggi(path.join(C, "pagine/la-societa.html"));
const [aperturaSocieta, vociSocieta] = stacca(societa.corpo, "apertura");
const risorse = path.join(QUI, "risorse");

const sito = {
	studio, oggi, articoli, anteprima: ANTEPRIMA, pubblicato: !ANTEPRIMA && studio.pubblicato === true,
	versione: createHash("sha256").update(["sito.css", "sito.js", "cerca.js"].map((f) => fs.readFileSync(path.join(risorse, f))).join()).digest("hex").slice(0, 8),
	anni: Object.entries(Object.groupBy(articoli, (a) => a.data.slice(0, 4))).sort((a, b) => b[0] - a[0]).map(([anno, suoi]) => ({ anno, quanti: suoi.length, indirizzo: `/circolari/${anno}/` })),
	servizi: cartella("pagine/servizi").map((x) => { const [apertura, corpo] = stacca(x.corpo, "apertura"); return { ...x, apertura, corpo, voci: voci(corpo), indirizzo: `/servizi/${x.slug}/` }; }),
	persone: cartella("pagine/i-professionisti").map((x) => { const [apertura, corpo] = stacca(x.corpo, "apertura"); return { ...x, apertura, voci: voci(corpo), indirizzo: `/i-professionisti/${x.slug}/`, misure: misure(path.join(risorse, "img/persone", `${x.slug}.jpg`)) }; }),
	societa: { apertura: aperturaSocieta, paragrafi: aperturaSocieta.match(/<p>[\s\S]*?<\/p>/g) ?? [], voci: voci(vociSocieta) },
};
for (const a of articoli) for (const c of a.categorie) if (!categorie.some((x) => x.slug === c)) errori.push(`${a.slug}: categoria sconosciuta «${c}»`);

// Bandi: contenuti/bandi.json lo riscrive ogni martedì strumenti/bandi/importa.mjs, leggendo il sito indicato in studio.json.
// Lo stato di ogni bando si calcola qui dalle date, sul giorno di oggi: per questo il sito si rigenera ogni mattina.
const GIORNI_IN_SCADENZA = 15;
if (studio.bandi && fs.existsSync(path.join(C, "bandi.json"))) {
	const d = json("bandi.json");
	const giorni = (a) => Math.round((Date.parse(a) - Date.parse(oggi)) / 864e5);
	const stato = (b) => (b.atteso ? "arrivo" : b.chiusura && b.chiusura < oggi ? "chiuso" : b.apertura && b.apertura > oggi ? "apertura" : b.chiusura && giorni(b.chiusura) <= GIORNI_IN_SCADENZA ? "scadenza" : "aperto");
	// prima chi chiude prima; fra gli aperti senza una data, le schede più recenti; fra i chiusi, gli ultimi
	const ordine = (b) => ({ scadenza: b.chiusura, aperto: b.chiusura ?? `9${99999999 - Number(b.aggiornata.replaceAll("-", ""))}`, apertura: b.apertura, arrivo: "", chiuso: "" })[b.stato];
	const elenco = d.bandi.map((b) => ({ ...b, stato: stato(b), indirizzo: `/bandi/${b.id}/` }));
	elenco.sort((a, b) => (a.stato === "chiuso" && b.stato === "chiuso" ? (a.chiusura < b.chiusura ? 1 : -1) : ordine(a) < ordine(b) ? -1 : ordine(a) > ordine(b) ? 1 : 0));
	sito.bandi = { letto: d.letto, tipologie: d.tipologie, finalita: d.finalita, elenco, fonte: studio.bandi };
}

// Notizie del giorno (contenuti/notizie): brevi, scritte dallo studio ogni mattina. Non sono circolari: non entrano nell'archivio,
// nella ricerca, nel feed e in circolari.json, da cui la piattaforma avvisa i clienti. Scorrono in cima a tutte le pagine quelle
// dell'ultimo giorno; se per una settimana non ne arrivano altre la striscia sparisce, perché non sarebbero più «del giorno».
const GIORNI_IN_STRISCIA = 7;
const MATERIE = ["Fisco", "Lavoro", "Impresa"];
function notiziaDa(file) {
	const d = leggi(file), nome = path.basename(file, ".html"), dove = path.relative(QUI, file);
	const [sommario, corpo] = stacca(d.corpo, "sommario");
	for (const k of ["titolo", "data", "materia"]) if (!d[k]) errori.push(`${dove}: manca «${k}»`);
	if (!sommario) errori.push(`${dove}: manca il sommario`);
	if (d.materia && !MATERIE.includes(d.materia)) errori.push(`${dove}: materia sconosciuta «${d.materia}» (${MATERIE.join(", ")})`);
	if (!nome.startsWith(`${d.data}-`)) errori.push(`${dove}: il nome del file deve cominciare con la data`);
	// ogni titolo di paragrafo ha un indirizzo, così la ricerca porta al punto esatto
	let k = 0;
	const conIndirizzi = conTabelle(corpo).replace(/<h([2-4])((?:\s[^>]*)?)>([\s\S]*?)<\/h\1>/g, (_, livello, attributi, dentro) => `<h${livello} id="${attributi.match(/\bid="([^"]+)"/)?.[1] ?? `p${++k}-${slug(dentro)}`}">${dentro}</h${livello}>`);
	return { slug: nome, indirizzo: `/notizie/${nome}/`, titolo: d.titolo ?? "", data: d.data ?? "", materia: d.materia ?? "", ordine: Number(d.ordine) || 99, sommario, corpo: conIndirizzi, riassunto: accorcia(semplice(sommario), 230) };
}
if (fs.existsSync(path.join(C, "notizie"))) {
	const elenco = fs.readdirSync(path.join(C, "notizie"), { recursive: true }).filter((f) => String(f).endsWith(".html")).map((f) => notiziaDa(path.join(C, "notizie", String(f)))).filter((n) => n.data <= oggi)
		.sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : a.ordine - b.ordine || (a.slug < b.slug ? -1 : 1)));
	const perGiorno = Object.entries(Object.groupBy(elenco, (n) => n.data)).map(([giorno, sue]) => ({ giorno, sue, indirizzo: `/notizie/${giorno}/` }));
	const mesi = Object.entries(Object.groupBy(perGiorno, (g) => g.giorno.slice(0, 7))).map(([mese, giorni]) => ({ mese, giorni, quante: giorni.reduce((s, g) => s + g.sue.length, 0), indirizzo: `/notizie/${mese}/` }));
	const ultimo = perGiorno[0];
	if (ultimo) sito.notizie = { elenco, giorni: perGiorno, mesi, striscia: (Date.parse(oggi) - Date.parse(ultimo.giorno)) / 864e5 <= GIORNI_IN_STRISCIA ? ultimo : null };
}

// Podcast (contenuti/podcast): le puntate preparate da strumenti/podcast/prepara.mjs, una per il giorno di notizie e,
// quando c'è, una per circolare (riga «circolare: 55»). L'audio sta in file/podcast/ANNO/ e arriva nel sito con gli altri
// file. Ogni puntata vive nella pagina di quello che racconta: il giorno delle notizie o la circolare.
function puntataDa(file) {
	const d = leggi(file), dove = path.relative(QUI, file), sulDisco = path.join(FILE, d.audio ?? "");
	for (const k of ["titolo", "data", "audio", "durata", "peso"]) if (!d[k]) errori.push(`${dove}: manca «${k}»`);
	if (d.audio && !/^\/podcast\/\d{4}\/[a-z0-9-]+\.mp3$/.test(d.audio)) errori.push(`${dove}: l'audio deve essere /podcast/ANNO/nome.mp3`);
	// in una copia dell'archivio senza gli audio (la cartella sito/ di STUDIO-EMVAS non li porta con sé) non si controlla: lo fa strumenti/podcast/prova.mjs
	else if (d.audio && !ANTEPRIMA && fs.existsSync(path.join(FILE, "podcast")) && (!fs.existsSync(sulDisco) || fs.statSync(sulDisco).size !== Number(d.peso))) errori.push(`${dove}: ${d.audio} manca in «file» o non pesa ${d.peso} byte (rifare strumenti/podcast/prepara.mjs)`);
	return { slug: path.basename(file, ".html"), titolo: d.titolo ?? "", data: d.data ?? "", audio: d.audio ?? "", durata: Number(d.durata) || 0, peso: Number(d.peso) || 0, circolare: Number(d.circolare) || 0, note: d.corpo };
}
if (fs.existsSync(path.join(C, "podcast"))) {
	const puntate = fs.readdirSync(path.join(C, "podcast"), { recursive: true }).filter((f) => String(f).endsWith(".html")).map((f) => puntataDa(path.join(C, "podcast", String(f)))).filter((p) => p.data <= oggi)
		.sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : a.slug < b.slug ? -1 : 1));
	for (const p of puntate) {
		const circolare = p.circolare ? articoli.find((a) => a.numero === p.circolare && a.data.slice(0, 4) === p.data.slice(0, 4)) : null, giorno = p.circolare ? null : sito.notizie?.giorni.find((g) => g.giorno === p.data);
		if (p.circolare && !circolare) errori.push(`contenuti/podcast: la puntata ${p.slug} è della circolare n. ${p.circolare}/${p.data.slice(0, 4)}, che non c'è`);
		// dove si ascolta, che cosa racconta
		p.indirizzo = circolare ? `${circolare.indirizzo}#podcast` : giorno ? `${giorno.indirizzo}#podcast` : `/podcast/#${p.slug}`;
		p.circolareDi = circolare ?? null;
		p.argomenti = circolare ? [circolare.titolo] : (giorno?.sue.map((n) => n.titolo) ?? []);
		p.descrizione = accorcia(semplice(p.note) || (circolare ? circolare.riassunto : p.argomenti.join(" · ")) || p.titolo, 600);
	}
	if (puntate.length) sito.podcast = { puntate, delGiorno: (giorno) => puntate.find((p) => !p.circolare && p.data === giorno), dellaCircolare: (a) => puntate.find((p) => p.circolareDi === a) };
}

// ---------------------------------------------------------------------------
// Scrittura
// ---------------------------------------------------------------------------
fs.rmSync(USCITA, { recursive: true, force: true });
const scritte = new Set();
function scrivi(rel, testo) {
	const f = path.join(USCITA, rel);
	fs.mkdirSync(path.dirname(f), { recursive: true });
	if (scritte.has(rel)) errori.push(`l'indirizzo ${path.join("/", path.dirname(rel))}/ è usato due volte`);
	fs.writeFileSync(f, testo);
	scritte.add(rel);
}

const DEI_FILE = /^\/(wp-content|documenti|podcast\/\d{4})\//;
/** Gli indirizzi dalla radice diventano relativi alla pagina: il sito funziona in qualunque cartella e anche senza server. */
function relativi(html, percorso, assoluti = false) {
	const su = "../".repeat(percorso.split("/").filter(Boolean).length);
	return html.replace(/\b(href|src|action)="(\/(?!\/)[^"]*)"/g, (_, k, u) => {
		if (ANTEPRIMA && DEI_FILE.test(u)) return `${k}="${studio.indirizzoSito}${u}"`;
		if (assoluti) return `${k}="${u}"`;
		let [, p, coda] = u.match(/^\/([^?#]*)(.*)$/);
		if (ANTEPRIMA && (p === "" || p.endsWith("/"))) p += "index.html";
		return `${k}="${su + p || "./"}${coda}"`;
	});
}
const daMappa = [];
function pagina(percorso, p, corpo) {
	scrivi(path.join(percorso, "index.html"), relativi(M.cornice(sito, { ...p, percorso }, corpo), percorso));
	if (p.indicizza !== false) daMappa.push([percorso, p.aggiornata]);
}

const U = studio.indirizzoSito;

// Le immagini di anteprima (strumenti/anteprime): quelle che si vedono condividendo il collegamento di una circolare, di una
// pubblicazione, di una notizia o delle notizie del giorno. Qui si prende nota di quali servono; si disegnano in fondo.
// Il nome porta un'impronta del testo: se cambia il titolo cambia l'indirizzo, e nessuno resta con l'immagine vecchia.
const DOMINIO = U.replace(/^https?:\/\//, ""), daDisegnare = new Map();
function immagine(nome, v) {
	if (ANTEPRIMA) return undefined; // nella copia da aprire sul computer non servono
	const rel = `anteprime/${nome}-${improntaAnteprima(v)}.png`;
	daDisegnare.set(rel, v);
	return { indirizzo: `/${rel}`, testo: [v.sopra, v.titolo].filter(Boolean).join(": ") };
}
const organizzazione = {
	"@context": "https://schema.org", "@type": ["AccountingService", "LegalService"], "@id": `${U}/#studio`, name: studio.nome, alternateName: "Emvas", url: `${U}/`, logo: `${U}/risorse/img/logo.png`, image: `${U}/risorse/img/condivisione.jpg`,
	description: studio.descrizione, telephone: `+39 ${studio.telefono}`, ...(studio.email && { email: studio.email }), address: { "@type": "PostalAddress", streetAddress: studio.via, postalCode: studio.cap, addressLocality: studio.citta, addressCountry: "IT" },
	openingHours: "Mo-Fr 09:00-18:00", sameAs: [studio.linkedin].filter(Boolean),
};
const briciole = (...v) => ({ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: v.map(([name, u], i) => ({ "@type": "ListItem", position: i + 1, name, item: U + u })) });

pagina("/", { titolo: "Emvas", descrizione: studio.descrizione, dati: [organizzazione], aggiornata: articoli[0]?.data }, M.home(sito));
pagina("/la-societa/", { titolo: "Lo studio", sezione: "societa", descrizione: accorcia(semplice(sito.societa.paragrafi[0] ?? ""), 158) }, M.societa(sito));
pagina("/servizi/", { titolo: "Servizi", sezione: "servizi", descrizione: `Consulenza fiscale, del lavoro e legale per imprese e professionisti: ${sito.servizi.map((x) => x.titolo).join(", ")}.` }, M.servizi(sito));
for (const x of sito.servizi) pagina(x.indirizzo, { titolo: x.titolo, sezione: "servizi", descrizione: accorcia(x.breve, 158), dati: [briciole(["Servizi", "/servizi/"], [x.titolo, x.indirizzo])] }, M.servizio(x, sito));
pagina("/i-professionisti/", { titolo: "I professionisti", sezione: "persone", descrizione: `Il team di Emvas: ${sito.persone.map((x) => x.titolo).join(", ")}.` }, M.professionisti(sito));
for (const x of sito.persone) pagina(x.indirizzo, { titolo: x.titolo, sezione: "persone", descrizione: accorcia(`${x.titolo}, ${x.qualifica}. ${semplice(x.apertura)}`, 158) , dati: [{ "@context": "https://schema.org", "@type": "Person", name: x.titolo, jobTitle: x.qualifica, url: U + x.indirizzo, image: `${U}/risorse/img/persone/${x.slug}.jpg`, worksFor: { "@id": `${U}/#studio`, "@type": "Organization", name: studio.nome } }, briciole(["I professionisti", "/i-professionisti/"], [x.titolo, x.indirizzo])] }, M.persona(x, sito));
pagina("/contattaci/", { titolo: "Contatti", sezione: "contatti", descrizione: `${studio.nome}, ${studio.via}, ${studio.cap} ${studio.citta}. Telefono ${studio.telefono}. ${studio.orari}.` }, M.contatti(sito));
for (const f of fs.readdirSync(path.join(C, "pagine")).filter((x) => x.endsWith(".html") && x !== "la-societa.html")) {
	const p = leggi(path.join(C, "pagine", f));
	pagina(`/${f.slice(0, -5)}/`, { titolo: p.titolo }, M.testo(p));
}

// ---------------------------------------------------------------------------
// Bandi: l'elenco e una pagina per scheda. Quelli chiusi restano raggiungibili ma non si propongono ai motori di ricerca.
// ---------------------------------------------------------------------------
if (sito.bandi) {
	const B = sito.bandi, vivi = B.elenco.filter((b) => b.stato !== "chiuso");
	pagina("/bandi/", { titolo: "Bandi e agevolazioni", sezione: "bandi", descrizione: `${vivi.length} bandi aperti o in arrivo per le imprese, nazionali e regionali: contributi a fondo perduto, finanziamenti agevolati e voucher, con importi, requisiti e scadenze.`, aggiornata: B.letto, dati: [briciole(["Bandi e agevolazioni", "/bandi/"])] }, M.bandi(sito));
	for (const b of B.elenco) {
		// qualche altro bando ancora aperto: prima quelli dello stesso territorio e con la stessa finalità
		const vicino = (x) => (x.regione === b.regione ? 2 : 0) + (x.finalita.some((f) => b.finalita.includes(f)) ? 1 : 0);
		const altri = vivi.filter((x) => x !== b && x.stato !== "arrivo" && vicino(x) > 0).map((x, i) => [vicino(x), i, x]).sort((p, q) => q[0] - p[0] || p[1] - q[1]).slice(0, 3).map((x) => x[2]);
		pagina(b.indirizzo, {
			titolo: b.titolo, sezione: "bandi", descrizione: accorcia(`${b.sintesi} ${b.importo}.`, 158), aggiornata: b.aggiornata, ...(b.stato === "chiuso" && { indicizza: false }),
			dati: [briciole(["Bandi e agevolazioni", "/bandi/"], [b.titolo, b.indirizzo])],
		}, M.bando(b, sito, altri));
	}
}

// ---------------------------------------------------------------------------
// La ricerca (risorse/cerca.js) lavora nel browser su file di testi in risorse/testi: quelli delle circolari, uno per anno, e
// quelli delle notizie, uno per mese. I due archivi restano separati: chi cerca nelle circolari non trova le notizie.
// ---------------------------------------------------------------------------
const { piano } = createRequire(import.meta.url)("./risorse/cerca.js");
const impronta = (t) => createHash("sha256").update(t).digest("hex").slice(0, 8);
/** Scrive un file di testi; «dove» ne ricorda nome e impronta, così il browser prende sempre quello nuovo. */
function ricerca(nome, testo, dove) {
	scrivi(`risorse/testi/${nome}.js`, testo);
	dove[nome] = impronta(testo);
}
/** Il dizionario di un archivio: ogni parola e in quanti testi compare. Dice al motore quali forme esistono davvero. */
function dizionario(righe) {
	const quante = new Map();
	for (const [, titolo, , , , , p] of righe) for (const w of new Set(piano([titolo, ...p.flatMap((x) => [x[2], x[3]])].join(" ")).match(/[a-z0-9]*[a-z][a-z0-9]*/g))) quante.set(w, (quante.get(w) ?? 0) + 1);
	return [...quante].sort().map(([w, n]) => `${w}:${n.toString(36)}`).join(" ");
}

// ---------------------------------------------------------------------------
// Notizie: gli ultimi giorni, un elenco per ogni mese, una pagina per ogni giorno e una per notizia
// ---------------------------------------------------------------------------
if (sito.notizie) {
	const N = sito.notizie;
	// la ricerca nelle notizie: stesso motore delle circolari, testi e dizionario suoi; in più la materia, da mostrare nei risultati
	const testiNotizie = N.elenco.map((n) => [n.indirizzo.slice(1, -1), n.titolo, n.data, 0, "", n.riassunto, parti(n), n.materia]), diNotizie = {};
	ricerca("parole-notizie", `EMVAS.parole(${JSON.stringify(dizionario(testiNotizie))})`, diNotizie);
	for (const m of N.mesi) ricerca(`notizie-${m.mese}`, `EMVAS.testi(${JSON.stringify(testiNotizie.filter((x) => x[2].startsWith(m.mese)))})`, diNotizie);
	// «12 notizie su fisco, lavoro e impresa»: le materie sono quelle del giorno, nell'ordine di sempre
	const quanteNotizie = (sue) => {
		const materie = ["Fisco", "Lavoro", "Impresa"].filter((m) => sue.some((n) => n.materia === m)).map((m) => m.toLowerCase());
		return `${sue.length === 1 ? "1 notizia" : `${sue.length} notizie`}${materie.length ? ` su ${materie.length > 1 ? `${materie.slice(0, -1).join(", ")} e ${materie.at(-1)}` : materie[0]}` : ""}`;
	};
	// chi condivide il collegamento vede di quale giorno sono le notizie: titolo, descrizione e immagine portano la data e i titoli
	const condivisaDel = (g) => ({ titolo: `Notizie del ${M.data(g.giorno)}`, descrizione: accorcia(g.sue.map((n) => n.titolo).join(" · "), 200), immagine: immagine(`notizie-${g.giorno}`, { sopra: "Notizie del giorno", titolo: M.data(g.giorno), sotto: `${quanteNotizie(g.sue)} · ${DOMINIO}`, grande: true }) });
	pagina("/notizie/", { titolo: "Notizie del giorno", sezione: "notizie", descrizione: "Le novità di ogni giorno su fisco, lavoro e impresa, spiegate in breve dallo studio.", aggiornata: N.giorni[0].giorno, condivisa: condivisaDel(N.giorni[0]), dati: [briciole(["Notizie del giorno", "/notizie/"])] }, M.notizie(sito, { testi: diNotizie }));
	for (const m of N.mesi) pagina(m.indirizzo, { titolo: `Notizie, ${M.data(`${m.mese}-01`, "mese")}`, sezione: "notizie", descrizione: `Le notizie su fisco, lavoro e impresa pubblicate dallo studio a ${M.data(`${m.mese}-01`, "mese")}, giorno per giorno.`, aggiornata: m.giorni[0].giorno }, M.notizie(sito, { mese: m }));
	// un giorno, una pagina: così le notizie di ieri o di un mese fa si ritrovano e si condividono con la loro data. I giorni sono
	// in ordine dal più recente: quello «dopo» sta prima nell'elenco.
	for (const [i, g] of N.giorni.entries()) pagina(g.indirizzo, {
		titolo: `Notizie del ${M.data(g.giorno)}`, sezione: "notizie", descrizione: accorcia(`${quanteNotizie(g.sue)}: ${g.sue.map((n) => n.titolo).join(" · ")}`, 158), aggiornata: g.giorno, condivisa: condivisaDel(g),
		dati: [briciole(["Notizie del giorno", "/notizie/"], [M.data(g.giorno), g.indirizzo])],
	}, M.notizie(sito, { giorno: g, dopo: N.giorni[i - 1], prima: N.giorni[i + 1] }));
	for (const { sue } of N.giorni) for (const n of sue) {
		pagina(n.indirizzo, {
			titolo: n.titolo, sezione: "notizie", tipo: "article", descrizione: accorcia(n.riassunto, 158), aggiornata: n.data, condivisa: { titolo: `Notizie del ${M.data(n.data)} – ${n.titolo}`, immagine: immagine(n.slug, { sopra: `Notizie del ${M.data(n.data)}${n.materia ? ` · ${n.materia}` : ""}`, titolo: n.titolo, sotto: DOMINIO }) },
			dati: [{
				"@context": "https://schema.org", "@type": "Article", headline: accorcia(n.titolo, 110), description: n.riassunto, datePublished: n.data, dateModified: n.data, inLanguage: "it", mainEntityOfPage: U + n.indirizzo,
				author: { "@type": "Organization", name: studio.nome, url: `${U}/` }, publisher: { "@id": `${U}/#studio`, "@type": "Organization", name: studio.nome, logo: `${U}/risorse/img/logo.png` },
			}, briciole(["Notizie del giorno", "/notizie/"], [M.data(n.data), `/notizie/${n.data}/`], [n.titolo, n.indirizzo])],
		}, M.notizia(n, sito, sue.filter((x) => x !== n), { parole: diNotizie["parole-notizie"] }));
	}
}

// ---------------------------------------------------------------------------
// Podcast: una pagina con tutte le puntate; ognuna si ascolta anche nella pagina del suo giorno o della sua circolare.
// Il flusso per le app di podcast (podcast.xml) si scrive più sotto, con gli altri.
// ---------------------------------------------------------------------------
if (sito.podcast) {
	const P = sito.podcast, prima = P.puntate[0];
	pagina("/podcast/", {
		titolo: "Podcast", sezione: "circolari", descrizione: "Le notizie del giorno su fisco, lavoro e impresa e le circolari dello studio, da ascoltare: una puntata per ogni giorno di notizie.", aggiornata: prima.data,
		testa: `<link rel="alternate" type="application/rss+xml" title="Podcast Emvas" href="/podcast.xml">\n`,
		condivisa: { titolo: `Podcast Emvas – ${prima.titolo}`, immagine: immagine("podcast", { sopra: "Podcast", titolo: prima.titolo, sotto: `Da ascoltare · ${DOMINIO}` }) },
		dati: [{
			"@context": "https://schema.org", "@type": "PodcastSeries", name: "Podcast Emvas", description: "Le notizie del giorno su fisco, lavoro e impresa e le circolari dello studio, da ascoltare.", url: `${U}/podcast/`, inLanguage: "it", webFeed: `${U}/podcast.xml`, image: `${U}/risorse/img/podcast.jpg`,
			...([studio.podcast?.spotify, studio.podcast?.apple].some(Boolean) && { sameAs: [studio.podcast?.spotify, studio.podcast?.apple].filter(Boolean) }),
			publisher: { "@id": `${U}/#studio`, "@type": "Organization", name: studio.nome },
		}, briciole(["Podcast", "/podcast/"])],
	}, M.podcast(sito));
}

// ---------------------------------------------------------------------------
// Circolari: un archivio con la ricerca, un registro per ogni anno, una pagina per circolare
// ---------------------------------------------------------------------------
/** Il testo diviso in paragrafi con il loro titolo: la ricerca risponde con il punto esatto, non solo con la pagina. */
function parti(a) {
	const righe = (h) => entita(h.replace(/<sup>\d+<\/sup>/g, "").replace(/<\/?(?:p|li|ul|ol|div|tr|td|th|table|tbody|thead|blockquote|figure|figcaption|br|hr|h[1-6])\b[^>]*>/g, "\n").replace(/<[^>]+>/g, "")).replace(/[^\S\n]+/g, " ").replace(/ ?\n[\n ]*/g, "\n").trim();
	const esce = a.sommario ? [["-", 1, "", righe(a.sommario)]] : [];
	const pezzi = a.corpo.split(/<h([2-4]) id="([^"]+)">([\s\S]*?)<\/h\1>/);
	if (righe(pezzi[0])) esce.push(["", 1, "", righe(pezzi[0])]);
	for (let i = 1; i < pezzi.length; i += 4) esce.push([pezzi[i + 1], Number(pezzi[i]), semplice(pezzi[i + 2]), righe(pezzi[i + 3])]);
	return esce;
}
const testi = articoli.map((a) => [a.slug, a.titolo, a.data.slice(0, 10), a.numero, a.pdf[0]?.indirizzo ?? "", a.riassunto, parti(a)]);
const diRicerca = {};
ricerca("parole", `EMVAS.parole(${JSON.stringify(dizionario(testi))})`, diRicerca);
for (const { anno } of sito.anni) ricerca(anno, `EMVAS.testi(${JSON.stringify(testi.filter((x) => x[2].startsWith(anno)))})`, diRicerca);

/** Sullo stesso tema: le parole che due circolari hanno in comune nel titolo e nel sommario, e che le altre non hanno. */
const COMUNI = new Set("novita principali disciplina chiarimenti agenzia entrate proroga termini decreto legge modalita materia presente circolare vengono analizzati particolare quale inoltre disposizioni ambito altre emergenza".split(" "));
const pesi = articoli.map((a) => {
	const v = new Map();
	const conta = (t, n) => { for (const w of new Set(piano(t).match(/[a-z]{4,}/g))) if (!COMUNI.has(w)) v.set(w.slice(0, 9), Math.max(v.get(w.slice(0, 9)) ?? 0, n)); };
	conta(semplice(a.sommario) || a.riassunto, 1);
	conta(a.titolo, 3);
	return v;
});
const diffuse = new Map();
for (const v of pesi) for (const w of v.keys()) diffuse.set(w, (diffuse.get(w) ?? 0) + 1);
for (const v of pesi) {
	for (const [w, n] of v) v.set(w, n * Math.log(articoli.length / diffuse.get(w)));
	const lungo = Math.hypot(...v.values()) || 1;
	for (const [w, n] of v) v.set(w, n / lungo);
}
const affini = (i) => pesi.map((v, k) => [k === i ? 0 : [...pesi[i]].reduce((s, [w, n]) => s + n * (v.get(w) ?? 0), 0), articoli[k]]).filter((x) => x[0] > 0.34).sort((a, b) => b[0] - a[0]).slice(0, 4).map((x) => x[1]).sort((a, b) => (a.data < b.data ? 1 : -1));

pagina("/circolari/", { titolo: "Circolari", sezione: "circolari", descrizione: `Le ${articoli.length} circolari e gli approfondimenti dello studio dal ${sito.anni.at(-1).anno} a oggi: fisco, lavoro, società e agevolazioni, con il testo completo e il PDF.`, aggiornata: articoli[0]?.data }, M.archivio(sito, diRicerca));
for (const x of sito.anni) pagina(x.indirizzo, { titolo: `Circolari ${x.anno}`, sezione: "circolari", descrizione: `Le ${x.quanti} pubblicazioni dello studio nel ${x.anno}, mese per mese, con il testo completo e il PDF.` }, M.anno(sito, x.anno));

for (const [i, a] of articoli.entries()) {
	// nell'anteprima di chi condivide il collegamento: per una circolare il suo nome (numero, anno e titolo) e la data nella
	// riga sotto; per le altre pubblicazioni, che spesso hanno titoli simili, la data davanti al titolo
	// L'immagine dice le stesse cose: «Circolare n. 55/2026» sopra il titolo e la data in basso, oppure la data sopra il titolo.
	const condivisa = a.numero
		? { titolo: `Circolare n. ${a.numero}/${a.data.slice(0, 4)} – ${a.titolo}`, descrizione: accorcia(`${M.data(a.data)} · ${a.riassunto}`, 170), immagine: immagine(a.slug, { sopra: `Circolare n. ${a.numero}/${a.data.slice(0, 4)}`, titolo: a.titolo, sotto: `${M.data(a.data)} · ${DOMINIO}` }) }
		: { titolo: `${M.data(a.data)} – ${a.titolo}`, immagine: immagine(a.slug, { sopra: M.data(a.data), titolo: a.titolo, sotto: DOMINIO }) };
	pagina(a.indirizzo, {
		titolo: a.titolo, sezione: "circolari", tipo: "article", descrizione: accorcia(a.riassunto, 158), aggiornata: a.modificato, condivisa,
		dati: [{
			"@context": "https://schema.org", "@type": "Article", headline: accorcia(a.titolo, 110), description: a.riassunto, datePublished: a.data.slice(0, 10), dateModified: a.modificato.slice(0, 10), inLanguage: "it", mainEntityOfPage: U + a.indirizzo,
			author: { "@type": "Organization", name: studio.nome, url: `${U}/` }, publisher: { "@id": `${U}/#studio`, "@type": "Organization", name: studio.nome, logo: `${U}/risorse/img/logo.png` },
			...(condivisa.immagine && { image: U + condivisa.immagine.indirizzo }),
			...(a.pdf.length && { encoding: a.pdf.map((p) => ({ "@type": "MediaObject", contentUrl: U + p.indirizzo, encodingFormat: "application/pdf", name: p.nome })) }),
		}, briciole(["Circolari", "/circolari/"], [a.data.slice(0, 4), `/circolari/${a.data.slice(0, 4)}/`], [a.titolo, a.indirizzo])],
	}, M.articolo(a, sito, { affini: affini(i), dopo: articoli[i - 1], prima: articoli[i + 1], parole: diRicerca.parole, puntata: sito.podcast?.dellaCircolare(a) }));
}

// indirizzi del vecchio sito che ora stanno altrove
const RIMANDI = { "/schede-emvas-info/": "/circolari/", "/speciali-emvas-info/": "/circolari/", "/about-us/": "/la-societa/", "/servizi-online/": "/", "/home/": "/", "/cerca/": "/circolari/" };
for (const c of categorie) RIMANDI[`/category/${c.slug}/`] = "/circolari/";
for (const [da, a] of Object.entries(RIMANDI)) {
	const verso = `${"../".repeat(da.split("/").length - 2)}${a.slice(1)}${ANTEPRIMA ? "index.html" : ""}`;
	scrivi(path.join(da, "index.html"), `<!doctype html><html lang="it"><meta charset="utf-8"><title>Emvas</title><link rel="canonical" href="${U}${a}"><meta name="robots" content="noindex"><script>location.replace("${verso}"+location.search)</script><meta http-equiv="refresh" content="0; url=${verso}"><p><a href="${verso}">Continua</a></p></html>`);
}

const x = (t) => M.e(t);
scrivi("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${daMappa.map(([p, d]) => `<url><loc>${x(U + p)}</loc>${d ? `<lastmod>${d.slice(0, 10)}</lastmod>` : ""}</url>`).join("\n")}\n</urlset>\n`);
scrivi("robots.txt", sito.pubblicato ? `User-agent: *\nAllow: /\n\nSitemap: ${U}/sitemap.xml\n` : "User-agent: *\nDisallow: /\n");
/** «2026-12-20 00:52» a Roma → l'istante, con l'ora legale quando c'è. */
function istante(d) {
	const [giorno, ora = "09:00"] = d.split(" ");
	const scarto = new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Rome", timeZoneName: "longOffset" }).formatToParts(new Date(`${giorno}T${ora}:00Z`)).find((x) => x.type === "timeZoneName").value.slice(3);
	return new Date(`${giorno}T${ora}:00${scarto || "Z"}`);
}
scrivi("feed.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>Emvas, circolari</title><link>${U}/circolari/</link><description>${x(studio.descrizione)}</description><language>it</language>\n${articoli.slice(0, 30).map((a) => `<item><title>${x(a.titolo)}</title><link>${U}${a.indirizzo}</link><guid>${U}${a.indirizzo}</guid><pubDate>${istante(a.data).toUTCString()}</pubDate><description>${x(a.riassunto)}</description></item>`).join("\n")}\n</channel></rss>\n`);
// il podcast per le app (Apple Podcast, Spotify e le altre leggono questo file): ogni puntata con il suo audio.
// «podcast.email» in studio.json è l'indirizzo del titolare del podcast: Spotify ci manda il codice con cui si dimostra che
// il podcast è proprio; chiunque legga il file lo vede, e tolta la voce sparisce
if (sito.podcast) {
	const durata = (s) => [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((n) => String(n).padStart(2, "0")).join(":");
	scrivi("podcast.xml", `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd" xmlns:atom="http://www.w3.org/2005/Atom"><channel>
<title>Podcast Emvas</title><link>${U}/podcast/</link><atom:link href="${U}/podcast.xml" rel="self" type="application/rss+xml"/>
<description>Le notizie del giorno su fisco, lavoro e impresa e le circolari dello studio, da ascoltare. A cura di ${x(studio.nome)}, ${x(studio.qualifica.toLowerCase())}.</description>
<language>it</language><copyright>${x(studio.nome)}</copyright><itunes:author>Emvas</itunes:author><itunes:type>episodic</itunes:type><itunes:explicit>false</itunes:explicit>${/^[^@\s<>"]+@[^@\s<>"]+\.[a-z]{2,}$/i.test(studio.podcast?.email ?? "") ? `
<itunes:owner><itunes:name>Emvas</itunes:name><itunes:email>${x(studio.podcast.email)}</itunes:email></itunes:owner>` : ""}
<itunes:category text="Business"/><itunes:category text="News"><itunes:category text="Business News"/></itunes:category>
<itunes:image href="${U}/risorse/img/podcast.jpg"/><image><url>${U}/risorse/img/podcast.jpg</url><title>Podcast Emvas</title><link>${U}/podcast/</link></image>
${sito.podcast.puntate.slice(0, 300).map((p) => `<item><title>${x(p.titolo)}</title><link>${x(U + p.indirizzo)}</link><guid isPermaLink="false">emvas-podcast-${p.slug}-${p.data.slice(0, 4)}</guid><pubDate>${istante(p.data).toUTCString()}</pubDate><description>${x(p.descrizione)}</description><enclosure url="${x(U + p.audio)}" length="${p.peso}" type="audio/mpeg"/><itunes:duration>${durata(p.durata)}</itunes:duration><itunes:explicit>false</itunes:explicit></item>`).join("\n")}
</channel></rss>\n`);
}
// le ultime circolari per la piattaforma dello studio, che da qui sa che cosa c'è di nuovo e avvisa i clienti
scrivi("circolari.json", JSON.stringify(articoli.filter((a) => a.avviso && a.categorie.includes("circolari-di-studio")).slice(0, 100).map((a) => ({
	id: a.id, titolo: a.titolo, data: istante(a.data).toISOString(), numero: a.numero || null, testo: semplice(a.sommario || a.corpo.match(/<p>[\s\S]*?<\/p>/)?.[0] || a.corpo).slice(0, 600), indirizzo: U + a.indirizzo, pdf: a.pdf[0] ? U + a.pdf[0].indirizzo : null,
}))));
scrivi("404.html", relativi(M.cornice(sito, { percorso: "/404.html", titolo: "Pagina non trovata", indicizza: false }, M.nonTrovata()), "/", true));
scrivi(".nojekyll", "");

fs.cpSync(risorse, path.join(USCITA, "risorse"), { recursive: true });
if (!ANTEPRIMA && fs.existsSync(FILE)) fs.cpSync(FILE, USCITA, { recursive: true });

// Le immagini di anteprima. Ognuna costa qualche centesimo di secondo: quelle già disegnate con lo stesso nome (stesso testo,
// stesso disegno) si riprendono dalla cartella .anteprime, che resta sul computer di chi prova e non entra nell'archivio.
if (daDisegnare.size) {
	const tenute = path.join(QUI, ".anteprime");
	fs.mkdirSync(tenute, { recursive: true }); fs.mkdirSync(path.join(USCITA, "anteprime"), { recursive: true });
	for (const [rel, v] of daDisegnare) {
		const f = path.join(tenute, path.basename(rel));
		if (!fs.existsSync(f)) { fs.writeFileSync(`${f}.parte`, disegna(v)); fs.renameSync(`${f}.parte`, f); }
		fs.copyFileSync(f, path.join(USCITA, rel));
	}
	const servono = new Set([...daDisegnare.keys()].map((r) => path.basename(r)));
	for (const f of fs.readdirSync(tenute)) if (!servono.has(f)) fs.rmSync(path.join(tenute, f));
}

// un PDF o un'immagine che non c'è si vede subito qui, non dai visitatori
if (!ANTEPRIMA) {
	const chiesti = new Set();
	for (const a of articoli) {
		a.pdf.forEach((p) => chiesti.add(p.percorso));
		for (const m of `${a.sommario}${a.corpo}`.matchAll(/(?:href|src)="(\/(?:wp-content|documenti)\/[^"]+)"/g)) chiesti.add(decodeURI(m[1].replace(/&amp;/g, "&")));
	}
	const mancano = [...chiesti].filter((p) => !fs.existsSync(path.join(FILE, p)));
	if (mancano.length) console.warn(`Mancano ${mancano.length} file su ${chiesti.size}, per esempio:\n  ${mancano.slice(0, 5).join("\n  ")}`);
}
if (errori.length) {
	console.error(`Contenuti da correggere:\n  ${errori.join("\n  ")}`);
	process.exit(1);
}
console.log(`${articoli.length} articoli, ${sito.notizie?.elenco.length ?? 0} notizie, ${daMappa.length} pagine in ${path.relative(process.cwd(), USCITA) || "."}${sito.pubblicato ? "" : " (non indicizzato dai motori di ricerca)"}`);
