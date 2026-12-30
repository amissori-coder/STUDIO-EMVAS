#!/usr/bin/env node
// Il podcast è a posto? node strumenti/podcast/prova.mjs [radice dell'archivio] (dopo genera.mjs)
// Parte dalle schede in contenuti/podcast e pretende, per ognuna: l'audio in file/podcast, del peso scritto e fatto come
// un MP3; il lettore nella pagina del podcast e in quella del suo giorno (o della sua circolare); la voce nel file per
// le app (podcast.xml) con lo stesso audio. Non usa niente di genera.mjs. Avvisa, senza fermare niente, quando gli
// audio pesano troppo per restare nel sito.
import fs from "node:fs";
import path from "node:path";

const radice = path.resolve(process.argv[2] ?? path.join(import.meta.dirname, "../..")), sito = path.join(radice, "pubblico");
const oggi = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
const errori = [], avvisi = [];
const leggi = (...f) => { try { return fs.readFileSync(path.join(...f), "utf8"); } catch { return ""; } };
const htmlIn = (d) => (fs.existsSync(d) ? fs.readdirSync(d, { recursive: true }).map(String).filter((f) => f.endsWith(".html")) : []);
const voce = (testo, nome) => new RegExp(`^${nome}:\\s*(.*)$`, "m").exec(testo.split(/^---\s*$/m)[1] ?? "")?.[1].trim() ?? "";

const schede = htmlIn(path.join(radice, "contenuti/podcast")).map((f) => {
	const testo = leggi(radice, "contenuti/podcast", f);
	return { scheda: f, nome: path.basename(f, ".html"), titolo: voce(testo, "titolo"), data: voce(testo, "data"), audio: voce(testo, "audio"), durata: Number(voce(testo, "durata")), peso: Number(voce(testo, "peso")), circolare: Number(voce(testo, "circolare")) || 0 };
}).filter((p) => p.data && p.data <= oggi);

