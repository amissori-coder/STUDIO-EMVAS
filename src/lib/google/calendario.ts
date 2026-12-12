import "server-only";
import { randomUUID } from "node:crypto";
import type { GoogleAccount } from "@prisma/client";
import { prisma } from "@/lib/db";
import { STATI_TASK_APERTI } from "@/lib/constants";
import { addDays, startOfDayLocal, toDateInputValue, truncate } from "@/lib/utils";
import { accountConServizio, googleFetch, nonTrovato } from "@/lib/google/api";
import { eventoScadenza, pianoRiconciliazione, voce, type DatiScadenza } from "@/lib/google/riconcilia";

export const NOME_CALENDARIO = "Studio EMVAS · Scadenze";
const FUSO = process.env.TZ || "Europe/Rome";
/** scritture al massimo per esecuzione: il resto alla successiva (limiti di Google e tempi di risposta) */
const MAX_SCRITTURE = 300;

export interface EsitoSincronizzazione {
  ok: boolean;
  creati: number;
  aggiornati: number;
  eliminati: number;
  invariati: number;
  /** vero se restano scritture da fare alla prossima esecuzione */
  parziale: boolean;
  errore?: string;
}

const appUrl = () => process.env.APP_URL ?? "http://localhost:3000";

async function creaCalendario(account: GoogleAccount): Promise<string> {
  const c = await googleFetch<{ id: string }>(account, "calendar", "/calendars", {
    method: "POST",
    body: JSON.stringify({ summary: NOME_CALENDARIO, description: "Scadenze delle attività assegnate a te in Studio EMVAS. Aggiornato dalla piattaforma: le modifiche fatte qui vengono sovrascritte.", timeZone: FUSO }),
  });
  await prisma.googleAccount.update({ where: { id: account.id }, data: { calendarId: c.id } });
  // un calendario nuovo non contiene nessuno degli eventi registrati
  await prisma.googleLink.deleteMany({ where: { accountId: account.id, tipo: "EVENTO" } });
  return c.id;
}

/** Scadenze da tenere in calendario: attività aperte assegnate all'utente, da due mesi fa a 13 mesi avanti. */
async function scadenzeDesiderate(userId: string) {
  const oggi = startOfDayLocal(new Date());
  const tasks = await prisma.task.findMany({
    where: { assigneeId: userId, stato: { in: STATI_TASK_APERTI }, scadenza: { gte: addDays(oggi, -60), lte: addDays(oggi, 400) } },
    select: { id: true, titolo: true, scadenza: true, priorita: true, stato: true, note: true, client: { select: { denominazione: true } } },
    orderBy: [{ scadenza: "asc" }, { id: "asc" }],
  });
  return tasks.map((t) => {
    const dati: DatiScadenza = { id: t.id, titolo: t.titolo, giorno: toDateInputValue(t.scadenza), cliente: t.client?.denominazione ?? null, priorita: t.priorita, stato: t.stato, note: t.note ? truncate(t.note, 500) : null };
    return voce(`task:${t.id}`, eventoScadenza(dati, appUrl()));
  });
}

/**
 * Porta nel calendario dedicato le scadenze dell'utente: crea gli eventi mancanti, aggiorna quelli
 * cambiati, toglie quelli di attività chiuse o riassegnate. A senso unico: la piattaforma comanda.
 */
