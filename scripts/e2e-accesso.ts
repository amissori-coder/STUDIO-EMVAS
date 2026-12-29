/* eslint-disable no-console */
// Test end-to-end delle protezioni dell'accesso (richiede server avviato con dati demo e le impostazioni predefinite,
// cioè senza DUE_PASSAGGI_STAFF=facoltativi e senza ACCESSO_ANTIROBOT=spento):
//  - la casella «Non sono un robot»: senza la prova non si entra, una prova vale per un solo tentativo
//  - i clienti entrano con email e password, senza altro
//  - chi è dello studio, al primo accesso, collega l'app di autenticazione prima di entrare: finché non lo fa non ha
//    una sessione; la chiave cambia a ogni tentativo; i codici di recupero si vedono una volta; dal secondo accesso
//    serve il codice
//  - disattivare la verifica («Cambia telefono o app») fa uscire e al rientro si ricollega l'app
//  - un amministratore azzera la verifica di un collega: al prossimo accesso il collega la riconfigura
// Uso: BASE_URL=http://localhost:3000 npx tsx scripts/e2e-accesso.ts
import { chromium, type Browser, type Page } from "playwright";
import fs from "node:fs";
import { PrismaClient } from "@prisma/client";
import { accedi, attendiPassoSuccessivo, attivaDuePassaggi, chiaveInPagina, codiceAdesso, inserisciCodice, ricordaChiave, spuntaRobot } from "./accesso-e2e";
import { codiceDelPasso, passoDi } from "../src/lib/auth/totp";

try {
  process.loadEnvFile();
} catch {
  // nessun file .env
}

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const ADMIN = { email: process.env.ADMIN_EMAIL ?? "", password: process.env.ADMIN_PASSWORD ?? "" };
const COLLAB = { email: "collaboratore@studio.local", password: "Collaboratore123!" };
const CLIENTE = { email: "cliente@rossi-impianti.it", password: "Cliente123!" };
const exePath = fs.existsSync("/opt/pw-browsers/chromium") ? "/opt/pw-browsers/chromium" : undefined;
const prisma = new PrismaClient();
let failures = 0;

function check(cond: boolean, label: string, extra = "") {
  if (!cond) failures++;
  console.log(`${cond ? "OK " : "ERR"} ${label}${cond || !extra ? "" : " — " + extra}`);
}

async function nuova(browser: Browser) {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  return ctx.newPage();
}

/** Compila email e password e spunta la casella, senza inviare. */
async function compila(page: Page, email: string, password: string) {
  await page.goto(`${BASE}/login`);
  await page.fill('input[name="email"]', email);
  await page.fill('input[name="password"]', password);
  await spuntaRobot(page);
}

async function invia(page: Page) {
  await Promise.all([page.waitForLoadState("networkidle").catch(() => null), page.click('button[type="submit"]')]);
  await page.waitForTimeout(600);
}

const testo = async (page: Page) => ((await page.textContent("body")) ?? "").replace(/\s+/g, " ");
const dove = (page: Page) => new URL(page.url()).pathname;

/** Un codice di 6 cifre sicuramente sbagliato adesso. */
function codiceSbagliato(chiave: string) {
  const p = passoDi(Date.now());
  const validi = new Set([-1, 0, 1, 2].map((d) => codiceDelPasso(chiave, p + d)));
  for (let n = 0; ; n++) {
    const c = String(n).padStart(6, "0");
    if (!validi.has(c)) return c;
  }
}

