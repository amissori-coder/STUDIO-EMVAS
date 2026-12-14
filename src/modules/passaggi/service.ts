import "server-only";
import { addDays, subDays } from "date-fns";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { STATI_TASK_APERTI } from "@/lib/constants";
import { daysUntil, formatDate } from "@/lib/utils";
import { NESSUNA_RICHIESTA, avanzamento, documentiArrivati, passaggiDelModello, passaggiEffettivi, type PassaggioModello, type TipoPassaggio } from "@/lib/adempimenti/passaggi";
import { contoRichiestePerPassaggio } from "@/lib/passaggi";
import { chiavePeriodo } from "./indirizzi";

/**
 * Pratiche a passaggi, i dati per le due schermate: i passaggi di una pratica (scheda dell'attività) e
 * la tabella per adempimento (clienti in riga, passaggi in colonna).
 */

// ---------------------------------------------------------------------------
// Una pratica
// ---------------------------------------------------------------------------

export interface PassaggioVista {
  /** come lo si indica alle azioni: id della riga, oppure `modello:<id>` */
  rif: string;
  nome: string;
  tipo: TipoPassaggio;
  /** che cosa chiedere al cliente (solo per la raccolta documenti) */
  documenti: string[];
  fatto: boolean;
  /** giorno in cui è stato fatto, già scritto */
  fattoIl: string | null;
  fattoDa: string | null;
  /** chiuso dalla piattaforma all'arrivo dei documenti */
  automatico: boolean;
  /** le richieste di documenti fatte per questo passaggio (le annullate non compaiono) */
  richieste: { id: string; titolo: string; stato: "APERTA" | "CONSEGNATA" | "CHIUSA" }[];
}

