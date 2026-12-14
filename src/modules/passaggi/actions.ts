"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { AuthError, requireStaffAction } from "@/lib/auth/guards";
import { audit } from "@/lib/audit";
import { ATTESE_TASK, STATI_TASK_APERTI, type AttesaTask } from "@/lib/constants";
import {
  CHIAVE_PASSAGGIO,
  DOCUMENTO_MAX,
  DOCUMENTO_MIN,
  MAX_DOCUMENTI,
  MAX_PASSAGGI_PRATICA,
  NOME_PASSAGGIO_MAX,
  RIF_MODELLO,
  avanzamento,
  leggiDocumenti,
  passaggiDelModello,
  passaggiEffettivi,
} from "@/lib/adempimenti/passaggi";
import { contoRichiestePerPassaggio, creaPassaggi, rinfrescaPratica, trovaPassaggio } from "@/lib/passaggi";
import { allineaAttivitaRichieste, avvisaClienteElenco, fraseAvviso } from "@/lib/richieste";
import { conta, endOfDayLocal, parseDateInput } from "@/lib/utils";

/**
 * Pratiche a passaggi: quello che fa chi lavora in studio. Ogni azione che cambia qualcosa restituisce
 * com'era prima, così l'avviso può offrire «Annulla».
 */

export interface EsitoPassaggio {
  ok?: boolean;
  error?: string;
  /** frase per l'avviso a chi ha fatto l'operazione */
  messaggio?: string;
}

/** Com'era l'attività prima di segnare un passaggio: serve ad «Annulla» per rimetterla uguale. */
export interface StatoPrima {
  stato: "DA_FARE" | "IN_CORSO";
  attesa: AttesaTask;
  attesaDal: string | null;
}

export interface EsitoSegno extends EsitoPassaggio {
  stepId?: string;
  /** assente se il passaggio era già fatto: non c'è nulla da annullare */
  prima?: StatoPrima;
  /** era l'ultimo: l'attività è stata completata */
  completata?: boolean;
  /** raccolta chiusa a mano mentre il cliente ha ancora richieste aperte */
  richiesteAperte?: number;
}

const CHIUSA = "L'attività è chiusa: riaprila per cambiare i passaggi.";
const NON_TROVATO = "Passaggio non trovato: ricarica la pagina.";

const idSchema = z.string().trim().min(1).max(60);
const rifSchema = z.string().trim().min(1).max(80);
const primaSchema = z.object({
  stato: z.enum(["DA_FARE", "IN_CORSO"]),
  attesa: z.enum(Object.keys(ATTESE_TASK) as [AttesaTask, ...AttesaTask[]]),
  attesaDal: z.string().max(40).nullable(),
});

function errore(e: unknown): EsitoPassaggio {
  if (e instanceof AuthError) return { error: e.message };
  console.error("[passaggi]", e);
  return { error: "Si è verificato un errore. Riprova." };
}

function aperta(stato: string) {
  return (STATI_TASK_APERTI as string[]).includes(stato);
}

interface Pratica {
  id: string;
  stato: string;
  attesa: string;
  attesaDal: Date | null;
  clientId: string | null;
}

const PRATICA = { id: true, stato: true, attesa: true, attesaDal: true, clientId: true } as const;

function statoPrima(t: Pratica): StatoPrima {
  return { stato: t.stato === "IN_CORSO" ? "IN_CORSO" : "DA_FARE", attesa: t.attesa in ATTESE_TASK ? (t.attesa as AttesaTask) : "STUDIO", attesaDal: t.attesaDal?.toISOString() ?? null };
}

/**
 * Segna fatto un passaggio. Il primo passaggio fatto porta l'attività «In corso»; l'ultimo la completa.
 * Se nel frattempo l'ha già segnato qualcun altro non succede nulla.
 */
