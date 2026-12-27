import "server-only";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { isMailerConfigured, sendEmail } from "@/lib/mailer";
import { appUrl, notifyAdmins, sendPushToUser } from "@/lib/notifications";
import { conta } from "@/lib/utils";
import {
  CATEGORIA_CIRCOLARI,
  emailCircolare,
  leggiArticolo,
  nomeCircolare,
  oraDiAvvisare,
  statoIniziale,
  type Pubblicazione,
} from "@/lib/circolari-regole";

/**
 * Circolari del sito dello studio: la piattaforma le legge dall'elenco pubblico di WordPress (sola
 * lettura, nessuna chiave) e avvisa i clienti. Le regole sono in circolari-regole.ts; la pagina dello
 * studio è /circolari, quella dei clienti /portale/circolari.
 */

const CHIAVI = {
  attiviDal: "circolari.dal", // presente = avvisi accesi, da quel momento
  conferma: "circolari.conferma",
  senzaAccesso: "circolari.senzaAccesso",
} as const;

export interface ImpostazioniCircolari {
  /** null = avvisi spenti */
  attiviDal: Date | null;
  /** chiedere allo studio prima di avvisare i clienti */
  conferma: boolean;
  /** scrivere anche ai clienti in anagrafica che non hanno un accesso all'area clienti */
  senzaAccesso: boolean;
}

/** L'indirizzo del sito: si cambia solo dalla configurazione del server, mai dall'interfaccia. */
export function sitoCircolari() {
  return (process.env.CIRCOLARI_SITO || "https://www.emvas.it").replace(/\/+$/, "");
}

export async function leggiImpostazioni(): Promise<ImpostazioniCircolari> {
  const righe = await prisma.setting.findMany({ where: { key: { in: Object.values(CHIAVI) } } });
  const v = new Map(righe.map((r) => [r.key, r.value]));
  const dal = v.get(CHIAVI.attiviDal);
  return { attiviDal: dal ? new Date(dal) : null, conferma: v.get(CHIAVI.conferma) === "1", senzaAccesso: v.get(CHIAVI.senzaAccesso) === "1" };
}

async function scrivi(key: string, value: string | null) {
  if (value === null) await prisma.setting.deleteMany({ where: { key } });
  else await prisma.setting.upsert({ where: { key }, create: { key, value }, update: { value } });
}

export async function salvaScelte(s: { conferma: boolean; senzaAccesso: boolean }) {
  await scrivi(CHIAVI.conferma, s.conferma ? "1" : null);
  await scrivi(CHIAVI.senzaAccesso, s.senzaAccesso ? "1" : null);
}

// ---------------------------------------------------------------------------
// Lettura dal sito
// ---------------------------------------------------------------------------
class RispostaSito extends Error {
  constructor(readonly stato: number) {
    super(`il sito ha risposto ${stato}`);
  }
}

async function chiedi(percorso: string): Promise<unknown> {
  const r = await fetch(`${sitoCircolari()}/wp-json/wp/v2/${percorso}`, {
    cache: "no-store",
    headers: { Accept: "application/json", "User-Agent": "Mozilla/5.0 (compatible; lettore-circolari)" },
    signal: AbortSignal.timeout(20_000),
  });
  if (!r.ok) throw new RispostaSito(r.status);
  return r.json();
}

/** Il numero della categoria non cambia: si chiede una volta sola, così ogni controllo è una sola richiesta al sito. */
const categoria = new Map<string, number>();

async function idCategoria() {
  const sito = sitoCircolari();
  const nota = categoria.get(sito);
  if (nota) return nota;
  const elenco = await chiedi(`categories?slug=${CATEGORIA_CIRCOLARI}&_fields=id`);
  const id = Array.isArray(elenco) ? (elenco[0] as { id?: unknown } | undefined)?.id : undefined;
  if (typeof id !== "number") throw new Error("sul sito non c'è la categoria «Circolari di studio»");
  categoria.set(sito, id);
  return id;
}

/** Le ultime circolari pubblicate, dalla più recente; senza testo quando serve solo sapere se ce n'è una nuova. */
async function elencoDalSito(quante: number, conTesto: boolean): Promise<Pubblicazione[]> {
  const campi = `id,date_gmt,link,title${conTesto ? ",content" : ""}`;
  const elenco = await chiedi(`posts?categories=${await idCategoria()}&per_page=${quante}&orderby=date&order=desc&_fields=${campi}`);
  if (!Array.isArray(elenco)) throw new Error("il sito ha dato una risposta inattesa");
  return elenco.map((a) => leggiArticolo(a, sitoCircolari())).filter((p): p is Pubblicazione => p !== null);
}

