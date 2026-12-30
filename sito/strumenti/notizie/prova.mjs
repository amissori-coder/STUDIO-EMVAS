#!/usr/bin/env node
// Le notizie del giorno ci sono davvero? node strumenti/notizie/prova.mjs [radice dell'archivio] (dopo genera.mjs)
// Il 29 dicembre 2026 una modifica fatta su una copia vecchia di genera.mjs, modelli.mjs, sito.css e sito.js ha tolto dal sito
// tutte le notizie, e le altre prove passavano lo stesso: guardano le pagine che ci sono, non quelle che mancano. Questa parte dai
// file in contenuti/ e pretende le loro pagine. Non usa niente di genera.mjs, così non si guasta insieme a lui.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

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
	// la sezione ha due parti: il nastro che scorre e, dopo, il riquadro con tutte le notizie che si apre sotto il mouse
	const striscia = (pagina) => pagina.match(/<section class="striscia"[\s\S]*?<\/section>/)?.[0] ?? "";
	const nastro = (pagina) => striscia(pagina).split('<div class="striscia-tutte"')[0];
	const riquadro = (pagina) => striscia(pagina).split('<div class="striscia-tutte"')[1] ?? "";
	const pagine = htmlIn(sito).filter((f) => !leggi(sito, f).includes('http-equiv="refresh"'));
	const senza = pagine.filter((f) => !sue.every((n) => porta(nastro(leggi(sito, f)), n)));
	if (senza.length) errori.push(`pagine senza la striscia delle notizie del ${ultimo}: ${senza.length}, per esempio ${senza.includes("index.html") ? "la pagina iniziale" : senza[0]}`);
	for (const f of ["sito.css", "sito.js"]) if (!leggi(sito, "risorse", f).includes("striscia")) errori.push(`risorse/${f} non conosce più la striscia delle notizie`);
	const senzaRiquadro = pagine.filter((f) => !sue.every((n) => porta(riquadro(leggi(sito, f)), n)));
	if (senzaRiquadro.length) errori.push(`pagine dove il riquadro sotto la striscia non ha tutte le notizie del ${ultimo}: ${senzaRiquadro.length}, per esempio ${senzaRiquadro.includes("index.html") ? "la pagina iniziale" : senzaRiquadro[0]}`);
	const nelGiro = pagine.filter((f) => { const r = riquadro(leggi(sito, f)); return r && (r.match(/<a /g) ?? []).length !== (r.match(/<a [^>]*tabindex="-1"/g) ?? []).length; });
	if (nelGiro.length) errori.push(`il riquadro sotto la striscia è un doppione e deve restare fuori dal giro della tastiera: ${nelGiro.length} pagine, per esempio ${nelGiro[0]}`);
	if (!/\.striscia:hover[^{]*\.striscia-tutte\{[^}]*visibility:visible/.test(leggi(sito, "risorse", "sito.css"))) errori.push("risorse/sito.css non apre più il riquadro con tutte le notizie al passaggio del mouse");
}

