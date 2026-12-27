/* eslint-disable no-console */
// Smoke test end-to-end: avvia un browser, effettua il login e visita le pagine principali
// (desktop e mobile), segnalando errori di console/pagina. Uso: BASE_URL=http://localhost:3000 npx tsx scripts/smoke.ts
import { chromium, type Page } from "playwright";
import fs from "node:fs";
import { accedi } from "./accesso-e2e";

// Le credenziali sono quelle con cui il seed ha creato l'amministratore (ADMIN_EMAIL e ADMIN_PASSWORD
// nel file .env); le variabili d'ambiente, se presenti, hanno la precedenza.
try {
  process.loadEnvFile();
} catch {
  // nessun file .env
}

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const ADMIN = { email: process.env.ADMIN_EMAIL ?? "a.missori@emvas.tax", password: process.env.ADMIN_PASSWORD ?? "CambiaSubito123!" };
const CLIENTE = { email: "cliente@rossi-impianti.it", password: "Cliente123!" };
const OUT = process.env.SCREENSHOT_DIR ?? "screenshots";
const exePath = process.env.CHROMIUM_PATH ?? (fs.existsSync("/opt/pw-browsers/chromium") ? "/opt/pw-browsers/chromium" : undefined);

const STAFF_PAGES = ["/dashboard", "/clienti", "/clienti/nuovo", "/attivita", "/attivita/nuova", "/scadenzario", "/scadenzario?mese=2026-10", "/scadenzario?vista=settimana", "/scadenzario?vista=giorno", "/scadenzario?vista=programma", "/email", "/email?vista=tutte&q=has%3Aattachment", "/documenti", "/documenti?vista=da-smistare", "/documenti/richieste", "/documenti?vista=clienti", "/documenti?tipo=pdf&periodo=30", "/chat", "/team", "/team/assenze", "/adempimenti", "/circolari", "/circolari/nuova", "/contatti", "/contatti?chi=clienti&q=rossi", "/contatti/comunicazioni", "/contatti/comunicazioni/nuova", "/contatti/categorie", "/contatti/collegamenti", "/notifiche", "/notifiche?vista=tutte", "/registro", "/registro?gruppo=accessi", "/impostazioni"];
const PORTAL_PAGES = ["/portale/avvisi", "/portale"];
/** SOLO=desktop oppure SOLO=mobile: metà prova, per eseguire le due metà insieme. */
const SOLO = process.env.SOLO;

let failures = 0;

async function login(page: Page, email: string, password: string) {
  await accedi(page, BASE, email, password);
}

async function visit(page: Page, path: string, label: string) {
  const errors: string[] = [];
  const onConsole = (m: { type(): string; text(): string }) => {
    if (m.type() === "error") errors.push(m.text());
  };
  const onPageError = (e: Error) => errors.push(`pageerror: ${e.message}`);
  page.on("console", onConsole);
  page.on("pageerror", onPageError);
  const res = await page.goto(`${BASE}${path}`, { waitUntil: "networkidle", timeout: 30000 });
  const status = res?.status() ?? 0;
  const body = await page.textContent("body");
  const hasErrorText = /Application error|Unhandled Runtime Error|Internal Server Error/i.test(body ?? "");
  await page.screenshot({ path: `${OUT}/${label}${path.replace(/[\/?=&]/g, "_")}.png`, fullPage: true });
  page.off("console", onConsole);
  page.off("pageerror", onPageError);
  const relevant = errors.filter((e) => !/favicon|service worker|sw\.js|hydrat/i.test(e));
  const ok = status < 400 && !hasErrorText && relevant.length === 0;
  if (!ok) failures++;
  console.log(`${ok ? "OK " : "ERR"} ${label} ${path} [${status}]${relevant.length ? " console: " + relevant.join(" | ").slice(0, 300) : ""}${hasErrorText ? " (testo di errore in pagina)" : ""}`);
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ executablePath: exePath });
  try {
    for (const [label, viewport] of [["desktop", { width: 1366, height: 900 }], ["mobile", { width: 390, height: 844 }]] as const) {
      if (SOLO && SOLO !== label) continue;
      const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, isMobile: label === "mobile", hasTouch: label === "mobile" });
      const page = await ctx.newPage();
      await login(page, ADMIN.email, ADMIN.password);
      console.log(`[${label}] login admin -> ${page.url()}`);
      for (const p of STAFF_PAGES) await visit(page, p, label);
      // prima scheda cliente disponibile
      await page.goto(`${BASE}/clienti`);
      const hrefs = await page.locator('a[href^="/clienti/"]').evaluateAll((els) => els.map((e) => e.getAttribute("href") ?? ""));
      const firstClient = hrefs.find((h) => /^\/clienti\/(?!nuovo$)[^/?]+$/.test(h)) ?? null;
      if (firstClient && /^\/clienti\/[^/?]+$/.test(firstClient)) {
        for (const tab of ["", "?tab=attivita", "?tab=email", "?tab=chat", "?tab=documenti"]) await visit(page, `${firstClient}${tab}`, label);
      } else {
        console.log(`[${label}] nessuna scheda cliente trovata`);
      }
      // pratiche a passaggi: la tabella di un adempimento, quella di un percorso su misura e il suo avvio
      await page.goto(`${BASE}/adempimenti`);
      const tabelle = await page.locator('a[href*="/avanzamento"]').evaluateAll((els) => els.map((e) => e.getAttribute("href") ?? ""));
      const conPeriodo = tabelle.find((h) => h.includes("?p="));
      const percorso = await page.locator('#percorsi a[href*="/avanzamento"]').first().getAttribute("href").catch(() => null);
      const avvio = await page.locator('#percorsi a[href^="/attivita/nuova?template="]').first().getAttribute("href").catch(() => null);
      if (!conPeriodo && !percorso) console.log(`[${label}] nessuna tabella di adempimento trovata`);
      for (const h of [conPeriodo, percorso, avvio]) if (h) await visit(page, h, label);
      await ctx.close();

      const ctx2 = await browser.newContext({ viewport, deviceScaleFactor: 1, isMobile: label === "mobile", hasTouch: label === "mobile" });
      const page2 = await ctx2.newPage();
      try {
        await login(page2, CLIENTE.email, CLIENTE.password);
        console.log(`[${label}] login cliente -> ${page2.url()}`);
        for (const p of PORTAL_PAGES) await visit(page2, p, `${label}-portale`);
        const folderHrefs = await page2.locator('a[href^="/portale/cartelle/"]').evaluateAll((els) => els.map((e) => e.getAttribute("href") ?? ""));
        if (folderHrefs[0]) await visit(page2, folderHrefs[0], `${label}-portale`);
        else console.log(`[${label}] nessuna cartella nel portale`);
        // lo staff non deve entrare nel portale e il cliente non nello studio
        const r = await page2.goto(`${BASE}/dashboard`);
        console.log(`[${label}] cliente su /dashboard -> ${r?.url()} (atteso /portale)`);
        if (!(r?.url() ?? "").includes("/portale")) failures++;
      } catch (e) {
        console.log(`[${label}] login cliente non riuscito (dati demo assenti?): ${(e as Error).message.split("\n")[0]}`);
      }
      await ctx2.close();
    }
  } finally {
    await browser.close();
  }
  console.log(failures ? `\n${failures} problemi rilevati` : "\nSmoke test superato");
  process.exit(failures ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
