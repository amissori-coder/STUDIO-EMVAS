/* Prove del motore di ricerca sull'archivio vero: node prova-cerca.mjs [cartella del sito generato]
   1 casi scritti a mano, 2 controllo indipendente: per un campione di norme, date e parole il motore deve trovare
   tutte e sole le circolari in cui compaiono, comunque la domanda sia scritta. */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const M = createRequire(import.meta.url)("./risorse/cerca.js");
const sito = path.resolve(process.argv[2] ?? path.join(import.meta.dirname, "pubblico")), testi = path.join(sito, "risorse/testi");
const A = [], EMVAS = { testi: (x) => A.push(...x.map(M.prepara)), parole: M.parole };
// solo i testi delle circolari (un file per anno e il loro dizionario): quelli delle notizie sono un archivio a parte,
// con le sue prove in strumenti/notizie/prova.mjs
for (const f of fs.readdirSync(testi).filter((f) => /^(?:\d{4}|parole)\.js$/.test(f))) new Function("EMVAS", fs.readFileSync(path.join(testi, f), "utf8"))(EMVAS);
const interi = new Map(A.map((a) => [a.slug, [a.piano, ...a.parti.flatMap((p) => [p.pianoTitolo, p.piano])].join("\n")]));
const cerca = (q) => M.cerca(q, A).trovati, slug = (q) => new Set(cerca(q).map((x) => x.articolo.slug));
const errori = [];
let prove = 0;
const vero = (ok, testo) => { prove++; if (!ok) errori.push(testo); };
const uguali = (a, b) => a.size === b.size && [...a].every((x) => b.has(x));
const stesse = (...qq) => { const [prima, ...altre] = qq.map(slug); vero(prima.size > 0, `«${qq[0]}» non trova niente`); altre.forEach((x, i) => vero(uguali(prima, x), `«${qq[0]}» (${prima.size}) e «${qq[i + 1]}» (${x.size}) danno risultati diversi`)); };
const diverse = (a, b) => vero(!uguali(slug(a), slug(b)), `«${a}» e «${b}» non devono dare gli stessi risultati`);
const primo = (q, re, livello) => { const x = cerca(q)[0]; vero(x && re.test(`${x.articolo.data} ${x.articolo.numero} ${x.articolo.titolo}`) && (!livello || x.livello === livello), `«${q}»: primo risultato «${x?.articolo.titolo ?? "nessuno"}» (livello ${x?.livello})`); };
const solo = (q, re) => { const r = cerca(q); vero(r.length && r.every((x) => re.test(interi.get(x.articolo.slug))), `«${q}» trova anche testi che non c'entrano`); };

