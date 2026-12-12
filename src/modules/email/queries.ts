import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { SCOPE_SERVIZIO } from "@/lib/google/servizi";
import { emailVisibile } from "./visibilita";
import { safeJsonParse } from "@/lib/utils";
import type { ParsedAttachment } from "@/lib/gmail";
import { interpretaRicerca, type RicercaEmail } from "./ricerca";

export const EMAIL_PAGE_SIZE = 50;

/** Le viste dell'elenco, nell'ordine in cui compaiono: come le etichette a sinistra in Gmail, più «Da associare». */
export const VISTE_EMAIL = {
  arrivo: "Posta in arrivo",
  "da-associare": "Da associare",
  speciali: "Speciali",
  inviate: "Inviate",
  archiviate: "Archiviate",
  tutte: "Tutta la posta",
} as const;
export type VistaEmail = keyof typeof VISTE_EMAIL;
export const VISTA_PREDEFINITA: VistaEmail = "arrivo";

export interface EmailListFilters {
  vista: VistaEmail;
  cliente?: string;
  casella?: string;
  q?: string;
  pagina: number;
}

export function parseEmailFilters(sp: Record<string, string | string[] | undefined>): EmailListFilters {
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string).trim() : "");
  const vistaRaw = str("vista");
  const vista: VistaEmail = vistaRaw in VISTE_EMAIL ? (vistaRaw as VistaEmail) : VISTA_PREDEFINITA;
  const pagina = Math.max(1, Number.parseInt(str("pagina") || "1", 10) || 1);
  return {
    vista,
    cliente: str("cliente") || undefined,
    casella: str("casella") || undefined,
    q: str("q").slice(0, 300) || undefined,
    pagina,
  };
}

/** Inviata dallo studio: Gmail la marca con l'etichetta SENT. `labelIds` può mancare, quindi il «non inviata» va scritto per esteso. */
const INVIATA: Prisma.EmailMessageWhereInput = { labelIds: { contains: "SENT" } };
const NON_INVIATA: Prisma.EmailMessageWhereInput = { OR: [{ labelIds: null }, { NOT: INVIATA }] };

/** Le condizioni di una vista, senza ricerca né filtri (servono anche ai conteggi accanto alle etichette). */
export function whereDellaVista(vista: VistaEmail): Prisma.EmailMessageWhereInput {
  switch (vista) {
    case "arrivo":
      return { AND: [{ archiviata: false }, NON_INVIATA] };
    case "da-associare":
      return { clientId: null, archiviata: false };
    case "speciali":
      return { speciale: true };
    case "inviate":
      return INVIATA;
    case "archiviate":
      return { archiviata: true };
    case "tutte":
      return {};
  }
}

/**
 * Le condizioni della ricerca (vedi `interpretaRicerca`).
 * SQLite: contains ignora maiuscole/minuscole (solo lettere ASCII, non le accentate). Passando a
 * PostgreSQL aggiungere mode: "insensitive" a ogni condizione, altrimenti la ricerca diventa sensibile.
 */
export function whereDellaRicerca(r: RicercaEmail): Prisma.EmailMessageWhereInput[] {
  const ovunque = (testo: string): Prisma.EmailMessageWhereInput => ({
    OR: [{ subject: { contains: testo } }, { fromAddr: { contains: testo } }, { fromName: { contains: testo } }, { snippet: { contains: testo } }, { bodyText: { contains: testo } }],
  });
  const and: Prisma.EmailMessageWhereInput[] = [];
  for (const p of r.parole) and.push(ovunque(p));
  // i campi facoltativi (nome del mittente, anteprima, testo) possono mancare: «non contiene» vale anche allora
  for (const p of r.escluse) {
    and.push({ NOT: { subject: { contains: p } } }, { NOT: { fromAddr: { contains: p } } });
    for (const campo of ["fromName", "snippet", "bodyText"] as const) and.push({ OR: [{ [campo]: null }, { NOT: { [campo]: { contains: p } } }] });
  }
  for (const v of r.da) and.push({ OR: [{ fromAddr: { contains: v } }, { fromName: { contains: v } }] });
  for (const v of r.a) and.push({ OR: [{ toAddrs: { contains: v } }, { ccAddrs: { contains: v } }] });
  for (const v of r.oggetto) and.push({ subject: { contains: v } });
  for (const v of r.cliente) and.push({ client: { denominazione: { contains: v } } });
  for (const v of r.allegato) and.push({ hasAttachments: true, attachments: { contains: v } });
  if (r.conAllegati) and.push({ hasAttachments: true });
  if (r.daLeggere !== undefined) and.push({ isUnread: r.daLeggere });
  if (r.speciali) and.push({ speciale: true });
  if (r.dal) and.push({ receivedAt: { gte: r.dal } });
  if (r.al) and.push({ receivedAt: { lt: r.al } });
  return and;
}

export function buildEmailWhere(f: EmailListFilters, oggi = new Date()): Prisma.EmailMessageWhereInput {
  const and: Prisma.EmailMessageWhereInput[] = [];
  // Con il filtro cliente la vista «Da associare» non ha senso: mostro le email del cliente non archiviate
  if (f.cliente && f.vista === "da-associare") and.push({ archiviata: false });
  else and.push(whereDellaVista(f.vista));
  if (f.cliente) and.push({ clientId: f.cliente });
  if (f.casella) and.push({ accountId: f.casella });
  if (f.q) and.push(...whereDellaRicerca(interpretaRicerca(f.q, oggi)));
  return { AND: and };
}

