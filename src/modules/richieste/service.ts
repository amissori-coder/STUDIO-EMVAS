import "server-only";
import type { Prisma } from "@prisma/client";
import { differenceInCalendarDays } from "date-fns";
import { prisma } from "@/lib/db";
import { formatDate, formatDateTime } from "@/lib/utils";
import { STATI_RICHIESTA_VIVI, sollecitabileAMano, type StatoRichiesta } from "@/lib/richieste-stato";

/**
 * Richieste di documenti dallo studio al cliente.
 * Lo studio scrive che cosa serve; il cliente la trova in cima all'area clienti e carica lì i file;
 * lo studio controlla e chiude (oppure riapre: «manca ancora…»). Se la richiesta è legata a
 * un'attività, l'attività passa ad «Aspettiamo il cliente» e torna allo studio alla consegna.
 */

const INCLUDE = {
  client: { select: { id: true, denominazione: true } },
  folder: { select: { id: true, nome: true } },
  task: { select: { id: true, titolo: true } },
  createdBy: { select: { id: true, nome: true } },
  documenti: { select: { id: true, nome: true, mimeType: true, size: true, createdAt: true }, orderBy: [{ createdAt: "desc" }, { id: "desc" }] },
} satisfies Prisma.DocumentRequestInclude;

type RichiestaConRiferimenti = Prisma.DocumentRequestGetPayload<{ include: typeof INCLUDE }>;

/** Una richiesta pronta per i componenti client (date già scritte col fuso dello studio). */
export interface RichiestaDto {
  id: string;
  clientId: string;
  cliente: string;
  titolo: string;
  nota: string | null;
  stato: StatoRichiesta;
  cartella: { id: string; nome: string } | null;
  /** scadenza scritta (gg/mm/aaaa) e giorni di calendario che mancano (negativi: scaduta) */
  scadenza: string | null;
  giorni: number | null;
  creata: string;
  creataDa: string | null;
  consegnata: string | null;
  documenti: { id: string; nome: string; mimeType: string; size: number }[];
  attivita: { id: string; titolo: string } | null;
  solleciti: number;
  ultimoSollecito: string | null;
  /** si può sollecitare adesso (aperta e non già sollecitata oggi) */
  sollecitabile: boolean;
}

function versoDto(r: RichiestaConRiferimenti, adesso: Date): RichiestaDto {
  return {
    id: r.id,
    clientId: r.clientId,
    cliente: r.client.denominazione,
    titolo: r.titolo,
    nota: r.nota,
    stato: r.stato as StatoRichiesta,
    cartella: r.folder,
    scadenza: r.scadenza ? formatDate(r.scadenza) : null,
    giorni: r.scadenza ? differenceInCalendarDays(r.scadenza, adesso) : null,
    creata: formatDate(r.createdAt),
    creataDa: r.createdBy?.nome ?? null,
    consegnata: r.consegnataAt ? formatDateTime(r.consegnataAt) : null,
    documenti: r.documenti.map((d) => ({ id: d.id, nome: d.nome, mimeType: d.mimeType, size: d.size })),
    attivita: r.task,
    solleciti: r.solleciti,
    ultimoSollecito: r.sollecitoAt ? formatDate(r.sollecitoAt) : null,
    sollecitabile: sollecitabileAMano(r, adesso),
  };
}

/** Ordine: prima quelle da controllare, poi le aperte per scadenza (senza scadenza in fondo), poi le chiuse. */
const ORDINE: Prisma.DocumentRequestOrderByWithRelationInput[] = [{ stato: "desc" }, { scadenza: { sort: "asc", nulls: "last" } }, { createdAt: "desc" }, { id: "desc" }];

