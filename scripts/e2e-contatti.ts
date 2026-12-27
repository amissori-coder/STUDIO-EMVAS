// Prova dal vero di contatti, email a gruppi e circolari dal PDF, senza toccare Gmail, il sito né le persone vere:
// questo script fa da sito (WordPress finto, porta 4030) e da Google (consenso e invio da Gmail, porta 4035).
// La piattaforma va avviata puntando qui, con i dati demo e senza SMTP:
//   CIRCOLARI_SITO=http://127.0.0.1:4030 GOOGLE_CLIENT_ID=finto GOOGLE_CLIENT_SECRET=finto \
//   GOOGLE_API_BASE=http://127.0.0.1:4035 SMTP_HOST= CRON_SECRET=prova ENABLE_CRON=false npm start
// Uso: BASE_URL=http://localhost:3000 CRON_SECRET=prova npx tsx scripts/e2e-contatti.ts
import http from "node:http";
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

// --- WordPress finto ---------------------------------------------------------------------------------
const UTENTE = { nome: "studio", password: "abcd efgh ijkl mnop qrst uvwx" };
interface Articolo {
  id: number;
  title: string;
  content: string;
  excerpt: string;
  status: string;
  slug: string;
  categories: number[];
  creato: Date;
  modificato: Date;
}
const articoli = new Map<number, Articolo>();
const media: { nome: string; dati: Buffer }[] = [];
const vista = (a: Articolo) => ({
  id: a.id,
  link: `${SITO}/${a.slug}/`,
  date_gmt: a.creato.toISOString().slice(0, 19),
  modified_gmt: a.modificato.toISOString(),
  status: a.status,
  title: { rendered: a.title },
  content: { rendered: a.content },
});
const sito = http.createServer(async (req, res) => {
  const u = new URL(req.url ?? "/", SITO);
  const json = (stato: number, dati: unknown) => res.writeHead(stato, { "Content-Type": "application/json" }).end(JSON.stringify(dati));
  const dentro = req.headers.authorization === `Basic ${Buffer.from(`${UTENTE.nome}:${UTENTE.password.replace(/ /g, "")}`).toString("base64")}`;
  const corpo = req.method === "POST" ? await corpoDi(req) : Buffer.alloc(0);
  const p = u.pathname.replace("/wp-json/wp/v2", "");
  if (req.headers.authorization && !dentro) return json(401, { code: "incorrect_password" });
  if (p === "/users/me") return dentro ? json(200, { id: 1, name: "Redazione", capabilities: { publish_posts: true, upload_files: true } }) : json(401, { code: "rest_not_logged_in" });
  if (p === "/categories") return json(200, [{ id: 39 }]);
  if (req.method === "POST" && !dentro) return json(401, { code: "rest_cannot_create" });
  if (p === "/media") {
    const testa = corpo.toString("latin1");
    const nome = /filename="([^"]+)"/.exec(testa)?.[1] ?? "";
    media.push({ nome, dati: corpo.subarray(testa.indexOf("%PDF")) });
    return json(201, { id: 900 + media.length, source_url: `${SITO}/wp-content/uploads/${nome}` });
  }
  const id = Number(/^\/posts\/(\d+)$/.exec(p)?.[1]);
  if (req.method === "POST" && (p === "/posts" || id)) {
    const d = JSON.parse(corpo.toString()) as Partial<Articolo>;
    const vecchio = id ? articoli.get(id) : undefined;
    if (id && !vecchio) return json(404, { code: "rest_post_invalid_id" });
    const a: Articolo = { ...(vecchio ?? { id: 5000 + articoli.size, creato: new Date(), slug: "", categories: [] }), ...d, modificato: new Date() } as Articolo;
    articoli.set(a.id, a);
    return json(id ? 200 : 201, vista(a));
  }
  if (id) {
    const a = articoli.get(id);
    return a && (a.status === "publish" || dentro) ? json(200, vista(a)) : json(a ? 401 : 404, {});
  }
  if (p === "/posts") return json(200, [...articoli.values()].filter((a) => a.status === "publish").sort((a, b) => +b.creato - +a.creato).map(vista));
  res.writeHead(200, { "Content-Type": "text/html" }).end(`<h1>${u.pathname}</h1>`);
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
  const codiceModulo = await page.locator("pre").innerText();
  lettere.length = 0;

  verifica(codiceModulo.includes(`action="${process.env.APP_URL ?? BASE}/api/iscrizione"`), "il codice per il sito porta l'indirizzo della piattaforma", codiceModulo);

  // --- iscrizione dal sito: il codice da incollare, su una pagina di un altro indirizzo
  await anonimo.goto(`${SITO}/qualsiasi`);
  await anonimo.evaluate((h) => void (document.body.innerHTML = h), codiceModulo);
  await anonimo.getByLabel("Email").fill("Uno@Sito.test");
  await anonimo.click('input[type="submit"]');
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
  await page.goto(`${BASE}/contatti/collegamenti`);
  await page.fill("#ws-utente", UTENTE.nome);
  await page.fill("#ws-password", "sbagliata sbagliata");
  await page.click('button:has-text("Collega il sito")');
  await page.waitForSelector("text=Il sito non riconosce l'utente");
  await page.fill("#ws-utente", UTENTE.nome);
  await page.fill("#ws-password", UTENTE.password);
  await page.click('button:has-text("Collega il sito")');
  await page.waitForSelector("text=Collegato al sito come Redazione");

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
  const art = [...articoli.values()][0];
  verifica(articoli.size === 1 && art?.status === "publish" && art.categories[0] === 39 && art.slug === "nuovi-codici-tributo-2027", "l'articolo è sul sito, nella categoria giusta, con un indirizzo leggibile", art && { ...art, content: art.content.slice(0, 200) });
  verifica(!!art?.content.includes("<strong>Dal 1° gennaio 2027") && art.content.includes(`<a href="${SITO}/wp-content/uploads/57_nuovi_codici_tributo_2027.pdf"`) && art.content.startsWith("<blockquote><p>Dal 2027 cambiano") && !/style=|class=|<span/.test(art.content), "con le correzioni, l'introduzione e il PDF; senza stili dell'editor", art?.content.slice(0, 500));
  verifica(media.length === 1 && media[0]!.dati.subarray(0, 5).toString() === "%PDF-", "il PDF è nella libreria del sito");

  // correzione dopo la pubblicazione: stesso articolo, stesso PDF
  await page.fill("#bc-titolo", "Nuovi codici tributo per il 2027: la tabella");
  await page.click("text=Aggiorna l'articolo sul sito");
  await finche(() => art !== undefined && articoli.get(art.id)?.title === "Nuovi codici tributo per il 2027: la tabella");
  verifica(articoli.size === 1 && media.length === 1 && articoli.get(art!.id)?.slug === "nuovi-codici-tributo-2027", "aggiornando cambia lo stesso articolo, senza un secondo PDF");
  // corretto a mano sul sito: prima di scriverci sopra chiede (la conferma qui viene rifiutata)
  articoli.get(art!.id)!.modificato = new Date(Date.now() + 1000);
  articoli.get(art!.id)!.title = "Corretto a mano";
  page.removeAllListeners("dialog");
  let chiesto = "";
  page.on("dialog", (d) => {
    chiesto = d.message();
    void d.dismiss();
  });
  await page.waitForTimeout(600);
  await page.click("text=Aggiorna l'articolo sul sito");
  await finche(() => chiesto !== "");
  verifica(chiesto.includes("qualcuno ha modificato") && articoli.get(art!.id)?.title === "Corretto a mano", "modificato sul sito: non si sovrascrive senza chiedere", chiesto);
  page.removeAllListeners("dialog");
  page.on("dialog", (d) => d.accept());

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
  verifica(new URL(col.url()).pathname === "/dashboard" && (await col.locator("#ws-utente").count()) === 0, "i collegamenti li vede solo un amministratore", col.url());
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
    google.close();
    console.log(errori ? `\n${errori} controlli falliti` : "\nTutto a posto");
    process.exit(errori ? 1 : 0);
  });
