// Accesso per i test end-to-end (smoke.ts, e2e-flussi.ts, e2e-accesso.ts…): la casella «Non sono un robot», la
// pagina in cui lo studio collega l'app di autenticazione e quella del codice. Il codice si calcola dalla chiave
// dell'account, come farebbe l'app sul telefono.
// Con la verifica obbligatoria ogni accesso dello studio chiede un codice, e un codice vale una volta sola ogni 30
// secondi: le prove che non riguardano l'accesso si eseguono con DUE_PASSAGGI_STAFF=facoltativi sul server.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Page } from "playwright";
import { codiceDelPasso, passoDi, SECONDI_PER_PASSO } from "../src/lib/auth/totp";

/** Il codice che l'app mostrerebbe adesso per questa chiave. */
export function codiceAdesso(chiave: string) {
  return codiceDelPasso(chiave.replace(/\s/g, ""), passoDi(Date.now()));
}

/** Attende l'inizio del prossimo passo di 30 secondi (un codice appena usato non vale due volte). */
export async function attendiPassoSuccessivo() {
  const periodo = SECONDI_PER_PASSO * 1000;
  await new Promise((r) => setTimeout(r, periodo - (Date.now() % periodo) + 500));
}

/** Compila la pagina del codice; se il codice è appena stato usato aspetta il successivo e riprova. */
export async function inserisciCodice(page: Page, chiave: string) {
  for (let tentativo = 0; tentativo < 2; tentativo++) {
    await page.fill('input[name="codice"]', codiceAdesso(chiave));
    await Promise.all([
      page.waitForURL((u) => u.pathname !== "/login/codice", { timeout: 10000 }).catch(() => null),
      page.click('button[type="submit"]:has-text("Accedi")'),
    ]);
    if (new URL(page.url()).pathname !== "/login/codice") return;
    const testo = (await page.textContent("body")) ?? "";
    if (!testo.includes("appena stato usato")) throw new Error(`Codice rifiutato: ${testo.replace(/\s+/g, " ").slice(0, 200)}`);
    await attendiPassoSuccessivo();
  }
  throw new Error("Codice rifiutato due volte");
}

// Le chiavi degli account che hanno collegato «l'app» durante le prove, per server e per email: servono agli accessi
// successivi, anche da un altro programma di prova sullo stesso server.
const FILE_CHIAVI = path.join(os.tmpdir(), "emvas-e2e-chiavi.json");
function chiavi(): Record<string, string> {
  try {
    return JSON.parse(fs.readFileSync(FILE_CHIAVI, "utf8")) as Record<string, string>;
  } catch {
    return {};
  }
}
export function chiaveDi(base: string, email: string): string | undefined {
  return chiavi()[`${base}|${email}`];
}
export function ricordaChiave(base: string, email: string, chiave: string) {
  fs.writeFileSync(FILE_CHIAVI, JSON.stringify({ ...chiavi(), [`${base}|${email}`]: chiave }));
}

/** Spunta «Non sono un robot», se la pagina ha la casella, e aspetta che il browser abbia finito il calcolo. */
export async function spuntaRobot(page: Page) {
  const casella = page.locator('input[name="umano"]');
  if (!(await casella.count())) return;
  if (!(await casella.isChecked())) await casella.check();
  await page.waitForFunction(() => (document.querySelector('input[name="sfida_numero"]') as HTMLInputElement | null)?.value !== "", null, { timeout: 20000 });
}

/** La chiave mostrata nella pagina /login/attiva (quella che si digiterebbe nell'app al posto del codice QR). */
export async function chiaveInPagina(page: Page) {
  return ((await page.textContent("span.select-all")) ?? "").replace(/\s/g, "");
}

/**
 * La pagina /login/attiva: collega «l'app» (la chiave letta dalla pagina), legge i codici di recupero ed entra.
 * Rende la chiave e i codici.
 */
export async function attivaDuePassaggi(page: Page): Promise<{ chiave: string; codici: string[] }> {
  const chiave = await chiaveInPagina(page);
  if (!chiave) throw new Error("Nella pagina di attivazione manca la chiave da collegare all'app.");
  await page.fill('input[name="codice"]', codiceAdesso(chiave));
  await page.click('button:has-text("Attiva ed entra")');
  await page.waitForSelector('button:has-text("Li ho salvati: entra")', { timeout: 15000 });
  const codici = await page.$$eval("ul.font-mono li", (li) => li.map((x) => (x.textContent ?? "").trim()));
  await Promise.all([page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 20000 }), page.click('button:has-text("Li ho salvati: entra")')]);
  return { chiave, codici };
}

/**
 * Email e password, con la casella «Non sono un robot». Chi è dello studio e non ha ancora la verifica in due
 * passaggi la attiva qui (la chiave resta in memoria per gli accessi successivi); chi ce l'ha inserisce il codice:
 * serve la chiave dell'account (parametro, variabile E2E_TOTP_SECRET, oppure quella ricordata dall'attivazione).
 */
export async function accedi(page: Page, base: string, email: string, password: string, chiave = process.env.E2E_TOTP_SECRET) {
  await page.goto(`${base}/login`);
  await page.fill('input[name="email"]', email);
  await page.fill('input[name="password"]', password);
  await spuntaRobot(page);
  await Promise.all([page.waitForURL((u) => u.pathname !== "/login", { timeout: 20000 }), page.click('button[type="submit"]')]);
  const dove = new URL(page.url()).pathname;
  if (dove === "/login/attiva") {
    ricordaChiave(base, email, (await attivaDuePassaggi(page)).chiave);
    return;
  }
  if (dove !== "/login/codice") return;
  const sua = chiave ?? chiaveDi(base, email);
  if (!sua) throw new Error(`${email} ha la verifica in due passaggi attiva: imposta E2E_TOTP_SECRET con la chiave dell'account.`);
  await inserisciCodice(page, sua);
}
