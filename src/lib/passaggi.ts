import "server-only";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { STATI_TASK_APERTI } from "@/lib/constants";
import { NESSUNA_RICHIESTA, RIF_MODELLO, contaRichieste, esitoRaccolta, passaggiDelModello, type ContoRichieste } from "@/lib/adempimenti/passaggi";

/**
 * Pratiche a passaggi, la parte che tocca il database e che serve anche fuori dal modulo (la consegna dei
 * documenti dal portale, le richieste): copia dei passaggi dal modello alla pratica e chiusura automatica
 * della raccolta documenti. Le regole sono in lib/adempimenti/passaggi.ts; le azioni dello studio in
 * src/modules/passaggi.
 */

/** Le pagine che mostrano i passaggi di una pratica. */
export function rinfrescaPratica(t: { id: string; clientId: string | null }) {
  revalidatePath("/attivita");
  revalidatePath(`/attivita/${t.id}`);
  revalidatePath("/adempimenti");
  revalidatePath("/adempimenti/[id]/avanzamento", "page");
  revalidatePath("/scadenzario");
  revalidatePath("/dashboard");
  if (t.clientId) {
    revalidatePath(`/clienti/${t.clientId}`);
    revalidatePath(`/attivita/cliente/${t.clientId}`);
  }
}

/**
 * Dà alla pratica i suoi passaggi, copiandoli dal modello del suo adempimento: da qui in poi non segue
 * più il modello. Succede una volta sola (la prima modifica); se due persone arrivano insieme, una sola
 * trova la pratica ancora da copiare.
 */
export async function creaPassaggi(taskId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const presa = await tx.task.updateMany({ where: { id: taskId, passaggiCreati: false }, data: { passaggiCreati: true } });
    if (presa.count === 0) return;
    const task = await tx.task.findUnique({ where: { id: taskId }, select: { template: { select: { codice: true, passaggi: true } } } });
    const modello = task?.template ? passaggiDelModello(task.template) : [];
    if (modello.length === 0) return;
    await tx.taskStep.createMany({
      data: modello.map((p, i) => ({ taskId, ordine: i, nome: p.nome, tipo: p.tipo, documenti: JSON.stringify(p.documenti), chiave: p.id })),
    });
  });
}

/**
 * Il passaggio indicato da un riferimento dell'interfaccia: l'id della riga, oppure `modello:<id>` per una
 * pratica che seguiva ancora il modello (in quel caso prima riceve i suoi passaggi).
 */
export async function trovaPassaggio(taskId: string, rif: string) {
  await creaPassaggi(taskId);
  const where = rif.startsWith(RIF_MODELLO) ? { taskId, chiave: rif.slice(RIF_MODELLO.length) } : { taskId, id: rif };
  return prisma.taskStep.findFirst({ where, orderBy: [{ ordine: "asc" }, { id: "asc" }] });
}

/** Le richieste di documenti di più passaggi, contate per stato. */
export async function contoRichiestePerPassaggio(stepIds: string[]): Promise<Map<string, ContoRichieste>> {
  const conti = new Map<string, ContoRichieste>();
  if (stepIds.length === 0) return conti;
  const gruppi = await prisma.documentRequest.groupBy({ by: ["stepId", "stato"], where: { stepId: { in: stepIds } }, _count: { _all: true } });
  const perPassaggio = new Map<string, { stato: string; n: number }[]>();
  for (const g of gruppi) {
    if (!g.stepId) continue;
    perPassaggio.set(g.stepId, [...(perPassaggio.get(g.stepId) ?? []), { stato: g.stato, n: g._count._all }]);
  }
  for (const [id, righe] of perPassaggio) conti.set(id, contaRichieste(righe));
  return conti;
}

/**
 * Il passaggio di raccolta ancora da fare di un'attività, se ne ha uno: una richiesta di documenti fatta
 * per quell'attività conta per lui. Una pratica che segue ancora il modello riceve i suoi passaggi solo
 * se il modello prevede davvero una raccolta.
 */
export async function passaggioRaccoltaAperto(taskId: string): Promise<string | null> {
  const task = await prisma.task.findUnique({ where: { id: taskId }, select: { passaggiCreati: true, template: { select: { codice: true, passaggi: true } } } });
  if (!task) return null;
  if (!task.passaggiCreati) {
    const modello = task.template ? passaggiDelModello(task.template) : [];
    if (!modello.some((p) => p.tipo === "DOCUMENTI")) return null;
    await creaPassaggi(taskId);
  }
  const passaggio = await prisma.taskStep.findFirst({ where: { taskId, tipo: "DOCUMENTI", fattoAt: null }, orderBy: [{ ordine: "asc" }, { id: "asc" }], select: { id: true } });
  return passaggio?.id ?? null;
}

/**
 * Dopo che una richiesta di documenti ha cambiato stato: la raccolta si chiude da sola quando nessuna
 * richiesta aspetta più il cliente, e si riapre da sola se lo studio dice «manca ancora…» (solo se si era
 * chiusa da sola: un passaggio spuntato da una persona resta com'è). Non completa mai l'attività: quello
 * lo decide chi ci lavora. Nel registro risulta fatto dalla piattaforma.
 */
export async function allineaPassaggioDocumenti(stepId: string | null | undefined): Promise<"chiuso" | "riaperto" | null> {
  if (!stepId) return null;
  const passaggio = await prisma.taskStep.findUnique({
    where: { id: stepId },
    select: { id: true, nome: true, tipo: true, fattoAt: true, automatico: true, task: { select: { id: true, stato: true, clientId: true } } },
  });
  if (!passaggio || passaggio.tipo !== "DOCUMENTI") return null;
  if (!(STATI_TASK_APERTI as string[]).includes(passaggio.task.stato)) return null;
  const conto = (await contoRichiestePerPassaggio([stepId])).get(stepId) ?? NESSUNA_RICHIESTA;
  const esito = esitoRaccolta({ fatto: passaggio.fattoAt !== null, automatico: passaggio.automatico }, conto);
  if (!esito) return null;
  const dettagli = { stepId, passaggio: passaggio.nome, clientId: passaggio.task.clientId, ...conto };
  if (esito === "chiudi") {
    const presa = await prisma.taskStep.updateMany({ where: { id: stepId, fattoAt: null }, data: { fattoAt: new Date(), fattoDaId: null, automatico: true } });
    if (presa.count === 0) return null;
    await audit({ userId: null, azione: "PASSAGGIO_CHIUSO_DA_SOLO", entita: "Task", entitaId: passaggio.task.id, dettagli });
  } else {
    const presa = await prisma.taskStep.updateMany({ where: { id: stepId, automatico: true, fattoAt: { not: null } }, data: { fattoAt: null, fattoDaId: null, automatico: false } });
    if (presa.count === 0) return null;
    await audit({ userId: null, azione: "PASSAGGIO_RIAPERTO_DA_SOLO", entita: "Task", entitaId: passaggio.task.id, dettagli });
  }
  rinfrescaPratica(passaggio.task);
  return esito === "chiudi" ? "chiuso" : "riaperto";
}
