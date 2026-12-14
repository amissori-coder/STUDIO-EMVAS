// Helper puri (senza accesso al DB) condivisi dal modulo Attività.
import type { Prisma } from "@prisma/client";
import { ATTESE_TASK, PRIORITA_TASK, STATI_TASK, STATI_TASK_APERTI, type AttesaTask, type StatoTask } from "@/lib/constants";
import { daysUntil, formatDate, formatDateLong } from "@/lib/utils";

export const TASK_LIST_INCLUDE = {
  client: { select: { id: true, denominazione: true } },
  assignee: { select: { id: true, nome: true, colore: true } },
  template: { select: { id: true, nome: true, categoria: true } },
  // i passaggi propri della pratica (ci sono solo dopo il primo passaggio fatto o modificato): la riga
  // scrive a che punto è
  passaggi: { select: { id: true, ordine: true, nome: true, fattoAt: true } },
} satisfies Prisma.TaskInclude;

export type TaskListItem = Prisma.TaskGetPayload<{ include: typeof TASK_LIST_INCLUDE }>;

/** «2 di 4 · adesso: F24 al cliente»: solo per una pratica aperta già avviata (almeno un passaggio fatto). */
export function puntoDellaPratica(t: { stato: string; passaggi: { id: string; ordine: number; nome: string; fattoAt: Date | null }[] }): string | null {
  if (!isTaskAperta(t.stato)) return null;
  const fatti = t.passaggi.filter((p) => p.fattoAt).length;
  if (fatti === 0) return null;
  const prossimo = [...t.passaggi].sort((a, b) => a.ordine - b.ordine || a.id.localeCompare(b.id)).find((p) => !p.fattoAt);
  return `${fatti} di ${t.passaggi.length}${prossimo ? ` · adesso: ${prossimo.nome}` : " passaggi fatti"}`;
}

export const PAGE_SIZE = 100;

export const PERIODI = {
  tutte: "Qualsiasi data",
  scadute: "Scadute",
  oggi: "Oggi",
  settimana: "Prossimi 7 giorni",
  mese: "Prossimi 30 giorni",
} as const;
export type Periodo = keyof typeof PERIODI;

export const ORDINAMENTI = {
  scadenza: "Scadenza",
  priorita: "Priorità",
  cliente: "Cliente",
} as const;
export type Ordinamento = keyof typeof ORDINAMENTI;

export interface TaskFilters {
  stato: "aperte" | "tutte" | StatoTask;
  assegnatario: string; // userId | "me" | "nessuno" | ""
  cliente: string;
  categoria: string;
  template: string; // id adempimento (dal catalogo: "N attività generate")
  anno: number | null; // anno di riferimento (task.anno)
  periodo: Periodo;
  /** a chi tocca la prossima mossa ("" = qualunque) */
  attesa: AttesaTask | "";
  /** intervallo di scadenza esplicito (yyyy-MM-dd), es. link "riassegna" delle assenze */
  da: string;
  a: string;
  ricerca: string;
  ordina: Ordinamento;
  pagina: number;
}

type SP = Record<string, string | string[] | undefined>;

function isoDay(v: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "";
}

function str(sp: SP, key: string) {
  const v = sp[key];
  return (Array.isArray(v) ? v[0] : v) ?? "";
}

/** Legge i filtri dai searchParams applicando i default. */
export function parseTaskFilters(sp: SP): TaskFilters {
  const stato = str(sp, "stato");
  const periodo = str(sp, "periodo");
  const ordina = str(sp, "ordina");
  const attesa = str(sp, "attesa");
  const pagina = Number.parseInt(str(sp, "pagina"), 10);
  const anno = Number.parseInt(str(sp, "anno"), 10);
  return {
    stato: stato === "tutte" || stato in STATI_TASK ? (stato as TaskFilters["stato"]) : "aperte",
    assegnatario: str(sp, "assegnatario"),
    cliente: str(sp, "cliente"),
    categoria: str(sp, "categoria"),
    template: str(sp, "template"),
    anno: Number.isInteger(anno) && anno >= 2000 && anno <= 2100 ? anno : null,
    periodo: periodo in PERIODI ? (periodo as Periodo) : "tutte",
    attesa: attesa in ATTESE_TASK ? (attesa as AttesaTask) : "",
    da: isoDay(str(sp, "da")),
    a: isoDay(str(sp, "a")),
    ricerca: str(sp, "ricerca").trim().slice(0, 100),
    ordina: ordina in ORDINAMENTI ? (ordina as Ordinamento) : "scadenza",
    pagina: Number.isFinite(pagina) && pagina > 0 ? pagina : 1,
  };
}