/** La circolare com'è adesso sul sito; null se è stata ritirata (o rimessa in bozza). */
async function rileggi(wpId: number): Promise<Pubblicazione | null> {
  try {
    return leggiArticolo(await chiedi(`posts/${wpId}?_fields=id,date_gmt,link,title,content`), sitoCircolari());
  } catch (e) {
    if (e instanceof RispostaSito && [401, 403, 404, 410].includes(e.stato)) return null;
    throw e;
  }
}

// ---------------------------------------------------------------------------
// Accendere e spegnere
// ---------------------------------------------------------------------------
/**
 * Accende gli avvisi. Quello che è già sul sito entra in archivio (i clienti lo vedono, nessuno viene
 * avvisato): gli avvisi valgono solo per ciò che si pubblica da adesso. Se il sito non risponde non si
 * accende nulla, e l'errore arriva a chi ha premuto il pulsante.
 */
export async function attivaCircolari(adesso = new Date()) {
  const trovate = await elencoDalSito(20, true);
  // rimaste in sospeso da un'accensione precedente: ormai non sono più novità
  await prisma.circolare.updateMany({ where: { stato: { in: ["IN_ATTESA", "DA_CONFERMARE", "RITIRATA"] } }, data: { stato: "ARCHIVIO", subito: false } });
  for (const p of trovate) await prisma.circolare.upsert({ where: { wpId: p.wpId }, create: { ...p, stato: "ARCHIVIO", vistaIl: adesso }, update: p });
  await scrivi(CHIAVI.attiviDal, adesso.toISOString());
  return trovate.length;
}

export async function spegniCircolari() {
  await scrivi(CHIAVI.attiviDal, null);
}

// ---------------------------------------------------------------------------
// Destinatari
// ---------------------------------------------------------------------------
export interface Destinatario {
  chiave: string;
  nome: string;
  userId: string | null;
  /** null = niente email (la persona l'ha disattivata) */
  email: string | null;
  push: boolean;
}

/**
 * Chi va avvisato: ogni persona con accesso all'area clienti di almeno un cliente attivo che riceve le
 * circolari (una volta sola, anche se segue più aziende) e che non le abbia disattivate per sé. A parte,
 * i clienti con un indirizzo email ma senza nessun accesso: a loro si scrive solo se lo studio lo ha scelto.
 */
export async function destinatariCircolari(): Promise<{ conAccesso: Destinatario[]; senzaAccesso: Destinatario[] }> {
  const [persone, clienti, conAccount] = await Promise.all([
    prisma.user.findMany({
      where: { ruolo: "CLIENTE", attivo: true, avvisoCircolari: true, accessiClienti: { some: { client: { attivo: true, circolari: true } } } },
      select: { id: true, nome: true, email: true, notificaEmail: true, notificaPush: true },
      orderBy: [{ nome: "asc" }, { id: "asc" }],
    }),
    prisma.client.findMany({
      where: { attivo: true, circolari: true, email: { not: null }, utenti: { none: { user: { attivo: true } } } },
      select: { id: true, denominazione: true, email: true },
      orderBy: [{ denominazione: "asc" }, { id: "asc" }],
    }),
    prisma.user.findMany({ where: { ruolo: "CLIENTE" }, select: { email: true } }),
  ]);
  const conAccesso = persone.map((p) => ({ chiave: `utente:${p.id}`, nome: p.nome, userId: p.id, email: p.notificaEmail ? p.email : null, push: p.notificaPush }));
  // lo stesso indirizzo su più anagrafiche riceve un'email sola; chi ha un accesso decide dalle sue preferenze
  const usati = new Set(conAccount.map((u) => u.email.toLowerCase()));
  const senzaAccesso: Destinatario[] = [];
  for (const c of clienti) {
    const email = c.email!.trim().toLowerCase();
    if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email) || usati.has(email)) continue;
    usati.add(email);
    senzaAccesso.push({ chiave: `cliente:${c.id}`, nome: c.denominazione, userId: null, email, push: false });
  }
  return { conAccesso, senzaAccesso };
}