async function segnaFatto(autoreId: string, task: Pratica, passaggio: { id: string; nome: string }, insieme = false) {
  const presa = await prisma.taskStep.updateMany({ where: { id: passaggio.id, fattoAt: null }, data: { fattoAt: new Date(), fattoDaId: autoreId, automatico: false } });
  if (presa.count === 0) return { fatto: false, completata: false };
  const restanti = await prisma.taskStep.count({ where: { taskId: task.id, fattoAt: null } });
  const nuovo = restanti === 0 ? "COMPLETATA" : task.stato === "DA_FARE" ? "IN_CORSO" : task.stato;
  let completata = false;
  if (nuovo !== task.stato) {
    const cambiata = await prisma.task.updateMany({
      where: { id: task.id, stato: task.stato },
      data: nuovo === "COMPLETATA" ? { stato: nuovo, completatoAt: new Date(), attesa: "STUDIO", attesaDal: null } : { stato: nuovo },
    });
    if (cambiata.count > 0) {
      completata = nuovo === "COMPLETATA";
      await audit({ userId: autoreId, azione: "TASK_STATO", entita: "Task", entitaId: task.id, dettagli: { da: task.stato, a: nuovo, motivo: completata ? "ultimo passaggio fatto" : "primo passaggio fatto" } });
    }
  }
  await audit({
    userId: autoreId,
    azione: "PASSAGGIO_FATTO",
    entita: "Task",
    entitaId: task.id,
    dettagli: { stepId: passaggio.id, passaggio: passaggio.nome, clientId: task.clientId, ...(insieme ? { insieme: true } : {}) },
  });
  return { fatto: true, completata };
}

/**
 * Toglie il segno a un passaggio. Con `prima` è l'«Annulla» di un segno appena messo: l'attività torna
 * nello stato in cui era (anche da «Completata», se quel passaggio era l'ultimo).
 */
async function togliSegno(autoreId: string, task: Pratica, passaggio: { id: string; nome: string }, prima: StatoPrima | null) {
  const presa = await prisma.taskStep.updateMany({ where: { id: passaggio.id, fattoAt: { not: null } }, data: { fattoAt: null, fattoDaId: null, automatico: false } });
  if (presa.count === 0) return false;
  if (prima && prima.stato !== task.stato) {
    const dal = prima.attesaDal ? new Date(prima.attesaDal) : null;
    const eraCompletata = task.stato === "COMPLETATA";
    const cambiata = await prisma.task.updateMany({
      where: { id: task.id, stato: task.stato },
      // completandola l'attività era tornata allo studio: si rimette anche «chi ha la palla»
      data: { stato: prima.stato, completatoAt: null, ...(eraCompletata ? { attesa: prima.attesa, attesaDal: prima.attesa !== "STUDIO" && dal && !Number.isNaN(dal.getTime()) ? dal : null } : {}) },
    });
    if (cambiata.count > 0) await audit({ userId: autoreId, azione: "TASK_STATO", entita: "Task", entitaId: task.id, dettagli: { da: task.stato, a: prima.stato, motivo: "passaggio annullato" } });
  }
  await audit({
    userId: autoreId,
    azione: "PASSAGGIO_RIAPERTO",
    entita: "Task",
    entitaId: task.id,
    dettagli: { stepId: passaggio.id, passaggio: passaggio.nome, clientId: task.clientId, ...(prima ? { annullato: true } : {}) },
  });
  return true;
}

/**
 * Spunta (o riapre) un passaggio di una pratica. `rif` è l'id del passaggio, oppure `modello:<id>` se la
 * pratica segue ancora i passaggi del suo adempimento: in quel caso li riceve adesso.
 */