export const emailListSelect = {
  id: true,
  fromAddr: true,
  fromName: true,
  subject: true,
  snippet: true,
  receivedAt: true,
  hasAttachments: true,
  isUnread: true,
  archiviata: true,
  speciale: true,
  threadId: true,
  accountId: true,
  linkAuto: true,
  clientId: true,
  taskId: true,
  client: { select: { id: true, denominazione: true } },
  task: { select: { id: true, titolo: true } },
  account: { select: { id: true, googleEmail: true } },
} satisfies Prisma.EmailMessageSelect;

export type EmailListItem = Prisma.EmailMessageGetPayload<{ select: typeof emailListSelect }>;

/** Elenco delle email visibili a `userId` (vedi emailVisibile) che rispettano i filtri. */
export async function listEmails(f: EmailListFilters, userId: string) {
  const where: Prisma.EmailMessageWhereInput = { AND: [buildEmailWhere(f), emailVisibile(userId)] };
  const [items, total] = await Promise.all([
    prisma.emailMessage.findMany({
      where,
      select: emailListSelect,
      // spareggio sull'id: a parità di data l'ordine resta lo stesso fra una pagina e l'altra
      orderBy: [{ receivedAt: "desc" }, { id: "desc" }],
      skip: (f.pagina - 1) * EMAIL_PAGE_SIZE,
      take: EMAIL_PAGE_SIZE,
    }),
    prisma.emailMessage.count({ where }),
  ]);
  return { items, total, pages: Math.max(1, Math.ceil(total / EMAIL_PAGE_SIZE)) };
}

/** La chiave di una conversazione: lo stesso `threadId` in due caselle diverse sono due conversazioni. */
export function chiaveConversazione(e: { accountId: string; threadId: string }) {
  return `${e.accountId}:${e.threadId}`;
}

/** Quanti messaggi (visibili a `userId`) ha ciascuna conversazione delle email elencate: solo quelle con più di uno. */
export async function contaConversazioni(emails: { accountId: string; threadId: string }[], userId: string): Promise<Record<string, number>> {
  const threadIds = [...new Set(emails.map((e) => e.threadId))];
  if (threadIds.length === 0) return {};
  const gruppi = await prisma.emailMessage.groupBy({
    by: ["accountId", "threadId"],
    where: { AND: [{ threadId: { in: threadIds } }, emailVisibile(userId)] },
    _count: { _all: true },
  });
  const out: Record<string, number> = {};
  for (const g of gruppi) if (g._count._all > 1) out[chiaveConversazione(g)] = g._count._all;
  return out;
}

/** I numeri accanto alle etichette: da leggere in arrivo (come in Gmail) e quante restano da associare. */
export async function contatoriPosta(userId: string) {
  const [daLeggere, daAssociare] = await Promise.all([
    prisma.emailMessage.count({ where: { AND: [whereDellaVista("arrivo"), { isUnread: true }, emailVisibile(userId)] } }),
    prisma.emailMessage.count({ where: { AND: [whereDellaVista("da-associare"), emailVisibile(userId)] } }),
  ]);
  return { daLeggere, daAssociare };
}

export async function listGoogleAccounts() {
  return prisma.googleAccount.findMany({
    // solo le caselle con la lettura della posta attiva
    where: { scope: { contains: SCOPE_SERVIZIO.gmail } },
    select: { id: true, googleEmail: true, lastSyncAt: true, syncError: true, userId: true, user: { select: { nome: true } } },
    orderBy: { googleEmail: "asc" },
  });
}

export async function listActiveClientsForSelect() {
  return prisma.client.findMany({
    where: { attivo: true },
    select: { id: true, denominazione: true },
    orderBy: { denominazione: "asc" },
  });
}

export function parseAttachments(raw: string | null | undefined): ParsedAttachment[] {
  const list = safeJsonParse<unknown>(raw, []);
  if (!Array.isArray(list)) return [];
  return list
    .filter((a): a is ParsedAttachment => !!a && typeof a === "object" && typeof (a as ParsedAttachment).attachmentId === "string")
    .map((a) => ({
      filename: String(a.filename ?? "allegato"),
      mimeType: String(a.mimeType ?? "application/octet-stream"),
      size: Number(a.size ?? 0) || 0,
      attachmentId: a.attachmentId,
      ...(typeof a.partId === "string" ? { partId: a.partId } : {}),
    }));
}

export function splitAddresses(raw: string | null | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Dettaglio di un'email, solo se visibile a `userId`: altrimenti null (la pagina risponde «non trovata»). */
export async function getEmailDetail(id: string, userId: string) {
  return prisma.emailMessage.findFirst({
    where: { AND: [{ id }, emailVisibile(userId)] },
    include: {
      account: { select: { id: true, googleEmail: true, userId: true, user: { select: { nome: true } } } },
      client: { select: { id: true, denominazione: true, referenteId: true } },
      task: { select: { id: true, titolo: true, stato: true, scadenza: true } },
      linkedBy: { select: { nome: true } },
      documenti: { select: { id: true, nome: true, folderId: true, createdAt: true }, orderBy: [{ createdAt: "desc" }, { id: "desc" }] },
    },
  });
}

export type EmailDetail = NonNullable<Awaited<ReturnType<typeof getEmailDetail>>>;

export async function listEmailsForClient(clientId: string, limit = 50) {
  return prisma.emailMessage.findMany({
    where: { clientId },
    select: emailListSelect,
    orderBy: { receivedAt: "desc" },
    take: limit,
  });
}
