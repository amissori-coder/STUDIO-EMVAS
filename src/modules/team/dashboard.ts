import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { emailVisibile } from "@/modules/email/visibilita";
import type { CurrentUser } from "@/lib/auth/guards";
import { STATI_TASK_APERTI } from "@/lib/constants";
import { addDays, endOfDayLocal, startOfDayLocal } from "@/lib/utils";
import { DA_SMISTARE } from "@/lib/allegati-filtro";
import { ABSENCE_INCLUDE, type AbsenceRecord } from "./queries";

export const DASH_TASK_INCLUDE = {
  client: { select: { id: true, denominazione: true } },
  assignee: { select: { id: true, nome: true, colore: true } },
} satisfies Prisma.TaskInclude;
export type DashTask = Prisma.TaskGetPayload<{ include: typeof DASH_TASK_INCLUDE }>;

export interface AllertaAssenza {
  assenza: AbsenceRecord;
  /** attività aperte dell'assente in scadenza nella finestra (o già scadute) */
  tasks: DashTask[];
  totale: number;
}

/** Una riga della striscia «In arrivo»: quanto basta per riconoscere l'attività e aprirla. */
export interface VoceInArrivo {
  id: string;
  titolo: string;
  cliente: string | null;
  mia: boolean;
  alta: boolean;
}

/** Una colonna della striscia «In arrivo»: un giorno, oppure tutto l'arretrato. */
export interface ColonnaInArrivo {
  /** inizio della giornata; null per la colonna «Indietro» (attività già scadute) */
  giorno: Date | null;
  totale: number;
  mie: number;
  /** le prime da guardare: prima le proprie, poi per priorità */
  prime: VoceInArrivo[];
}

export interface DashboardData {
  oggi: Date;
  kpi: {
    scaduteMie: number;
    scaduteTotali: number;
    oggiMie: number;
    oggiTotali: number;
    settimanaMie: number;
    settimanaTotali: number;
    emailDaAssociare: number;
    chatNonLette: number;
    documentiClienti7g: number;
    /** allegati della posta salvati da soli che aspettano di essere spostati nella cartella giusta */
    documentiDaSmistare: number;
    /** documenti richiesti ai clienti: consegne da controllare e richieste scadute senza risposta */
    richiesteConsegnate: number;
    richiesteScadute: number;
    assenzeInAttesa: number;
    /** attività aperte senza assegnatario: ricevono il promemoria tramite referente o amministratori, ma vanno assegnate */
    senzaAssegnatario: number;
    /** attività proprie ferme in attesa del cliente */
    ferme: number;
  };
  /** da quando è ferma la più vecchia delle proprie attività in attesa (null se non ce ne sono) */
  fermaDal: Date | null;
  mieAttivita: DashTask[];
  allerte: AllertaAssenza[];
  assentiSettimana: AbsenceRecord[];
  ultimeEmail: { id: string; subject: string; fromName: string | null; fromAddr: string; receivedAt: Date; client: { id: string; denominazione: string } | null }[];
  ultimiDocumenti: { id: string; nome: string; createdAt: Date; client: { id: string; denominazione: string }; uploadedBy: { nome: string } | null }[];
  /** arretrato e sette giorni da oggi, per tutto lo studio */
  inArrivo: ColonnaInArrivo[];
  /** solo admin: true se per l'anno corrente non è stata generata nessuna attività da adempimenti */
  pianificazioneMancante: boolean;
  /** clienti attivi senza nessun adempimento generato per l'anno (quando lo studio ne ha già pianificati) */
  clientiSenzaPianificazione: number;
}

// `priorita` è una stringa: un orderBy sul DB sarebbe alfabetico (MEDIA > BASSA > ALTA). Si ordina in memoria.
const PRIORITA_ORDINE: Record<string, number> = { ALTA: 0, MEDIA: 1, BASSA: 2 };

/** Ordina per scadenza crescente e, a parità di giorno, per priorità (ALTA prima); poi taglia a `take`. */
function ordinaPerScadenzaEPriorita<T extends { scadenza: Date; priorita: string }>(tasks: T[], take: number): T[] {
  return [...tasks]
    .sort((a, b) => a.scadenza.getTime() - b.scadenza.getTime() || (PRIORITA_ORDINE[a.priorita] ?? 9) - (PRIORITA_ORDINE[b.priorita] ?? 9))
    .slice(0, take);
}

const VOCE_SELECT = { id: true, titolo: true, priorita: true, scadenza: true, assigneeId: true, client: { select: { denominazione: true } } } satisfies Prisma.TaskSelect;
const VOCI_PER_COLONNA = 3;

