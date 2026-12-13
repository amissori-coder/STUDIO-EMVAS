"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { AuthError, requireStaffAction } from "@/lib/auth/guards";
import { audit } from "@/lib/audit";
import { STATI_TASK_APERTI } from "@/lib/constants";
import { avvisaCliente, fraseAvviso, utentiPortale } from "@/lib/richieste";
import { sollecitabileAMano } from "@/lib/richieste-stato";
import { endOfDayLocal, parseDateInput } from "@/lib/utils";
import { isFolderVisibleToClient } from "@/modules/documenti/service";

export interface EsitoRichiesta {
  ok?: boolean;
  error?: string;
  /** frase da mostrare a chi ha fatto l'operazione (chi è stato avvisato, che cosa è cambiato) */
  messaggio?: string;
  id?: string;
}

function errore(e: unknown): EsitoRichiesta {
  if (e instanceof AuthError) return { error: e.message };
  console.error("[richieste]", e);
  return { error: "Si è verificato un errore. Riprova." };
}

function rinfresca(clientId: string) {
  revalidatePath(`/clienti/${clientId}`);
  revalidatePath("/documenti/richieste");
  revalidatePath("/documenti");
  revalidatePath("/dashboard");
  revalidatePath("/portale");
}

/**
 * «Chi ha la palla» sull'attività collegata: mentre si aspetta il cliente l'attività è ferma da lui,
 * quando la richiesta non aspetta più nessuno torna allo studio. Tocca solo le attività aperte e solo
 * se lo stato cambia davvero; un'attività ferma per un ente resta com'è, e non torna allo studio finché
 * un'altra sua richiesta aspetta ancora il cliente.
 */
async function allineaAttivita(taskId: string | null, aspettaCliente: boolean, autoreId: string) {
  if (!taskId) return false;
  if (!aspettaCliente && (await prisma.documentRequest.count({ where: { taskId, stato: "APERTA" } })) > 0) return false;
  const da = aspettaCliente ? "STUDIO" : "CLIENTE";
  const a = aspettaCliente ? "CLIENTE" : "STUDIO";
  const r = await prisma.task.updateMany({
    where: { id: taskId, attesa: da, stato: { in: STATI_TASK_APERTI } },
    data: { attesa: a, attesaDal: aspettaCliente ? new Date() : null },
  });
  if (r.count === 0) return false;
  await audit({ userId: autoreId, azione: "TASK_ATTESA", entita: "Task", entitaId: taskId, dettagli: { da, a, motivo: "richiesta di documenti" } });
  revalidatePath(`/attivita/${taskId}`);
  revalidatePath("/attivita");
  return true;
}

const nuovaSchema = z.object({
  clientId: z.string().trim().min(1),
  titolo: z.string().trim().min(3, "Scrivi che cosa serve (almeno tre lettere).").max(160, "Titolo troppo lungo (massimo 160 caratteri)."),
  nota: z.string().trim().max(1000, "Nota troppo lunga (massimo 1000 caratteri).").optional(),
  folderId: z.string().trim().optional(),
  scadenza: z.string().trim().optional(),
  taskId: z.string().trim().optional(),
});

export type NuovaRichiesta = z.input<typeof nuovaSchema>;

