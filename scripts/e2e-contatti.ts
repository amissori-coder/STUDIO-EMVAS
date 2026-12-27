// Prova dal vero di contatti, email a gruppi e circolari dal PDF, senza toccare Mailchimp, il sito né la posta
// dello studio: questo script fa da sito (WordPress finto, porta 4030), da posta (4035) e da Mailchimp (4040).
// La piattaforma va avviata puntando qui, con i dati demo:
//   CIRCOLARI_SITO=http://127.0.0.1:4030 MAILCHIMP_API=http://127.0.0.1:4040/3.0 SMTP_HOST=127.0.0.1 SMTP_PORT=4035 \
//   SMTP_USER= SMTP_FROM='Studio EMVAS <studio@prova.local>' CRON_SECRET=prova ENABLE_CRON=false npm start
// Uso: BASE_URL=http://localhost:3000 CRON_SECRET=prova npx tsx scripts/e2e-contatti.ts
import http from "node:http";
import net from "node:net";
import fs from "node:fs";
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

// --- Mailchimp finto ---------------------------------------------------------------------------------
const CHIAVE = "chiave-finta-per-le-prove"; // non ha il formato di una chiave vera, apposta
const iscritti = new Map<string, { stato: string; nome?: string; cambiato: Date }>();
const iscrivi = (email: string, stato = "subscribed", nome = "") => iscritti.set(email, { stato, nome, cambiato: new Date() });
let mailchimpGuasto = false;
const mailchimp = http.createServer(async (req, res) => {
  const u = new URL(req.url ?? "/", "http://x");
  const json = (stato: number, dati: unknown) => res.writeHead(stato, { "Content-Type": "application/json" }).end(JSON.stringify(dati));
  const corpo = await corpoDi(req);
  if (mailchimpGuasto) return json(500, {});
  if (!Buffer.from((req.headers.authorization ?? "").replace("Basic ", ""), "base64").toString().endsWith(`:${CHIAVE}`)) return json(401, {});
  if (u.pathname === "/3.0/lists") return json(200, { lists: [{ id: "abc123", name: "Newsletter" }] });
  if (u.pathname === "/3.0/lists/abc123/members") {
    const da = Number(u.searchParams.get("offset"));
    const membri = [...iscritti].map(([email, i]) => ({ email_address: email, status: i.stato, merge_fields: { FNAME: i.nome, LNAME: "" }, timestamp_opt: "2025-03-01T10:00:00+00:00", last_changed: i.cambiato.toISOString() }));
    return json(200, { members: membri.slice(da, da + Number(u.searchParams.get("count"))) });
  }
  const md5 = /\/members\/([0-9a-f]{32})$/.exec(u.pathname)?.[1];
  const email = [...iscritti.keys()].find((e) => createHash("md5").update(e).digest("hex") === md5);
  if (req.method === "PATCH" && email) {
    iscritti.set(email, { ...iscritti.get(email)!, stato: (JSON.parse(corpo.toString()) as { status: string }).status, cambiato: new Date() });
    return json(200, {});
  }
  json(404, {});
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
const posta = net.createServer((s) => {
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
          lettere.push(leggiLettera(a, corpo));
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

const cron = async (quale: "comunicazioni" | "circolari") => {
  const r = await fetch(`${BASE}/api/cron/${quale}`, { headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` } });
  return { ...((await r.json().catch(() => ({}))) as { esito?: string }), stato: r.status };
};
/** Il giro successivo a un'ora di distanza: rilegge anche gli iscritti. */
const unOraDopo = async () => {
  await prisma.setting.updateMany({ where: { key: "mailchimp.ultima" }, data: { value: new Date(Date.now() - 3600_000).toISOString() } });
  return cron("comunicazioni");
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
  await Promise.all([[sito, 4030], [posta, 4035], [mailchimp, 4040]].map(([s, porta]) => new Promise<void>((r) => (s as net.Server).listen(porta as number, "127.0.0.1", r))));
  const [primo] = await prisma.client.findMany({ where: { attivo: true, email: { not: null } }, orderBy: { id: "asc" }, take: 1 });
  const emailCliente = primo!.email!.toLowerCase();
  for (const e of ["uno@sito.test", "due@sito.test", "tre@sito.test"]) iscrivi(e, "subscribed", e === "uno@sito.test" ? "Ugo" : "");
  iscrivi("attesa@sito.test", "pending");
  iscrivi("basta@sito.test", "unsubscribed");
  iscrivi(emailCliente); // un cliente che si è anche iscritto dal sito

  const browser = await chromium.launch({ executablePath: exePath });
  const page = await (await browser.newContext({ viewport: { width: 1366, height: 900 } })).newPage();
  page.on("dialog", (d) => d.accept());
  await accedi(page, BASE, ADMIN.email, ADMIN.password);

  // --- collegamento a Mailchimp
  await page.goto(`${BASE}/contatti/collegamenti`);
  await foto(page, "collegamenti");
  await page.fill("#mc-chiave", "sbagliata-us21");
  await page.click("text=Collega Mailchimp");
  await page.waitForSelector("text=Mailchimp non riconosce questa chiave");
  await page.fill("#mc-chiave", CHIAVE);
  await page.click("text=Collega Mailchimp");
  await page.waitForSelector("text=/Collegato: «Newsletter»\\. 4 iscritti sono in rubrica/");
  const salvata = (await prisma.setting.findUnique({ where: { key: "mailchimp.chiave" } }))!.value;
  verifica(!salvata.includes("finta"), "la chiave è salvata cifrata");

  // --- rubrica unica
  await page.goto(`${BASE}/contatti?chi=iscritti`);
  verifica((await page.locator("ul >> text=Ugo").count()) === 1 && (await page.locator('a[href^="/contatti/scheda"]').count()) === 4, "gli iscritti al sito sono in rubrica; chi non ha confermato o si è cancellato no");
  verifica((await prisma.contatto.count({ where: { email: emailCliente } })) === 1 && (await page.locator('a[href^="/contatti/scheda"]', { hasText: emailCliente }).count()) === 1, "cliente e iscritto con la stessa email: una persona sola");
  await foto(page, "rubrica-iscritti");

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
  await page.locator("dialog").getByLabel("Ristoratori").check();
  await page.getByLabel(/Ha chiesto di ricevere le comunicazioni/).check();
  await page.locator("dialog").getByRole("button", { name: "Aggiungi" }).click();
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
  const anonimo = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  const percorso = new URL(via).pathname;
  await anonimo.goto(BASE + percorso);
  await foto(anonimo, "disiscrizione");
  verifica((await prisma.contatto.findUnique({ where: { email: "uno@sito.test" } }))?.iscrizione === "ISCRITTO", "aprire il collegamento non cancella nessuno");
  await anonimo.click("text=Sì, non voglio più riceverne");
  await anonimo.waitForSelector("text=non riceverà più");
  verifica((await prisma.contatto.findUnique({ where: { email: "uno@sito.test" } }))?.iscrizione === "DISISCRITTO", "il pulsante cancella");
  await anonimo.goto(`${BASE}${percorso.slice(0, -3)}xyz`);
  verifica((await anonimo.locator("text=Collegamento non valido").count()) === 1, "un collegamento falsificato non vale");
  await unOraDopo();
  verifica(iscritti.get("uno@sito.test")?.stato === "unsubscribed" && (await prisma.contatto.findUnique({ where: { email: "uno@sito.test" } }))?.iscrizione === "DISISCRITTO", "la cancellazione arriva anche in Mailchimp e non viene annullata dalla lettura successiva", iscritti.get("uno@sito.test"));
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
  lettere.length = 0;
  iscrivi("dopo@sito.test");
  await unOraDopo();
  verifica(uguali(a(), diGiorno ? ["dopo@sito.test"] : []), diGiorno ? "chi si iscrive dal sito dopo l'invio la riceve, e solo lui" : "di notte chi si aggiunge aspetta il mattino", a());
  await page.goto(`${BASE}/contatti/comunicazioni/${mandate.id}`);
  await foto(page, "comunicazione-inviata");
  await page.click("text=Chiudi: non mandarla a chi si aggiunge");
  await page.waitForSelector("text=Chi si aggiunge da adesso non la riceve più");
  lettere.length = 0;
  iscrivi("tardi@sito.test");
  await unOraDopo();
  verifica(lettere.length === 0, "chiusa: chi arriva dopo non la riceve", a());

  // di servizio: ai clienti, anche a chi non vuole le informative
  await prisma.contatto.update({ where: { email: emailCliente }, data: { iscrizione: "DISISCRITTO", disiscrittoIl: new Date() } });
  await page.goto(`${BASE}/contatti/comunicazioni/nuova?chi=clienti`);
  await page.waitForSelector("text=/1 non vuole email/");
  await page.getByLabel(/^Di servizio/).check();
  await page.waitForSelector(`text=Oggi la riceverebbero ${clienti.size} persone`);
  verifica((await page.locator("text=Esclusi").count()) === 0, "di servizio: raggiunge tutti i clienti");
  verifica(!(await page.locator("text=Come arriva").locator("xpath=ancestor::div[3]").innerText()).includes("Non voglio più riceverne"), "di servizio: senza collegamento di cancellazione");

  // Mailchimp che non risponde non ferma gli invii; chi sparisce dall'elenco non riceve più nulla
  mailchimpGuasto = true;
  const guasto = await unOraDopo();
  verifica(guasto.stato === 200 && guasto.esito === "PARZIALE", "Mailchimp guasto: il giro prosegue e lo segnala", guasto);
  mailchimpGuasto = false;
  iscritti.delete("tre@sito.test");
  await unOraDopo();
  verifica((await prisma.contatto.findUnique({ where: { email: "tre@sito.test" } }))?.iscrizione === "DISISCRITTO", "tolto da Mailchimp: non è più iscritto nemmeno qui");
  iscrivi("tre@sito.test");
  await unOraDopo();
  verifica((await prisma.contatto.findUnique({ where: { email: "tre@sito.test" } }))?.iscrizione === "ISCRITTO", "rimesso in Mailchimp: torna iscritto");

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
  verifica(new URL(col.url()).pathname === "/dashboard" && (await col.locator("#mc-chiave").count()) === 0, "i collegamenti li vede solo un amministratore", col.url());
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
    for (const [p, n] of [["/contatti", "rubrica"], ["/contatti/comunicazioni/nuova?chi=clienti", "scrivi"], ["/contatti/collegamenti", "collegamenti"], [`/circolari/bozze/${(await prisma.bozzaCircolare.findFirstOrThrow()).id}`, "editor"], ["/circolari", "circolari"]]) {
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
    posta.close();
    mailchimp.close();
    console.log(errori ? `\n${errori} controlli falliti` : "\nTutto a posto");
    process.exit(errori ? 1 : 0);
  });