/** Conta le attività aperte in un intervallo di scadenza e sceglie le prime da mostrare (le proprie davanti). */
async function colonnaInArrivo(giorno: Date | null, scadenza: Prisma.DateTimeFilter<"Task">, userId: string): Promise<ColonnaInArrivo> {
  const base = { stato: { in: STATI_TASK_APERTI }, scadenza } satisfies Prisma.TaskWhereInput;
  const [totale, mie, mieVoci, altreVoci] = await Promise.all([
    prisma.task.count({ where: base }),
    prisma.task.count({ where: { ...base, assigneeId: userId } }),
    prisma.task.findMany({ where: { ...base, assigneeId: userId }, select: VOCE_SELECT, orderBy: { scadenza: "asc" }, take: 30 }),
    prisma.task.findMany({ where: { ...base, NOT: { assigneeId: userId } }, select: VOCE_SELECT, orderBy: { scadenza: "asc" }, take: 30 }),
  ]);
  const prime = [...ordinaPerScadenzaEPriorita(mieVoci, VOCI_PER_COLONNA), ...ordinaPerScadenzaEPriorita(altreVoci, VOCI_PER_COLONNA)].slice(0, VOCI_PER_COLONNA);
  return {
    giorno,
    totale,
    mie,
    prime: prime.map((t) => ({ id: t.id, titolo: t.titolo, cliente: t.client?.denominazione ?? null, mia: t.assigneeId === userId, alta: t.priorita === "ALTA" })),
  };
}

export async function chatNonLette(userId: string) {
  const reads = await prisma.chatRead.findMany({ where: { userId }, select: { clientId: true, lastReadAt: true } });
  const groups = await prisma.chatMessage.groupBy({
    by: ["clientId"],
    where: {
      authorId: { not: userId },
      OR: [...reads.map((r) => ({ clientId: r.clientId, createdAt: { gt: r.lastReadAt } })), { clientId: { notIn: reads.map((r) => r.clientId) } }],
    },
    _count: { _all: true },
  });
  return groups.length;
}