/** Lo studio chiede un documento al cliente: la richiesta compare in cima alla sua area clienti. */
export async function creaRichiestaAction(dati: NuovaRichiesta): Promise<EsitoRichiesta> {
  try {
    const user = await requireStaffAction();
    const letti = nuovaSchema.safeParse(dati);
    if (!letti.success) return { error: letti.error.issues[0]?.message ?? "Dati non validi." };
    const { clientId, titolo } = letti.data;
    const nota = letti.data.nota || null;

    const client = await prisma.client.findUnique({ where: { id: clientId }, select: { id: true, attivo: true } });
    if (!client) return { error: "Cliente non trovato." };
    if (!client.attivo) return { error: "Il cliente è archiviato: la sua area clienti è chiusa." };

    let scadenza: Date | null = null;
    if (letti.data.scadenza) {
      const giorno = parseDateInput(letti.data.scadenza);
      if (!giorno) return { error: "Data non valida." };
      scadenza = endOfDayLocal(giorno);
      if (scadenza.getTime() < Date.now()) return { error: "La scadenza è già passata: scegli da oggi in avanti." };
    }

    // la cartella d'arrivo deve essere una in cui il cliente può caricare; senza, i file vanno in «Da smistare»
    let folderId: string | null = null;
    if (letti.data.folderId) {
      const cartella = await prisma.documentFolder.findUnique({ where: { id: letti.data.folderId }, select: { id: true, clientId: true, clientePuoCaricare: true } });
      if (!cartella || cartella.clientId !== clientId) return { error: "Cartella non trovata." };
      if (!cartella.clientePuoCaricare || !(await isFolderVisibleToClient(cartella.id))) return { error: "In quella cartella il cliente non può caricare: scegline un'altra." };
      folderId = cartella.id;
    }

    let taskId: string | null = null;
    if (letti.data.taskId) {
      const attivita = await prisma.task.findUnique({ where: { id: letti.data.taskId }, select: { id: true, clientId: true, stato: true } });
      if (!attivita || attivita.clientId !== clientId) return { error: "Attività non trovata tra quelle di questo cliente." };
      if (!(STATI_TASK_APERTI as string[]).includes(attivita.stato)) return { error: "L'attività scelta è già chiusa." };
      taskId = attivita.id;
    }

    const r = await prisma.documentRequest.create({ data: { clientId, titolo, nota, folderId, scadenza, taskId, createdById: user.id } });
    await audit({ userId: user.id, azione: "RICHIESTA_DOCUMENTI_CREATA", entita: "DocumentRequest", entitaId: r.id, dettagli: { clientId, titolo, scadenza, folderId, taskId } });
    const ferma = await allineaAttivita(taskId, true, user.id);
    const esito = await avvisaCliente(r, "nuova");
    rinfresca(clientId);
    return { ok: true, id: r.id, messaggio: `Richiesta inviata. ${fraseAvviso(esito)}${ferma ? " L'attività collegata ora risulta «Aspettiamo il cliente»." : ""}` };
  } catch (e) {
    return errore(e);
  }
}

const SELEZIONE = { id: true, clientId: true, titolo: true, nota: true, scadenza: true, stato: true, taskId: true, solleciti: true, sollecitoAt: true, consegnataAt: true } as const;

/** Sollecito a mano: un promemoria al cliente per una richiesta ancora aperta (non due nello stesso giorno). */
export async function sollecitaRichiestaAction(id: string): Promise<EsitoRichiesta> {
  try {
    const user = await requireStaffAction();
    const r = await prisma.documentRequest.findUnique({ where: { id }, select: SELEZIONE });
    if (!r) return { error: "Richiesta non trovata." };
    if (r.stato !== "APERTA") return { error: "Si sollecita solo una richiesta ancora in attesa del cliente." };
    const adesso = new Date();
    if (!sollecitabileAMano(r, adesso)) return { error: "Il cliente è già stato sollecitato oggi: riprova domani." };
    if ((await utentiPortale(r.clientId)).length === 0) return { error: "Il cliente non ha ancora un accesso al portale: non c'è nessuno da sollecitare. Crealo dalla scheda Anagrafica." };
    const presa = await prisma.documentRequest.updateMany({ where: { id, stato: "APERTA", solleciti: r.solleciti }, data: { solleciti: { increment: 1 }, sollecitoAt: adesso } });
    if (presa.count === 0) return { error: "La richiesta è appena cambiata: ricarica la pagina." };
    const esito = await avvisaCliente(r, "sollecito");
    await audit({ userId: user.id, azione: "RICHIESTA_DOCUMENTI_SOLLECITATA", entita: "DocumentRequest", entitaId: id, dettagli: { clientId: r.clientId, titolo: r.titolo, ...esito } });
    rinfresca(r.clientId);
    return { ok: true, messaggio: `Sollecito registrato. ${fraseAvviso(esito)}` };
  } catch (e) {
    return errore(e);
  }
}

/** A posto: la richiesta è chiusa (i documenti sono arrivati, dal portale o per altra via). */
export async function chiudiRichiestaAction(id: string): Promise<EsitoRichiesta> {
  try {
    const user = await requireStaffAction();
    const r = await prisma.documentRequest.findUnique({ where: { id }, select: SELEZIONE });
    if (!r) return { error: "Richiesta non trovata." };
    const presa = await prisma.documentRequest.updateMany({ where: { id, stato: { in: ["APERTA", "CONSEGNATA"] } }, data: { stato: "CHIUSA", chiusaAt: new Date() } });
    if (presa.count === 0) return { error: "La richiesta è già chiusa o annullata." };
    await audit({ userId: user.id, azione: "RICHIESTA_DOCUMENTI_CHIUSA", entita: "DocumentRequest", entitaId: id, dettagli: { clientId: r.clientId, titolo: r.titolo, eraConsegnata: r.stato === "CONSEGNATA" } });
    await allineaAttivita(r.taskId, false, user.id);
    rinfresca(r.clientId);
    return { ok: true };
  } catch (e) {
    return errore(e);
  }
}

