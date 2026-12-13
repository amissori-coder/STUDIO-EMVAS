import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { addDays, formatDataBreve, formatDateTime, startOfDayLocal } from "@/lib/utils";
import { DA_SMISTARE } from "@/lib/allegati-filtro";

/**
 * L'archivio di tutti i documenti dello studio (pagina «Documenti»): le viste, i filtri e l'elenco.
 * I documenti restano di un cliente e nelle sue cartelle: qui si cercano tutti insieme, come in Drive.
 */
export const VISTE_DOCUMENTI = {
  recenti: "Recenti",
  "da-smistare": "Da smistare",
  "dai-clienti": "Dai clienti",
  miei: "Caricati da me",
  clienti: "Per cliente",
} as const;
export type VistaDocumenti = keyof typeof VISTE_DOCUMENTI;
export const VISTA_DOCUMENTI_PREDEFINITA: VistaDocumenti = "recenti";

export const TIPI_DOCUMENTO = { pdf: "PDF", immagini: "Immagini", fogli: "Fogli di calcolo", testi: "Testi", altro: "Altro" } as const;
export type TipoDocumento = keyof typeof TIPI_DOCUMENTO;

export const PERIODI_DOCUMENTO = { "7": "Ultimi 7 giorni", "30": "Ultimi 30 giorni", anno: "Quest'anno" } as const;
export type PeriodoDocumento = keyof typeof PERIODI_DOCUMENTO;

export const DOCUMENTI_PER_PAGINA = 50;

export interface FiltriDocumenti {
  vista: VistaDocumenti;
  q: string;
  tipo: TipoDocumento | null;
  periodo: PeriodoDocumento | null;
  cliente: string;
  pagina: number;
}

function primo(v: string | string[] | undefined) {
  return ((Array.isArray(v) ? v[0] : v) ?? "").trim();
}

export function leggiFiltriDocumenti(sp: Record<string, string | string[] | undefined>): FiltriDocumenti {
  const vista = primo(sp.vista);
  const tipo = primo(sp.tipo);
  const periodo = primo(sp.periodo);
  const pagina = Number.parseInt(primo(sp.pagina), 10);
  return {
    vista: vista in VISTE_DOCUMENTI ? (vista as VistaDocumenti) : VISTA_DOCUMENTI_PREDEFINITA,
    q: primo(sp.q).slice(0, 200),
    tipo: tipo in TIPI_DOCUMENTO ? (tipo as TipoDocumento) : null,
    periodo: periodo in PERIODI_DOCUMENTO ? (periodo as PeriodoDocumento) : null,
    cliente: primo(sp.cliente),
    pagina: Number.isFinite(pagina) && pagina > 1 ? pagina : 1,
  };
}

// Il tipo salvato viene dall'estensione del file (vedi guessMimeType): per i formati noti è affidabile.
const MIME_FOGLI = ["application/vnd.ms-excel", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "application/vnd.oasis.opendocument.spreadsheet", "text/csv"];
const MIME_TESTI = ["application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/vnd.oasis.opendocument.text", "application/rtf", "text/plain"];

function whereDelTipo(tipo: TipoDocumento): Prisma.DocumentWhereInput {
  switch (tipo) {
    case "pdf":
      return { mimeType: "application/pdf" };
    case "immagini":
      return { mimeType: { startsWith: "image/" } };
    case "fogli":
      return { mimeType: { in: MIME_FOGLI } };
    case "testi":
      return { mimeType: { in: MIME_TESTI } };
    case "altro":
      return { AND: [{ NOT: { mimeType: "application/pdf" } }, { NOT: { mimeType: { startsWith: "image/" } } }, { NOT: { mimeType: { in: [...MIME_FOGLI, ...MIME_TESTI] } } }] };
  }
}

function dalPeriodo(periodo: PeriodoDocumento, oggi: Date) {
  if (periodo === "anno") return new Date(oggi.getFullYear(), 0, 1);
  return startOfDayLocal(addDays(oggi, -Number(periodo)));
}

/** Le parole della ricerca: ognuna deve comparire nel nome del file, nella nota, nel cliente o nella cartella. */
function whereDelleParole(q: string): Prisma.DocumentWhereInput[] {
  return q
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 8)
    .map((parola) => ({
      OR: [{ nome: { contains: parola } }, { note: { contains: parola } }, { client: { denominazione: { contains: parola } } }, { folder: { nome: { contains: parola } } }],
    }));
}

export function whereDocumenti(f: FiltriDocumenti, userId: string, oggi: Date): Prisma.DocumentWhereInput {
  const and: Prisma.DocumentWhereInput[] = [...whereDelleParole(f.q)];
  // gli allegati della posta salvati da soli, finché qualcuno non li sposta nella cartella giusta
  if (f.vista === "da-smistare") and.push({ folder: { sistema: DA_SMISTARE } });
  if (f.vista === "dai-clienti") and.push({ daCliente: true });
  if (f.vista === "miei") and.push({ uploadedById: userId });
  if (f.tipo) and.push(whereDelTipo(f.tipo));
  if (f.periodo) and.push({ createdAt: { gte: dalPeriodo(f.periodo, oggi) } });
  if (f.cliente) and.push({ clientId: f.cliente });
  return { AND: and };
}