export async function loadDashboard(user: CurrentUser): Promise<DashboardData> {
  const oggi = startOfDayLocal(new Date());
  const fineOggi = endOfDayLocal(oggi);
  const fineSettimana = endOfDayLocal(addDays(oggi, 7));
  const aperte = { stato: { in: STATI_TASK_APERTI } } as const;
  const isAdmin = user.ruolo === "ADMIN";
  const anno = oggi.getFullYear();
  const orizzonteAllerta = endOfDayLocal(addDays(oggi, 3));

  const [
    scaduteMie,
    scaduteTotali,
    oggiMie,
    oggiTotali,
    settimanaMie,
    settimanaTotali,
    emailDaAssociare,
    chat,
    documentiClienti7g,
    assenzeInAttesa,
    mieAttivita,
    assenzeAllerta,
    assentiSettimana,
    ultimeEmail,
    ultimiDocumenti,
    taskGenerateAnno,
    senzaAssegnatario,
    inArrivo,
    ferme,
    piuVecchiaFerma,
    documentiDaSmistare,
    richiesteConsegnate,
    richiesteScadute,
  ] = await Promise.all([
    prisma.task.count({ where: { ...aperte, assigneeId: user.id, scadenza: { lt: oggi } } }),
    prisma.task.count({ where: { ...aperte, scadenza: { lt: oggi } } }),
    prisma.task.count({ where: { ...aperte, assigneeId: user.id, scadenza: { gte: oggi, lte: fineOggi } } }),
    prisma.task.count({ where: { ...aperte, scadenza: { gte: oggi, lte: fineOggi } } }),
    prisma.task.count({ where: { ...aperte, assigneeId: user.id, scadenza: { gte: oggi, lte: fineSettimana } } }),
    prisma.task.count({ where: { ...aperte, scadenza: { gte: oggi, lte: fineSettimana } } }),
    prisma.emailMessage.count({ where: { AND: [{ clientId: null, archiviata: false }, emailVisibile(user.id)] } }),
    chatNonLette(user.id),
    prisma.document.count({ where: { daCliente: true, createdAt: { gte: addDays(oggi, -7) } } }),
    isAdmin ? prisma.absence.count({ where: { stato: "RICHIESTA" } }) : Promise.resolve(0),
    prisma.task
      .findMany({
        where: { ...aperte, assigneeId: user.id, scadenza: { lte: fineSettimana } },
        include: DASH_TASK_INCLUDE,
        orderBy: { scadenza: "asc" },
        take: 200, // margine per riordinare per priorità a parità di scadenza
      })
      .then((t) => ordinaPerScadenzaEPriorita(t, 15)),
    prisma.absence.findMany({
      where: { stato: "APPROVATA", dataInizio: { lte: orizzonteAllerta }, dataFine: { gte: oggi }, user: { attivo: true } },
      include: ABSENCE_INCLUDE,
      orderBy: { dataInizio: "asc" },
    }),
    prisma.absence.findMany({
      where: { stato: "APPROVATA", dataInizio: { lte: fineSettimana }, dataFine: { gte: oggi }, user: { attivo: true } },
      include: ABSENCE_INCLUDE,
      orderBy: { dataInizio: "asc" },
    }),
    prisma.emailMessage.findMany({
      where: { clientId: { not: null }, archiviata: false },
      select: { id: true, subject: true, fromName: true, fromAddr: true, receivedAt: true, client: { select: { id: true, denominazione: true } } },
      orderBy: { receivedAt: "desc" },
      take: 5,
    }),
    prisma.document.findMany({
      where: { daCliente: true },
      select: { id: true, nome: true, createdAt: true, client: { select: { id: true, denominazione: true } }, uploadedBy: { select: { nome: true } } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 5,
    }),
    isAdmin ? prisma.task.count({ where: { templateId: { not: null }, anno } }) : Promise.resolve(1),
    prisma.task.count({ where: { ...aperte, assigneeId: null } }),
    Promise.all([
      colonnaInArrivo(null, { lt: oggi }, user.id),
      ...Array.from({ length: 7 }, (_, i) => {
        const giorno = addDays(oggi, i);
        return colonnaInArrivo(giorno, { gte: giorno, lte: endOfDayLocal(giorno) }, user.id);
      }),
    ]),
    prisma.task.count({ where: { ...aperte, assigneeId: user.id, attesa: "CLIENTE" } }),
    prisma.task.findFirst({ where: { ...aperte, assigneeId: user.id, attesa: "CLIENTE", attesaDal: { not: null } }, select: { attesaDal: true }, orderBy: { attesaDal: "asc" } }),
    prisma.document.count({ where: { folder: { sistema: DA_SMISTARE } } }),
    prisma.documentRequest.count({ where: { stato: "CONSEGNATA" } }),
    prisma.documentRequest.count({ where: { stato: "APERTA", scadenza: { lt: new Date() } } }),
  ]);
  // anche dopo la pianificazione massiva, un cliente inserito dopo resta senza scadenze finché qualcuno
  // non lo pianifica: lo si conta a parte
  const clientiSenzaPianificazione =
    isAdmin && taskGenerateAnno > 0 ? await prisma.client.count({ where: { attivo: true, tasks: { none: { templateId: { not: null }, anno } } } }) : 0;

  // Allerta assenze: per ogni assente (oggi..+3 giorni) le attività aperte in scadenza nella finestra o già scadute
  const allerte: AllertaAssenza[] = [];
  if (assenzeAllerta.length) {
    const userIds = Array.from(new Set(assenzeAllerta.map((a) => a.userId)));
    const tasks = await prisma.task.findMany({
      where: { ...aperte, assigneeId: { in: userIds }, scadenza: { lte: orizzonteAllerta } },
      include: DASH_TASK_INCLUDE,
      orderBy: { scadenza: "asc" },
    });
    for (const a of assenzeAllerta) {
      const finestraFine = endOfDayLocal(a.dataFine < orizzonteAllerta ? a.dataFine : orizzonteAllerta);
      const mine = tasks.filter((t) => t.assigneeId === a.userId && t.scadenza <= finestraFine);
      if (mine.length) allerte.push({ assenza: a, tasks: mine.slice(0, 5), totale: mine.length });
    }
  }

  return {
    oggi,
    kpi: {
      scaduteMie,
      scaduteTotali,
      oggiMie,
      oggiTotali,
      settimanaMie,
      settimanaTotali,
      emailDaAssociare,
      chatNonLette: chat,
      documentiClienti7g,
      documentiDaSmistare,
      richiesteConsegnate,
      richiesteScadute,
      assenzeInAttesa,
      senzaAssegnatario,
      ferme,
    },
    fermaDal: piuVecchiaFerma?.attesaDal ?? null,
    mieAttivita,
    allerte,
    assentiSettimana,
    ultimeEmail,
    ultimiDocumenti,
    inArrivo,
    pianificazioneMancante: isAdmin && taskGenerateAnno === 0,
    clientiSenzaPianificazione,
  };
}