// ---------------------------------------------------------------------------
// Avviso ai clienti
// ---------------------------------------------------------------------------
type CircolareSalvata = Pubblicazione & { id: string };
const PREFERENZE = "/portale/avvisi";

function mandaEmail(c: Pubblicazione, a: string, nome: string, conPreferenze: boolean) {
  const m = emailCircolare(c, { nome, preferenze: conPreferenze ? appUrl(PREFERENZE) : null });
  return sendEmail({ to: a, subject: m.oggetto, text: m.testo, html: m.html });
}

function mandaPush(c: CircolareSalvata, userId: string, tag: string) {
  return sendPushToUser(userId, { title: nomeCircolare(c), body: c.titolo, url: `/circolare/${c.id}`, tag }).catch(() => 0);
}

/** Dopo tanti errori di fila la posta non funziona: inutile provare con tutti gli altri, si riprova dopo a mano. */
const ERRORI_DI_FILA = 5;

/**
 * Avvisa ognuno al massimo una volta: la riga di CircolareInvio si crea prima di spedire, e se esiste già
 * si passa oltre. Meglio un avviso perso per un guasto a metà che lo stesso avviso due volte.
 * Uno alla volta: i server di posta accettano poche consegne insieme, e un errore resta di uno solo.
 */
async function avvisaTutti(c: CircolareSalvata, destinatari: Destinatario[]) {
  let falliti = 0;
  for (const d of destinatari) {
    let riga;
    try {
      riga = await prisma.circolareInvio.create({ data: { circolareId: c.id, destinatario: d.chiave } });
    } catch (e) {
      if ((e as { code?: string }).code === "P2002") continue; // già avvisato
      throw e;
    }
    let telefoni = 0;
    if (d.userId) {
      const n = await prisma.notification.create({
        data: { userId: d.userId, tipo: "CIRCOLARE", titolo: `${nomeCircolare(c)}: ${c.titolo}`, corpo: c.sommario, link: `/circolare/${c.id}` },
      });
      if (d.push) telefoni = await mandaPush(c, d.userId, n.id);
    }
    let email = "NO";
    if (d.email && isMailerConfigured()) {
      const partita = falliti < ERRORI_DI_FILA && (await mandaEmail(c, d.email, d.nome, d.userId !== null));
      falliti = partita ? 0 : falliti + 1;
      email = partita ? "INVIATA" : "ERRORE";
    }
    await prisma.circolareInvio.update({ where: { id: riga.id }, data: { telefoni, email } });
  }
}

async function invia(c: { id: string; wpId: number }, scriviSenzaAccesso: boolean): Promise<boolean> {
  // si rilegge dal sito: nel frattempo può essere stata corretta, oppure ritirata
  const attuale = await rileggi(c.wpId);
  // lo stato cambia solo se è ancora in attesa: nel frattempo qualcuno può aver scelto di non avvisare
  const presa = await prisma.circolare.updateMany({
    where: { id: c.id, stato: { in: ["IN_ATTESA", "IN_INVIO"] } },
    data: attuale ? { ...attuale, stato: "IN_INVIO" } : { stato: "RITIRATA", subito: false },
  });
  if (!attuale || presa.count === 0) return false;

  const circolare = { ...attuale, id: c.id };
  const { conAccesso, senzaAccesso } = await destinatariCircolari();
  // a chi non ha un accesso si può solo scrivere: senza posta in uscita non è un destinatario
  await avvisaTutti(circolare, scriviSenzaAccesso && isMailerConfigured() ? [...conAccesso, ...senzaAccesso] : conAccesso);
  await prisma.circolare.update({ where: { id: c.id }, data: { stato: "INVIATA", subito: false, inviataIl: new Date() } });

  const esito = (await esitiInvio([c.id])).get(c.id)!;
  await audit({ userId: null, azione: "CIRCOLARE_INVIATA", entita: "Circolare", entitaId: c.id, dettagli: { titolo: circolare.titolo, esito: fraseEsito(esito) } });
  await notifyAdmins({ tipo: "CIRCOLARE", titolo: `Avvisi inviati per «${circolare.titolo}»`, corpo: `${fraseEsito(esito)}.`, link: "/circolari", push: false });
  return true;
}

