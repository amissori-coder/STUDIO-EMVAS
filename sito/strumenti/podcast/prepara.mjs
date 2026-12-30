#!/usr/bin/env node
// Prepara una puntata del podcast per il sito:
//   node strumenti/podcast/prepara.mjs /percorso/Podcast_Emvas_2026-12-29.m4a 2026-12-29
//   node strumenti/podcast/prepara.mjs /percorso/audio.m4a 2026-12-18 --circolare=55      (il podcast di una circolare)
// Controlla che il file sia un audio vero, lo porta a MP3 mono a 64 kbps (voce chiara, un terzo di peso in meno, si
// sente in ogni browser e in ogni app di podcast), lo mette in file/podcast/ANNO/ e scrive la scheda della puntata in
// contenuti/podcast/ANNO/, con durata e peso letti dal file. Serve ffmpeg (con ffprobe). Il file originale non si tocca
// e non entra nell'archivio. Con --titolo="…" si cambia il titolo proposto; rifatta sulla stessa data, sostituisce.
import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";

const QUI = path.join(import.meta.dirname, "../.."), argomenti = process.argv.slice(2);
const opzione = (n) => argomenti.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3);
const [origine, giorno] = argomenti.filter((a) => !a.startsWith("--"));
const circolare = opzione("circolare"), MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
const fermo = (testo) => { console.error(`NON PREPARATO: ${testo}`); process.exit(1); };

if (!origine || !/^\d{4}-\d{2}-\d{2}$/.test(giorno ?? "") || Number.isNaN(Date.parse(giorno))) fermo("uso: node strumenti/podcast/prepara.mjs file-audio AAAA-MM-GG [--circolare=numero] [--titolo=…]");
if (circolare !== undefined && !/^\d{1,3}$/.test(circolare)) fermo("--circolare vuole il numero della circolare, per esempio --circolare=55");
if (!fs.existsSync(origine)) fermo(`non trovo ${origine}`);
if (giorno > new Date(Date.now() + 36e5 * 26).toISOString().slice(0, 10)) fermo(`la data ${giorno} è nel futuro`);

const esegui = (programma, parametri) => { try { return execFileSync(programma, parametri, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 26 }); } catch (e) { return fermo(e.code === "ENOENT" ? `manca ${programma}: serve ffmpeg` : `${programma} non è riuscito: ${String(e.stderr ?? e.message).trim().split("\n").at(-1)}`); } };
const misura = (file) => JSON.parse(esegui("ffprobe", ["-v", "error", "-show_entries", "format=duration,bit_rate:stream=codec_type,codec_name,channels", "-of", "json", file]));

// 0. il podcast di una circolare vuole la circolare già nell'archivio: da lì prende il titolo
let dellaCircolare = "";
if (circolare) {
	const cartella = path.join(QUI, "contenuti/articoli", giorno.slice(0, 4));
	for (const f of fs.existsSync(cartella) ? fs.readdirSync(cartella).filter((x) => x.endsWith(".html")) : []) {
		const testa = fs.readFileSync(path.join(cartella, f), "utf8").split(/^---\s*$/m)[1] ?? "";
		if (new RegExp(`^numero:\\s*${Number(circolare)}\\s*$`, "m").test(testa)) dellaCircolare = /^titolo:\s*(.*)$/m.exec(testa)?.[1].trim() ?? "";
	}
	if (!dellaCircolare) fermo(`la circolare n. ${circolare}/${giorno.slice(0, 4)} non è nell'archivio: prima si scrive l'articolo della circolare, poi si prepara il suo podcast, e si pubblicano insieme`);
}

// 1. è davvero un audio, di una durata sensata
const prima = misura(origine), traccia = prima.streams?.find((s) => s.codec_type === "audio"), durata = Number(prima.format?.duration);
if (!traccia) fermo("nel file non c'è una traccia audio");
if (!(durata >= 30)) fermo(`dura ${Math.round(durata || 0)} secondi: troppo poco per una puntata`);
if (durata > 3 * 3600) fermo("dura più di tre ore: non sembra una puntata");
// quasi tutto silenzio vuol dire un file uscito male: ffmpeg lo misura
const volume = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", origine, "-vn", "-af", "volumedetect", "-f", "null", "-"], { encoding: "utf8", maxBuffer: 1 << 26 }).stderr ?? ""; // ffmpeg scrive le misure tra gli avvisi
const medio = Number(/mean_volume:\s*(-?[\d.]+) dB/.exec(volume)?.[1]);
if (!(medio > -50)) fermo(`il volume medio è ${medio} dB: il file sembra muto`);

// 2. MP3 mono a 64 kbps, senza le etichette dell'originale
const anno = giorno.slice(0, 4), nome = circolare ? `circolare-${circolare}` : giorno, audio = path.join(QUI, "file/podcast", anno, `${nome}.mp3`), scheda = path.join(QUI, "contenuti/podcast", anno, `${nome}.html`);
fs.mkdirSync(path.dirname(audio), { recursive: true });
fs.mkdirSync(path.dirname(scheda), { recursive: true });
const provvisorio = `${audio}.parte.mp3`;
esegui("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-i", origine, "-vn", "-map_metadata", "-1", "-c:a", "libmp3lame", "-b:a", "64k", "-ac", "1", "-ar", "44100", "-write_xing", "1", "-id3v2_version", "3", "-metadata", "artist=Emvas", "-metadata", `album=Podcast Emvas`, provvisorio]);
const dopo = misura(provvisorio), nuova = Number(dopo.format?.duration);
if (!(Math.abs(nuova - durata) < 2)) { fs.rmSync(provvisorio, { force: true }); fermo(`dopo la conversione dura ${Math.round(nuova)} secondi invece di ${Math.round(durata)}`); }
fs.renameSync(provvisorio, audio);

// 3. la scheda: quello che il sito non può sapere da solo
const [, m, g] = giorno.split("-").map(Number), inLettere = `${g === 1 ? "1°" : g} ${MESI[m - 1]} ${anno}`;
const titolo = opzione("titolo") ?? (circolare ? `Circolare n. ${circolare}/${anno} – ${dellaCircolare}` : `Le notizie del ${inLettere}`);
const peso = fs.statSync(audio).size, vecchia = fs.existsSync(scheda) ? fs.readFileSync(scheda, "utf8") : "", note = vecchia.split(/^---\s*$/m).slice(2).join("---").trim();
fs.writeFileSync(scheda, `---\ntitolo: ${titolo}\ndata: ${giorno}\naudio: /podcast/${anno}/${nome}.mp3\ndurata: ${Math.round(nuova)}\npeso: ${peso}\n${circolare ? `circolare: ${circolare}\n` : ""}---\n${note ? `${note}\n` : ""}`);
console.log(`Puntata pronta: ${path.relative(QUI, audio)} · ${Math.floor(nuova / 60)} min ${String(Math.round(nuova % 60)).padStart(2, "0")} s · ${(peso / 1048576).toFixed(1)} MB (l'originale ne pesava ${(fs.statSync(origine).size / 1048576).toFixed(1)}) · scheda ${path.relative(QUI, scheda)}`);
