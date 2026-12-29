// Prova dal vero di contatti, email a gruppi e circolari dal PDF, senza toccare Gmail, il sito né le persone vere:
// questo script fa da sito (quello vero, generato da una copia di sito/) e da GitHub (porta 4030), e da Google
// (consenso e invio da Gmail, porta 4035).
// La piattaforma va avviata puntando qui, con i dati demo e senza SMTP:
//   CIRCOLARI_SITO=http://127.0.0.1:4030 SITO_ARCHIVIO=prova/sito GITHUB_API_BASE=http://127.0.0.1:4030/_github \
//   GOOGLE_CLIENT_ID=finto GOOGLE_CLIENT_SECRET=finto \
//   GOOGLE_API_BASE=http://127.0.0.1:4035 SMTP_HOST= CRON_SECRET=prova ENABLE_CRON=false npm start
// Uso: BASE_URL=http://localhost:3000 CRON_SECRET=prova npx tsx scripts/e2e-contatti.ts
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chromium, type Page } from "playwright";
import { PrismaClient } from "@prisma/client";
import { accedi } from "./accesso-e2e";
import { ORA_FINE, ORA_INIZIO } from "../src/lib/circolari-regole";

try {
  process.loadEnvFile();
} catch {
  // nessun file .env
}

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const SITO = "http://127.0.0.1:4030";
const ADMIN = { email: process.env.ADMIN_EMAIL ?? "", password: process.env.ADMIN_PASSWORD ?? "" };
const SCHERMATE = process.env.SCHERMATE;
const exePath = fs.existsSync("/opt/pw-browsers/chromium") ? "/opt/pw-browsers/chromium" : undefined;
const prisma = new PrismaClient();
let errori = 0;

function verifica(ok: boolean, che: string, extra: unknown = "") {
  if (!ok) errori++;
  console.log(`${ok ? "OK " : "ERR"} ${che}${ok ? "" : ` ${JSON.stringify(extra)}`}`);
}

function corpoDi(req: http.IncomingMessage) {
  return new Promise<Buffer>((r) => {
    const pezzi: Buffer[] = [];
    req.on("data", (d: Buffer) => pezzi.push(d)).on("end", () => r(Buffer.concat(pezzi)));
  });
}

// --- il sito vero, generato da una copia dei suoi file, e il suo archivio su un GitHub finto ----------
const CHIAVE = "github_pat_prova_1234567890";
const ARCHIVIO = fs.mkdtempSync(path.join(os.tmpdir(), "sito-"));
const PUBBLICO = path.join(ARCHIVIO, "pubblico");
fs.cpSync("sito", ARCHIVIO, { recursive: true, filter: (f) => !["pubblico", "file"].includes(path.basename(f)) });
const studio = JSON.parse(fs.readFileSync(path.join(ARCHIVIO, "contenuti/studio.json"), "utf8")) as Record<string, unknown>;
fs.writeFileSync(path.join(ARCHIVIO, "contenuti/studio.json"), JSON.stringify({ ...studio, pubblicato: true, indirizzoSito: SITO, moduloAppuntamento: `${BASE}/api/contatto`, moduloIscrizione: "" }));
/** Quello che fa GitHub a ogni pubblicazione: genera il sito e lo controlla, altrimenti resta quello di prima. */
function rigenera() {
  execFileSync("node", ["genera.mjs"], { cwd: ARCHIVIO, stdio: "pipe" });
  execFileSync("node", ["prova.mjs", "--senza-file"], { cwd: ARCHIVIO, stdio: "pipe" });
}
const versione = (dati: Buffer) => createHash("sha1").update(`blob ${dati.length}\0`).update(dati).digest("hex");
const articoloNuovo = () => fs.globSync("contenuti/articoli/*/*nuovi-codici-tributo*.html", { cwd: ARCHIVIO });
const pdfNuovi = () => fs.globSync("file/**/*.pdf", { cwd: ARCHIVIO });
const pagina = (indirizzo: string) => fs.readFileSync(path.join(PUBBLICO, indirizzo, "index.html"), "utf8");

const TIPI: Record<string, string> = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".pdf": "application/pdf" };
const sito = http.createServer(async (req, res) => {
  const u = new URL(req.url ?? "/", SITO);
  const json = (stato: number, dati: unknown) => res.writeHead(stato, { "Content-Type": "application/json" }).end(JSON.stringify(dati));
  if (!u.pathname.startsWith("/_github/")) {
    let f = path.join(PUBBLICO, path.normalize(decodeURIComponent(u.pathname)));
    if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, "index.html");
    if (!fs.existsSync(f)) return res.writeHead(404).end();
    return res.writeHead(200, { "Content-Type": TIPI[path.extname(f)] ?? "application/octet-stream" }).end(fs.readFileSync(f));
  }
  const corpo = req.method === "GET" ? null : (JSON.parse((await corpoDi(req)).toString("utf8")) as { content: string; sha?: string; message?: string });
  if (req.headers.authorization !== `Bearer ${CHIAVE}`) return json(401, { message: "Bad credentials" });
  const p = decodeURIComponent(u.pathname.replace("/_github/repos/prova/sito/", ""));
  if (p === "git/blobs") return json(201, { sha: "x" });
  if (p === "git/trees/main") return json(200, { truncated: false, tree: fs.globSync("{contenuti,file}/**/*.*", { cwd: ARCHIVIO }).map((f) => ({ path: f })) });
  if (!p.startsWith("contents/")) return json(404, {});
  const f = path.join(ARCHIVIO, path.normalize(p.slice("contents/".length)));
  const attuale = fs.existsSync(f) ? fs.readFileSync(f) : null;
  if (!corpo) return attuale ? json(200, { sha: versione(attuale), content: attuale.toString("base64") }) : json(404, { message: "Not Found" });
  if (attuale && !corpo.sha) return json(422, { message: '"sha" wasn\'t supplied' });
  if (attuale && corpo.sha !== versione(attuale)) return json(409, {});
  const dati = Buffer.from(corpo.content, "base64");
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, dati);
  if (!corpo.message?.includes("[skip ci]")) rigenera();
  json(attuale ? 200 : 201, { content: { sha: versione(dati) } });
});