export async function segnaPassaggioAction(taskId: string, rif: string, fatto: boolean, prima?: StatoPrima): Promise<EsitoSegno> {
  try {
    const user = await requireStaffAction();
    const dati = z.object({ taskId: idSchema, rif: rifSchema, fatto: z.boolean(), prima: primaSchema.optional() }).safeParse({ taskId, rif, fatto, prima });
    if (!dati.success) return { error: "Dati non validi." };
    const task = await prisma.task.findUnique({ where: { id: dati.data.taskId }, select: PRATICA });
    if (!task) return { error: "Attività non trovata." };
    const annulla = dati.data.fatto ? null : (dati.data.prima ?? null);
    // un'attività chiusa non si tocca; fa eccezione l'«Annulla» dell'ultimo passaggio, che l'aveva completata
    if (!aperta(task.stato) && !(annulla && task.stato === "COMPLETATA")) return { error: CHIUSA };
    const passaggio = await trovaPassaggio(task.id, dati.data.rif);
    if (!passaggio) return { error: NON_TROVATO };

    if (!dati.data.fatto) {
      await togliSegno(user.id, task, passaggio, annulla);
      rinfrescaPratica(task);
      return { ok: true, stepId: passaggio.id };
    }
    if (passaggio.fattoAt) return { ok: true, stepId: passaggio.id };
    const richiesteAperte = passaggio.tipo === "DOCUMENTI" ? ((await contoRichiestePerPassaggio([passaggio.id])).get(passaggio.id)?.aperte ?? 0) : 0;
    const esito = await segnaFatto(user.id, task, passaggio);
    rinfrescaPratica(task);
    if (!esito.fatto) return { ok: true, stepId: passaggio.id };
    return { ok: true, stepId: passaggio.id, prima: statoPrima(task), completata: esito.completata, richiesteAperte };
  } catch (e) {
    return errore(e);
  }
}

// ---------------------------------------------------------------------------
// «Porta avanti»: lo stesso passaggio per più clienti insieme (tabella per adempimento)
// ---------------------------------------------------------------------------

export interface VoceFatta {
  taskId: string;
  stepId: string;
  prima: StatoPrima;
}

export interface EsitoPortaAvanti extends EsitoPassaggio {
  /** che cosa è stato segnato, per «Annulla» */
  fatte?: VoceFatta[];
}

const vociSchema = z
  .array(z.object({ taskId: idSchema, rif: rifSchema }))
  .min(1, "Scegli almeno una pratica.")
  .max(200, "Troppe pratiche insieme: al massimo 200 alla volta.");

/**
 * Segna fatto il passaggio in corso di più pratiche. Per ognuna chi clicca dice quale passaggio vedeva
 * come «in corso»: se nel frattempo la pratica è andata avanti (un collega, o i documenti arrivati) non
 * viene toccata. Una raccolta documenti con richieste ancora aperte resta ferma: aspetta il cliente.
 */
export async function portaAvantiAction(voci: { taskId: string; rif: string }[]): Promise<EsitoPortaAvanti> {
  try {
    const user = await requireStaffAction();
    const lette = vociSchema.safeParse(voci);
    if (!lette.success) return { error: lette.error.issues[0]?.message ?? "Dati non validi." };
    const attesi = new Map(lette.data.map((v) => [v.taskId, v.rif]));
    const tasks = await prisma.task.findMany({
      where: { id: { in: [...attesi.keys()] } },
      select: {
        ...PRATICA,
        passaggiCreati: true,
        template: { select: { codice: true, passaggi: true } },
        passaggi: { select: { id: true, ordine: true, nome: true, tipo: true, documenti: true, chiave: true, fattoAt: true, automatico: true } },
      },
      orderBy: { id: "asc" },
    });
    const fatte: VoceFatta[] = [];
    let cambiate = attesi.size - tasks.length;
    let inAttesa = 0;
    let completate = 0;
    for (const task of tasks) {
      const prossimo = aperta(task.stato) ? avanzamento(passaggiEffettivi(task.passaggiCreati, task.passaggi, task.template ? passaggiDelModello(task.template) : [])).prossimo : null;
      const rif = attesi.get(task.id) ?? "";
      const quelloAtteso = !!prossimo && (rif.startsWith(RIF_MODELLO) ? prossimo.chiave === rif.slice(RIF_MODELLO.length) : prossimo.rif === rif);
      const passaggio = quelloAtteso && prossimo ? await trovaPassaggio(task.id, prossimo.rif) : null;
      if (!passaggio || passaggio.fattoAt) {
        cambiate++;
        continue;
      }
      if (passaggio.tipo === "DOCUMENTI" && ((await contoRichiestePerPassaggio([passaggio.id])).get(passaggio.id)?.aperte ?? 0) > 0) {
        inAttesa++;
        continue;
      }
      const esito = await segnaFatto(user.id, task, passaggio, true);
      if (!esito.fatto) {
        cambiate++;
        continue;
      }
      fatte.push({ taskId: task.id, stepId: passaggio.id, prima: statoPrima(task) });
      if (esito.completata) completate++;
      rinfrescaPratica(task);
    }
    const saltate = [inAttesa > 0 ? `${conta(inAttesa, "aspetta", "aspettano")} documenti dal cliente` : "", cambiate > 0 ? `${conta(cambiate, "era già cambiata", "erano già cambiate")}` : ""].filter(Boolean).join(", ");
    if (fatte.length === 0) return { error: `Nessuna pratica portata avanti${saltate ? `: ${saltate}` : ""}.` };
    const fatto = `${conta(fatte.length, "pratica portata avanti", "pratiche portate avanti")}${completate > 0 ? ` (${conta(completate, "completata", "completate")})` : ""}`;
    return { ok: true, fatte, messaggio: saltate ? `${fatto}. Non toccate: ${saltate}.` : `${fatto}.` };
  } catch (e) {
    return errore(e);
  }
}