export interface EsitoInvio {
  destinatari: number;
  telefoni: number;
  email: number;
  errori: number;
}

/** Quanti sono stati avvisati davvero, e come. Un'email non partita verso chi non ha un accesso non è un avviso. */
export async function esitiInvio(circolari: string[]): Promise<Map<string, EsitoInvio>> {
  const righe = await prisma.circolareInvio.findMany({ where: { circolareId: { in: circolari } }, select: { circolareId: true, destinatario: true, telefoni: true, email: true } });
  const esiti = new Map<string, EsitoInvio>(circolari.map((id) => [id, { destinatari: 0, telefoni: 0, email: 0, errori: 0 }]));
  for (const r of righe) {
    const e = esiti.get(r.circolareId)!;
    if (r.destinatario.startsWith("utente:") || r.email === "INVIATA") e.destinatari++;
    if (r.telefoni > 0) e.telefoni++;
    if (r.email === "INVIATA") e.email++;
    if (r.email === "ERRORE") e.errori++;
  }
  return esiti;
}

/** «34 destinatari: 30 per email, 12 sul telefono»: senza promettere avvisi che non sono partiti. */
export function fraseEsito(e: EsitoInvio) {
  if (e.destinatari === 0 && e.errori === 0) return "Nessun cliente da avvisare";
  const modi = [e.email > 0 && `${e.email} per email`, e.telefoni > 0 && `${e.telefoni} sul telefono`].filter(Boolean).join(", ");
  const base = `${conta(e.destinatari, "destinatario", "destinatari")}: ${modi || "la vedono solo entrando nell'area clienti"}`;
  return e.errori > 0 ? `${base}; ${conta(e.errori, "email non è partita", "email non sono partite")}` : base;
}

/** Riprova soltanto le email non partite (di solito: la posta in uscita era configurata male). */
export async function riprovaEmail(circolareId: string) {
  const c = await prisma.circolare.findUniqueOrThrow({ where: { id: circolareId } });
  const { conAccesso, senzaAccesso } = await destinatariCircolari();
  const perChiave = new Map([...conAccesso, ...senzaAccesso].map((d) => [d.chiave, d]));
  const righe = await prisma.circolareInvio.findMany({ where: { circolareId, email: "ERRORE" }, orderBy: { id: "asc" } });
  let falliti = 0;
  for (const r of righe) {
    if (falliti >= ERRORI_DI_FILA) break;
    const d = perChiave.get(r.destinatario);
    // come all'invio, prima si segna e poi si spedisce: due clic insieme non mandano due email
    const presa = await prisma.circolareInvio.updateMany({ where: { id: r.id, email: "ERRORE" }, data: { email: "NO" } });
    if (presa.count === 0 || !d?.email) continue; // già ripresa, oppure nel frattempo non vuole più riceverle
    const partita = await mandaEmail(c, d.email, d.nome, d.userId !== null);
    falliti = partita ? 0 : falliti + 1;
    await prisma.circolareInvio.update({ where: { id: r.id }, data: { email: partita ? "INVIATA" : "ERRORE" } });
  }
}

/** L'ultima circolare com'è vista da un cliente, ma mandata solo a chi la chiede (il pulsante «Prova su di me»). */
export async function provaCircolare(utente: { id: string; nome: string; email: string }) {
  const [ultima] = await elencoDalSito(1, true);
  if (!ultima) throw new Error("sul sito non c'è nessuna circolare");
  const nota = await prisma.circolare.findUnique({ where: { wpId: ultima.wpId }, select: { id: true } });
  const telefoni = await sendPushToUser(utente.id, { title: nomeCircolare(ultima), body: ultima.titolo, url: nota ? `/circolare/${nota.id}` : ultima.link, tag: "prova-circolare" }).catch(() => 0);
  const email = isMailerConfigured() ? await mandaEmail(ultima, utente.email, utente.nome, true) : null;
  return { titolo: ultima.titolo, telefoni, email };
}

/**
 * L'elaborazione periodica: cerca circolari nuove sul sito e avvisa i clienti per quelle il cui momento è
 * arrivato. Passa sempre da circolariRegistrate (cron/jobs.ts), che impedisce due esecuzioni insieme.
 * Con `soloRicerca` non manda nulla: gli avvisi pronti partono al giro successivo.
 */