// 1. Una norma, una data, un importo si possono scrivere come si vuole.
stesse("DL 104/2023", "D.L. 104/2023", "dl n. 104/2023", "D.L. n. 104 del 2023", "DL 10.8.2023 n. 104", "decreto-legge 104/2023", "decreto legge 10 agosto 2023 n. 104", "DL 104/23");
stesse("DLgs. 74/2000", "d.lgs. 74/2000", "D. Lgs. n. 74 del 2000", "decreto legislativo 74/2000", "DLgs. 10.3.2000 n. 74");
stesse("DPR 633/72", "D.P.R. 633/1972", "dpr n. 633 del 1972");
stesse("L. 190/2014", "legge 190/2014", "legge n. 190 del 2014", "L. 23.12.2014 n. 190");
stesse("16.12.2025", "16/12/2025", "16 dicembre 2025");
stesse("5000", "5.000", "5.000,00", "€ 5.000");
stesse("10%", "10 %", "10 per cento");
stesse("art. 119", "articolo 119", "art 119", "ART. 119");
stesse("art. 10-ter", "art. 10 ter", "articolo 10ter");
stesse("detrazione", "detrazioni", "DETRAZIONE");
stesse("regime forfetario", "regime forfettario", "regimi forfetari");
stesse("TFR", "trattamento di fine rapporto", "t.f.r.");
stesse("affitti brevi", "locazioni brevi");
stesse("società", "SOCIETÀ");
// Quello che non deve confondere.
diverse("DL 104/2023", "DL 104/2020");
diverse("art. 36", "art. 36-ter");
diverse("detrazione", "detrarre");
diverse("dati", "date");
diverse("imposta", "imposto");
solo("TARI", /(?<![a-z])tari(?![a-z])/);
solo("“regime forfetario”", /regime\s+forfetario/);
solo("rottam*", /rottam/);
solo("110%", /110(?:,0+)?\s?(?:%|per\s?cento)/);
{ const con = slug("IMU"), senza = slug("IMU -agricoli"); vero(senza.size && senza.size < con.size && [...senza].every((s) => con.has(s) && !/(?<![a-z])agricol[oi](?![a-z])/.test(interi.get(s))), "«IMU -agricoli» non esclude"); }
// Il risultato atteso sta in cima.
primo("circolare 12/2025", /^2025.* 12 /, 6);
primo("circolare n. 32 del 2019", /^2019.* 32 /, 6);
primo("DL 104/2023", /^2023.*DL 10\.8\.2023 n\. 104/, 5);
primo("legge di bilancio 2026", /^2026-01.*Legge di bilancio 2026/, 5);
primo("pec amministratori", /PEC per gli amministratori/, 5);
primo("omaggi 2023", /^2023.*omaggi/, 5);
primo("ires premiale", /IRES premiale/, 5);
primo("rottamazione quinquies", /quinquies/i, 5);
// Parole sbagliate e domande senza risposta.
vero(M.leggi("detrazzione").unita[0].forse === "detrazione", "«detrazzione» non suggerisce «detrazione»");
vero(M.leggi("superbunus").unita[0].forse === "superbonus", "«superbunus» non suggerisce «superbonus»");
vero(!cerca("pippo").length, "«pippo» trova qualcosa");
vero(!cerca("DL 9999/2023").length, "«DL 9999/2023» trova qualcosa");
vero(M.senzaUna("superbonus pippo", A)[0]?.resta === "superbonus", "senza risultati non propone la domanda più corta");
for (const q of ["", "   ", "\"", "“", "-", "*", "art.", "(", "\\", "[a", "a".repeat(300), "1/2/3/4", "%", "€", "n.", "dl", "-imu"]) { try { cerca(q); prove++; } catch (e) { errori.push(`«${q}» manda in errore il motore: ${e.message}`); } }
// Il testo piatto deve essere lungo quanto l'originale, altrimenti l'evidenziatore si sposta.
for (const a of A) for (const p of a.parti) if (p.piano.length !== p.testo.length || p.pianoTitolo.length !== p.titolo.length) errori.push(`${a.slug}: testo e copia di ricerca hanno lunghezze diverse`);

// 2. Controllo indipendente su un campione che cambia con l'archivio.
const raccogli = (re, chiave) => { const N = new Map(); for (const [s, t] of interi) for (const m of t.matchAll(re)) { const k = chiave(m); if (k) (N.get(k) ?? N.set(k, new Set()).get(k)).add(s); } return [...N]; };
const contiene = (q, attesi) => { const t = slug(q); vero([...attesi].every((s) => t.has(s)), `«${q}»: mancano ${[...attesi].filter((s) => !t.has(s)).slice(0, 3).join(", ")}`); };
const anno = (y) => (y.length === 4 ? y : (y > 40 ? "19" : "20") + y);
raccogli(/(?<![a-z0-9.])(dl|dlgs\.?|dpr) (?:\d{1,2}\.\d{1,2}\.(\d{4}) n\. (\d+)|(\d+)\/(\d{4}|\d{2}))(?!\d)/g, (m) => `${m[1]} ${m[3] ?? m[4]}/${anno(m[2] ?? m[5])}`).filter((_, i) => i % 6 === 0).forEach(([k, s]) => contiene(k, s));
raccogli(/(?<![\d.,/])(\d{1,2})\.(\d{1,2})\.(\d{4})(?!\d)/g, (m) => (m[1] > 0 && m[1] < 32 && m[2] > 0 && m[2] < 13 ? `${Number(m[1])}.${Number(m[2])}.${m[3]}` : "")).filter((_, i) => i % 15 === 0).forEach(([k, s]) => contiene(k, s));
raccogli(/(?<![a-z0-9])[a-z]{4,}(?![a-z0-9])/g, (m) => m[0]).filter((_, i) => i % 90 === 0).forEach(([w, s]) => { const u = M.leggi(w).unita[0]; if (u?.tipo === "parola") { contiene(w, s); solo(w, new RegExp(`(?<![a-z0-9])(?:${u.forme.join("|")}|${w.split("").join("\\.\\s?")})(?![a-z0-9])`)); } });

console.log(errori.length ? `${errori.length} errori su ${prove} prove\n${errori.slice(0, 30).join("\n")}` : `Ricerca: ${prove} prove su ${A.length} pubblicazioni, tutto a posto`);
process.exit(errori.length ? 1 : 0);