const fatteSchema = z.array(z.object({ taskId: idSchema, stepId: idSchema, prima: primaSchema })).min(1).max(200);

/** «Annulla» dopo «Porta avanti»: toglie i segni appena messi e rimette le attività com'erano. */
export async function annullaPortaAvantiAction(fatte: VoceFatta[]): Promise<EsitoPassaggio> {
  try {
    const user = await requireStaffAction();
    const lette = fatteSchema.safeParse(fatte);
    if (!lette.success) return { error: "Dati non validi." };
    for (const voce of lette.data) {
      const task = await prisma.task.findUnique({ where: { id: voce.taskId }, select: PRATICA });
      if (!task || (!aperta(task.stato) && task.stato !== "COMPLETATA")) continue;
      const passaggio = await prisma.taskStep.findFirst({ where: { id: voce.stepId, taskId: task.id }, select: { id: true, nome: true } });
      if (!passaggio) continue;
      await togliSegno(user.id, task, passaggio, voce.prima);
      rinfrescaPratica(task);
    }
    return { ok: true };
  } catch (e) {
    return errore(e);
  }
}

// ---------------------------------------------------------------------------
// Passaggi di una sola pratica: aggiungere e togliere
// ---------------------------------------------------------------------------

const nuovoSchema = z.object({
  taskId: idSchema,
  nome: z.string().trim().min(2, "Scrivi il nome del passaggio (almeno due lettere).").max(NOME_PASSAGGIO_MAX, `Nome troppo lungo (massimo ${NOME_PASSAGGIO_MAX} caratteri).`),
  tipo: z.enum(["NORMALE", "DOCUMENTI"]).optional(),
  documenti: z.array(z.string().max(DOCUMENTO_MAX)).max(MAX_DOCUMENTI).optional(),
  chiave: z.string().regex(CHIAVE_PASSAGGIO).nullable().optional(),
  ordine: z.number().int().min(0).max(9999).optional(),
});

export type NuovoPassaggio = z.input<typeof nuovoSchema>;

/**
 * Aggiunge un passaggio a una pratica, in fondo. Con tipo, documenti, chiave e ordine rimette al suo posto
 * un passaggio appena tolto («Annulla»).
 */