/** Le richieste di un cliente: quelle vive e, in più, le ultime chiuse o annullate (per ricordare che cosa si è chiesto). */
export async function richiesteDelCliente(clientId: string, adesso = new Date()): Promise<{ vive: RichiestaDto[]; passate: RichiestaDto[] }> {
  const [vive, passate] = await Promise.all([
    prisma.documentRequest.findMany({ where: { clientId, stato: { in: STATI_RICHIESTA_VIVI } }, include: INCLUDE, orderBy: ORDINE }),
    prisma.documentRequest.findMany({ where: { clientId, stato: { notIn: STATI_RICHIESTA_VIVI } }, include: INCLUDE, orderBy: [{ chiusaAt: "desc" }, { id: "desc" }], take: 5 }),
  ]);
  return { vive: vive.map((r) => versoDto(r, adesso)), passate: passate.map((r) => versoDto(r, adesso)) };
}

/** Tutte le richieste vive dello studio (vista «Richieste ai clienti» in Documenti). */
export async function richiesteVive(filtri: { cliente?: string } = {}, adesso = new Date()): Promise<RichiestaDto[]> {
  const righe = await prisma.documentRequest.findMany({
    where: { stato: { in: STATI_RICHIESTA_VIVI }, ...(filtri.cliente ? { clientId: filtri.cliente } : {}) },
    include: INCLUDE,
    orderBy: ORDINE,
    take: 300,
  });
  return righe.map((r) => versoDto(r, adesso));
}

/** Per la Home e per il numero accanto alla vista: quante consegne aspettano un controllo, quante richieste sono scadute. */
export async function contaRichieste(adesso = new Date()) {
  const [consegnate, scadute] = await Promise.all([
    prisma.documentRequest.count({ where: { stato: "CONSEGNATA" } }),
    prisma.documentRequest.count({ where: { stato: "APERTA", scadenza: { lt: adesso } } }),
  ]);
  return { consegnate, scadute };
}

/** Che cosa vede il cliente di una richiesta: niente nomi dello studio, niente attività interne. */
export interface RichiestaPortale {
  id: string;
  titolo: string;
  nota: string | null;
  stato: "APERTA" | "CONSEGNATA";
  scadenza: string | null;
  giorni: number | null;
  consegnata: string | null;
  /** i file già caricati; `apribile` se chi guarda può aprirlo (l'ha caricato lui, o sta in una cartella che vede) */
  documenti: { id: string; nome: string; apribile: boolean }[];
}

/**
 * Le richieste vive di un cliente come le vede una persona del cliente. `cartelleVisibili` sono le
 * cartelle che il cliente vede nel portale: un file finito in «Da smistare» lo apre solo chi l'ha caricato.
 */
export async function richiestePerPortale(clientId: string, userId: string, cartelleVisibili: ReadonlySet<string>, adesso = new Date()): Promise<RichiestaPortale[]> {
  const righe = await prisma.documentRequest.findMany({
    where: { clientId, stato: { in: STATI_RICHIESTA_VIVI } },
    select: {
      id: true,
      titolo: true,
      nota: true,
      stato: true,
      scadenza: true,
      consegnataAt: true,
      documenti: { select: { id: true, nome: true, folderId: true, uploadedById: true }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
    },
    // per il cliente: prima quel che deve ancora fare
    orderBy: [{ stato: "asc" }, { scadenza: { sort: "asc", nulls: "last" } }, { createdAt: "asc" }, { id: "asc" }],
  });
  return righe.map((r) => ({
    id: r.id,
    titolo: r.titolo,
    nota: r.nota,
    stato: r.stato as "APERTA" | "CONSEGNATA",
    scadenza: r.scadenza ? formatDate(r.scadenza) : null,
    giorni: r.scadenza ? differenceInCalendarDays(r.scadenza, adesso) : null,
    consegnata: r.consegnataAt ? formatDate(r.consegnataAt) : null,
    documenti: r.documenti.map((d) => ({ id: d.id, nome: d.nome, apribile: d.uploadedById === userId || (!!d.folderId && cartelleVisibili.has(d.folderId)) })),
  }));
}