export async function controllaCircolari({ soloRicerca = false, adesso = new Date() } = {}) {
  const impostazioni = await leggiImpostazioni();
  if (!impostazioni.attiviDal) return { attive: false, nuove: 0, inviate: 0 };

  const elenco = await elencoDalSito(20, false);
  const salvate = new Map((await prisma.circolare.findMany({ where: { wpId: { in: elenco.map((p) => p.wpId) } } })).map((c) => [c.wpId, c]));
  let nuove = 0;
  for (const breve of [...elenco].reverse()) {
    const nota = salvate.get(breve.wpId);
    if (nota && (nota.stato !== "RITIRATA" || nota.inviataIl)) {
      const stato = nota.stato === "RITIRATA" ? "INVIATA" : nota.stato; // già annunciata e poi rimessa sul sito: non si annuncia di nuovo
      if (nota.titolo !== breve.titolo || nota.link !== breve.link || stato !== nota.stato) {
        await prisma.circolare.update({ where: { id: nota.id }, data: { titolo: breve.titolo, link: breve.link, stato } });
      }
      continue;
    }
    // nuova, oppure ritirata prima dell'avviso e adesso ripubblicata
    const p = await rileggi(breve.wpId);
    if (!p) continue;
    const stato = statoIniziale(p.pubblicataIl, impostazioni.attiviDal, impostazioni.conferma, adesso);
    await prisma.circolare.upsert({ where: { wpId: p.wpId }, create: { ...p, stato, vistaIl: adesso }, update: { ...p, stato, vistaIl: adesso } });
    nuove++;
    if (stato === "DA_CONFERMARE") {
      await notifyAdmins({ tipo: "CIRCOLARE", titolo: `Nuova circolare sul sito: ${p.titolo}`, corpo: "Vuoi avvisare i clienti? Conferma dalla pagina Circolari.", link: "/circolari" });
    }
  }

  // sparite dall'elenco pur essendo fra le più recenti: tolte dal sito, i clienti non devono trovare un rimando morto
  const piuVecchia = elenco.at(-1)?.pubblicataIl;
  if (piuVecchia) {
    const mancanti = await prisma.circolare.findMany({
      where: { pubblicataIl: { gt: piuVecchia }, wpId: { notIn: elenco.map((p) => p.wpId) }, stato: { not: "RITIRATA" } },
      select: { id: true, wpId: true },
    });
    for (const m of mancanti) if (!(await rileggi(m.wpId))) await prisma.circolare.update({ where: { id: m.id }, data: { stato: "RITIRATA", subito: false } });
  }

  let inviate = 0;
  if (soloRicerca) return { attive: true, nuove, inviate };
  const pronte = await prisma.circolare.findMany({
    where: { stato: { in: ["IN_ATTESA", "IN_INVIO"] } },
    select: { id: true, wpId: true, vistaIl: true, subito: true },
    orderBy: [{ pubblicataIl: "asc" }, { id: "asc" }],
  });
  for (const c of pronte) if (oraDiAvvisare(c, adesso) && (await invia(c, impostazioni.senzaAccesso))) inviate++;
  return { attive: true, nuove, inviate };
}

// ---------------------------------------------------------------------------
// Area clienti
// ---------------------------------------------------------------------------
/** Le circolari che un cliente vede, dalla più recente: solo quelle ancora sul sito e non in sospeso. */
export async function circolariPerPortale(userId: string, quante: number) {
  const [elenco, nonLette] = await Promise.all([
    prisma.circolare.findMany({ where: { stato: { in: ["ARCHIVIO", "IN_INVIO", "INVIATA"] } }, orderBy: [{ pubblicataIl: "desc" }, { id: "desc" }], take: quante }),
    prisma.notification.findMany({ where: { userId, tipo: "CIRCOLARE", letta: null }, select: { link: true } }),
  ]);
  const nuove = new Set(nonLette.map((n) => n.link));
  return elenco.map((c) => ({ ...c, nuova: nuove.has(`/circolare/${c.id}`) }));
}

/** Quante circolari il cliente non ha ancora aperto; null se lo studio non usa gli avvisi (la sezione non compare). */
export async function circolariDaLeggere(userId: string) {
  if (!(await leggiImpostazioni()).attiviDal) return null;
  return prisma.notification.count({ where: { userId, tipo: "CIRCOLARE", letta: null } });
}