let pesoTotale = 0;
if (schede.length && !fs.existsSync(path.join(sito, "index.html"))) errori.push("manca la cartella pubblico: prima va eseguito genera.mjs");
else if (schede.length) {
	const elenco = leggi(sito, "podcast", "index.html"), perApp = leggi(sito, "podcast.xml");
	if (!elenco.includes("<h1")) errori.push("manca la pagina /podcast/");
	if (!perApp.startsWith("<?xml") || !perApp.includes("<itunes:image") || !perApp.trimEnd().endsWith("</rss>")) errori.push("podcast.xml, il file per le app, manca o è incompleto");
	// la copertina per le app: un JPEG quadrato di almeno 1400 punti
	const copertina = fs.existsSync(path.join(sito, "risorse/img/podcast.jpg")) ? fs.readFileSync(path.join(sito, "risorse/img/podcast.jpg")) : null;
	let lato = null;
	for (let i = 2; copertina && i < copertina.length - 9; ) { if (copertina[i] !== 0xff) break; const tipo = copertina[i + 1], lunga = copertina.readUInt16BE(i + 2); if (tipo >= 0xc0 && tipo <= 0xc2) { lato = [copertina.readUInt16BE(i + 7), copertina.readUInt16BE(i + 5)]; break; } i += 2 + lunga; }
	// l'indirizzo del titolare, se studio.json ne indica uno: è quello a cui Spotify manda il codice di verifica
	const email = (() => { try { return JSON.parse(leggi(radice, "contenuti/studio.json")).podcast?.email ?? ""; } catch { return ""; } })();
	if (email && !perApp.includes(`<itunes:owner><itunes:name>Emvas</itunes:name><itunes:email>${email}</itunes:email></itunes:owner>`)) errori.push(`podcast.xml non porta l'indirizzo del titolare scritto in studio.json (${email})`);
	// dove il podcast è iscritto: se studio.json indica Spotify o Apple Podcast, la pagina porta lì
	const iscritto = (() => { try { const p = JSON.parse(leggi(radice, "contenuti/studio.json")).podcast ?? {}; return [p.spotify, p.apple].filter(Boolean); } catch { return []; } })();
	for (const u of iscritto) if (!elenco.includes(`href="${u}"`)) errori.push(`la pagina /podcast/ non porta a ${u}, che studio.json indica`);
	// il riquadro che si apre sotto la striscia porta al podcast dentro il sito; Spotify e Apple Podcast stanno invece in ogni notizia
	const tutte = fs.readdirSync(sito, { recursive: true }).map(String).filter((f) => f.endsWith(".html"));
	const riquadro = (f) => leggi(sito, f).match(/<div class="striscia-tutte"[\s\S]*?<\/section>/)?.[0];
	const senza = tutte.filter((f) => { const r = riquadro(f); return r && !(/href="[^"]*(podcast\/|#podcast)"/.test(r) && !/spotify|apple\.com/.test(r)); });
	if (senza.length) errori.push(`il riquadro sotto la striscia deve portare al podcast del sito, e solo a quello: ${senza.length} pagine, per esempio ${senza[0]}`);
	const notizie = tutte.filter((f) => /^notizie\/\d{4}-\d{2}-\d{2}-[^/]+\/index\.html$/.test(f));
	const mute = notizie.filter((f) => !iscritto.every((u) => leggi(sito, f).includes(`href="${u}"`)));
	if (mute.length) errori.push(`notizie che non portano a Spotify e Apple Podcast: ${mute.length}, per esempio ${mute[0]}`);
	if (!email && perApp.includes("<itunes:owner>")) errori.push("podcast.xml porta un indirizzo email che studio.json non indica");
	if (!lato || lato[0] !== lato[1] || lato[0] < 1400) errori.push(`la copertina risorse/img/podcast.jpg deve essere quadrata, di almeno 1400 punti${lato ? ` (è ${lato[0]}×${lato[1]})` : ""}`);

	for (const p of schede) {
		const dove = `contenuti/podcast/${p.scheda}`;
		if (!p.titolo || !/^\/podcast\/\d{4}\/[a-z0-9-]+\.mp3$/.test(p.audio) || !(p.durata >= 30) || !(p.peso > 0)) { errori.push(`${dove}: scheda incompleta (titolo, audio, durata, peso)`); continue; }
		const file = path.join(radice, "file", p.audio), inSito = path.join(sito, p.audio);
		if (!fs.existsSync(file)) { errori.push(`${dove}: manca file${p.audio}`); continue; }
		const byte = fs.statSync(file).size, inizio = Buffer.alloc(3);
		fs.readSync(fs.openSync(file, "r"), inizio, 0, 3, 0);
		pesoTotale += byte;
		if (byte !== p.peso) errori.push(`${dove}: l'audio pesa ${byte} byte, la scheda dice ${p.peso} (rifare strumenti/podcast/prepara.mjs)`);
		if (inizio.toString("latin1") !== "ID3" && !(inizio[0] === 0xff && (inizio[1] & 0xe0) === 0xe0)) errori.push(`${dove}: file${p.audio} non è un MP3`);
		// a 64 kbps un secondo pesa 8000 byte: una durata molto diversa vuol dire scheda o file sbagliati
		if (Math.abs(byte / 8000 - p.durata) > p.durata * 0.2 + 5) errori.push(`${dove}: durata (${p.durata} s) e peso (${byte} byte) non vanno d'accordo`);
		if (!fs.existsSync(inSito) || fs.statSync(inSito).size !== byte) errori.push(`${p.audio} non è arrivato nel sito`);
		const lettore = new RegExp(`data-lettore[^>]*>\\s*<audio[^>]*\\bsrc="[^"]*${p.audio.slice(1).replace(/[.]/g, "\\.")}"`);
		if (!lettore.test(elenco)) errori.push(`la puntata ${p.nome} non ha il lettore nella pagina /podcast/`);
		// nella pagina di quello che racconta: il giorno delle notizie, se quel giorno ha notizie, o la circolare
		if (!p.circolare) {
			const delGiorno = leggi(sito, "notizie", p.data, "index.html");
			if (delGiorno && !(lettore.test(delGiorno) && delGiorno.includes('id="podcast"'))) errori.push(`la pagina delle notizie del ${p.data} non ha il suo podcast`);
		}
		const nelFile = new RegExp(`<enclosure url="[^"]*${p.audio.replace(/[.]/g, "\\.")}" length="${p.peso}" type="audio/mpeg"/>`);
		if (!nelFile.test(perApp)) errori.push(`la puntata ${p.nome} manca in podcast.xml, o con un audio diverso`);
	}
	// ogni circolare con una puntata la mostra: lo si vede dal collegamento che la pagina del podcast le fa
	const circolari = schede.filter((p) => p.circolare);
	for (const p of circolari) if (!new RegExp(`id="${p.nome}"`).test(elenco) && !elenco.includes(p.audio.slice(1))) errori.push(`la puntata della circolare n. ${p.circolare} non è nell'elenco`);
	// ai clienti non parte niente: il podcast non entra tra le circolari che la piattaforma legge
	if (leggi(sito, "circolari.json").includes("/podcast/")) errori.push("in circolari.json ci sono puntate del podcast: la piattaforma potrebbe scrivere ai clienti");
	// lo spazio: il sito pubblicato non può superare 1 GB, e ogni puntata pesa circa 6 MB
	const mega = Math.round(pesoTotale / 1048576);
	if (mega > 450) avvisi.push(`gli audio pesano ${mega} MB: prima dei 600 vanno spostati su uno spazio a parte o vanno tolti i più vecchi (dirlo al titolare)`);
}

for (const e of errori.slice(0, 20)) console.error(`KO  ${e}`);
for (const a of avvisi) console.log(`ATTENZIONE  ${a}`);
console.log(`Podcast: ${schede.length} ${schede.length === 1 ? "puntata" : "puntate"}, ${(pesoTotale / 1048576).toFixed(1)} MB di audio, ${errori.length ? `errori: ${errori.length}` : "tutto a posto"}`);
process.exit(errori.length ? 1 : 0);