// --- posta finta -------------------------------------------------------------------------------------
interface Lettera {
  a: string;
  oggetto: string;
  testo: string;
  grezza: string;
}
const lettere: Lettera[] = [];
let postaGuasta = false;
function leggiLettera(a: string, grezza: string): Lettera {
  const oggetto = /^Subject: ([\s\S]*?)\n(?=\S)/m.exec(grezza)?.[1] ?? "";
  const parti = grezza.split(/\nContent-Type: text\//).slice(1);
  const p = parti.find((x) => x.startsWith("plain")) ?? "";
  const [testa, ...resto] = p.split("\n\n");
  const contenuto = resto.join("\n\n").split(/\n--/)[0]!;
  const qp = (t: string) => Buffer.from(t.replace(/=\n/g, "").replace(/=([0-9A-F]{2})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16))), "latin1").toString("utf8");
  const testo = /base64/i.test(testa ?? "") ? Buffer.from(contenuto, "base64").toString("utf8") : /quoted-printable/i.test(testa ?? "") ? qp(resto.join("\n\n")) : resto.join("\n\n");
  const parola = (t: string) => t.replace(/=\?UTF-8\?([QB])\?([^?]*)\?=\s*/gi, (_, q: string, v: string) => (q.toUpperCase() === "B" ? Buffer.from(v, "base64").toString("utf8") : qp(v.replace(/_/g, " "))));
  // le testate lunghe vanno a capo con uno spazio: si ricompongono
  return { a, oggetto: parola(oggetto).trim(), testo, grezza: grezza.replace(/\n[ \t]+/g, " ") };
}
/** Google finto: concede tutto quello che si chiede, e quello che si invia da Gmail finisce in `lettere`. */
const CASELLA = "studio@prova.local";
const google = http.createServer(async (req, res) => {
  const u = new URL(req.url ?? "/", "http://x");
  const json = (stato: number, dati: unknown) => res.writeHead(stato, { "Content-Type": "application/json" }).end(JSON.stringify(dati));
  const corpo = (await corpoDi(req)).toString("utf8");
  if (u.pathname === "/auth") {
    const ritorno = new URL(u.searchParams.get("redirect_uri") ?? "");
    ritorno.searchParams.set("code", Buffer.from(u.searchParams.get("scope") ?? "").toString("base64url"));
    ritorno.searchParams.set("state", u.searchParams.get("state") ?? "");
    return res.writeHead(302, { Location: ritorno.toString() }).end();
  }
  if (u.pathname === "/token") return json(200, { access_token: "accesso", refresh_token: "rinnovo", expires_in: 3600, scope: Buffer.from(new URLSearchParams(corpo).get("code") ?? "", "base64url").toString(), token_type: "Bearer" });
  if (req.headers.authorization !== "Bearer accesso") return json(401, {});
  if (u.pathname === "/userinfo") return json(200, { sub: "1", email: CASELLA, email_verified: true, name: "Studio" });
  if (u.pathname === "/gmail/v1/users/me/messages/send") {
    if (postaGuasta) return json(500, { error: { message: "guasto" } });
    const grezza = Buffer.from((JSON.parse(corpo) as { raw: string }).raw, "base64url").toString("utf8").replace(/\r\n/g, "\n");
    lettere.push(leggiLettera(/^To: (.*)$/m.exec(grezza)?.[1] ?? "", grezza));
    return json(200, { id: `m${lettere.length}`, threadId: "t" });
  }
  json(404, { error: { message: "non previsto" } });
});