async function main() {
  if (!ADMIN.email || !ADMIN.password) throw new Error("Servono ADMIN_EMAIL e ADMIN_PASSWORD (quelle del seed).");
  const browser = await chromium.launch({ executablePath: exePath });
  try {
    const collab = await prisma.user.findUniqueOrThrow({ where: { email: COLLAB.email } });
    check(!collab.totpAttivo, "all'inizio il collaboratore non ha la verifica in due passaggi");

    // --- 1. «Non sono un robot» ---------------------------------------------------------------
    const p = await nuova(browser);
    await p.goto(`${BASE}/login`);
    check((await p.locator('input[name="umano"]').count()) === 1 && (await p.locator('input[name="umano"]').getAttribute("required")) !== null, "la pagina di accesso ha la casella «Non sono un robot», obbligatoria");
    await p.fill('input[name="email"]', CLIENTE.email);
    await p.fill('input[name="password"]', CLIENTE.password);
    check(!(await p.$eval("form", (f) => (f as HTMLFormElement).checkValidity())), "senza la spunta il modulo non parte");
    await spuntaRobot(p);
    check(/Verifica riuscita/.test(await testo(p)), "spuntando la casella il browser supera la prova da solo");

    // una prova già spesa: password sbagliata con la prima, poi la stessa prova rimessa a mano con la password giusta
    const spesa = await p.evaluate(() => ({ codice: (document.querySelector('input[name="sfida"]') as HTMLInputElement).value, numero: (document.querySelector('input[name="sfida_numero"]') as HTMLInputElement).value }));
    await p.fill('input[name="password"]', "sbagliata-di-sicuro");
    await invia(p);
    check(/Credenziali non valide/.test(await testo(p)), "con la prova giusta e la password sbagliata risponde «Credenziali non valide»");
    await p.waitForFunction((vecchia) => { const v = (document.querySelector('input[name="sfida"]') as HTMLInputElement).value; return v !== "" && v !== vecchia; }, spesa.codice, { timeout: 20000 });
    check(await p.locator('input[name="umano"]').isChecked(), "dopo un errore la spunta resta e il browser prepara da solo una prova nuova");
    await p.fill('input[name="email"]', CLIENTE.email);
    await p.fill('input[name="password"]', CLIENTE.password);
    await p.evaluate((s) => { (document.querySelector('input[name="sfida"]') as HTMLInputElement).value = s.codice; (document.querySelector('input[name="sfida_numero"]') as HTMLInputElement).value = s.numero; }, spesa);
    await invia(p);
    check(dove(p) === "/login" && /Spunta «Non sono un robot»/.test(await testo(p)), "una prova già usata non vale una seconda volta, nemmeno con la password giusta", dove(p));

    // un numero sbagliato
    await p.waitForFunction((vecchia) => { const v = (document.querySelector('input[name="sfida"]') as HTMLInputElement).value; return v !== "" && v !== vecchia; }, spesa.codice, { timeout: 20000 });
    await p.fill('input[name="email"]', CLIENTE.email);
    await p.fill('input[name="password"]', CLIENTE.password);
    await p.evaluate(() => { const n = document.querySelector('input[name="sfida_numero"]') as HTMLInputElement; n.value = String((Number(n.value) + 1) % 400000); });
    await invia(p);
    check(dove(p) === "/login" && /Spunta «Non sono un robot»/.test(await testo(p)), "con il numero sbagliato la prova non passa");

    // --- 2. il cliente entra con email e password ----------------------------------------------
    await accedi(p, BASE, CLIENTE.email, CLIENTE.password);
    check(dove(p).startsWith("/portale"), "il cliente entra con email e password, senza altri passaggi", dove(p));

    // --- 3. lo studio: al primo accesso si collega l'app ----------------------------------------
    const c = await nuova(browser);
    await compila(c, COLLAB.email, COLLAB.password);
    await Promise.all([c.waitForURL((u) => u.pathname !== "/login", { timeout: 20000 }), c.click('button[type="submit"]')]);
    check(dove(c) === "/login/attiva", "il collaboratore, dopo la password, arriva alla pagina per collegare l'app", dove(c));
    check((await c.locator("svg").count()) > 0 && /Authenticator/.test(await testo(c)), "la pagina mostra il codice da inquadrare e spiega che cosa fare");
    const chiaveA = await chiaveInPagina(c);
    check(chiaveA.length >= 16, "e la chiave da digitare a mano", `lunga ${chiaveA.length}`);

    const senza = await c.goto(`${BASE}/dashboard`);
    check(!!senza && dove(c) === "/login", "finché l'app non è collegata nessuna pagina riservata si apre", c.url());
    check(!(await prisma.user.findUniqueOrThrow({ where: { id: collab.id } })).lastLoginAt || (await prisma.user.findUniqueOrThrow({ where: { id: collab.id } })).lastLoginAt!.getTime() === (collab.lastLoginAt?.getTime() ?? -1), "e l'accesso non risulta avvenuto");

    // un tentativo lasciato a metà: al successivo la chiave è un'altra
    await compila(c, COLLAB.email, COLLAB.password);
    await Promise.all([c.waitForURL((u) => u.pathname !== "/login", { timeout: 20000 }), c.click('button[type="submit"]')]);
    const chiaveB = await chiaveInPagina(c);
    check(dove(c) === "/login/attiva" && chiaveB !== chiaveA && chiaveB.length >= 16, "a ogni nuovo tentativo la chiave da collegare cambia");

    // la chiave del tentativo precedente non serve più
    const rVecchia = await c.evaluate(async (codice) => { const r = await fetch("/api/auth/attiva", { method: "POST", headers: { "Content-Type": "application/json", "X-Emvas-Richiesta": "attiva" }, body: JSON.stringify({ codice }) }); return { stato: r.status, corpo: await r.json() }; }, codiceAdesso(chiaveA));
    check(rVecchia.stato === 400 && rVecchia.corpo.ok === false, "il codice della chiave vecchia viene rifiutato", JSON.stringify(rVecchia));
    await c.fill('input[name="codice"]', codiceSbagliato(chiaveB));
    await c.click('button:has-text("Attiva ed entra")');
    await c.waitForSelector('[role="alert"], .text-red-700, .text-red-800', { timeout: 10000 }).catch(() => null);
    check(/Codice non valido/.test(await testo(c)) && dove(c) === "/login/attiva", "un codice sbagliato non attiva niente", (await testo(c)).slice(0, 160));
    check(!(await prisma.user.findUniqueOrThrow({ where: { id: collab.id } })).totpAttivo, "nel database la verifica è ancora spenta");

    // senza l'intestazione della pagina la chiamata non vale (un altro sito non la può fare)
    const rFuori = await c.evaluate(async () => (await fetch("/api/auth/attiva", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ codice: "123456" }) })).status);
    check(rFuori === 400, "la chiamata senza l'intestazione della pagina viene respinta", String(rFuori));

    const { chiave, codici } = await attivaDuePassaggi(c);
    ricordaChiave(BASE, COLLAB.email, chiave);
    check(dove(c) === "/dashboard", "con il codice giusto la verifica si attiva e si entra", dove(c));
    check(codici.length >= 8 && codici.every((x) => /^[a-z0-9]{5}-[a-z0-9]{5}$/.test(x)), "prima di entrare si vedono i codici di recupero", codici.slice(0, 2).join(" "));
    const dopo = await prisma.user.findUniqueOrThrow({ where: { id: collab.id } });
    check(dopo.totpAttivo && !!dopo.totpConfermato && dopo.sessionVersion === collab.sessionVersion + 1 && !!dopo.lastLoginAt, "nel database: verifica attiva, sessioni precedenti chiuse, accesso registrato");
    check((await prisma.auditLog.count({ where: { userId: collab.id, azione: "TOTP_ATTIVATA" } })) === 1 && (await prisma.auditLog.count({ where: { userId: collab.id, azione: "LOGIN_ATTESA_ATTIVAZIONE" } })) >= 2, "il registro riporta i tentativi e l'attivazione");
    check((await prisma.notification.count({ where: { userId: collab.id, titolo: "Verifica in due passaggi attivata" } })) === 1, "la persona riceve l'avviso che la verifica è stata attivata");

    // senza il cookie del passaggio intermedio la pagina e la chiamata non servono a niente
    const f = await nuova(browser);
    await f.goto(`${BASE}/login/attiva`);
    check(dove(f) === "/login" && f.url().includes("codice-scaduto"), "aprire la pagina di attivazione senza essere passati dalla password riporta all'accesso", f.url());
    const rSenza = await f.evaluate(async () => (await fetch("/api/auth/attiva", { method: "POST", headers: { "Content-Type": "application/json", "X-Emvas-Richiesta": "attiva" }, body: JSON.stringify({ codice: "123456" }) })).status);
    check(rSenza === 401, "e la chiamata senza la password risponde che non è autorizzata", String(rSenza));

    // --- 4. dal secondo accesso serve il codice -------------------------------------------------
    const c2 = await nuova(browser);
    await compila(c2, COLLAB.email, COLLAB.password);
    await Promise.all([c2.waitForURL((u) => u.pathname !== "/login", { timeout: 20000 }), c2.click('button[type="submit"]')]);
    check(dove(c2) === "/login/codice", "al secondo accesso, dopo la password, viene chiesto il codice", dove(c2));
    await inserisciCodice(c2, chiave);
    check(dove(c2) === "/dashboard", "con il codice dell'app si entra", dove(c2));

    // --- 5. cambiare telefono: disattiva, esce, ricollega ---------------------------------------
    await c2.goto(`${BASE}/impostazioni#verifica-due-passaggi`);
    check(/Cambia telefono o app/.test(await testo(c2)) && /obbligatoria/.test(await testo(c2)), "in Impostazioni la disattivazione è presentata come cambio di telefono");
    await c2.click('summary:has-text("Cambia telefono o app")');
    await c2.fill("#totp-password", COLLAB.password);
    await attendiPassoSuccessivo();
    await c2.fill("#totp-disattiva", codiceAdesso(chiave));
    await Promise.all([c2.waitForURL((u) => u.pathname === "/login", { timeout: 20000 }), c2.click('button:has-text("Disattiva ed esci")')]);
    check(dove(c2) === "/login" && /colleghi la nuova app/.test(await testo(c2)), "disattivando si esce, con la spiegazione di che cosa succede al rientro", c2.url());
    check(!(await prisma.user.findUniqueOrThrow({ where: { id: collab.id } })).totpAttivo, "nel database la verifica è spenta");
    const rChiusa = await c.goto(`${BASE}/dashboard`);
    check(!!rChiusa && dove(c) === "/login", "anche l'altra sessione della stessa persona è chiusa", c.url());
    await compila(c2, COLLAB.email, COLLAB.password);
    await Promise.all([c2.waitForURL((u) => u.pathname !== "/login", { timeout: 20000 }), c2.click('button[type="submit"]')]);
    const chiaveC = await chiaveInPagina(c2);
    check(dove(c2) === "/login/attiva" && chiaveC !== chiave, "al rientro si collega di nuovo l'app, con una chiave nuova", dove(c2));
    const seconda = await attivaDuePassaggi(c2);
    ricordaChiave(BASE, COLLAB.email, seconda.chiave);
    check(dove(c2) === "/dashboard", "e si entra", dove(c2));

    // --- 6. l'amministratore: anche lui la configura; poi azzera quella del collega --------------
    const a = await nuova(browser);
    await accedi(a, BASE, ADMIN.email, ADMIN.password);
    check(dove(a) === "/dashboard" && (await prisma.user.findUniqueOrThrow({ where: { email: ADMIN.email.toLowerCase() } })).totpAttivo, "anche l'amministratore, al primo accesso, collega l'app ed entra", dove(a));
    await a.goto(`${BASE}/team`);
    a.once("dialog", (d) => void d.accept());
    await a.locator("li", { hasText: COLLAB.email }).locator('button:has-text("Azzera verifica in due passaggi")').click();
    await a.waitForFunction(() => /collegherà di nuovo l'app/.test(document.body.textContent ?? ""), null, { timeout: 15000 }).catch(() => null);
    check(/collegherà di nuovo l'app/.test(await testo(a)), "l'amministratore azzera la verifica del collega e legge che cosa succederà", (await testo(a)).slice(0, 200));
    check(!(await prisma.user.findUniqueOrThrow({ where: { id: collab.id } })).totpAttivo, "nel database la verifica del collega è spenta");
    const rAzzerata = await c2.goto(`${BASE}/dashboard`);
    check(!!rAzzerata && dove(c2) === "/login", "la sessione del collega è chiusa", c2.url());
    await compila(c2, COLLAB.email, COLLAB.password);
    await Promise.all([c2.waitForURL((u) => u.pathname !== "/login", { timeout: 20000 }), c2.click('button[type="submit"]')]);
    check(dove(c2) === "/login/attiva", "al prossimo accesso il collega riconfigura la verifica", dove(c2));
  } finally {
    await browser.close();
    await prisma.$disconnect();
  }
  console.log(failures ? `\n${failures} problemi rilevati` : "\nAccesso protetto verificato");
  process.exit(failures ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
