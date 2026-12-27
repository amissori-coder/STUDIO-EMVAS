// Prova dal vero degli avvisi per le circolari, senza toccare il sito né la posta dello studio: questo
// script fa da sito (WordPress finto, porta 4020) e da server di posta (porta 4025), e la piattaforma va
// avviata puntando qui, con i dati demo:
//   CIRCOLARI_SITO=http://127.0.0.1:4020 SMTP_HOST=127.0.0.1 SMTP_PORT=4025 SMTP_USER= \
//   SMTP_FROM='Studio EMVAS <studio@prova.local>' CRON_SECRET=prova ENABLE_CRON=false npm start
// Uso: BASE_URL=http://localhost:3000 CRON_SECRET=prova npx tsx scripts/e2e-circolari.ts
import http from "node:http";
import net from "node:net";
import fs from "node:fs";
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
const SITO = "http://127.0.0.1:4020";
const ADMIN = { email: process.env.ADMIN_EMAIL ?? "", password: process.env.ADMIN_PASSWORD ?? "" };
const CLIENTE = { email: "cliente@rossi-impianti.it", password: "Cliente123!" };
const SCHERMATE = process.env.SCHERMATE;
const exePath = fs.existsSync("/opt/pw-browsers/chromium") ? "/opt/pw-browsers/chromium" : undefined;
const prisma = new PrismaClient();
let errori = 0;

function verifica(ok: boolean, che: string, extra: unknown = "") {
  if (!ok) errori++;
  console.log(`${ok ? "OK " : "ERR"} ${che}${ok ? "" : ` ${JSON.stringify(extra)}`}`);
}

// --- sito finto: quello di prima, in WordPress; quello nuovo lo prova e2e-contatti --------------------------------------------------------------------------------------
interface Articolo {
  id: number;
  data: Date;
  titolo: string;
  numero: number;
}
const articoli: Articolo[] = [];
let sitoGuasto = false;
let richieste = 0;
const pubblica = (id: number, titolo: string, numero: number, data = new Date()) => articoli.push({ id, titolo, numero, data });
const comeWp = (a: Articolo) => ({
  id: a.id,
  date_gmt: a.data.toISOString().slice(0, 19),
  link: `${SITO}/articolo-${a.id}/`,
  title: { rendered: a.titolo },
  content: { rendered: `<blockquote><p>La presente Circolare analizza le regole dell&#8217;articolo ${a.id}, con esempi e scadenze.</p></blockquote><a href="${SITO}/wp-content/${a.numero}_prova.pdf">PDF</a>` },
});
const sito = http.createServer((req, res) => {
  richieste++;
  const u = new URL(req.url ?? "/", SITO);
  const json = (stato: number, dati: unknown) => res.writeHead(stato, { "Content-Type": "application/json" }).end(JSON.stringify(dati));
  if (sitoGuasto) return json(503, { message: "guasto" });
  if (u.pathname === "/wp-json/wp/v2/categories") return json(200, u.searchParams.get("slug") === "circolari-di-studio" ? [{ id: 39 }] : []);
  if (u.pathname === "/wp-json/wp/v2/posts") {
    if (u.searchParams.get("categories") !== "39") return json(400, {});
    return json(200, [...articoli].sort((a, b) => +b.data - +a.data).slice(0, Number(u.searchParams.get("per_page"))).map(comeWp));
  }
  const uno = /\/posts\/(\d+)$/.exec(u.pathname)?.[1];
  const a = articoli.find((x) => x.id === Number(uno));
  if (uno) return a ? json(200, comeWp(a)) : json(404, {});
  res.writeHead(200, { "Content-Type": "text/html" }).end(`<h1>${u.pathname}</h1>`);
});

// --- posta finta -------------------------------------------------------------------------------------
interface Lettera {
  a: string;
  testo: string;
}
const lettere: Lettera[] = [];
let postaGuasta = false;
let connessioni = 0;
const posta = net.createServer((s) => {
  connessioni++;
  let a = "";
  let corpo: string | null = null;
  let resto = "";
  const di = (t: string) => s.write(`${t}\r\n`);
  di("220 prova");
  s.on("error", () => {});
  s.on("data", (d) => {
    resto += d.toString("utf8");
    for (let i; (i = resto.indexOf("\r\n")) >= 0; ) {
      const riga = resto.slice(0, i);
      resto = resto.slice(i + 2);
      if (corpo !== null) {
        if (riga === ".") {
          lettere.push({ a, testo: corpo });
          corpo = null;
          di("250 presa");
        } else corpo += `${riga}\n`;
      } else if (/^(EHLO|HELO)/i.test(riga)) di("250 prova");
      else if (/^RCPT TO:/i.test(riga)) {
        a = /<([^>]+)>/.exec(riga)?.[1] ?? "";
        di(postaGuasta ? "550 rifiutata" : "250 ok");
      } else if (/^DATA/i.test(riga)) {
        corpo = "";
        di("354 avanti");
      } else if (/^QUIT/i.test(riga)) {
        di("221 ciao");
        s.end();
      } else di("250 ok");
    }
  });
});