const cron = async (quale: "comunicazioni" | "circolari") => {
  const r = await fetch(`${BASE}/api/cron/${quale}`, { headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` } });
  return { ...((await r.json().catch(() => ({}))) as { esito?: string }), stato: r.status };
};
async function finche(cond: () => Promise<boolean> | boolean, ms = 15_000) {
  for (const fine = Date.now() + ms; Date.now() < fine; await new Promise((r) => setTimeout(r, 200))) if (await cond()) return true;
  return false;
}
async function foto(page: Page, nome: string) {
  if (SCHERMATE) await page.screenshot({ path: `${SCHERMATE}/${nome}.png`, fullPage: true });
}
const statoDi = async (oggetto: string) => (await prisma.comunicazione.findFirst({ where: { oggetto }, orderBy: { createdAt: "desc" } }))!;
const a = () => lettere.map((l) => l.a).sort();
const uguali = (x: string[], y: string[]) => JSON.stringify([...x].sort()) === JSON.stringify([...y].sort());

let giro = 0;
/** Il modulo del sito, mandato come fa il browser di un visitatore ogni volta diverso. */
const chiedi = (campi: Record<string, string>, ip = `10.0.0.${++giro}`) =>
  fetch(`${BASE}/api/iscrizione`, { method: "POST", redirect: "manual", headers: { "x-forwarded-for": ip }, body: new URLSearchParams(campi) }).then((r) => r.headers.get("location"));
const collegamentoPer = (email: string) => /https?:\/\/\S+\/iscriviti\/(\S+)/.exec(lettere.findLast((l) => l.a === email)?.testo ?? "")?.[1] ?? "";
async function iscrivi(anonimo: Page, email: string, nome = "") {
  await chiedi({ email, nome });
  await anonimo.goto(`${BASE}/iscriviti/${collegamentoPer(email)}`);
  await anonimo.click("text=Sì, iscrivimi");
  await anonimo.waitForSelector("text=Iscrizione confermata");
}
const contatto = (email: string) => prisma.contatto.findUnique({ where: { email } });
async function importa(page: Page, nome: string, righe: string[], tipo?: string) {
  await page.goto(`${BASE}/contatti`);
  await page.getByRole("button", { name: "Importa" }).click();
  await page.setInputFiles("#ic-file", { name: nome, mimeType: "text/csv", buffer: Buffer.from(righe.join("\r\n")) });
  if (tipo) await page.locator("dialog[open]").getByText(tipo).click();
}
const confermaImporta = async (page: Page, esito: string) => {
  await page.locator("dialog[open]").getByRole("button", { name: "Importa" }).click();
  await page.waitForSelector(`text=${esito}`);
};

/** Un PDF impaginato come le circolari vere: copertina, piè di pagina ripetuto, elenchi e tabella su due pagine. */
async function pdfDiProva(page: Page) {
  const righe = Array.from({ length: 34 }, (_, i) => `<tr><td>Voce di prova ${i + 1}</td><td>${3900 + i}</td></tr>`).join("");
  await page.setContent(`<style>body{font:11pt Arial;margin:0} h1{font-size:24pt;margin:120pt 0 0;page-break-after:always} b.t{display:block;margin:14pt 0 6pt} table{border-collapse:collapse;width:100%} p.e{margin:0 0 0 14pt} td,th{border:1px solid #000;padding:4pt}</style>
    <h1>NUOVI CODICI TRIBUTO PER IL 2027</h1><b class="t">1 &nbsp; PREMESSA</b><p>Dal 1° gennaio 2027 cambiano alcuni codici tributo da indicare nel modello F24, con effetti per imprese e professionisti che versano in autonomia.</p>
    <p>I nuovi codici valgono per:</p><p class="e">•&nbsp; i versamenti ordinari;</p><p class="e">•&nbsp; il ravvedimento operoso.</p><b class="t">2 &nbsp; TABELLA DEI CODICI</b><table><tr><th>Tributo</th><th>Codice</th></tr>${righe}</table>`);
  return page.pdf({ format: "A4", margin: { top: "80px", bottom: "80px", left: "76px", right: "76px" }, displayHeaderFooter: true, headerTemplate: "<span></span>", footerTemplate: '<div style="font-size:8pt;width:100%;padding:0 57pt">CIRCOLARI PER LA CLIENTELA NUMERO 57 <span class="pageNumber"></span></div>' });
}

async function main() {
  if (!/127\.0\.0\.1|localhost/.test(BASE)) throw new Error("questa prova scrive nel database: solo in locale");
  await Promise.all(([[sito, 4030], [google, 4035]] as const).map(([server, porta]) => new Promise<void>((r) => server.listen(porta, "127.0.0.1", r))));
  rigenera();
  const [primo] = await prisma.client.findMany({ where: { attivo: true, email: { not: null } }, orderBy: { id: "asc" }, take: 1 });
  const emailCliente = primo!.email!.toLowerCase();
  const browser = await chromium.launch({ executablePath: exePath });
  const page = await (await browser.newContext({ viewport: { width: 1366, height: 900 } })).newPage();
  page.on("dialog", (d) => d.accept());
  await accedi(page, BASE, ADMIN.email, ADMIN.password);

  const anonimo = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await prisma.googleAccount.updateMany({ data: { googleEmail: CASELLA } }); // la casella dei dati demo, senza ancora il permesso di inviare

  // --- la casella da cui partono le email
  verifica((await chiedi({ email: "presto@sito.test" })) === "/iscriviti?esito=ferma", "senza una casella l'iscrizione lo dice, invece di promettere un'email");
  await page.goto(`${BASE}/contatti`);
  await page.click("text=scegli il Gmail da cui mandarle");
  await page.waitForURL(/collegamenti/);
  await foto(page, "collegamenti-prima");
  await page.click("text=Collega il mio Gmail");
  await page.waitForSelector(`text=Manda da ${CASELLA}`);
  verifica(new URL(page.url()).pathname === "/contatti/collegamenti", "dopo il permesso di Google si torna qui", page.url());
  await page.click(`text=Manda da ${CASELLA}`);
  await page.waitForSelector(`text=Da adesso le email partono da ${CASELLA}`);
  await page.click("text=Mandami una prova");
  await page.waitForSelector("text=guarda anche da quale indirizzo arriva");
  verifica(uguali(a(), [ADMIN.email]) && /^From: "?Studio EMVAS"? <studio@prova\.local>$/m.test(lettere[0]!.grezza) && /^X-Studio-Emvas:/im.test(lettere[0]!.grezza), "la posta parte dal Gmail scelto, con il nome dello studio", lettere[0]?.grezza.slice(0, 300));
  await foto(page, "collegamenti");
  lettere.length = 0;

  // --- il sito: la chiave, e il modulo della newsletter
  verifica((await page.locator("text=Per mostrare il modulo, prima collega il sito").count()) === 1 && !pagina("").includes('class="newsletter"'), "senza collegamento il modulo resta nascosto");
  await page.fill("#ws-chiave", "github_pat_sbagliata_sbagliata");
  await page.click('button:has-text("Collega il sito")');
  await page.waitForSelector("text=GitHub non riconosce la chiave");
  await page.fill("#ws-chiave", ` ${CHIAVE} `);
  await page.click('button:has-text("Collega il sito")');
  await page.waitForSelector("text=Collegato: adesso le circolari si pubblicano da qui");
  verifica(!(await prisma.setting.findUnique({ where: { key: "sito.chiave" } }))!.value.includes(CHIAVE), "la chiave si salva cifrata");
  await page.click("text=Mostra il modulo sul sito");
  await page.waitForSelector("text=il modulo è in fondo a ogni pagina");
  verifica(pagina("la-societa").includes(`action="${process.env.APP_URL ?? BASE}/api/iscrizione"`), "il modulo compare su ogni pagina del sito e scrive alla piattaforma");
  await foto(page, "collegamenti-sito");

  // --- iscrizione dal sito, che sta su un altro indirizzo
  await anonimo.goto(`${SITO}/la-societa/`);
  await anonimo.getByLabel("Indirizzo email").fill("Uno@Sito.test");
  await anonimo.click('.newsletter input[type="submit"]');
  await anonimo.waitForSelector("text=Controlla la posta");
  verifica(new URL(anonimo.url()).origin === new URL(BASE).origin && uguali(a(), ["uno@sito.test"]) && (await contatto("uno@sito.test")) === null, "il modulo del sito manda l'email di conferma; finché non conferma non è salvato", [anonimo.url(), a()]);
  await anonimo.goto(`${BASE}/iscriviti`);
  await foto(anonimo, "tel-iscriviti");
  await anonimo.fill("#is-email", "uno@sito.test");
  await anonimo.fill("#is-nome", "Ugo");
  await anonimo.getByRole("button", { name: "Iscriviti" }).click();
  await anonimo.waitForSelector("text=Controlla la posta");
  const codice = collegamentoPer("uno@sito.test");
  await anonimo.goto(`${BASE}/iscriviti/${codice}`);
  await foto(anonimo, "tel-conferma");
  verifica(lettere.length === 2 && (await contatto("uno@sito.test")) === null, "aprire il collegamento non iscrive nessuno");
  await anonimo.click("text=Sì, iscrivimi");
  await anonimo.waitForSelector("text=Iscrizione confermata");
  const ugo = await contatto("uno@sito.test");
  verifica(ugo?.iscrizione === "ISCRITTO" && ugo.origine === "SITO" && ugo.nome === "Ugo" && ugo.iscrittoIl !== null, "il pulsante iscrive, con il nome e la data", ugo);
  await anonimo.goto(`${BASE}/iscriviti/${codice.slice(0, -3)}xyz`);
  verifica((await anonimo.locator("text=Collegamento scaduto").count()) === 1, "un collegamento falsificato non iscrive");
  lettere.length = 0;
  const risposte = [await chiedi({ email: "uno@sito.test" }), await chiedi({ email: "robot@sito.test", azienda_web: "x" }), await chiedi({ email: "non è un indirizzo" })];
  verifica(uguali(risposte as string[], ["/iscriviti?esito=inviata", "/iscriviti?esito=inviata", "/iscriviti?esito=indirizzo"]) && lettere.length === 0, "già iscritto: nessuna email e nessuna indicazione a chi prova; i programmi automatici restano fuori", [risposte, a()]);
  for (let i = 0; i < 4; i++) await chiedi({ email: "attesa@sito.test" });
  verifica(lettere.length === 3, "allo stesso indirizzo non più di tre email al giorno", lettere.length);

  // --- «Richiedi un appuntamento» dal sito, che sta su un altro indirizzo
  lettere.length = 0;
  await anonimo.goto(`${SITO}/contattaci/`);
  await anonimo.fill("#m-nome", "Vera Visitatrice");
  await anonimo.selectOption("#m-tema", "Intelligenza artificiale");
  await anonimo.fill("#m-telefono", "12");
  const valido = () => anonimo.evaluate(() => (document.querySelector("form.appuntamento") as HTMLFormElement).checkValidity());
  const senzaEmail = await valido();
  await anonimo.fill("#m-email", "vera@sito.test");
  const senzaSpunta = await valido();
  await anonimo.check('.appuntamento [name="umano"]');
  await anonimo.waitForSelector("text=Verifica riuscita");
  verifica(!senzaEmail && !senzaSpunta && (await valido()), "senza email o senza la spunta «Non sono un robot» il modulo non parte; con la spunta il browser supera la prova da solo");
  await anonimo.click('.appuntamento input[type="submit"]');
  await anonimo.waitForSelector("text=Controllate il numero di telefono");
  await anonimo.fill("#m-telefono", "06 555 0190");
  await anonimo.click('.appuntamento input[type="submit"]');
  await anonimo.waitForSelector("text=Richiesta inviata: ne trovate una copia nella vostra email");
  verifica(!(await anonimo.isChecked('.appuntamento [name="umano"]')) && lettere.filter((l) => l.a === "vera@sito.test").length === 1, "chi corregge un errore non deve rifare la prova; dopo l'invio la spunta si toglie e la copia è partita");
  verifica((await prisma.task.count({ where: { titolo: "Richiamare Vera Visitatrice", descrizione: { contains: "Argomento: Intelligenza artificiale" } } })) === 1 && (await anonimo.inputValue("#m-nome")) === "", "il modulo del sito arriva in piattaforma, e spiega che cosa correggere");
  await foto(anonimo, "tel-sito-contatti");
  // dalla scheda di un bando: l'argomento è già scelto e la richiesta dice di quale bando si parla
  await anonimo.goto(`${SITO}/bandi/`);
  await anonimo.locator(".bando h3 a").first().click();
  await anonimo.waitForSelector(".bando-scheda");
  const bando = (await anonimo.locator("h1").innerText()).replace(/\s+/g, " ").trim().slice(0, 60);
  await anonimo.fill("#m-nome", "Bruno Bandi");
  await anonimo.fill("#m-telefono", "06 555 0191");
  await anonimo.fill("#m-email", "bruno@sito.test");
  await anonimo.check('.appuntamento [name="umano"]');
  await anonimo.click('.appuntamento input[type="submit"]');
  await anonimo.waitForSelector("text=Richiesta inviata: ne trovate una copia nella vostra email");
  const copiaBruno = lettere.filter((l) => l.a === "bruno@sito.test");
  verifica(copiaBruno.length === 1 && copiaBruno[0]!.testo.includes("Gentile Bruno Bandi") && copiaBruno[0]!.testo.includes("Argomento: Bandi e agevolazioni") && copiaBruno[0]!.testo.includes(`Bando: ${bando}`) && copiaBruno[0]!.testo.includes("06 555 0191"), "chi lascia l'email riceve una copia della richiesta, e il sito glielo dice", copiaBruno.map((l) => l.testo));
  verifica((await prisma.task.count({ where: { titolo: "Richiamare Bruno Bandi", AND: [{ descrizione: { contains: "Argomento: Bandi e agevolazioni" } }, { descrizione: { contains: `Riferimento: Bando: ${bando}` } }] } })) === 1, "dalla scheda di un bando la richiesta arriva con l'argomento e il nome del bando", bando);
  await foto(anonimo, "tel-sito-bando");
  const richiedi = (campi: Record<string, string>) =>
    anonimo.evaluate(([url, c]) => fetch(url as string, { method: "POST", headers: { Accept: "application/json" }, body: new URLSearchParams(c as Record<string, string>) }).then(async (r) => ({ stato: r.status, ...(await r.json()) })), [`${BASE}/api/contatto`, campi] as const) as Promise<{ stato: number; ok: boolean; messaggio: string }>;
  // la prova «Non sono un robot», fatta qui come la fa il browser: si chiede, si cerca il numero, si rimanda
  let prove = 0;
  const risolta = async () => {
    const p = (await fetch(`${BASE}/api/contatto/sfida`, { headers: { "x-forwarded-for": `9.9.7.${++prove}` } }).then((r) => r.json())) as { sale: string; traguardo: string; massimo: number; codice: string };
    let n = 0;
    while (createHash("sha256").update(`${p.sale}${n}`).digest("hex") !== p.traguardo && n <= p.massimo) n++;
    return { sfida: p.codice, sfida_numero: String(n) };
  };
  const dal = { nome: "Rita  Richiesta", telefono: "06 555 0100", email: "rita@sito.test", argomento: "Lavoro" };
  const esiti = [await richiedi({ ...dal, ...(await risolta()) }), await richiedi({ ...dal, ...(await risolta()) }), await richiedi({ ...dal, telefono: "06 555 0101", azienda_web: "x" }), await richiedi({ ...dal, telefono: "12", ...(await risolta()) }), await richiedi({ ...dal, telefono: "06 555 0102", email: "rita@", ...(await risolta()) })];
  verifica(uguali(esiti.map((e) => `${e.stato} ${e.ok}`), ["200 true", "200 true", "200 true", "400 false", "400 false"]), "la richiesta arriva da un altro sito; telefono ed email sbagliati si spiegano", esiti);
  const richieste = await prisma.task.findMany({ where: { titolo: { startsWith: "Richiamare Rita" } } });
  const avviso = await prisma.notification.findFirst({ where: { tipo: "RICHIESTA_SITO" }, orderBy: { createdAt: "desc" } });
  verifica(richieste.length === 1 && richieste[0]!.titolo === "Richiamare Rita Richiesta" && richieste[0]!.descrizione!.includes("Telefono: 06 555 0100") && avviso?.link === `/attivita/${richieste[0]!.id}`, "diventa una sola attività per oggi, anche con due clic, con l'avviso agli amministratori", [richieste, avviso]);
  verifica(lettere.some((l) => l.a === ADMIN.email && l.testo.includes("06 555 0100")) && (await contatto("rita@sito.test")) === null, "arriva anche per email, e chi chiede non finisce in rubrica", a());
  verifica(esiti[0]!.messaggio.includes("copia nella vostra email") && !esiti[1]!.messaggio.includes("copia") && lettere.filter((l) => l.a === "rita@sito.test").length === 1 && !lettere.some((l) => l.a === "rita@"), "la copia parte una volta sola, anche con due clic; con un'email sbagliata niente copia", [esiti.map((e) => e.messaggio), a()]);
  const terzo = await richiedi({ nome: "Vinci su www.premi.test", telefono: "06 555 0103", email: "terzo@sito.test", riferimento: "Bando: https://premi.test/vinci", ...(await risolta()) });
  const aTerzo = lettere.filter((l) => l.a === "terzo@sito.test");
  verifica(terzo.ok && aTerzo.length === 1 && aTerzo[0]!.testo.startsWith("Buongiorno,") && !aTerzo[0]!.grezza.includes("premi.test"), "un nome o un riferimento con dentro un collegamento non finiscono nella copia", aTerzo.map((l) => l.testo));
  await page.goto(`${BASE}/attivita/${richieste[0]!.id}`);
  verifica((await page.locator("h1").innerText()).includes("Rita Richiesta"), "l'attività si apre dall'avviso");
  await foto(page, "richiesta-sito");
  // chi non passa dal modulo: senza email, senza la prova, con una prova sbagliata o già usata non entra niente
  const manda = (campi: Record<string, string>, ip: string) => fetch(`${BASE}/api/contatto`, { method: "POST", headers: { "x-forwarded-for": ip, Accept: "application/json" }, body: new URLSearchParams(campi) }).then(async (r) => ({ stato: r.status, ...((await r.json()) as { ok: boolean; messaggio: string }) }));
  const robot = { nome: "Roberto Robot", telefono: "06 555 0300", email: "robot@sito.test" };
  const buona = await risolta();
  const prima = await prisma.task.count();
  const respinte = [await manda({ nome: robot.nome, telefono: robot.telefono, ...(await risolta()) }, "9.9.6.1"), await manda(robot, "9.9.6.1"), await manda({ ...robot, sfida: buona.sfida, sfida_numero: String(Number(buona.sfida_numero) + 1) }, "9.9.6.1"), await manda({ ...robot, sfida: `${buona.sfida}x`, sfida_numero: buona.sfida_numero }, "9.9.6.1")];
  verifica(uguali(respinte.map((e) => String(e.stato)), ["400", "400", "400", "400"]) && respinte[0]!.messaggio.includes("indirizzo email") && respinte.slice(1).every((e) => e.messaggio.includes("robot")) && (await prisma.task.count()) === prima, "senza email, senza la prova o con una prova sbagliata o ritoccata la richiesta non entra", respinte);
  const unaVolta = [await manda({ ...robot, ...buona }, "9.9.6.2"), await manda({ ...robot, telefono: "06 555 0301", ...buona }, "9.9.6.3")];
  verifica(uguali(unaVolta.map((e) => String(e.stato)), ["200", "400"]) && unaVolta[1]!.messaggio.includes("robot") && (await prisma.task.count()) === prima + 1, "una prova superata vale per una richiesta sola", unaVolta);
  const senzaScript = await fetch(`${BASE}/api/contatto`, { method: "POST", headers: { "x-forwarded-for": "9.9.9.1" }, body: new URLSearchParams({ nome: "Senza Script", telefono: "06 555 0199", email: "senza@sito.test" }) });
  const frase = await senzaScript.text();
  verifica(senzaScript.status === 400 && frase.startsWith("Spuntate «Non sono un robot»") && frase.includes("Per tornare al sito"), "senza JavaScript la prova non si può fare: risponde con una frase leggibile", frase);
  const troppe: number[] = [];
  for (let i = 0; i < 31; i++) troppe.push(await fetch(`${BASE}/api/contatto/sfida`, { headers: { "x-forwarded-for": "9.9.5.1" } }).then((r) => r.status));
  verifica(troppe.slice(0, 30).every((x) => x === 200) && troppe[30] === 429, "anche le prove hanno un limite: non più di trenta in dieci minuti dallo stesso posto", troppe.slice(28));
  const insistenti: number[] = [];
  for (let i = 0; i < 7; i++) insistenti.push(await fetch(`${BASE}/api/contatto`, { method: "POST", headers: { "x-forwarded-for": "9.9.9.2", Accept: "application/json" }, body: new URLSearchParams({ nome: "Insiste", telefono: `06 555 02${i}0`, email: `insiste${i}@sito.test`, ...(await risolta()) }) }).then((r) => r.status));
  verifica(uguali(insistenti.map(String), ["200", "200", "200", "200", "200", "429", "429"]), "dallo stesso posto non più di cinque richieste all'ora", insistenti);
  lettere.length = 0;
  const raffica = [];
  for (let i = 0; i < 11; i++) raffica.push(await chiedi({ email: "uno@sito.test" }, "10.9.9.9"));
  verifica(raffica[9] === "/iscriviti?esito=inviata" && raffica[10] === "/iscriviti?esito=troppe", "troppe richieste dalla stessa connessione: si ferma", raffica);

  // --- l'elenco raccolto finora, da un file
  const TITOLI = '"Email Address","First Name","Last Name",CONFIRM_TIME';
  await importa(page, "subscribed_members_export.csv", [TITOLI, 'due@sito.test,"","","2021-03-04 10:11:12"', '"tre@sito.test","","",', `${emailCliente.toUpperCase()},,,`, "due@sito.test,,,", "senza chiocciola,,,"]);
  await page.waitForSelector("text=3 indirizzi trovati");
  verifica((await page.locator("dialog[open]").innerText()).includes("1 ripetuto, 1 riga senza un'email valida") && (await page.locator('dialog[open] input[type="radio"]').first().isChecked()), "il file scaricato si legge e si riconosce", await page.locator("dialog[open]").innerText());
  await foto(page, "importa");
  await confermaImporta(page, "3 contatti aggiunti");
  const due = await contatto("due@sito.test");
  verifica(due?.iscrizione === "ISCRITTO" && due.iscrittoIl?.toISOString().startsWith("2021-03-04") === true && due.origine === "MANUALE", "gli iscritti restano iscritti, con la data del loro consenso", due);
  await importa(page, "unsubscribed_members_export.csv", ["Email Address", "basta@sito.test"]);
  await confermaImporta(page, "1 contatto aggiunto");
  await importa(page, "elenco.csv", ["Nome;Email", "Bea Basta;basta@sito.test"], "Iscritti: hanno chiesto");
  await confermaImporta(page, "1 aveva chiesto di non ricevere più email, e resta così");
  verifica((await contatto("basta@sito.test"))?.iscrizione === "DISISCRITTO", "chi si era cancellato non torna iscritto con un file");

  // --- rubrica unica
  await page.goto(`${BASE}/contatti?chi=iscritti`);
  verifica((await page.locator("ul >> text=Ugo").count()) === 1 && (await page.locator('a[href^="/contatti/scheda"]').count()) === 4, "gli iscritti sono in rubrica; chi non ha confermato o si è cancellato no");
  verifica((await prisma.contatto.count({ where: { email: emailCliente } })) === 1 && (await page.locator('a[href^="/contatti/scheda"]', { hasText: emailCliente }).count()) === 1, "cliente e iscritto con la stessa email: una persona sola");
  await foto(page, "rubrica-iscritti");
  lettere.length = 0;

  // categoria nuova a due persone, poi un contatto aggiunto a mano direttamente in categoria
  await page.getByLabel("Scegli Ugo").check();
  await page.getByLabel("Scegli due@sito.test").check();
  await page.getByLabel("Aggiungi a una categoria").selectOption("+nuova");
  await page.getByLabel("Nome della nuova categoria").fill("Ristoratori");
  await page.getByRole("button", { name: "Aggiungi", exact: true }).click();
  await page.waitForSelector("text=2 contatti aggiunti a «Ristoratori»");
  const categoria = (await prisma.categoria.findUniqueOrThrow({ where: { nome: "Ristoratori" } })).id;
  verifica((await prisma.contatto.count({ where: { categorie: { some: { id: categoria } } } })) === 2, "scelta multipla: due persone in una categoria nuova");

  // --- email programmata a una categoria
  await page.goto(`${BASE}/contatti?chi=iscritti&categoria=${categoria}`);
  await page.click("text=Scrivi a questi contatti");
  await page.waitForSelector("text=Oggi la riceverebbero 2 persone");
  await page.fill("#ec-oggetto", "Novità per {nome}");
  await page.fill("#ec-testo", "Gentile {nome},\n\necco **due cose**:\n- la prima\n- la seconda https://www.agenziaentrate.gov.it\n\nStudio EMVAS");
  await page.getByLabel("In un giorno preciso").check();
  await page.fill('input[type="datetime-local"]', "2030-01-10T09:00");
  await page.click("text=Programma l'invio");
  await page.waitForSelector("text=Email programmata");
  await foto(page, "comunicazione-programmata");
  await cron("comunicazioni");
  verifica(lettere.length === 0, "programmata: prima della sua ora non parte nulla", a());

  // un contatto nuovo entra nella categoria DOPO la programmazione
  await page.goto(`${BASE}/contatti`);
  await page.click("text=Nuovo contatto");
  await page.fill("#nc-email", "nuovo@bar.test");
  await page.fill("#nc-nome", "Nadia Nuova");
  await page.locator("dialog[open]").getByLabel("Ristoratori").check();
  await page.getByLabel(/Ha chiesto di ricevere le comunicazioni/).check();
  await page.locator("dialog[open]").getByRole("button", { name: "Aggiungi" }).click();
  await page.waitForURL(/contatti\/scheda/);
  await foto(page, "scheda-nuova");
  const prog = await statoDi("Novità per {nome}");
  await prisma.comunicazione.update({ where: { id: prog.id }, data: { quando: new Date(Date.now() - 60_000) } });
  // «iscritti» comprende chi ha dato il consenso a mano
  await Promise.all([cron("comunicazioni"), cron("comunicazioni")]);
  await finche(async () => (await statoDi("Novità per {nome}")).stato === "INVIATA");
  verifica(uguali(a(), ["uno@sito.test", "due@sito.test", "nuovo@bar.test"]), "alla sua ora arriva a tutta la categoria, compreso chi si è aggiunto dopo la programmazione, una volta sola", a());
  const perUgo = lettere.find((l) => l.a === "uno@sito.test");
  const perDue = lettere.find((l) => l.a === "due@sito.test");
  verifica(perUgo?.oggetto === "Novità per Ugo" && perUgo.testo.startsWith("Gentile Ugo,") && !!perDue?.testo.startsWith("Buongiorno,"), "il nome nel saluto, o «Buongiorno» se non si conosce", [perUgo?.oggetto, perUgo?.testo.slice(0, 40), perDue?.testo.slice(0, 40)]);
  verifica(/^List-Unsubscribe:\s*</m.test(perUgo?.grezza ?? "") && /^List-Unsubscribe-Post: List-Unsubscribe=One-Click/m.test(perUgo?.grezza ?? ""), "i programmi di posta mostrano «Annulla iscrizione»");

  // --- cancellazione dal collegamento nell'email
  const via = /https?:\/\/\S+\/disiscrizione\/\S+/.exec(perUgo?.testo ?? "")?.[0] ?? "";
  const percorso = new URL(via).pathname;
  await anonimo.goto(BASE + percorso);
  await foto(anonimo, "disiscrizione");
  verifica((await prisma.contatto.findUnique({ where: { email: "uno@sito.test" } }))?.iscrizione === "ISCRITTO", "aprire il collegamento non cancella nessuno");
  await anonimo.click("text=Sì, non voglio più riceverne");
  await anonimo.waitForSelector("text=non riceverà più");
  verifica((await prisma.contatto.findUnique({ where: { email: "uno@sito.test" } }))?.iscrizione === "DISISCRITTO", "il pulsante cancella");
  await anonimo.goto(`${BASE}${percorso.slice(0, -3)}xyz`);
  verifica((await anonimo.locator("text=Collegamento non valido").count()) === 1, "un collegamento falsificato non vale");
  const unClic = /^List-Unsubscribe:\s*<([^>]+)>/m.exec(perDue?.grezza ?? "")?.[1] ?? "";
  const r1 = await fetch(BASE + new URL(unClic).pathname, { method: "POST", body: "List-Unsubscribe=One-Click", headers: { "Content-Type": "application/x-www-form-urlencoded" } });
  verifica(r1.status === 200 && (await prisma.contatto.findUnique({ where: { email: "due@sito.test" } }))?.iscrizione === "DISISCRITTO", "«Annulla iscrizione» di Gmail funziona senza accesso", r1.status);

  // --- subito, a clienti e iscritti, aperta a chi si aggiunge; prima la posta è guasta
  lettere.length = 0;
  await page.goto(`${BASE}/contatti/comunicazioni/nuova`);
  await page.fill("#ec-oggetto", "Chiusura per le feste");
  await page.fill("#ec-testo", "Gentile {nome}, lo studio chiude dal 24 al 31.");
  await page.getByLabel("Mandala anche a chi entra nel gruppo dopo l'invio").check();
  await page.waitForSelector("text=/2 non vogliono email|3 non vogliono email/");
  await page.click("text=Prova su di me");
  await page.waitForSelector("text=Prova mandata solo a te");
  verifica(uguali(a(), [ADMIN.email]) && lettere[0]!.oggetto === "[Prova] Chiusura per le feste", "«Prova su di me» scrive solo a chi la chiede", a());
  lettere.length = 0;
  postaGuasta = true;
  await page.click("text=Manda adesso");
  await finche(async () => (await prisma.comunicazione.findFirst({ where: { oggetto: "Chiusura per le feste" } }))?.problema != null);
  const ferma = await statoDi("Chiusura per le feste");
  verifica(ferma.stato === "IN_INVIO" && !!ferma.problema && (await prisma.comunicazioneInvio.count({ where: { comunicazioneId: ferma.id } })) < 5, "posta guasta: si ferma subito e lo dice, senza dare per perse le email", ferma);
  await page.goto(`${BASE}/contatti/comunicazioni/${ferma.id}`);
  await foto(page, "comunicazione-ferma");
  await cron("comunicazioni");
  verifica((await prisma.notification.count({ where: { titolo: { contains: "Invio fermo" }, user: { email: ADMIN.email } } })) === 1, "l'avviso di invio fermo arriva una volta sola");
  postaGuasta = false;
  // limite di email al giorno raggiunto: aspetta, poi riprende da chi manca
  const finta = await prisma.comunicazione.create({ data: { oggetto: "riempimento", testo: "x", tipo: "INFORMATIVA", filtro: "{}", stato: "ANNULLATA", invii: { create: Array.from({ length: 1500 }, (_, i) => ({ email: `pieno${i}@x.test`, nome: "x", esito: "INVIATA" })) } } });
  await cron("comunicazioni");
  verifica(lettere.length === 0 && ((await statoDi("Chiusura per le feste")).problema ?? "").includes("numero massimo"), "limite del giorno raggiunto: aspetta", lettere.length);
  await prisma.comunicazione.delete({ where: { id: finta.id } });
  await cron("comunicazioni");
  const clienti = new Set([
    ...(await prisma.client.findMany({ where: { attivo: true, email: { not: null } } })).map((c) => c.email!.toLowerCase()),
    ...(await prisma.clientContact.findMany({ where: { email: { not: null }, client: { attivo: true } } })).map((c) => c.email!.toLowerCase()),
    ...(await prisma.user.findMany({ where: { ruolo: "CLIENTE", attivo: true, accessiClienti: { some: { client: { attivo: true } } } } })).map((u) => u.email),
  ]);
  const attesi = [...new Set([...clienti, "tre@sito.test", "nuovo@bar.test"])];
  const mandate = await statoDi("Chiusura per le feste");
  verifica(mandate.stato === "INVIATA" && mandate.problema === null, "posta tornata: l'invio si completa", mandate);
  const mancaRiprova = await prisma.comunicazioneInvio.findMany({ where: { comunicazioneId: mandate.id, esito: "ERRORE" } });
  verifica(uguali([...a(), ...mancaRiprova.map((m) => m.email)], attesi), `una email a testa a clienti e iscritti, nessuno a chi ha detto basta (${attesi.length})`, { arrivate: a(), attesi });

  const ora = new Date().getHours();
  const diGiorno = ora >= ORA_INIZIO && ora < ORA_FINE;
  await iscrivi(anonimo, "dopo@sito.test");
  lettere.length = 0;
  await cron("comunicazioni");
  verifica(uguali(a(), diGiorno ? ["dopo@sito.test"] : []), diGiorno ? "chi si iscrive dal sito dopo l'invio la riceve, e solo lui" : "di notte chi si aggiunge aspetta il mattino", a());
  await page.goto(`${BASE}/contatti/comunicazioni/${mandate.id}`);
  await foto(page, "comunicazione-inviata");
  await page.click("text=Chiudi: non mandarla a chi si aggiunge");
  await page.waitForSelector("text=Chi si aggiunge da adesso non la riceve più");
  await iscrivi(anonimo, "tardi@sito.test");
  lettere.length = 0;
  await cron("comunicazioni");
  verifica(lettere.length === 0, "chiusa: chi arriva dopo non la riceve", a());

  // di servizio: ai clienti, anche a chi non vuole le informative
  await prisma.contatto.update({ where: { email: emailCliente }, data: { iscrizione: "DISISCRITTO", disiscrittoIl: new Date() } });
  await page.goto(`${BASE}/contatti/comunicazioni/nuova?chi=clienti`);
  await page.waitForSelector("text=/1 non vuole email/");
  await page.getByLabel(/^Di servizio/).check();
  await page.waitForSelector(`text=Oggi la riceverebbero ${clienti.size} persone`);
  verifica((await page.locator("text=Esclusi").count()) === 0, "di servizio: raggiunge tutti i clienti");
  verifica(!(await page.locator("text=Come arriva").locator("xpath=ancestor::div[3]").innerText()).includes("Non voglio più riceverne"), "di servizio: senza collegamento di cancellazione");

  // chi si era cancellato può iscriversi di nuovo, da solo
  await prisma.contatto.update({ where: { email: "tre@sito.test" }, data: { iscrizione: "DISISCRITTO", disiscrittoIl: new Date() } });
  await iscrivi(anonimo, "tre@sito.test");
  const tornato = await contatto("tre@sito.test");
  verifica(tornato?.iscrizione === "ISCRITTO" && tornato.disiscrittoIl === null, "chi si era cancellato può iscriversi di nuovo", tornato);

  // il Gmail scelto non è più collegato: non parte nulla e lo studio lo sa; ricollegato, riparte da solo
  lettere.length = 0;
  const conto = await prisma.googleAccount.findFirstOrThrow({ where: { googleEmail: CASELLA } });
  await prisma.googleAccount.update({ where: { id: conto.id }, data: { scope: conto.scope.replace(/\S*gmail\.send/, "") } });
  await prisma.comunicazione.create({ data: { oggetto: "Senza casella", testo: "x", tipo: "INFORMATIVA", filtro: JSON.stringify({ chi: "iscritti", categorie: [categoria] }), stato: "PROGRAMMATA", quando: new Date(Date.now() - 1000) } });
  await cron("comunicazioni");
  const senza = await statoDi("Senza casella");
  verifica(lettere.length === 0 && senza.stato === "IN_INVIO" && (senza.problema ?? "").includes("Collegamenti"), "Gmail scollegato: l'invio aspetta e dice dove andare", senza);
  await page.goto(`${BASE}/contatti/collegamenti`);
  verifica((await page.locator("text=La casella scelta non è più collegata").count()) === 1 && (await page.locator("text=Collega il mio Gmail").count()) === 1, "Collegamenti lo segnala e propone di ricollegarla");
  await foto(page, "collegamenti-scollegata");
  await prisma.googleAccount.update({ where: { id: conto.id }, data: { scope: conto.scope } });
  await cron("comunicazioni");
  verifica((await statoDi("Senza casella")).stato === "INVIATA" && uguali(a(), ["nuovo@bar.test"]), "ricollegato: l'email parte", a());

  // --- circolare dal PDF
  const altra = await browser.newPage();
  const pdf = await pdfDiProva(altra);
  await altra.close();
  await page.goto(`${BASE}/circolari/nuova`);
  await foto(page, "circolare-carica");
  await page.setInputFiles('input[type="file"]', { name: "finto.pdf", mimeType: "application/pdf", buffer: Buffer.from("non sono un pdf") });
  await page.waitForSelector("text=Questo file non è un PDF");
  await page.setInputFiles('input[type="file"]', { name: "57_codici.pdf", mimeType: "application/pdf", buffer: pdf });
  await page.waitForURL(/circolari\/bozze\//);
  await page.waitForSelector("text=Pubblica sul sito");
  verifica((await page.inputValue("#bc-titolo")) === "Nuovi codici tributo per il 2027" && (await page.inputValue("#bc-numero")) === "57", "titolo e numero letti dal PDF", [await page.inputValue("#bc-titolo"), await page.inputValue("#bc-numero")]);
  const testo = page.locator(".testo-circolare");
  verifica((await testo.locator("h2").allInnerTexts()).join("|") === "Premessa|Tabella dei codici" && (await testo.locator("table").count()) === 1 && (await testo.locator("table td").count()) === 68, "titoli, e una tabella sola anche se nel PDF sta su due pagine", [await testo.locator("h2").allInnerTexts(), await testo.locator("table").count(), await testo.locator("table td").count()]);
  verifica((await testo.locator("ul li").count()) === 2 && !(await testo.innerText()).includes("CLIENTELA") && (await page.locator("text=non si ritrov").count()) === 0, "elenco riconosciuto, piè di pagina tolti, niente di perso");
  // correzioni: un paragrafo in grassetto e del testo incollato
  await testo.locator("p").first().click({ clickCount: 3 });
  await page.getByRole("button", { name: "Grassetto" }).click();
  await page.fill("#bc-introduzione", "Dal 2027 cambiano i codici tributo del modello F24: ecco quali usare e da quando, con la tabella completa.");
  await foto(page, "circolare-editor");
  await page.click("text=Pubblica sul sito");
  await page.waitForSelector("text=Circolare pubblicata");
  const FILE = articoloNuovo()[0] ?? "";
  const scritto = () => fs.readFileSync(path.join(ARCHIVIO, FILE), "utf8");
  verifica(articoloNuovo().length === 1 && /\/\d{4}-\d{2}-\d{2}-nuovi-codici-tributo-2027\.html$/.test(FILE) && pagina("nuovi-codici-tributo-2027").includes("Circolare n. 57"), "l'articolo è sul sito, con un indirizzo leggibile e il suo numero", articoloNuovo());
  verifica(scritto().includes("<strong>Dal 1° gennaio 2027") && scritto().includes("<!-- sommario -->\n<p>Dal 2027 cambiano") && !/style=|class=|<span/.test(scritto()), "con le correzioni e l'introduzione; senza stili dell'editor", scritto().slice(0, 700));
  const nellaPagina = /class="scheda-pdf" href="([^"]+)"/.exec(pagina("nuovi-codici-tributo-2027"))?.[1] ?? "";
  verifica(uguali(pdfNuovi(), [`file/documenti/${new Date().getFullYear()}/57_nuovi_codici_tributo_2027.pdf`]) && (await fetch(new URL(nellaPagina, `${SITO}/nuovi-codici-tributo-2027/`)).then((r) => r.text())).startsWith("%PDF-"), "il PDF si apre dalla pagina", [pdfNuovi(), nellaPagina]);
  verifica(pagina("").includes("nuovi-codici-tributo-2027/") && pagina("circolari").includes("Nuovi codici tributo per il 2027"), "è la prima nella pagina iniziale e nell'elenco");

  // correzione dopo la pubblicazione: stesso articolo, stesso PDF
  await page.fill("#bc-titolo", "Nuovi codici tributo per il 2027: la tabella");
  await page.click("text=Aggiorna l'articolo sul sito");
  await finche(() => scritto().includes("titolo: Nuovi codici tributo per il 2027: la tabella"));
  verifica(articoloNuovo().length === 1 && pdfNuovi().length === 1 && /^modificato: /m.test(scritto()) && pagina("nuovi-codici-tributo-2027").includes("<h1>Nuovi codici tributo per il 2027: la tabella</h1>"), "aggiornando cambia lo stesso articolo, senza un secondo PDF");
  // corretto a mano nell'archivio: prima di scriverci sopra chiede (la conferma qui viene rifiutata)
  await page.waitForTimeout(600);
  fs.writeFileSync(path.join(ARCHIVIO, FILE), scritto().replace(/^titolo: .*$/m, "titolo: Corretto a mano"));
  rigenera();
  page.removeAllListeners("dialog");
  let chiesto = "";
  page.on("dialog", (d) => {
    chiesto = d.message();
    void d.dismiss();
  });
  await page.click("text=Aggiorna l'articolo sul sito");
  await finche(() => chiesto !== "");
  verifica(chiesto.includes("qualcuno ha modificato") && scritto().includes("titolo: Corretto a mano"), "modificato sul sito: non si sovrascrive senza chiedere", chiesto);
  page.removeAllListeners("dialog");
  page.on("dialog", (d) => d.accept());

  // un'altra con lo stesso titolo di una già pubblicata: l'indirizzo non si ruba
  const seconda = await prisma.bozzaCircolare.findFirstOrThrow();
  const omonima = await prisma.bozzaCircolare.create({ data: { titolo: "Tasso di interesse legale", numero: 58, introduzione: seconda.introduzione, html: seconda.html, pdfNome: seconda.pdfNome, pdfPercorso: seconda.pdfPercorso } });
  await page.goto(`${BASE}/circolari/bozze/${omonima.id}`);
  await page.click("text=Pubblica sul sito");
  await page.waitForSelector("text=Aggiorna l'articolo sul sito");
  const suo = (await prisma.bozzaCircolare.findUniqueOrThrow({ where: { id: omonima.id } })).link;
  verifica(suo === `${SITO}/tasso-interesse-legale/` || suo === `${SITO}/tasso-interesse-legale-${new Date().getFullYear()}/`, "un titolo già usato prende un indirizzo libero", suo);
  fs.rmSync(path.join(ARCHIVIO, fs.globSync(`contenuti/articoli/*/*${new URL(suo!).pathname.slice(1, -1)}.html`, { cwd: ARCHIVIO })[0]!));
  rigenera();
  await prisma.bozzaCircolare.delete({ where: { id: omonima.id } });

  // la circolare arriva anche agli iscritti, se lo studio lo sceglie
  await page.goto(`${BASE}/circolari`);
  await page.click("text=Accendi gli avvisi");
  await page.waitForSelector("text=Avvisi accesi");
  await foto(page, "circolari");
  await page.locator('input[name="iscritti"]').check();
  await page.getByRole("button", { name: "Salva" }).click();
  await page.waitForSelector("text=Scelte salvate");
  lettere.length = 0;
  await page.locator("li", { hasText: "Corretto a mano" }).getByRole("button", { name: "Avvisa adesso" }).click();
  await finche(async () => (await prisma.circolare.count({ where: { stato: "INVIATA" } })) === 1);
  const aIscritti = ["tre@sito.test", "dopo@sito.test", "tardi@sito.test", "nuovo@bar.test"];
  verifica(aIscritti.every((e) => lettere.filter((l) => l.a === e).length === 1) && !a().some((e) => ["uno@sito.test", "due@sito.test", "basta@sito.test", "attesa@sito.test"].includes(e)), "la circolare arriva agli iscritti, non a chi si è cancellato", a());
  verifica(!!lettere.find((l) => l.a === "tre@sito.test")?.testo.includes("/disiscrizione/"), "con il collegamento per non riceverne più");

  // storia nella scheda
  await page.goto(`${BASE}/contatti/scheda?email=nuovo%40bar.test`);
  const storia = await page.locator("main").innerText();
  verifica(storia.includes("Novità per {nome}") && storia.includes("Chiusura per le feste") && storia.includes("Corretto a mano"), "la scheda raccoglie tutto quello che è stato mandato");
  await foto(page, "scheda-storia");

  // permessi
  const col = await (await browser.newContext()).newPage();
  await accedi(col, BASE, "collaboratore@studio.local", "Collaboratore123!");
  await col.goto(`${BASE}/contatti/comunicazioni/nuova`);
  await col.waitForSelector("text=a mandarla è un amministratore");
  verifica((await col.locator("text=Manda adesso").count()) === 0 && (await col.locator("text=Salva la bozza").count()) === 1, "un collaboratore prepara la bozza ma non la manda");
  await col.goto(`${BASE}/contatti/collegamenti`);
  await col.waitForURL(/\/dashboard/).catch(() => null);
  verifica(new URL(col.url()).pathname === "/dashboard" && (await col.locator("#ws-chiave").count()) === 0, "i collegamenti li vede solo un amministratore", col.url());
  await col.goto(`${BASE}/circolari/bozze/${(await prisma.bozzaCircolare.findFirstOrThrow()).id}`);
  verifica((await col.locator("text=/Pubblica sul sito|Aggiorna l'articolo/").count()) === 0, "un collaboratore controlla il testo ma non pubblica");
  const cli = await (await browser.newContext()).newPage();
  await accedi(cli, BASE, "cliente@rossi-impianti.it", "Cliente123!");
  await cli.goto(`${BASE}/contatti`);
  const pdfAltrui = await cli.request.get(`${BASE}/api/circolari/bozze/${(await prisma.bozzaCircolare.findFirstOrThrow()).id}/pdf`);
  verifica(new URL(cli.url()).pathname === "/portale" && pdfAltrui.status() === 403, "un cliente non entra nella rubrica né nelle bozze", [cli.url(), pdfAltrui.status()]);
  verifica((await fetch(`${BASE}/api/cron/comunicazioni`)).status === 401, "gli invii non partono senza chiave");

  if (SCHERMATE) {
    await page.goto(`${BASE}/contatti`);
    await foto(page, "rubrica");
    await page.goto(`${BASE}/contatti/comunicazioni`);
    await foto(page, "comunicazioni");
    await page.goto(`${BASE}/contatti/categorie`);
    await foto(page, "categorie");
    await page.setViewportSize({ width: 390, height: 844 });
    for (const [p, n] of [["/contatti", "rubrica"], ["/contatti/comunicazioni/nuova?chi=clienti", "scrivi"], ["/contatti/collegamenti", "collegamenti"], ["/iscriviti", "iscriviti-pagina"], [`/circolari/bozze/${(await prisma.bozzaCircolare.findFirstOrThrow()).id}`, "editor"], ["/circolari", "circolari"]]) {
      await page.goto(BASE + p);
      await foto(page, `tel-${n}`);
      const largo = await page.evaluate(() => document.documentElement.scrollWidth);
      verifica(largo <= 390, `telefono: ${n} non scorre in orizzontale`, largo);
    }
  }
  await browser.close();
}

main()
  .catch((e) => {
    errori++;
    console.error(e);
  })
  .finally(async () => {
    await prisma.$disconnect();
    sito.close();
    fs.rmSync(ARCHIVIO, { recursive: true, force: true });
    google.close();
    console.log(errori ? `\n${errori} controlli falliti` : "\nTutto a posto");
    process.exit(errori ? 1 : 0);
  });