export async function sincronizzaCalendario(userId: string): Promise<EsitoSincronizzazione> {
  const esito: EsitoSincronizzazione = { ok: true, creati: 0, aggiornati: 0, eliminati: 0, invariati: 0, parziale: false };
  const account = await accountConServizio(userId, "calendario");
  if (!account) return { ...esito, ok: false, errore: "Calendar non è attivo per questo utente." };
  try {
    let calendarId = account.calendarId ?? (await creaCalendario(account));
    const desiderate = await scadenzeDesiderate(userId);
    const leggiPiano = async () =>
      pianoRiconciliazione(desiderate, await prisma.googleLink.findMany({ where: { accountId: account.id, tipo: "EVENTO" }, select: { chiave: true, googleId: true, hash: true } }));
    let piano = await leggiPiano();
    const base = () => `/calendars/${encodeURIComponent(calendarId)}/events`;
    let scritture = 0;
    const spazio = () => scritture < MAX_SCRITTURE;

    const crea = async (v: (typeof piano.crea)[number]) => {
      const ev = await googleFetch<{ id: string }>(account, "calendar", base(), { method: "POST", body: JSON.stringify(v.dati) });
      await prisma.googleLink.upsert({
        where: { accountId_tipo_chiave: { accountId: account.id, tipo: "EVENTO", chiave: v.chiave } },
        create: { accountId: account.id, tipo: "EVENTO", chiave: v.chiave, googleId: ev.id, hash: v.hash },
        update: { googleId: ev.id, hash: v.hash },
      });
    };

    // il calendario può essere stato cancellato a mano: si ricrea una volta e si riparte da capo
    try {
      await googleFetch(account, "calendar", `/calendars/${encodeURIComponent(calendarId)}`);
    } catch (e) {
      if (!nonTrovato(e)) throw e;
      calendarId = await creaCalendario(account);
      piano = await leggiPiano();
    }

    for (const c of piano.elimina) {
      if (!spazio()) break;
      scritture++;
      try {
        await googleFetch(account, "calendar", `${base()}/${encodeURIComponent(c.googleId)}`, { method: "DELETE" });
      } catch (e) {
        if (!nonTrovato(e)) throw e;
      }
      await prisma.googleLink.deleteMany({ where: { accountId: account.id, tipo: "EVENTO", chiave: c.chiave } });
      esito.eliminati++;
    }
    for (const v of piano.aggiorna) {
      if (!spazio()) break;
      scritture++;
      try {
        await googleFetch(account, "calendar", `${base()}/${encodeURIComponent(v.googleId)}`, { method: "PATCH", body: JSON.stringify(v.dati) });
        await prisma.googleLink.updateMany({ where: { accountId: account.id, tipo: "EVENTO", chiave: v.chiave }, data: { hash: v.hash } });
      } catch (e) {
        if (!nonTrovato(e)) throw e;
        await crea(v); // evento cancellato a mano: si ricrea
      }
      esito.aggiornati++;
    }
    for (const v of piano.crea) {
      if (!spazio()) break;
      scritture++;
      await crea(v);
      esito.creati++;
    }
    esito.invariati = piano.invariate;
    esito.parziale = esito.creati + esito.aggiornati + esito.eliminati < piano.crea.length + piano.aggiorna.length + piano.elimina.length;
    await prisma.googleAccount.update({ where: { id: account.id }, data: { calendarSyncAt: new Date(), calendarError: null } });
    return esito;
  } catch (e) {
    const errore = e instanceof Error ? e.message : "Errore sconosciuto";
    await prisma.googleAccount.update({ where: { id: account.id }, data: { calendarError: truncate(errore, 500) } }).catch(() => undefined);
    return { ...esito, ok: false, errore };
  }
}

/** Sincronizza i calendari di tutti gli utenti che hanno attivato il servizio (job periodico). */
export async function sincronizzaTuttiICalendari() {
  const { SCOPE_SERVIZIO } = await import("@/lib/google/servizi");
  const accounts = await prisma.googleAccount.findMany({ where: { scope: { contains: SCOPE_SERVIZIO.calendario }, user: { attivo: true } }, select: { userId: true } });
  const risultati: Record<string, EsitoSincronizzazione> = {};
  for (const a of accounts) risultati[a.userId] = await sincronizzaCalendario(a.userId);
  return risultati;
}

// ---------------------------------------------------------------------------
// Agenda (calendario principale dell'utente) e appuntamenti
// ---------------------------------------------------------------------------
export interface EventoAgenda {
  id: string;
  titolo: string;
  inizio: string; // ISO oppure AAAA-MM-GG se di un giorno intero
  fine: string;
  giornoIntero: boolean;
  link: string | null;
  meet: string | null;
  luogo: string | null;
}

interface EventoGoogle {
  id: string;
  status?: string;
  summary?: string;
  htmlLink?: string;
  hangoutLink?: string;
  location?: string;
  start?: { date?: string; dateTime?: string };
  end?: { date?: string; dateTime?: string };
  conferenceData?: { entryPoints?: { entryPointType?: string; uri?: string }[] };
}

function daGoogle(e: EventoGoogle): EventoAgenda {
  const meet = e.hangoutLink ?? e.conferenceData?.entryPoints?.find((p) => p.entryPointType === "video")?.uri ?? null;
  return {
    id: e.id,
    titolo: e.summary?.trim() || "(senza titolo)",
    inizio: e.start?.dateTime ?? e.start?.date ?? "",
    fine: e.end?.dateTime ?? e.end?.date ?? "",
    giornoIntero: !e.start?.dateTime,
    link: e.htmlLink ?? null,
    meet,
    luogo: e.location ?? null,
  };
}

const cache = new Map<string, { scade: number; eventi: EventoAgenda[]; errore: boolean }>();
const DURATA_CACHE = 90_000;

