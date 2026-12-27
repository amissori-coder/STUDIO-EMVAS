/* eslint-disable no-console */
// Test end-to-end dell'integrazione Google Workspace contro il server «Google finto»
// (scripts/google-finto.ts). Richiede:
//  - il Google finto avviato:  PORTA=4010 FINTO_EMAIL=<casella> npx tsx scripts/google-finto.ts
//  - la piattaforma avviata con dati demo e con GOOGLE_CLIENT_ID=finto GOOGLE_CLIENT_SECRET=finto
//    GOOGLE_API_BASE=http://127.0.0.1:4010
// Uso: BASE_URL=http://localhost:3100 GOOGLE_FINTO=http://127.0.0.1:4010 npx tsx scripts/e2e-google.ts
import { chromium, type Locator, type Page } from "playwright";
import fs from "node:fs";
import { PrismaClient } from "@prisma/client";
import { accedi } from "./accesso-e2e";
import { SCOPE_SERVIZIO, serviziDaScope } from "../src/lib/google/servizi";

try {
  process.loadEnvFile();
} catch {
  // nessun file .env
}

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const FINTO = process.env.GOOGLE_FINTO ?? "http://127.0.0.1:4010";
const ADMIN = { email: process.env.ADMIN_EMAIL ?? "a.missori@emvas.tax", password: process.env.ADMIN_PASSWORD ?? "CambiaSubito123!" };
const COLLAB = { email: "collaboratore@studio.local", password: "Collaboratore123!" };
const exePath = fs.existsSync("/opt/pw-browsers/chromium") ? "/opt/pw-browsers/chromium" : undefined;
const prisma = new PrismaClient();
let failures = 0;

function check(cond: boolean, label: string, extra = "") {
  if (!cond) failures++;
  console.log(`${cond ? "OK " : "ERR"} ${label}${extra ? " " + extra : ""}`);
}

interface StatoFinto {
  eventi: Record<string, { id: string; calendario: string; summary?: string; hangoutLink?: string; attendees?: { email: string }[]; extendedProperties?: { private?: Record<string, string> }; start?: { date?: string } }>;
  calendari: Record<string, { summary?: string }>;
  inviate: { id: string; threadId: string; mime: string }[];
  file: Record<string, { id: string; name?: string; mimeType?: string; parents?: string[]; trashed?: boolean; size?: number }>;
  permessi: { file: string; emailAddress?: string; role?: string }[];
  gruppi: Record<string, string>;
  contatti: Record<string, { names?: { unstructuredName: string }[] }>;
  chiamate: string[];
}
const finto = async (): Promise<StatoFinto> => (await fetch(`${FINTO}/__stato`)).json() as Promise<StatoFinto>;
const scadenze = (s: StatoFinto) => Object.values(s.eventi).filter((e) => e.calendario !== "primary");

async function attiva(page: Page, servizio: string) {
  await page.goto(`${BASE}/impostazioni`);
  await page.locator(`a[href="/api/auth/google?mode=connect&servizi=${servizio}"]`).click();
  await page.waitForURL(/\/impostazioni\?/);
}

async function scope(userId: string) {
  return (await prisma.googleAccount.findUnique({ where: { userId } }))?.scope ?? "";
}

/** Preme un pulsante della sezione Google Workspace e attende la fine dell'azione sul server. */
async function premi(page: Page, riga: string, pulsante: string) {
  const risposta = page.waitForResponse((r) => r.request().method() === "POST" && r.url().includes("/impostazioni"), { timeout: 60_000 });
  await page.locator("#google li", { hasText: riga }).getByRole("button", { name: pulsante }).click();
  await risposta;
  const esito = page.locator("#google [role=alert]").last();
  await esito.waitFor({ timeout: 15_000 });
  await page.waitForTimeout(300);
  return (await esito.innerText()).replace(/\s+/g, " ");
}

/** Vero se l'elemento compare entro qualche secondo (i riquadri caricati in un secondo momento arrivano dopo la pagina). */
async function compare(loc: Locator) {
  return loc
    .first()
    .waitFor({ timeout: 6_000 })
    .then(
      () => true,
      () => false,
    );
}