/** Non serve più: il cliente non la vede più nell'area clienti. */
export async function annullaRichiestaAction(id: string): Promise<EsitoRichiesta> {
  try {
    const user = await requireStaffAction();
    const r = await prisma.documentRequest.findUnique({ where: { id }, select: SELEZIONE });
    if (!r) return { error: "Richiesta non trovata." };
    const presa = await prisma.documentRequest.updateMany({ where: { id, stato: { in: ["APERTA", "CONSEGNATA"] } }, data: { stato: "ANNULLATA", chiusaAt: new Date() } });
    if (presa.count === 0) return { error: "La richiesta è già chiusa o annullata." };
    await audit({ userId: user.id, azione: "RICHIESTA_DOCUMENTI_ANNULLATA", entita: "DocumentRequest", entitaId: id, dettagli: { clientId: r.clientId, titolo: r.titolo } });
    await allineaAttivita(r.taskId, false, user.id);
    rinfresca(r.clientId);
    return { ok: true };
  } catch (e) {
    return errore(e);
  }
}

/**
 * «Annulla» dopo aver chiuso o annullato per sbaglio: la richiesta torna com'era (consegnata se il
 * cliente aveva già caricato, altrimenti in attesa), senza avvisare il cliente.
 */
export async function ripristinaRichiestaAction(id: string): Promise<EsitoRichiesta> {
  try {
    const user = await requireStaffAction();
    const r = await prisma.documentRequest.findUnique({ where: { id }, select: SELEZIONE });
    if (!r) return { error: "Richiesta non trovata." };
    const stato = r.consegnataAt ? "CONSEGNATA" : "APERTA";
    const presa = await prisma.documentRequest.updateMany({ where: { id, stato: { in: ["CHIUSA", "ANNULLATA"] } }, data: { stato, chiusaAt: null } });
    if (presa.count === 0) return { error: "La richiesta è già aperta." };
    await audit({ userId: user.id, azione: "RICHIESTA_DOCUMENTI_RIPRISTINATA", entita: "DocumentRequest", entitaId: id, dettagli: { clientId: r.clientId, titolo: r.titolo, da: r.stato, a: stato } });
    if (stato === "APERTA") await allineaAttivita(r.taskId, true, user.id);
    rinfresca(r.clientId);
    return { ok: true };
  } catch (e) {
    return errore(e);
  }
}

const mancaSchema = z.string().trim().min(3, "Scrivi che cosa manca (almeno tre lettere).").max(500, "Testo troppo lungo (massimo 500 caratteri).");

/**
 * «Manca ancora…»: quello che è arrivato non basta. La richiesta torna in attesa del cliente, che vede
 * che cosa manca e viene avvisato; l'attività collegata torna ferma da lui.
 */
export async function riapriRichiestaAction(id: string, manca: string): Promise<EsitoRichiesta> {
  try {
    const user = await requireStaffAction();
    const testo = mancaSchema.safeParse(manca);
    if (!testo.success) return { error: testo.error.issues[0]?.message ?? "Testo non valido." };
    const r = await prisma.documentRequest.findUnique({ where: { id }, select: SELEZIONE });
    if (!r) return { error: "Richiesta non trovata." };
    if (r.stato !== "CONSEGNATA" && r.stato !== "CHIUSA") return { error: "Si riapre solo una richiesta già consegnata o chiusa." };
    const adesso = new Date();
    const nota = `${r.nota ? `${r.nota}\n\n` : ""}Manca ancora: ${testo.data}`.slice(0, 2000);
    // il messaggio di riapertura vale come sollecito: il prossimo automatico non parte prima di tre giorni
    const presa = await prisma.documentRequest.updateMany({
      where: { id, stato: r.stato },
      data: { stato: "APERTA", nota, consegnataAt: null, chiusaAt: null, solleciti: 0, sollecitoAt: adesso },
    });
    if (presa.count === 0) return { error: "La richiesta è appena cambiata: ricarica la pagina." };
    await audit({ userId: user.id, azione: "RICHIESTA_DOCUMENTI_RIAPERTA", entita: "DocumentRequest", entitaId: id, dettagli: { clientId: r.clientId, titolo: r.titolo, manca: testo.data } });
    await allineaAttivita(r.taskId, true, user.id);
    const esito = await avvisaCliente({ clientId: r.clientId, titolo: r.titolo, nota: `Manca ancora: ${testo.data}`, scadenza: r.scadenza }, "riaperta");
    rinfresca(r.clientId);
    return { ok: true, messaggio: `Richiesta riaperta. ${fraseAvviso(esito)}` };
  } catch (e) {
    return errore(e);
  }
}