const INCLUDE_ELENCO = {
  client: { select: { id: true, denominazione: true } },
  folder: { select: { id: true, nome: true, sistema: true } },
  uploadedBy: { select: { id: true, nome: true } },
  email: { select: { id: true, subject: true } },
  task: { select: { id: true, titolo: true } },
} satisfies Prisma.DocumentInclude;

type DocumentoConRiferimenti = Prisma.DocumentGetPayload<{ include: typeof INCLUDE_ELENCO }>;

/** Una riga dell'archivio, pronta per i componenti client (le date sono già scritte col fuso dello studio). */
export interface DocumentoElenco {
  id: string;
  nome: string;
  mimeType: string;
  size: number;
  nota: string | null;
  daCliente: boolean;
  data: string;
  dataCompleta: string;
  caricatoDa: string;
  cliente: { id: string; nome: string };
  cartella: string | null;
  cartellaId: string | null;
  /** è ancora in «Da smistare»: aspetta di essere spostato nella cartella giusta */
  daSmistare: boolean;
  email: { id: string; oggetto: string } | null;
  attivita: { id: string; titolo: string } | null;
}

function versoElenco(d: DocumentoConRiferimenti, userId: string, oggi: Date): DocumentoElenco {
  return {
    id: d.id,
    nome: d.nome,
    mimeType: d.mimeType,
    size: d.size,
    nota: d.note,
    daCliente: d.daCliente,
    data: formatDataBreve(d.createdAt, oggi),
    dataCompleta: formatDateTime(d.createdAt),
    caricatoDa: d.automatico ? "Dalla posta" : d.uploadedBy?.id === userId ? "Tu" : (d.uploadedBy?.nome ?? (d.daCliente ? "Cliente" : "Studio")),
    cliente: { id: d.client.id, nome: d.client.denominazione },
    cartella: d.folder?.nome ?? null,
    cartellaId: d.folder?.id ?? null,
    daSmistare: d.folder?.sistema === DA_SMISTARE,
    email: d.email ? { id: d.email.id, oggetto: d.email.subject || "Email" } : null,
    attivita: d.task ? { id: d.task.id, titolo: d.task.titolo } : null,
  };
}

export async function elencoDocumenti(f: FiltriDocumenti, userId: string, oggi: Date) {
  const where = whereDocumenti(f, userId, oggi);
  const [totale, righe] = await Promise.all([
    prisma.document.count({ where }),
    prisma.document.findMany({
      where,
      include: INCLUDE_ELENCO,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (f.pagina - 1) * DOCUMENTI_PER_PAGINA,
      take: DOCUMENTI_PER_PAGINA,
    }),
  ]);
  return { totale, pagine: Math.max(1, Math.ceil(totale / DOCUMENTI_PER_PAGINA)), righe: righe.map((d) => versoElenco(d, userId, oggi)) };
}

/** Un documento solo, per aprirne l'anteprima da un collegamento (ricerca in alto, notifiche). */
export async function documentoPerAnteprima(id: string, userId: string, oggi: Date): Promise<DocumentoElenco | null> {
  if (!id) return null;
  const d = await prisma.document.findUnique({ where: { id }, include: INCLUDE_ELENCO });
  return d ? versoElenco(d, userId, oggi) : null;
}

export interface ClienteConDocumenti {
  id: string;
  nome: string;
  attivo: boolean;
  documenti: number;
  ultimo: string | null;
}

/** Vista «Per cliente»: ogni cliente è una cartella, con quanti documenti ha e quando è arrivato l'ultimo. */
export async function clientiConDocumenti(q: string, oggi: Date): Promise<ClienteConDocumenti[]> {
  const parole = q.split(/\s+/).filter(Boolean).slice(0, 8);
  const clienti = await prisma.client.findMany({
    where: {
      AND: [
        // i clienti archiviati compaiono solo se hanno ancora documenti
        { OR: [{ attivo: true }, { documenti: { some: {} } }] },
        ...parole.map((p) => ({ denominazione: { contains: p } })),
      ],
    },
    select: {
      id: true,
      denominazione: true,
      attivo: true,
      _count: { select: { documenti: true } },
      documenti: { orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 1, select: { createdAt: true } },
    },
    orderBy: [{ denominazione: "asc" }, { id: "asc" }],
    take: 500,
  });
  return clienti.map((c) => ({
    id: c.id,
    nome: c.denominazione,
    attivo: c.attivo,
    documenti: c._count.documenti,
    ultimo: c.documenti[0] ? formatDataBreve(c.documenti[0].createdAt, oggi) : null,
  }));
}

/** Quanti documenti aspettano in «Da smistare» (il numero accanto alla vista, e nella Home). */
export async function documentiDaSmistare() {
  return prisma.document.count({ where: { folder: { sistema: DA_SMISTARE } } });
}

/** Quanti documenti hanno caricato i clienti negli ultimi sette giorni (il numero accanto a «Dai clienti»). */
export async function documentiDaiClientiRecenti(oggi: Date) {
  return prisma.document.count({ where: { daCliente: true, createdAt: { gte: startOfDayLocal(addDays(oggi, -7)) } } });
}