export async function aggiungiPassaggioAction(dati: NuovoPassaggio): Promise<EsitoPassaggio & { stepId?: string }> {
  try {
    const user = await requireStaffAction();
    const letti = nuovoSchema.safeParse(dati);
    if (!letti.success) return { error: letti.error.issues[0]?.message ?? "Dati non validi." };
    const d = letti.data;
    const nome = d.nome.replace(/\s+/g, " ");
    const task = await prisma.task.findUnique({ where: { id: d.taskId }, select: PRATICA });
    if (!task) return { error: "Attività non trovata." };
    if (!aperta(task.stato)) return { error: CHIUSA };
    await creaPassaggi(task.id);
    const presenti = await prisma.taskStep.findMany({ where: { taskId: task.id }, select: { nome: true, ordine: true, chiave: true } });
    if (presenti.length >= MAX_PASSAGGI_PRATICA) return { error: `Una pratica può avere al massimo ${MAX_PASSAGGI_PRATICA} passaggi.` };
    if (presenti.some((p) => p.nome.toLowerCase() === nome.toLowerCase())) return { error: `C'è già un passaggio «${nome}» in questa pratica.` };
    const tipo = d.tipo ?? "NORMALE";
    const creato = await prisma.taskStep.create({
      data: {
        taskId: task.id,
        nome,
        tipo,
        documenti: JSON.stringify(tipo === "DOCUMENTI" ? leggiDocumenti(d.documenti ?? []) : []),
        chiave: d.chiave && !presenti.some((p) => p.chiave === d.chiave) ? d.chiave : null,
        ordine: d.ordine ?? presenti.reduce((max, p) => Math.max(max, p.ordine), -1) + 1,
      },
    });
    await audit({ userId: user.id, azione: "PASSAGGIO_AGGIUNTO", entita: "Task", entitaId: task.id, dettagli: { stepId: creato.id, passaggio: nome, clientId: task.clientId } });
    rinfrescaPratica(task);
    return { ok: true, stepId: creato.id };
  } catch (e) {
    return errore(e);
  }
}

export interface EsitoTolto extends EsitoPassaggio {
  /** il passaggio tolto, com'era: «Annulla» lo rimette con aggiungiPassaggioAction */
  tolto?: { nome: string; tipo: "NORMALE" | "DOCUMENTI"; documenti: string[]; chiave: string | null; ordine: number };
}

/** Toglie da una pratica un passaggio ancora da fare (che non abbia richieste di documenti in corso). */
export async function togliPassaggioAction(taskId: string, rif: string): Promise<EsitoTolto> {
  try {
    const user = await requireStaffAction();
    const dati = z.object({ taskId: idSchema, rif: rifSchema }).safeParse({ taskId, rif });
    if (!dati.success) return { error: "Dati non validi." };
    const task = await prisma.task.findUnique({ where: { id: dati.data.taskId }, select: PRATICA });
    if (!task) return { error: "Attività non trovata." };
    if (!aperta(task.stato)) return { error: CHIUSA };
    const passaggio = await trovaPassaggio(task.id, dati.data.rif);
    if (!passaggio) return { error: NON_TROVATO };
    if (passaggio.fattoAt) return { error: "Un passaggio già fatto non si toglie: prima riaprilo." };
    const vive = await prisma.documentRequest.count({ where: { stepId: passaggio.id, stato: { in: ["APERTA", "CONSEGNATA"] } } });
    if (vive > 0) return { error: "Per questo passaggio ci sono richieste di documenti ancora in corso: chiudile o annullale prima di toglierlo." };
    const tolto = await prisma.taskStep.deleteMany({ where: { id: passaggio.id, fattoAt: null } });
    if (tolto.count === 0) return { error: "Il passaggio è appena cambiato: ricarica la pagina." };
    await audit({ userId: user.id, azione: "PASSAGGIO_TOLTO", entita: "Task", entitaId: task.id, dettagli: { stepId: passaggio.id, passaggio: passaggio.nome, clientId: task.clientId } });
    rinfrescaPratica(task);
    return {
      ok: true,
      tolto: { nome: passaggio.nome, tipo: passaggio.tipo === "DOCUMENTI" ? "DOCUMENTI" : "NORMALE", documenti: leggiDocumenti(leggiJson(passaggio.documenti)), chiave: passaggio.chiave, ordine: passaggio.ordine },
    };
  } catch (e) {
    return errore(e);
  }
}