// 3 bis. il giornale da cui partono le notizie non si nomina: il titolare ha chiesto il 30 dicembre 2026 di toglierne ogni
//    riferimento. Né nelle impostazioni, né nelle notizie scritte, né nelle loro pagine, né nei testi per la ricerca, né nel podcast.
const GIORNALE = /eutekne/i;
if (GIORNALE.test(leggi(radice, "contenuti/studio.json"))) errori.push("contenuti/studio.json nomina di nuovo la fonte delle notizie: la voce notizie.fonte non va rimessa");
const nominano = htmlIn(path.join(radice, "contenuti/notizie")).filter((f) => GIORNALE.test(leggi(radice, "contenuti/notizie", f)));
if (nominano.length) errori.push(`notizie che nominano il giornale nel testo: ${nominano.length}, per esempio ${nominano.at(-1)}`);
const puntateCheNominano = htmlIn(path.join(radice, "contenuti/podcast")).filter((f) => GIORNALE.test(leggi(radice, "contenuti/podcast", f)));
if (puntateCheNominano.length) errori.push(`schede del podcast che nominano il giornale: ${puntateCheNominano.join(", ")}`);
const pagineCheNominano = htmlIn(path.join(sito, "notizie")).filter((f) => GIORNALE.test(leggi(sito, "notizie", f)));
if (pagineCheNominano.length) errori.push(`pagine delle notizie che nominano il giornale: ${pagineCheNominano.length}, per esempio notizie/${pagineCheNominano[0]}`);
for (const f of ["index.html", "podcast/index.html", "podcast.xml", "feed.xml", "circolari.json"]) if (GIORNALE.test(leggi(sito, f))) errori.push(`${f} nomina il giornale`);
const testiCheNominano = (fs.existsSync(path.join(sito, "risorse/testi")) ? fs.readdirSync(path.join(sito, "risorse/testi")) : []).filter((f) => /notizie/.test(f) && GIORNALE.test(leggi(sito, "risorse/testi", f)));
if (testiCheNominano.length) errori.push(`i testi per la ricerca nelle notizie nominano il giornale: ${testiCheNominano.join(", ")}`);
// e in nessun'altra pagina o file di testo del sito: dal 30 dicembre 2026 il nome è stato tolto anche dalle vecchie circolari,
// dal profilo del titolare e dai PDF (testo, collegamenti nascosti, proprietà)
const ovunque = (fs.existsSync(sito) ? fs.readdirSync(sito, { recursive: true }).map(String) : []).filter((f) => /\.(html|xml|json|js|txt|css)$/.test(f) && GIORNALE.test(leggi(sito, f)));
if (ovunque.length) errori.push(`file del sito che nominano l'editore: ${ovunque.length}, per esempio ${ovunque[0]}`);
const contenutiCheNominano = fs.readdirSync(path.join(radice, "contenuti"), { recursive: true }).map(String).filter((f) => /\.(html|json|md)$/.test(f) && GIORNALE.test(leggi(radice, "contenuti", f)));
if (contenutiCheNominano.length) errori.push(`contenuti che nominano l'editore: ${contenutiCheNominano.length}, per esempio ${contenutiCheNominano[0]}`);

// 4. le notizie dei giorni passati si ritrovano: ogni giorno ha la sua pagina, da cui si va al giorno prima e a quello dopo;
//    il calendario dell'elenco porta ai giorni dell'ultimo mese; ogni notizia rimanda al suo giorno
const giorni = [...new Set(notizie.map((n) => n.slice(0, 10)))].sort(), delGiorno = new RegExp(`href="[^"]*notizie/(\\d{4}-\\d{2}-\\d{2})/"`, "g");
const versoGiorni = (pagina) => new Set([...pagina.matchAll(delGiorno)].map((m) => m[1]));
for (const [i, g] of giorni.entries()) {
	const pagina = leggi(sito, "notizie", g, "index.html"), sueDelGiorno = notizie.filter((n) => n.startsWith(`${g}-`)), vicini = pagina.match(/<nav class="vicini"[\s\S]*?<\/nav>/)?.[0] ?? "";
	if (!pagina.includes("<h1")) { errori.push(`manca la pagina del giorno ${g}`); continue; }
	if (!sueDelGiorno.every((n) => porta(pagina, n))) errori.push(`nella pagina del giorno ${g} mancano delle notizie`);
	for (const [altro, rel] of [[giorni[i - 1], "prev"], [giorni[i + 1], "next"]]) if (Boolean(altro) !== vicini.includes(`rel="${rel}"`) || (altro && !versoGiorni(vicini).has(altro))) errori.push(`dalla pagina del giorno ${g} non si passa bene al giorno ${rel === "prev" ? "prima" : "dopo"}`);
}