async function main() {
  await fetch(`${FINTO}/__azzera`);
  const admin = await prisma.user.findUniqueOrThrow({ where: { email: ADMIN.email } });
  // la casella del Google finto deve coincidere con quella eventualmente già collegata nei dati demo
  const gia = await prisma.googleAccount.findUnique({ where: { userId: admin.id } });
  if (gia) await fetch(`${FINTO}/__email?valore=${encodeURIComponent(gia.googleEmail)}`);
  const serviziPrima = serviziDaScope(gia?.scope);

  const browser = await chromium.launch({ executablePath: exePath });
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  const page = await ctx.newPage();
  page.on("dialog", (d) => void d.accept());
  await accedi(page, BASE, ADMIN.email, ADMIN.password);

  // 1. Calendar: si attiva da solo, senza toccare la posta
  await attiva(page, "calendario");
  check(/google-attivato/.test(page.url()), "Calendar: ritorno da Google con conferma");
  check(await compare(page.getByText("Calendar e Meet attivato")), "Calendar: messaggio di attivazione");
  let s = await scope(admin.id);
  check(serviziDaScope(s).includes("calendario"), "Calendar: permesso registrato");
  check(serviziPrima.includes("gmail") === serviziDaScope(s).includes("gmail"), "Calendar: attivarlo non collega né scollega la posta");
  check(!serviziDaScope(s).includes("contatti") && !serviziDaScope(s).includes("drive"), "Calendar: nessun altro permesso chiesto");

  const dal = new Date(Date.now() - 60 * 86_400_000);
  const al = new Date(Date.now() + 400 * 86_400_000);
  const mie = () => prisma.task.count({ where: { assigneeId: admin.id, stato: { in: ["DA_FARE", "IN_CORSO"] }, scadenza: { gte: dal, lte: al } } });
  const attese = await mie();
  let testo = await premi(page, "Calendar e Meet", "Sincronizza ora");
  let f = await finto();
  check(Object.values(f.calendari).some((c) => c.summary === "Studio EMVAS · Scadenze"), "Calendar: creato il calendario dedicato");
  check(scadenze(f).length === attese && attese > 0, "Calendar: una scadenza per ogni attività aperta dell'utente", `(${scadenze(f).length}/${attese})`);
  check(/creat/.test(testo), "Calendar: riepilogo della sincronizzazione", `«${testo.slice(0, 90)}»`);

  const scritturePrima = f.chiamate.filter((c) => /^(POST|PATCH|DELETE) \/calendar/.test(c)).length;
  testo = await premi(page, "Calendar e Meet", "Sincronizza ora");
  f = await finto();
  check(f.chiamate.filter((c) => /^(POST|PATCH|DELETE) \/calendar/.test(c)).length === scritturePrima, "Calendar: una seconda sincronizzazione non riscrive nulla");
  check(/Nessuna modifica/.test(testo), "Calendar: lo dice all'utente");

  // attività completata e attività spostata: l'evento sparisce / cambia giorno
  const [chiusa, spostata] = await prisma.task.findMany({ where: { assigneeId: admin.id, stato: "DA_FARE", scadenza: { gte: new Date(), lte: al } }, orderBy: [{ scadenza: "asc" }, { id: "asc" }], take: 2 });
  const nuovaData = new Date(spostata.scadenza.getTime() + 3 * 86_400_000);
  await prisma.task.update({ where: { id: chiusa.id }, data: { stato: "COMPLETATA", completatoAt: new Date() } });
  await prisma.task.update({ where: { id: spostata.id }, data: { scadenza: nuovaData } });
  await premi(page, "Calendar e Meet", "Sincronizza ora");
  f = await finto();
  check(scadenze(f).length === attese - 1, "Calendar: l'attività completata esce dal calendario", `(${scadenze(f).length})`);
  const link = await prisma.googleLink.findFirst({ where: { chiave: `task:${spostata.id}` } });
  const giornoAtteso = `${nuovaData.getFullYear()}-${String(nuovaData.getMonth() + 1).padStart(2, "0")}-${String(nuovaData.getDate()).padStart(2, "0")}`;
  check(!!link && f.eventi[link.googleId]?.start?.date === giornoAtteso, "Calendar: l'attività spostata cambia giorno", `(${link ? f.eventi[link.googleId]?.start?.date : "?"} / ${giornoAtteso})`);
  await prisma.task.update({ where: { id: chiusa.id }, data: { stato: "DA_FARE", completatoAt: null } });
  await prisma.task.update({ where: { id: spostata.id }, data: { scadenza: spostata.scadenza } });

  // 2. Appuntamento con Meet dalla scheda cliente
  const cliente = await prisma.client.findFirstOrThrow({ where: { attivo: true, email: { not: null } }, orderBy: { denominazione: "asc" } });
  await page.goto(`${BASE}/clienti/${cliente.id}`);
  await page.getByRole("button", { name: "Appuntamento" }).click();
  const domani = new Date(Date.now() + 86_400_000);
  await page.fill("#app-giorno", `${domani.getFullYear()}-${String(domani.getMonth() + 1).padStart(2, "0")}-${String(domani.getDate()).padStart(2, "0")}`);
  await page.fill("#app-ora", "10:30");
  await page.getByRole("button", { name: "Crea appuntamento" }).click();
  await page.getByText("Appuntamento creato nel tuo Google Calendar").waitFor({ timeout: 20_000 });
  f = await finto();
  const app = Object.values(f.eventi).find((e) => e.calendario === "primary");
  check(!!app && app.extendedProperties?.private?.emvasClientId === cliente.id, "Appuntamento: creato nel calendario principale, legato al cliente");
  check(!!app?.hangoutLink, "Appuntamento: con collegamento Meet");
  check(app?.attendees?.[0]?.email === cliente.email?.toLowerCase(), "Appuntamento: il cliente è invitato");
  check(await compare(page.getByRole("link", { name: "Apri la stanza Meet" })), "Appuntamento: collegamento Meet mostrato");
  await page.goto(`${BASE}/clienti/${cliente.id}`);
  check(await compare(page.getByText("Prossimo appuntamento")), "Appuntamento: compare nella scheda del cliente");
  await page.goto(`${BASE}/dashboard`);
  check(await compare(page.getByText("Agenda Google")), "Dashboard: agenda Google visibile");
  check(await compare(page.getByText(`Incontro con ${cliente.denominazione}`).first()), "Dashboard: l'appuntamento di domani è in agenda");

  // 3. Contatti
  await attiva(page, "contatti");
  s = await scope(admin.id);
  check(serviziDaScope(s).includes("contatti") && serviziDaScope(s).includes("calendario"), "Contatti: attivo, e Calendar resta attivo");
  testo = await premi(page, "Contatti", "Sincronizza ora");
  f = await finto();
  const clienti = await prisma.client.findMany({ where: { attivo: true }, select: { email: true, telefono: true, contatti: { select: { email: true, telefono: true } } } });
  const attesi = clienti.reduce((n, c) => n + (c.email || c.telefono ? 1 : 0) + c.contatti.filter((p) => p.email || p.telefono).length, 0);
  check(Object.keys(f.contatti).length === attesi && attesi > 0, "Contatti: clienti e referenti in rubrica", `(${Object.keys(f.contatti).length}/${attesi})`);
  check(Object.values(f.gruppi).includes("Clienti Studio EMVAS"), "Contatti: etichetta dedicata creata");
  // un cliente cambia telefono: si aggiorna quel contatto, non se ne creano altri
  await prisma.client.update({ where: { id: cliente.id }, data: { telefono: "06 99887766" } });
  await premi(page, "Contatti", "Sincronizza ora");
  f = await finto();
  check(Object.keys(f.contatti).length === attesi, "Contatti: la modifica aggiorna, non duplica");
  check(JSON.stringify(f.contatti).includes("06 99887766"), "Contatti: il nuovo telefono è in rubrica");
  await prisma.client.update({ where: { id: cliente.id }, data: { telefono: cliente.telefono } });

  // 4. Permesso deselezionato nella schermata di Google: il servizio non si attiva
  await fetch(`${FINTO}/__nega?valore=${encodeURIComponent(SCOPE_SERVIZIO.drive)}`);
  await page.goto(`${BASE}/impostazioni`);
  await page.locator('a[href="/api/auth/google?mode=connect&servizi=drive"]').click();
  await page.waitForURL(/errore=google-scope/);
  check(!serviziDaScope(await scope(admin.id)).includes("drive"), "Permesso negato: Drive non risulta attivo");
  check(serviziDaScope(await scope(admin.id)).includes("calendario"), "Permesso negato: i servizi già attivi restano");
  await fetch(`${FINTO}/__nega?valore=`);

  // 5. Drive: archivio dello studio
  await attiva(page, "drive");
  check(serviziDaScope(await scope(admin.id)).includes("drive"), "Drive: permesso registrato");
  testo = await premi(page, "Drive · archivio", "Crea l'archivio");
  check(/Archivio creato su Google Drive/.test(testo), "Drive: archivio creato");
  const documenti = await prisma.document.count();
  testo = await premi(page, "Drive · archivio", "Copia ora");
  f = await finto();
  const cartelle = Object.values(f.file).filter((x) => x.mimeType === "application/vnd.google-apps.folder");
  const copie = Object.values(f.file).filter((x) => x.mimeType !== "application/vnd.google-apps.folder");
  check(cartelle.some((c) => c.name === "Studio EMVAS · Archivio clienti"), "Drive: cartella principale creata");
  check(copie.length === documenti && documenti > 0, "Drive: tutti i documenti copiati", `(${copie.length}/${documenti})`);
  const doc = await prisma.document.findFirstOrThrow({ where: { driveFileId: { not: null } }, include: { client: true, folder: true } });
  const copia = f.file[doc.driveFileId ?? ""];
  const cartellaDoc = copia?.parents?.[0] ? f.file[copia.parents[0]] : undefined;
  check(copia?.name === doc.nome && copia?.size === doc.size, "Drive: nome e dimensione della copia corrispondono");
  check(cartellaDoc?.name === (doc.folder?.nome ?? doc.client.denominazione), "Drive: la copia è nella cartella giusta", `(${cartellaDoc?.name})`);
  check(!!doc.client.driveFolderId && f.file[doc.client.driveFolderId]?.name === doc.client.denominazione, "Drive: una cartella per il cliente");
  await premi(page, "Drive · archivio", "Copia ora");
  check(Object.values((await finto()).file).filter((x) => x.mimeType !== "application/vnd.google-apps.folder").length === documenti, "Drive: una seconda copia non duplica i file");
  await page.goto(`${BASE}/clienti/${doc.clientId}?tab=documenti`);
  check(await compare(page.getByRole("link", { name: "Apri la cartella in Drive" })), "Drive: collegamento alla cartella nella scheda del cliente");
  await page.goto(`${BASE}/impostazioni`);
  testo = await premi(page, "Drive · archivio", "Condividi con il team");
  f = await finto();
  check(f.permessi.length >= 1 && f.permessi.every((x) => x.role === "reader"), "Drive: condiviso in sola lettura con i colleghi", `(${f.permessi.length})`);

  // 6. Invio da Gmail (porta con sé la lettura)
  await attiva(page, "invio");
  s = await scope(admin.id);
  check(serviziDaScope(s).includes("invio") && serviziDaScope(s).includes("gmail"), "Invio: attivo insieme alla lettura");
  await page.goto(`${BASE}/clienti/${cliente.id}`);
  await page.getByRole("button", { name: "Scrivi email" }).click();
  await page.fill("#em-oggetto", "Documenti per la dichiarazione");
  await page.fill("#em-testo", "Buongiorno,\nle ricordo i documenti da caricare sul portale.\nCordiali saluti");
  await page.getByRole("button", { name: "Invia" }).click();
  await page.getByText("Email inviata a").waitFor({ timeout: 20_000 });
  f = await finto();
  const inviata = f.inviate[0];
  check(f.inviate.length === 1, "Invio: un'email partita");
  check(new RegExp(`^To: ${cliente.email}`, "im").test(inviata?.mime ?? ""), "Invio: destinatario corretto");
  check(/^Subject: Documenti per la dichiarazione/im.test(inviata?.mime ?? ""), "Invio: oggetto corretto");
  check(/^From: .*<.+@.+>/im.test(inviata?.mime ?? ""), "Invio: mittente la casella dell'utente");
  const registro = await prisma.auditLog.findFirst({ where: { azione: "EMAIL_INVIATA" }, orderBy: { createdAt: "desc" } });
  check(!!registro, "Invio: registrato nel registro operazioni");

  // risposta a un'email importata: stessa conversazione
  const ricevuta = await prisma.emailMessage.findFirst({ where: { account: { userId: admin.id } }, orderBy: { receivedAt: "desc" } });
  if (ricevuta) {
    await page.goto(`${BASE}/email/${ricevuta.id}`);
    await page.getByRole("button", { name: "Rispondi" }).click();
    check((await page.inputValue("#em-oggetto")).toLowerCase().startsWith("re:"), "Risposta: oggetto con «Re:»");
    await page.locator("#em-testo").press("Control+Home");
    await page.locator("#em-testo").pressSequentially("Ricevuto, grazie.");
    await page.getByRole("button", { name: "Invia" }).click();
    await page.getByText("Email inviata a").waitFor({ timeout: 20_000 });
    f = await finto();
    const risposta = f.inviate[1];
    check(risposta?.threadId === ricevuta.threadId, "Risposta: nella stessa conversazione di Gmail");
    check(/^In-Reply-To: <originale@finto.test>/im.test(risposta?.mime ?? ""), "Risposta: intestazione In-Reply-To");
  }

  // le email automatiche mandate da questa casella non tornano in Posta; da fuori la testata non nasconde nulla
  const casella = (await prisma.googleAccount.findUniqueOrThrow({ where: { userId: admin.id } })).googleEmail;
  const consegna = (da: string, oggetto: string, etichette: string[]) => fetch(`${FINTO}/__posta`, { method: "POST", body: JSON.stringify({ da, oggetto, etichette, testate: { "X-Studio-Emvas": "automatica" } }) });
  await consegna(casella, "Circolare di prova", ["SENT"]);
  await consegna("furbo@fuori.test", "Finta automatica", ["INBOX"]);
  await page.request.post(`${BASE}/api/cron/gmail`);
  check((await prisma.emailMessage.count({ where: { subject: "Circolare di prova" } })) === 0, "Posta: le circolari mandate dalla piattaforma non si importano");
  check((await prisma.emailMessage.count({ where: { subject: "Finta automatica" } })) === 1, "Posta: un'email da fuori con la stessa testata si importa");

  // 7. Eliminare un documento porta la copia nel cestino di Drive
  const daEliminare = await prisma.document.findFirstOrThrow({ where: { driveFileId: { not: null } } });
  await page.goto(`${BASE}/clienti/${daEliminare.clientId}?tab=documenti`);
  const elimina = await page.request.delete(`${BASE}/api/documenti/${daEliminare.id}`);
  f = await finto();
  if (elimina.ok()) check(f.file[daEliminare.driveFileId ?? ""]?.trashed === true, "Drive: documento eliminato → copia nel cestino");
  else console.log(`--- eliminazione via API non disponibile (${elimina.status()}): controllo saltato`);

  // 8. Un collaboratore non può attivare l'archivio Drive
  const ctx2 = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  const p2 = await ctx2.newPage();
  await accedi(p2, BASE, COLLAB.email, COLLAB.password);
  await p2.goto(`${BASE}/api/auth/google?mode=connect&servizi=drive`);
  check(/errore=google-servizio/.test(p2.url()), "Collaboratore: non può attivare Drive");
  await p2.goto(`${BASE}/impostazioni`);
  check((await p2.locator("#google li", { hasText: "Drive · archivio" }).count()) === 0, "Collaboratore: Drive non è nell'elenco dei servizi");
  check((await p2.locator("#google li", { hasText: "Calendar e Meet" }).count()) === 1, "Collaboratore: può attivare Calendar per sé");
  await ctx2.close();

  // 9. Disattivare un servizio
  await page.goto(`${BASE}/impostazioni`);
  testo = await premi(page, "Calendar e Meet", "Disattiva");
  s = await scope(admin.id);
  check(!serviziDaScope(s).includes("calendario") && serviziDaScope(s).includes("contatti"), "Disattiva: Calendar spento, gli altri servizi restano");
  await page.goto(`${BASE}/dashboard`);
  check((await page.getByText("Agenda Google").count()) === 0, "Disattiva: l'agenda sparisce dalla dashboard");

  await browser.close();
  await prisma.$disconnect();
  console.log(failures ? `\n${failures} controlli falliti` : "\nTutti i controlli superati");
  process.exit(failures ? 1 : 0);
}

main().catch(async (e) => {
  console.error(e);
  await prisma.$disconnect();
  process.exit(1);
});