async function elencoEventi(userId: string, chiaveCache: string, parametri: Record<string, string>): Promise<{ attivo: boolean; eventi: EventoAgenda[]; errore: boolean }> {
  const account = await accountConServizio(userId, "calendario");
  if (!account) return { attivo: false, eventi: [], errore: false };
  const k = `${account.id}:${chiaveCache}`;
  const inCache = cache.get(k);
  if (inCache && inCache.scade > Date.now()) return { attivo: true, eventi: inCache.eventi, errore: inCache.errore };
  try {
    const qs = new URLSearchParams({ singleEvents: "true", orderBy: "startTime", maxResults: "25", ...parametri });
    const r = await googleFetch<{ items?: EventoGoogle[] }>(account, "calendar", `/calendars/primary/events?${qs}`, { signal: AbortSignal.timeout(6_000) });
    const eventi = (r.items ?? []).filter((e) => e.status !== "cancelled").map(daGoogle);
    cache.set(k, { scade: Date.now() + DURATA_CACHE, eventi, errore: false });
    return { attivo: true, eventi, errore: false };
  } catch (e) {
    // mai rompere una pagina per colpa di Google: agenda vuota e si riprova più tardi
    console.error("[google calendar]", e instanceof Error ? e.message : e);
    cache.set(k, { scade: Date.now() + 60_000, eventi: [], errore: true });
    return { attivo: true, eventi: [], errore: true };
  }
}

/** Impegni di oggi e domani nel calendario principale dell'utente. */
export function agendaGoogle(userId: string) {
  const oggi = startOfDayLocal(new Date());
  return elencoEventi(userId, "agenda", { timeMin: oggi.toISOString(), timeMax: addDays(oggi, 2).toISOString() });
}

/**
 * Gli impegni del calendario principale dell'utente in un periodo (lo Scadenzario li mostra accanto alle
 * scadenze, come fa Google Calendar con i suoi calendari). `al` è escluso.
 */
export function eventiNelPeriodo(userId: string, dal: Date, al: Date) {
  // una voce di cache per periodo guardato: si svuota prima che cresca senza limite
  if (cache.size > 300) cache.clear();
  return elencoEventi(userId, `periodo:${dal.toISOString()}:${al.toISOString()}`, { timeMin: dal.toISOString(), timeMax: al.toISOString(), maxResults: "250" });
}

/** Prossimi appuntamenti fissati dalla piattaforma con un cliente (nel calendario dell'utente). */
export function appuntamentiCliente(userId: string, clientId: string) {
  return elencoEventi(userId, `cliente:${clientId}`, { timeMin: new Date().toISOString(), maxResults: "5", privateExtendedProperty: `emvasClientId=${clientId}` });
}

export interface NuovoAppuntamento {
  clientId: string;
  titolo: string;
  inizio: Date;
  durataMinuti: number;
  conMeet: boolean;
  invitati: string[];
  note?: string | null;
}

/** Crea un appuntamento nel calendario principale dell'utente, con collegamento Meet e inviti se richiesti. */
export async function creaAppuntamento(userId: string, a: NuovoAppuntamento): Promise<{ link: string | null; meet: string | null }> {
  const account = await accountConServizio(userId, "calendario");
  if (!account) throw new Error("Calendar non è attivo: attivalo da Impostazioni.");
  const fine = new Date(a.inizio.getTime() + a.durataMinuti * 60_000);
  const qs = new URLSearchParams({ sendUpdates: a.invitati.length ? "all" : "none", ...(a.conMeet ? { conferenceDataVersion: "1" } : {}) });
  const ev = await googleFetch<EventoGoogle>(account, "calendar", `/calendars/primary/events?${qs}`, {
    method: "POST",
    body: JSON.stringify({
      summary: a.titolo,
      description: [a.note, `Scheda cliente: ${appUrl().replace(/\/$/, "")}/clienti/${a.clientId}`].filter(Boolean).join("\n\n"),
      start: { dateTime: a.inizio.toISOString(), timeZone: FUSO },
      end: { dateTime: fine.toISOString(), timeZone: FUSO },
      attendees: a.invitati.map((email) => ({ email })),
      extendedProperties: { private: { emvasClientId: a.clientId } },
      ...(a.conMeet ? { conferenceData: { createRequest: { requestId: randomUUID(), conferenceSolutionKey: { type: "hangoutsMeet" } } } } : {}),
    }),
  });
  for (const k of [...cache.keys()]) if (k.startsWith(`${account.id}:`)) cache.delete(k);
  const e = daGoogle(ev);
  return { link: e.link, meet: e.meet };
}