const elabora = async () => {
  const r = await fetch(`${BASE}/api/cron/circolari`, { headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` } });
  return { stato: r.status, ...((await r.json().catch(() => ({}))) as { nuove?: number; inviate?: number; attive?: boolean }) };
};
const statoDi = async (wpId: number) => (await prisma.circolare.findUnique({ where: { wpId } }))?.stato ?? null;
/** Come se la circolare fosse stata trovata un'ora fa: il quarto d'ora di attesa è passato. */
const invecchia = (wpId: number) => prisma.circolare.update({ where: { wpId }, data: { vistaIl: new Date(Date.now() - 3600_000) } });
async function finche(cond: () => Promise<boolean> | boolean, ms = 15_000) {
  for (const fine = Date.now() + ms; Date.now() < fine; await new Promise((r) => setTimeout(r, 200))) if (await cond()) return true;
  return false;
}
async function foto(page: Page, nome: string) {
  if (SCHERMATE) await page.screenshot({ path: `${SCHERMATE}/${nome}.png`, fullPage: true });
}

async function main() {
  if (!/127\.0\.0\.1|localhost/.test(BASE)) throw new Error("questa prova scrive nel database: solo in locale");
  await new Promise<void>((r) => sito.listen(4020, "127.0.0.1", r));
  await new Promise<void>((r) => posta.listen(4025, "127.0.0.1", r));
  pubblica(1, "VECCHIA CIRCOLARE SULL&#8217;IVA", 10, new Date(Date.now() - 5 * 86_400_000));

  // una persona che segue due aziende (deve ricevere un avviso solo) e una il cui accesso è disattivato
  const aziende = await prisma.client.findMany({ where: { attivo: true }, select: { id: true }, orderBy: { id: "asc" }, take: 2 });
  for (const [email, attivo] of [["due-aziende@prova.local", true], ["disattivata@prova.local", false]] as const) {
    await prisma.user.upsert({ where: { email }, update: {}, create: { email, nome: "Anna Prova", ruolo: "CLIENTE", attivo, accessiClienti: { create: aziende.map((a) => ({ clientId: a.id })) } } });
  }
  const attesi = await prisma.user.count({ where: { ruolo: "CLIENTE", attivo: true, accessiClienti: { some: { client: { attivo: true } } } } });
  verifica(attesi > 0, `dati demo con clienti che hanno un accesso (${attesi})`);

  const browser = await chromium.launch({ executablePath: exePath });
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  const page = await ctx.newPage();
  page.on("dialog", (d) => d.accept());
  await accedi(page, BASE, ADMIN.email, ADMIN.password);

  // spenta: nessuna richiesta al sito, nessuna sezione per i clienti
  richieste = 0;
  verifica((await elabora()).attive === false && richieste === 0, "spenta: il sito non viene nemmeno interrogato");

  const tel = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const cli = await tel.newPage();
  await accedi(cli, BASE, CLIENTE.email, CLIENTE.password);
  await cli.goto(`${BASE}/portale`);
  verifica((await cli.locator('nav[aria-label="Area clienti"] >> text=Circolari').count()) === 0, "spenta: nell'area clienti la sezione non compare");
  await cli.goto(`${BASE}/portale/circolari`);
  verifica(new URL(cli.url()).pathname === "/portale", "spenta: l'indirizzo della sezione riporta all'inizio");

  await page.goto(`${BASE}/circolari`);
  await foto(page, "studio-spenta");
  await page.click("text=Prova su di me");
  await page.waitForSelector("text=mandata solo a te");
  verifica(lettere.length === 1 && lettere[0]!.a === ADMIN.email, "«Prova su di me» scrive solo a chi la chiede", lettere.map((l) => l.a));
  lettere.length = 0;

  sitoGuasto = true;
  await page.click("text=Accendi gli avvisi");
  await page.waitForSelector("text=Il sito dello studio non risponde");
  verifica((await prisma.setting.count({ where: { key: "circolari.dal" } })) === 0, "col sito guasto non si accende a metà");
  sitoGuasto = false;
  await page.click("text=Accendi gli avvisi");
  await page.waitForSelector("text=Avvisi accesi");
  await elabora();
  verifica((await statoDi(1)) === "ARCHIVIO" && lettere.length === 0, "accesa: quelle già pubblicate non avvisano nessuno");

  // nuova circolare: attesa, poi avviso
  await new Promise((r) => setTimeout(r, 1100)); // WordPress scrive la data al secondo
  pubblica(2, "OMESSO VERSAMENTO IVA &#8211; RILEVANZA PENALE", 11);
  const trovata = await elabora();
  verifica(trovata.nuove === 1 && trovata.inviate === 0 && lettere.length === 0, "nuova: trovata, ma aspetta prima di avvisare", trovata);
  await page.goto(`${BASE}/circolari`);
  verifica((await page.locator("text=/Gli avvisi partono (oggi|domani) dalle/").count()) === 1, "lo studio vede quando parte");
  await cli.goto(`${BASE}/portale/circolari`);
  verifica((await cli.locator("text=Omesso versamento IVA").count()) === 0, "il cliente non la vede finché può ancora essere ritirata");
  await foto(page, "studio-in-attesa");

  await invecchia(2);
  const adesso = new Date().getHours();
  const diGiorno = adesso >= ORA_INIZIO && adesso < ORA_FINE;
  const automatica = await elabora();
  verifica(automatica.inviate === (diGiorno ? 1 : 0), diGiorno ? "di giorno l'avviso parte da solo" : "di notte l'avviso non parte", automatica);
  if (!diGiorno) {
    await page.goto(`${BASE}/circolari`);
    await page.locator("li", { hasText: "Omesso versamento IVA" }).getByRole("button", { name: "Avvisa adesso" }).click();
    await finche(async () => (await statoDi(2)) === "INVIATA");
  }
  verifica((await statoDi(2)) === "INVIATA", "inviata", await statoDi(2));
  verifica(lettere.length === attesi && new Set(lettere.map((l) => l.a)).size === attesi, `una email a testa (${attesi})`, lettere.map((l) => l.a));
  verifica(connessioni <= 3, "le email riusano la stessa connessione", connessioni);
  verifica(/^To: [^,]+$/m.test(lettere[0]?.testo ?? "") && !/^(Cc|Bcc):/m.test(lettere[0]?.testo ?? ""), "un solo destinatario per email, mai in copia");
  const prima = lettere.length;
  // come se il server fosse caduto a metà: si riprende senza riscrivere a nessuno
  await prisma.circolare.update({ where: { wpId: 2 }, data: { stato: "IN_INVIO", subito: true } });
  await elabora();
  verifica((await statoDi(2)) === "INVIATA" && lettere.length === prima, "interrotta a metà e ripresa: nessuno la riceve due volte", lettere.length);
  await Promise.all([elabora(), elabora(), elabora()]);
  verifica(lettere.length === prima, "controlli sovrapposti: nessun doppione");

  // area clienti
  await cli.goto(`${BASE}/portale`);
  verifica((await cli.locator('nav[aria-label="Area clienti"] >> text=/^1$/').count()) === 1, "il cliente vede che c'è una circolare da leggere");
  await foto(cli, "cliente-inizio");
  await cli.goto(`${BASE}/portale/circolari`);
  verifica((await cli.locator("text=Nuova").count()) === 1, "segnata come nuova");
  await foto(cli, "cliente-circolari");
  const circolare = await prisma.circolare.findUniqueOrThrow({ where: { wpId: 2 } });
  const [scheda] = await Promise.all([tel.waitForEvent("page"), cli.click("text=Omesso versamento IVA")]);
  await scheda.waitForLoadState();
  verifica(scheda.url() === `${SITO}/articolo-2/`, "il titolo apre l'articolo sul sito", scheda.url());
  await scheda.close();
  await cli.goto(`${BASE}/portale`);
  verifica((await cli.locator('nav[aria-label="Area clienti"] >> text=/^1$/').count()) === 0, "aperta: non è più da leggere");
  const anonimo = await fetch(`${BASE}/circolare/${circolare.id}`, { redirect: "manual" });
  verifica(anonimo.status === 307 && anonimo.headers.get("location") === `${SITO}/articolo-2/`, "dal telefono si apre anche con la sessione scaduta");
  const inesistente = await fetch(`${BASE}/circolare/non-esiste`, { redirect: "manual" });
  verifica(inesistente.headers.get("location") === "/portale/circolari", "un rimando inesistente porta all'elenco");

  // il cliente sceglie di non riceverle
  await cli.goto(`${BASE}/portale/avvisi`);
  await foto(cli, "cliente-avvisi");
  await cli.locator('input[name="avvisoCircolari"]').uncheck();
  await cli.click('button:has-text("Salva")');
  await cli.waitForSelector("text=Scelte salvate");
  lettere.length = 0;
  pubblica(3, "ACCONTO IVA 2026", 12);
  await elabora();
  // la posta è guasta: nessuna email risulta inviata, e si può riprovare
  postaGuasta = true;
  await page.goto(`${BASE}/circolari`);
  await page.locator("li", { hasText: "Acconto IVA 2026" }).getByRole("button", { name: "Avvisa adesso" }).click();
  verifica(await finche(async () => (await statoDi(3)) === "INVIATA"), "«Avvisa adesso» parte subito, senza attesa né orari");
  await page.goto(`${BASE}/circolari`);
  verifica(lettere.length === 0 && (await page.locator("li", { hasText: "Acconto IVA 2026" }).locator(attesi - 1 === 1 ? "text=1 email non è partita" : `text=${attesi - 1} email non sono partite`).count()) === (attesi > 1 ? 1 : 0), "posta guasta: lo studio lo legge");
  await foto(page, "studio-errori");
  postaGuasta = false;
  if (attesi > 1) {
    await page.locator("li", { hasText: "Acconto IVA 2026" }).getByRole("button", { name: "Riprova" }).click();
    verifica(await finche(() => lettere.length === attesi - 1), "«Riprova» le manda", lettere.length);
  }
  verifica(!lettere.some((l) => l.a === CLIENTE.email), "chi le ha disattivate non riceve nulla");

  // conferma richiesta, clienti senza accesso, ritirata
  await page.goto(`${BASE}/circolari`);
  await page.locator('input[name="conferma"][value="1"]').check();
  await page.locator('input[name="senzaAccesso"]').check();
  await page.click('button:has-text("Salva")');
  await page.waitForSelector("text=Scelte salvate");
  lettere.length = 0;
  pubblica(4, "Regime fiscale degli omaggi", 13);
  await elabora();
  await invecchia(4);
  await elabora();
  verifica((await statoDi(4)) === "DA_CONFERMARE" && lettere.length === 0, "con la conferma richiesta non parte da sola");
  verifica((await prisma.notification.count({ where: { tipo: "CIRCOLARE", titolo: { contains: "Regime fiscale degli omaggi" }, user: { ruolo: "ADMIN" } } })) >= 1, "gli amministratori vengono avvisati");
  await page.goto(`${BASE}/circolari`);
  await foto(page, "studio-da-confermare");
  await page.locator("li", { hasText: "Regime fiscale" }).getByRole("button", { name: "Avvisa adesso" }).click();
  await finche(async () => (await statoDi(4)) === "INVIATA");
  const senza = await prisma.client.findMany({ where: { attivo: true, email: { not: null }, utenti: { none: { user: { attivo: true } } } }, select: { email: true } });
  const attesiSenza = new Set(senza.map((c) => c.email!.toLowerCase()));
  verifica(attesiSenza.size > 0 && [...attesiSenza].every((e) => lettere.filter((l) => l.a === e).length === 1), `scritto anche ai clienti senza accesso (${attesiSenza.size})`, lettere.map((l) => l.a));

  pubblica(5, "Pubblicata per sbaglio", 14);
  await elabora();
  articoli.splice(articoli.findIndex((a) => a.id === 5), 1);
  await elabora();
  verifica((await statoDi(5)) === "RITIRATA", "tolta dal sito prima dell'avviso: non parte", await statoDi(5));
  pubblica(5, "Pubblicata per sbaglio, corretta", 14);
  await elabora();
  verifica((await statoDi(5)) === "DA_CONFERMARE", "ripubblicata: torna fra quelle nuove", await statoDi(5));
  await page.goto(`${BASE}/circolari`);
  await page.locator("li", { hasText: "Pubblicata per sbaglio" }).getByRole("button", { name: "Non avvisare" }).click();
  verifica(await finche(async () => (await statoDi(5)) === "ARCHIVIO"), "«Non avvisare» la lascia nell'elenco e basta");

  // permessi
  const col = await browser.newContext();
  const colPage = await col.newPage();
  await accedi(colPage, BASE, "collaboratore@studio.local", "Collaboratore123!");
  await colPage.goto(`${BASE}/circolari`);
  verifica((await colPage.locator("text=Acconto IVA 2026").count()) === 1 && (await colPage.locator("text=/Avvisa adesso|Spegni gli avvisi/").count()) === 0, "un collaboratore vede l'elenco ma non può inviare");
  verifica((await fetch(`${BASE}/api/cron/circolari`)).status === 401, "l'elaborazione non parte senza chiave");

  await page.goto(`${BASE}/circolari`);
  await page.setViewportSize({ width: 390, height: 844 });
  await foto(page, "studio-telefono");
  await page.click("text=Spegni gli avvisi");
  await page.waitForSelector("text=Avvisi spenti");
  pubblica(6, "Dopo lo spegnimento", 15);
  await elabora();
  verifica((await statoDi(6)) === null, "spenta: non cerca più");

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
    posta.close();
    console.log(errori ? `\n${errori} controlli falliti` : "\nTutto a posto");
    process.exit(errori ? 1 : 0);
  });