// 4 bis. niente notizie senza il loro podcast (titolare, 30 dicembre 2026), e lo stesso per le circolari del giro del mattino, quelle
//    con «avviso: no». Il 28 dicembre 2026 è di prima della regola. Che la puntata sia a posto lo guarda strumenti/podcast/prova.mjs
const REGOLA_PODCAST = "2026-12-29";
for (const g of giorni) if (g >= REGOLA_PODCAST && !leggi(radice, "contenuti/podcast", g.slice(0, 4), `${g}.html`)) errori.push(`le notizie del ${g} non hanno il loro podcast: escono insieme (ISTRUZIONI.md, punto 3 bis)`);
for (const f of htmlIn(articoli)) {
	const testa = leggi(articoli, f).split(/^---\s*$/m)[1] ?? "", numero = /^numero:\s*(\d+)/m.exec(testa)?.[1], giorno = /^data:\s*(\S+)/m.exec(testa)?.[1] ?? "";
	if (/^avviso:\s*no\s*$/m.test(testa) && giorno >= REGOLA_PODCAST && giorno <= oggi && !leggi(radice, "contenuti/podcast", giorno.slice(0, 4), `circolare-${numero}.html`)) errori.push(`la circolare ${path.basename(f, ".html")} non ha il suo podcast: escono insieme (ISTRUZIONI.md, punto 3 bis)`);
}
if (giorni.length) {
	const elenco = leggi(sito, "notizie", "index.html"), calendario = elenco.match(/<div class="calendario">[\s\S]*?<\/table>/)?.[0] ?? "", ultimoMese = giorni.at(-1).slice(0, 7);
	const fuori = giorni.filter((g) => g.startsWith(ultimoMese) && !versoGiorni(calendario).has(g));
	if (fuori.length) errori.push(`nel calendario dell'elenco mancano dei giorni con notizie: ${fuori.length}, per esempio ${fuori.at(-1)}`);
	const senzaGiorno = notizie.filter((n) => !versoGiorni(leggi(sito, "notizie", n, "index.html")).has(n.slice(0, 10)));
	if (senzaGiorno.length) errori.push(`notizie che non rimandano alla pagina del loro giorno: ${senzaGiorno.length}, per esempio ${senzaGiorno.at(-1)}`);

	// 5. la ricerca nelle notizie: i testi ci sono tutti, divisi per mese, separati da quelli delle circolari, e il motore
	//    (lo stesso delle circolari) ritrova una notizia dal suo titolo
	const dati = JSON.parse((elenco.match(/<div id="ricerca" data-archivio="notizie" data-testi="([^"]*)"/)?.[1] ?? "{}").replace(/&quot;/g, '"')), mesi = [...new Set(giorni.map((g) => g.slice(0, 7)))];
	const attesi = ["parole-notizie", ...mesi.map((m) => `notizie-${m}`)].sort();
	if (Object.keys(dati).sort().join() !== attesi.join()) errori.push(`l'elenco delle notizie non indica i testi giusti per la ricerca: ${Object.keys(dati).join(", ") || "nessuno"}`);
	const diCircolari = leggi(sito, "circolari", "index.html").match(/data-testi="([^"]*)"/)?.[1] ?? "";
	if (diCircolari.includes("notizie")) errori.push("la ricerca nelle circolari carica anche i testi delle notizie");
	const motore = createRequire(import.meta.url)(path.join(radice, "risorse/cerca.js")), trovabili = [];
	const EMVAS = { testi: (x) => trovabili.push(...x.map(motore.prepara)), parole: motore.parole };
	for (const nome of attesi) { const testo = leggi(sito, "risorse/testi", `${nome}.js`); if (!testo) errori.push(`manca risorse/testi/${nome}.js`); else new Function("EMVAS", testo)(EMVAS); }
	const mancanti = notizie.filter((n) => !trovabili.some((a) => a.slug === `notizie/${n}`));
	if (mancanti.length) errori.push(`notizie che la ricerca non conosce: ${mancanti.length}, per esempio ${mancanti.at(-1)}`);
	const nonTrovate = trovabili.filter((a) => motore.cerca(`"${a.titolo.replace(/["“”«»]/g, " ")}"`, trovabili).trovati[0]?.articolo.slug !== a.slug);
	if (nonTrovate.length) errori.push(`notizie che la ricerca non ritrova dal loro titolo: ${nonTrovate.length}, per esempio «${nonTrovate.at(-1).titolo}»`);
}

for (const e of errori.slice(0, 20)) console.error(`KO  ${e}`);
if (errori.length > 20) console.error(`KO  e altri ${errori.length - 20}`);
if (errori.length) console.error("Se un file del sito è stato ricopiato da una versione vecchia, si riparte da origin/main e si rifà solo la propria modifica.");
console.log(`Notizie: ${notizie.length} scritte in ${giorni.length} giorni${inStriscia ? `, ${sue.length} nella striscia del ${ultimo}` : ", striscia spenta"}, ${errori.length ? `errori: ${errori.length}` : "tutto a posto"}`);
process.exit(errori.length ? 1 : 0);