export async function passaggiDellaPratica(task: { id: string; passaggiCreati: boolean; template: { codice: string; passaggi: string | null } | null }): Promise<PassaggioVista[]> {
  const modello = task.template ? passaggiDelModello(task.template) : [];
  if (!task.passaggiCreati) {
    return passaggiEffettivi(false, [], modello).map((p) => ({ rif: p.rif, nome: p.nome, tipo: p.tipo, documenti: p.documenti, fatto: false, fattoIl: null, fattoDa: null, automatico: false, richieste: [] }));
  }
  const righe = await prisma.taskStep.findMany({
    where: { taskId: task.id },
    include: {
      fattoDa: { select: { nome: true } },
      richieste: { where: { stato: { not: "ANNULLATA" } }, select: { id: true, titolo: true, stato: true }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
    },
    orderBy: [{ ordine: "asc" }, { id: "asc" }],
  });
  const perId = new Map(righe.map((r) => [r.id, r]));
  return passaggiEffettivi(true, righe, modello).map((p) => {
    const riga = perId.get(p.rif);
    return {
      rif: p.rif,
      nome: p.nome,
      tipo: p.tipo,
      documenti: p.documenti,
      fatto: p.fatto,
      fattoIl: p.fattoAt ? formatDate(p.fattoAt) : null,
      fattoDa: riga?.fattoDa?.nome ?? null,
      automatico: p.automatico,
      richieste: (riga?.richieste ?? []).map((r) => ({ id: r.id, titolo: r.titolo, stato: r.stato as "APERTA" | "CONSEGNATA" | "CHIUSA" })),
    };
  });
}

/** I passaggi che seguirà un'attività nuova di questo adempimento (pagina «Nuova attività»). */
export function passaggiPrevisti(template: { codice: string; passaggi: string | null }): PassaggioModello[] {
  return passaggiDelModello(template);
}

// ---------------------------------------------------------------------------
// La tabella per adempimento
// ---------------------------------------------------------------------------

/** Un periodo dell'adempimento (es. «Novembre 2026»): la tabella ne mostra uno alla volta. */
export interface PeriodoTabella {
  /** valore del parametro `p` nell'indirizzo */
  chiave: string;
  /** anno e periodo come stanno sulle attività */
  anno: number | null;
  nome: string | null;
  etichetta: string;
  aperte: number;
  totale: number;
  primaScadenza: Date;
}

export type StatoCella =
  | "fatto"
  /** è il passaggio in corso: tocca allo studio */
  | "adesso"
  /** raccolta documenti con richieste in corso: si aspetta il cliente */
  | "attesa"
  | "dopo"
  /** questa pratica non ha il passaggio (tolto, o il modello è cambiato dopo) */
  | "assente";

export interface CellaTabella {
  stato: StatoCella;
  /** documenti arrivati sul totale chiesto (solo raccolta documenti) */
  arrivati?: number;
  totale?: number;
}

export interface RigaTabella {
  taskId: string;
  titolo: string;
  cliente: { id: string; nome: string } | null;
  chi: { id: string; nome: string; colore: string | null } | null;
  scadenza: string;
  /** giorni che mancano alla scadenza (negativi: scaduta) */
  giorni: number;
  /** attività completata, o con tutti i passaggi fatti */
  finita: boolean;
  /** colonna del passaggio in corso; "" se in corso c'è un passaggio aggiunto a mano; null se non ce n'è */
  fase: string | null;
  /** il passaggio in corso, com'è da indicare a «Porta avanti» */
  prossimo: { rif: string; nome: string } | null;
  /** si può portare avanti adesso (non sta aspettando documenti dal cliente) */
  pronta: boolean;
  /** una cella per colonna, nello stesso ordine */
  celle: CellaTabella[];
  /** passaggi aggiunti a mano su questa pratica, che non sono colonne */
  altri: number;
}

export interface ColonnaTabella extends PassaggioModello {
  fatti: number;
  /** pratiche che hanno questo passaggio */
  totale: number;
  /** pratiche ferme qui */
  inCorso: number;
}

export interface Tabella {
  template: { id: string; nome: string; codice: string; ricorrenza: string; categoria: string };
  colonne: ColonnaTabella[];
  periodi: PeriodoTabella[];
  periodo: PeriodoTabella | null;
  righe: RigaTabella[];
  finite: number;
  /** pratiche ferme su un passaggio aggiunto a mano */
  altrove: number;
  /** ci sono più pratiche di quante ne mostra la tabella */
  troncata: boolean;
}

const MAX_RIGHE = 400;
/** i percorsi su misura non hanno periodi: si vedono le pratiche aperte e quelle finite da poco */
const GIORNI_FINITE = 90;

/** I periodi in cui l'adempimento ha pratiche, dal più vicino. */
async function periodiDi(templateId: string): Promise<PeriodoTabella[]> {
  const gruppi = await prisma.task.groupBy({
    by: ["anno", "periodo", "stato"],
    where: { templateId, stato: { not: "ANNULLATA" } },
    _count: { _all: true },
    _min: { scadenza: true },
  });
  const perChiave = new Map<string, PeriodoTabella>();
  for (const g of gruppi) {
    const chiave = chiavePeriodo(g.anno, g.periodo);
    const p = perChiave.get(chiave) ?? { chiave, anno: g.anno, nome: g.periodo, etichetta: g.periodo ?? (g.anno ? `Senza periodo, ${g.anno}` : "Senza periodo"), aperte: 0, totale: 0, primaScadenza: g._min.scadenza ?? new Date() };
    p.totale += g._count._all;
    if ((STATI_TASK_APERTI as string[]).includes(g.stato)) p.aperte += g._count._all;
    if (g._min.scadenza && g._min.scadenza < p.primaScadenza) p.primaScadenza = g._min.scadenza;
    perChiave.set(chiave, p);
  }
  return [...perChiave.values()].sort((a, b) => a.primaScadenza.getTime() - b.primaScadenza.getTime() || a.chiave.localeCompare(b.chiave));
}

/** Senza scelta si apre il periodo con la scadenza più vicina tra quelli che hanno ancora pratiche aperte; se sono tutti chiusi, l'ultimo. */
function periodoIniziale(periodi: PeriodoTabella[]): PeriodoTabella | null {
  return periodi.find((p) => p.aperte > 0) ?? periodi.at(-1) ?? null;
}

const RIGA = { id: true, ordine: true, nome: true, tipo: true, documenti: true, chiave: true, fattoAt: true, automatico: true } as const;

export async function tabellaAvanzamento(templateId: string, filtri: { periodo?: string; assigneeId?: string } = {}, adesso = new Date()): Promise<Tabella | null> {
  const template = await prisma.adempimentoTemplate.findUnique({ where: { id: templateId }, select: { id: true, nome: true, codice: true, ricorrenza: true, categoria: true, passaggi: true } });
  if (!template) return null;
  const modello = passaggiDelModello(template);
  const unaTantum = template.ricorrenza === "UNA_TANTUM";

  const periodi = unaTantum ? [] : await periodiDi(templateId);
  const periodo = unaTantum ? null : (periodi.find((p) => p.chiave === filtri.periodo) ?? periodoIniziale(periodi));

  const where: Prisma.TaskWhereInput = {
    templateId,
    stato: { not: "ANNULLATA" },
    ...(filtri.assigneeId ? { assigneeId: filtri.assigneeId } : {}),
    ...(unaTantum ? { OR: [{ stato: { in: STATI_TASK_APERTI } }, { completatoAt: { gte: subDays(adesso, GIORNI_FINITE) } }] } : periodo ? { anno: periodo.anno, periodo: periodo.nome } : { id: "" }),
  };
  const tasks = await prisma.task.findMany({
    where,
    select: {
      id: true,
      titolo: true,
      stato: true,
      scadenza: true,
      passaggiCreati: true,
      client: { select: { id: true, denominazione: true } },
      assignee: { select: { id: true, nome: true, colore: true } },
      passaggi: { select: RIGA },
    },
    orderBy: [{ client: { denominazione: "asc" } }, { scadenza: "asc" }, { id: "asc" }],
    take: MAX_RIGHE + 1,
  });
  const troncata = tasks.length > MAX_RIGHE;
  const mostrate = tasks.slice(0, MAX_RIGHE);

  // le richieste di documenti delle raccolte ancora da fare: servono a scrivere «2 di 4»
  const raccolte = mostrate.flatMap((t) => (t.stato === "COMPLETATA" ? [] : t.passaggi.filter((p) => p.tipo === "DOCUMENTI" && !p.fattoAt).map((p) => p.id)));
  const conti = await contoRichiestePerPassaggio(raccolte);

  const colonne: ColonnaTabella[] = modello.map((p) => ({ ...p, fatti: 0, totale: 0, inCorso: 0 }));
  const posizione = new Map(colonne.map((c, i) => [c.id, i]));
  let finite = 0;
  let altrove = 0;

  const righe: RigaTabella[] = mostrate.map((t) => {
    const completata = t.stato === "COMPLETATA";
    const passaggi = passaggiEffettivi(t.passaggiCreati, t.passaggi, modello);
    const prossimo = completata ? null : avanzamento(passaggi).prossimo;
    const perChiave = new Map(passaggi.filter((p) => p.chiave !== null).map((p) => [p.chiave as string, p]));
    let pronta = !!prossimo;

    const celle: CellaTabella[] = colonne.map((c) => {
      const p = perChiave.get(c.id);
      if (!p) return { stato: "assente" };
      c.totale++;
      if (completata || p.fatto) {
        c.fatti++;
        return { stato: "fatto" };
      }
      const inCorso = prossimo?.rif === p.rif;
      if (p.tipo === "DOCUMENTI" && p.id) {
        const conto = conti.get(p.id) ?? NESSUNA_RICHIESTA;
        const { arrivati, totale } = documentiArrivati(conto);
        if (totale > 0) {
          if (inCorso && conto.aperte > 0) pronta = false;
          return { stato: "attesa", arrivati, totale };
        }
      }
      return { stato: inCorso ? "adesso" : "dopo" };
    });

    const finita = completata || (passaggi.length > 0 && !prossimo);
    const fase = prossimo ? (prossimo.chiave !== null && posizione.has(prossimo.chiave) ? prossimo.chiave : "") : null;
    if (finita) finite++;
    else if (fase === "") altrove++;
    else if (fase) colonne[posizione.get(fase)!]!.inCorso++;

    return {
      taskId: t.id,
      titolo: t.titolo,
      cliente: t.client ? { id: t.client.id, nome: t.client.denominazione } : null,
      chi: t.assignee,
      scadenza: formatDate(t.scadenza),
      giorni: daysUntil(t.scadenza),
      finita,
      fase,
      prossimo: prossimo ? { rif: prossimo.rif, nome: prossimo.nome } : null,
      pronta,
      celle,
      altri: passaggi.filter((p) => p.chiave === null || !posizione.has(p.chiave)).length,
    };
  });

  return { template, colonne, periodi, periodo, righe, finite, altrove, troncata };
}

// ---------------------------------------------------------------------------
// Pagina Adempimenti: che cosa scade a breve, e i percorsi su misura
// ---------------------------------------------------------------------------

export interface InScadenza {
  templateId: string;
  nome: string;
  /** parametro `p` della tabella */
  periodo: string;
  etichetta: string | null;
  aperte: number;
  scadenza: string;
  giorni: number;
}

/** Gli adempimenti con pratiche aperte che scadono entro `giorni` (o già scadute), dal più urgente. */
export async function adempimentiInScadenza(giorni = 30, quanti = 8, adesso = new Date()): Promise<InScadenza[]> {
  const gruppi = await prisma.task.groupBy({
    by: ["templateId", "anno", "periodo"],
    where: { templateId: { not: null }, stato: { in: STATI_TASK_APERTI }, scadenza: { lte: addDays(adesso, giorni) }, template: { ricorrenza: { not: "UNA_TANTUM" } } },
    _count: { _all: true },
    _min: { scadenza: true },
  });
  const urgenti = gruppi
    .filter((g): g is typeof g & { templateId: string } => !!g.templateId && !!g._min.scadenza)
    .sort((a, b) => a._min.scadenza!.getTime() - b._min.scadenza!.getTime() || a.templateId.localeCompare(b.templateId))
    .slice(0, quanti);
  if (urgenti.length === 0) return [];
  const nomi = new Map((await prisma.adempimentoTemplate.findMany({ where: { id: { in: urgenti.map((g) => g.templateId) } }, select: { id: true, nome: true } })).map((t) => [t.id, t.nome]));
  return urgenti.map((g) => ({
    templateId: g.templateId,
    nome: nomi.get(g.templateId) ?? "Adempimento",
    periodo: chiavePeriodo(g.anno, g.periodo),
    etichetta: g.periodo,
    aperte: g._count._all,
    scadenza: formatDate(g._min.scadenza),
    giorni: daysUntil(g._min.scadenza!),
  }));
}

export interface Percorso {
  id: string;
  nome: string;
  descrizione: string | null;
  passaggi: PassaggioModello[];
  /** pratiche aperte avviate con questo percorso */
  aperte: number;
}

/** I percorsi su misura: adempimenti una tantum, attivi, che hanno dei passaggi. Si avviano a mano per un cliente. */
export async function percorsiSuMisura(): Promise<Percorso[]> {
  const [templates, aperte] = await Promise.all([
    prisma.adempimentoTemplate.findMany({ where: { ricorrenza: "UNA_TANTUM", attivo: true }, select: { id: true, nome: true, descrizione: true, codice: true, passaggi: true }, orderBy: [{ ordine: "asc" }, { nome: "asc" }, { id: "asc" }] }),
    prisma.task.groupBy({ by: ["templateId"], where: { stato: { in: STATI_TASK_APERTI }, template: { ricorrenza: "UNA_TANTUM" } }, _count: { _all: true } }),
  ]);
  const perTemplate = new Map(aperte.map((a) => [a.templateId, a._count._all]));
  return templates
    .map((t) => ({ id: t.id, nome: t.nome, descrizione: t.descrizione, passaggi: passaggiDelModello(t), aperte: perTemplate.get(t.id) ?? 0 }))
    .filter((t) => t.passaggi.length > 0);
}