function leggiJson(testo: string): unknown {
  try {
    return JSON.parse(testo);
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------------------
// Raccolta documenti: la richiesta al cliente preparata dal passaggio
// ---------------------------------------------------------------------------

const chiediSchema = z.object({
  taskId: idSchema,
  rif: rifSchema,
  documenti: z
    .array(z.string().trim().min(DOCUMENTO_MIN, "Ogni documento va descritto con almeno tre lettere.").max(DOCUMENTO_MAX, `Descrizione troppo lunga (massimo ${DOCUMENTO_MAX} caratteri).`))
    .min(1, "Scegli almeno un documento da chiedere.")
    .max(MAX_DOCUMENTI, `Al massimo ${MAX_DOCUMENTI} documenti per volta.`),
  scadenza: z.string().trim().optional(),
  nota: z.string().trim().max(1000, "Nota troppo lunga (massimo 1000 caratteri).").optional(),
});

export type RichiestaDelPassaggio = z.input<typeof chiediSchema>;

/**
 * Chiede al cliente i documenti di un passaggio di raccolta: una richiesta per documento (così il portale
 * mostra che cosa è arrivato e che cosa manca) e un solo avviso con l'elenco. Parte solo quando una
 * persona conferma. Da qui il passaggio si chiude da solo quando nessuna richiesta aspetta più il cliente.
 */
export async function chiediDocumentiAction(dati: RichiestaDelPassaggio): Promise<EsitoPassaggio & { create?: number }> {
  try {
    const user = await requireStaffAction();
    const letti = chiediSchema.safeParse(dati);
    if (!letti.success) return { error: letti.error.issues[0]?.message ?? "Dati non validi." };
    const nota = letti.data.nota || null;
    const task = await prisma.task.findUnique({ where: { id: letti.data.taskId }, select: { ...PRATICA, client: { select: { id: true, attivo: true } } } });
    if (!task) return { error: "Attività non trovata." };
    if (!aperta(task.stato)) return { error: CHIUSA };
    if (!task.client) return { error: "È un'attività interna allo studio: non c'è un cliente a cui chiedere documenti." };
    if (!task.client.attivo) return { error: "Il cliente è archiviato: la sua area clienti è chiusa." };

    let scadenza: Date | null = null;
    if (letti.data.scadenza) {
      const giorno = parseDateInput(letti.data.scadenza);
      if (!giorno) return { error: "Data non valida." };
      scadenza = endOfDayLocal(giorno);
      if (scadenza.getTime() < Date.now()) return { error: "La scadenza è già passata: scegli da oggi in avanti." };
    }

    const passaggio = await trovaPassaggio(task.id, letti.data.rif);
    if (!passaggio) return { error: NON_TROVATO };
    if (passaggio.tipo !== "DOCUMENTI") return { error: "Questo passaggio non è una raccolta di documenti." };
    if (passaggio.fattoAt) return { error: "La raccolta è già chiusa: riapri il passaggio per chiedere altro." };

    // niente doppioni: né nell'elenco, né rispetto a ciò che per questo passaggio è già stato chiesto ed è ancora in corso
    const giaChiesti = new Set((await prisma.documentRequest.findMany({ where: { stepId: passaggio.id, stato: { in: ["APERTA", "CONSEGNATA"] } }, select: { titolo: true } })).map((r) => r.titolo.toLowerCase()));
    const titoli = leggiDocumenti(letti.data.documenti).filter((t) => !giaChiesti.has(t.toLowerCase()));
    if (titoli.length === 0) return { error: "Questi documenti sono già stati chiesti al cliente." };

    const clientId = task.client.id;
    const create = await prisma.$transaction(titoli.map((titolo) => prisma.documentRequest.create({ data: { clientId, titolo, nota, scadenza, taskId: task.id, stepId: passaggio.id, createdById: user.id } })));
    for (const r of create) {
      await audit({ userId: user.id, azione: "RICHIESTA_DOCUMENTI_CREATA", entita: "DocumentRequest", entitaId: r.id, dettagli: { clientId, titolo: r.titolo, scadenza, taskId: task.id, stepId: passaggio.id, passaggio: passaggio.nome } });
    }
    const ferma = await allineaAttivitaRichieste(task.id, true, user.id);
    const esito = await avvisaClienteElenco(clientId, titoli, scadenza, nota);
    rinfrescaPratica(task);
    revalidatePath("/documenti/richieste");
    revalidatePath("/documenti");
    revalidatePath("/portale");
    return {
      ok: true,
      create: create.length,
      messaggio: `${conta(create.length, "richiesta inviata", "richieste inviate")}. ${fraseAvviso(esito, create.length > 1)}${ferma ? " L'attività ora risulta «Aspettiamo il cliente»." : ""}`,
    };
  } catch (e) {
    return errore(e);
  }
}
