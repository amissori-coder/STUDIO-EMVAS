#!/usr/bin/env node
// Le notizie del giorno ci sono davvero? node strumenti/notizie/prova.mjs [radice dell'archivio] (dopo genera.mjs)
// Il 29 dicembre 2026 una modifica fatta su una copia vecchia di genera.mjs, modelli.mjs, sito.css e sito.js ha tolto dal sito
// tutte le notizie, e le altre prove passavano lo stesso: guardano le pagine che ci sono, non quelle che mancano. Questa parte dai
// file in contenuti/ e pretende le loro pagine. Non usa niente di genera.mjs, così non si guasta insieme a lui.
import fs from "node:fs";
import path from "node:path";

const radice = path.resolve(process.argv[2] ?? path.join(import.meta.dirname, "../..")), sito = path.join(radice, "pubblico");
const GIORNI_IN_STRISCIA = 7; // come in genera.mjs
const oggi = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
const errori = [];
const leggi = (...f) => { try { return fs.readFileSync(path.join(...f), "utf8"); } catch { return ""; } };
const htmlIn = (d) => (fs.existsSync(d) ? fs.readdirSync(d, { recursive: true }).map(String).filter((f) => f.endsWith(".html")) : []);
const porta = (pagina, slug) => new RegExp(`href="[^"]*notizie/${slug}/"`).test(pagina);

// 1. alla piattaforma, che da circolari.json può scrivere ai clienti, non arrivano notizie né circolari con «avviso: no»
const perPiattaforma = leggi(sito, "circolari.json");
if (!perPiattaforma) errori.push("manca circolari.json");
if (perPiattaforma.includes("/notizie/")) errori.push("in circolari.json ci sono notizie: la piattaforma potrebbe scrivere ai clienti");
if (leggi(sito, "feed.xml").includes("/notizie/")) errori.push("nel feed ci sono notizie");
const articoli = path.join(radice, "contenuti/articoli");
for (const f of htmlIn(articoli)) {
	const slug = path.basename(f, ".html").replace(/^\d{4}-\d{2}-\d{2}-/, "");
	if (/^avviso:\s*no\s*$/m.test(leggi(articoli, f).split(/^---\s*$/m)[1] ?? "") && perPiattaforma.includes(`/${slug}/"`)) errori.push(`${slug} ha «avviso: no» ma è in circolari.json: la piattaforma potrebbe scrivere ai clienti`);
}

// 2. ogni notizia scritta ha la sua pagina e si raggiunge dall'elenco del mese
const tutte = htmlIn(path.join(radice, "contenuti/notizie")).map((f) => path.basename(f, ".html")).sort();
const notizie = tutte.filter((n) => n.slice(0, 10) <= oggi);
if (!notizie.length) errori.push("in contenuti/notizie non c'è più nessuna notizia");
const senzaPagina = notizie.filter((n) => !leggi(sito, "notizie", n, "index.html").includes("<h1"));
if (senzaPagina.length) errori.push(`notizie senza la loro pagina: ${senzaPagina.length} su ${notizie.length}, per esempio ${senzaPagina.at(-1)}`);
const fuoriElenco = notizie.filter((n) => !senzaPagina.includes(n) && !porta(leggi(sito, "notizie", n.slice(0, 7), "index.html"), n));
if (fuoriElenco.length) errori.push(`notizie che mancano nell'elenco del loro mese: ${fuoriElenco.length}, per esempio ${fuoriElenco.at(-1)}`);

// 3. quelle dell'ultimo giorno scorrono sotto la testata di ogni pagina, con la grafica e il movimento della striscia
const ultimo = notizie.at(-1)?.slice(0, 10), sue = notizie.filter((n) => n.startsWith(`${ultimo}-`));
const inStriscia = ultimo && (Date.parse(oggi) - Date.parse(ultimo)) / 864e5 <= GIORNI_IN_STRISCIA;
if (inStriscia) {
	const striscia = (pagina) => pagina.match(/<section class="striscia"[\s\S]*?<\/section>/)?.[0] ?? "";
	const senza = htmlIn(sito).filter((f) => { const p = leggi(sito, f); return !p.includes('http-equiv="refresh"') && !sue.every((n) => porta(striscia(p), n)); });
	if (senza.length) errori.push(`pagine senza la striscia delle notizie del ${ultimo}: ${senza.length}, per esempio ${senza.includes("index.html") ? "la pagina iniziale" : senza[0]}`);
	for (const f of ["sito.css", "sito.js"]) if (!leggi(sito, "risorse", f).includes("striscia")) errori.push(`risorse/${f} non conosce più la striscia delle notizie`);
}

for (const e of errori.slice(0, 20)) console.error(`KO  ${e}`);
if (errori.length > 20) console.error(`KO  e altri ${errori.length - 20}`);
if (errori.length) console.error("Se un file del sito è stato ricopiato da una versione vecchia, si riparte da origin/main e si rifà solo la propria modifica.");
console.log(`Notizie: ${notizie.length} scritte${inStriscia ? `, ${sue.length} nella striscia del ${ultimo}` : ", striscia spenta"}, ${errori.length ? `errori: ${errori.length}` : "tutto a posto"}`);
process.exit(errori.length ? 1 : 0);