/** Ricostruisce la query string dai filtri (omettendo i default). */
export function buildTaskQuery(f: Partial<TaskFilters>) {
  const p = new URLSearchParams();
  if (f.stato && f.stato !== "aperte") p.set("stato", f.stato);
  if (f.assegnatario) p.set("assegnatario", f.assegnatario);
  if (f.cliente) p.set("cliente", f.cliente);
  if (f.categoria) p.set("categoria", f.categoria);
  if (f.template) p.set("template", f.template);
  if (f.anno) p.set("anno", String(f.anno));
  if (f.periodo && f.periodo !== "tutte") p.set("periodo", f.periodo);
  if (f.attesa) p.set("attesa", f.attesa);
  if (f.da) p.set("da", f.da);
  if (f.a) p.set("a", f.a);
  if (f.ricerca) p.set("ricerca", f.ricerca);
  if (f.ordina && f.ordina !== "scadenza") p.set("ordina", f.ordina);
  if (f.pagina && f.pagina > 1) p.set("pagina", String(f.pagina));
  const s = p.toString();
  return s ? `?${s}` : "";
}

/** «da oggi», «da ieri», «da N giorni»: da quanto un'attività è ferma in attesa del cliente o dell'ente. */
export function daQuanto(dal: Date | null | undefined): string {
  if (!dal) return "";
  const giorni = -daysUntil(dal);
  return giorni <= 0 ? "da oggi" : giorni === 1 ? "da ieri" : `da ${giorni} giorni`;
}

/** Nome corto di chi ha la palla, per le righe degli elenchi. */
export const ATTESA_BREVE: Record<string, string> = { CLIENTE: "Aspetta il cliente", ENTE: "Aspetta l'ente" };

export function isTaskAperta(stato: string) {
  return (STATI_TASK_APERTI as string[]).includes(stato);
}

export function isTaskScaduta(t: { stato: string; scadenza: Date }) {
  return isTaskAperta(t.stato) && daysUntil(t.scadenza) < 0;
}

const PRIORITA_ORDINE: Record<string, number> = { ALTA: 0, MEDIA: 1, BASSA: 2 };

export function ordinaTasks<T extends TaskListItem>(tasks: T[], ordina: Ordinamento): T[] {
  const byScadenza = (a: T, b: T) => a.scadenza.getTime() - b.scadenza.getTime();
  const copy = [...tasks];
  if (ordina === "priorita") {
    copy.sort((a, b) => (PRIORITA_ORDINE[a.priorita] ?? 9) - (PRIORITA_ORDINE[b.priorita] ?? 9) || byScadenza(a, b));
  } else if (ordina === "cliente") {
    copy.sort((a, b) => (a.client?.denominazione ?? "￿").localeCompare(b.client?.denominazione ?? "￿", "it") || byScadenza(a, b));
  } else {
    copy.sort(byScadenza);
  }
  return copy;
}

export interface TaskGroup<T> {
  key: string;
  label: string;
  scaduto: boolean;
  items: T[];
}

/**
 * Raggruppa le attività per giorno di scadenza: "Scadute" (solo attività aperte già scadute),
 * "Oggi", "Domani", altrimenti la data estesa.
 */
export function raggruppaPerGiorno<T extends { scadenza: Date; stato: string }>(tasks: T[]): TaskGroup<T>[] {
  const groups: TaskGroup<T>[] = [];
  const map = new Map<string, TaskGroup<T>>();
  for (const t of tasks) {
    const diff = daysUntil(t.scadenza);
    let key: string;
    let label: string;
    let scaduto = false;
    if (diff < 0 && isTaskAperta(t.stato)) {
      key = "scadute";
      label = "Scadute";
      scaduto = true;
    } else if (diff === 0) {
      key = "oggi";
      label = "Oggi";
    } else if (diff === 1) {
      key = "domani";
      label = "Domani";
    } else {
      key = formatDate(t.scadenza, "yyyy-MM-dd");
      label = capitalize(formatDateLong(t.scadenza));
    }
    let g = map.get(key);
    if (!g) {
      g = { key, label, scaduto, items: [] };
      map.set(key, g);
      groups.push(g);
    }
    g.items.push(t);
  }
  return groups;
}

export function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export const PRIORITA_OPZIONI = Object.entries(PRIORITA_TASK) as [keyof typeof PRIORITA_TASK, string][];
export const STATI_OPZIONI = Object.entries(STATI_TASK) as [StatoTask, string][];
