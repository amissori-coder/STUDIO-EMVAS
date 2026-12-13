"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { conSessione } from "@/lib/auth/sessione-scaduta";
import { audit } from "@/lib/audit";
import { notify } from "@/lib/notifications";
import { AuthError, isAdmin, requireStaffAction } from "@/lib/auth/guards";
import { ATTESE_TASK, PRIORITA_TASK, STATI_TASK, STATI_TASK_APERTI, type AttesaTask, type StatoTask } from "@/lib/constants";
import { formatDate, parseDateInput } from "@/lib/utils";
import { anteprimaPianificazione, pianificaAnno } from "@/lib/adempimenti/engine";
import { serializzaAnteprima, type AnteprimaRiga } from "@/modules/attivita/pianificazione";
import { emailVisibile } from "@/modules/email/visibilita";
import { allegatiDopoAssociazione } from "@/lib/allegati-posta";

export interface ActionResult {
  ok?: boolean;
  error?: string;
}

const PRIORITA_KEYS = Object.keys(PRIORITA_TASK) as [string, ...string[]];
const STATO_KEYS = Object.keys(STATI_TASK) as [string, ...string[]];

const taskSchema = z.object({
  titolo: z.string().trim().min(1, "Inserisci un titolo.").max(200, "Titolo troppo lungo (max 200 caratteri)."),
  descrizione: z.string().trim().max(5000, "Descrizione troppo lunga.").optional(),
  clientId: z.string().trim().optional(),
  scadenza: z.string().trim().min(1, "Inserisci la scadenza."),
  priorita: z.enum(PRIORITA_KEYS, { error: "Priorità non valida." }),
  assigneeId: z.string().trim().optional(),
  giorniPreavviso: z.coerce.number().int().min(0, "Preavviso non valido.").max(365, "Preavviso non valido."),
  templateId: z.string().trim().optional(),
});

function fd(formData: FormData, key: string) {
  const v = formData.get(key);
  return typeof v === "string" ? v : "";
}

function primoErrore(e: z.ZodError) {
  return e.issues[0]?.message ?? "Dati non validi.";
}

function erroreUtente(e: unknown): ActionResult {
  if (e instanceof AuthError) return { error: e.message };
  console.error("[attivita] errore action:", e);
  return { error: "Si è verificato un errore imprevisto. Riprova." };
}

/** Invalida tutte le pagine che mostrano attività. */
function revalidateTask(task: { id: string; clientId: string | null }) {
  revalidatePath("/attivita");
  revalidatePath(`/attivita/${task.id}`);
  revalidatePath("/scadenzario");
  revalidatePath("/dashboard");
  if (task.clientId) {
    revalidatePath(`/clienti/${task.clientId}`);
    revalidatePath(`/attivita/cliente/${task.clientId}`);
  }
}

/**
 * `assegnatarioAttuale`: chi è già assegnatario dell'attività. Resta accettato anche se nel frattempo
 * è stato disattivato, altrimenti un'attività sua non si potrebbe più salvare — nemmeno per spostarne
 * la scadenza o per riassegnarla, cioè proprio le due cose che servono. Si rifiuta solo l'assegnazione
 * NUOVA a una persona disattivata.
 */
async function validaRiferimenti(input: { clientId?: string; assigneeId?: string; templateId?: string }, assegnatarioAttuale?: string | null) {
  const clientId = input.clientId || null;
  const assigneeId = input.assigneeId || null;
  const templateId = input.templateId || null;
  if (clientId) {
    const c = await prisma.client.findUnique({ where: { id: clientId }, select: { id: true } });
    if (!c) return { error: "Cliente non trovato." } as const;
  }
  if (assigneeId) {
    const u = await prisma.user.findUnique({ where: { id: assigneeId }, select: { id: true, ruolo: true, attivo: true } });
    if (!u || u.ruolo === "CLIENTE") return { error: "Assegnatario non valido." } as const;
    if (!u.attivo && assigneeId !== assegnatarioAttuale) return { error: "Questo collaboratore è stato disattivato: scegli un'altra persona." } as const;
  }
  if (templateId) {
    const t = await prisma.adempimentoTemplate.findUnique({ where: { id: templateId }, select: { id: true } });
    if (!t) return { error: "Adempimento non trovato." } as const;
  }
  return { clientId, assigneeId, templateId } as const;
}

async function notificaAssegnazione(task: { id: string; titolo: string; scadenza: Date; assigneeId: string | null }, attoreId: string, clienteNome?: string | null, nuova = true) {
  if (!task.assigneeId || task.assigneeId === attoreId) return;
  await notify({
    userId: task.assigneeId,
    tipo: "ATTIVITA_ASSEGNATA",
    titolo: `${nuova ? "Nuova attività assegnata" : "Attività assegnata a te"}: ${task.titolo}`,
    corpo: `Scadenza ${formatDate(task.scadenza)}${clienteNome ? ` · ${clienteNome}` : ""}`,
    link: `/attivita/${task.id}`,
  });
}

/**
 * Attività creata da un'email (pulsante «Crea attività» della Posta): l'email resta collegata all'attività.
 * Vale se l'email è dello stesso cliente dell'attività, oppure se non era ancora di nessuno: in quel caso
 * prende il cliente dell'attività. Un'email di un altro cliente non si collega.
 */
async function collegaEmailDiOrigine(emailId: string, task: { id: string; clientId: string | null }, autoreId: string) {
  if (!emailId) return;
  const email = await prisma.emailMessage.findFirst({ where: { AND: [{ id: emailId }, emailVisibile(autoreId)] }, select: { id: true, clientId: true } });
  if (!email) return;
  if (email.clientId && email.clientId !== task.clientId) return;
  const associa = !email.clientId && !!task.clientId;
  await prisma.emailMessage.update({
    where: { id: email.id },
    data: { taskId: task.id, ...(associa ? { clientId: task.clientId, linkAuto: false, linkedById: autoreId, linkedAt: new Date() } : {}) },
  });
  await audit({ userId: autoreId, azione: "EMAIL_ASSOCIATA", entita: "EmailMessage", entitaId: email.id, dettagli: { clientId: task.clientId, taskId: task.id, precedente: email.clientId, daAttivita: true } });
  // l'email ha preso il cliente dell'attività: i suoi allegati vanno nella «Da smistare» di quel cliente
  if (associa) await allegatiDopoAssociazione(email.id, { da: null, a: task.clientId }, autoreId);
  revalidatePath("/email");
  revalidatePath(`/email/${email.id}`);
}

// ---------------------------------------------------------------------------
// Creazione / modifica
// ---------------------------------------------------------------------------

export async function creaTask(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  let nuovoId: string;
  try {
    const user = await requireStaffAction();
    const parsed = taskSchema.safeParse({
      titolo: fd(formData, "titolo"),
      descrizione: fd(formData, "descrizione"),
      clientId: fd(formData, "clientId"),
      scadenza: fd(formData, "scadenza"),
      priorita: fd(formData, "priorita") || "MEDIA",
      assigneeId: fd(formData, "assigneeId"),
      giorniPreavviso: fd(formData, "giorniPreavviso") || "7",
      templateId: fd(formData, "templateId"),
    });
    if (!parsed.success) return { error: primoErrore(parsed.error) };
    const scadenza = parseDateInput(parsed.data.scadenza);
    if (!scadenza) return { error: "Data di scadenza non valida." };
    const rif = await validaRiferimenti(parsed.data);
    if ("error" in rif) return { error: rif.error };

    const task = await prisma.task.create({
      data: {
        titolo: parsed.data.titolo,
        descrizione: parsed.data.descrizione || null,
        clientId: rif.clientId,
        templateId: rif.templateId,
        scadenza,
        priorita: parsed.data.priorita,
        assigneeId: rif.assigneeId,
        createdById: user.id,
        giorniPreavviso: parsed.data.giorniPreavviso,
        anno: scadenza.getFullYear(),
      },
      include: { client: { select: { denominazione: true } } },
    });
    await audit({ userId: user.id, azione: "TASK_CREATA", entita: "Task", entitaId: task.id, dettagli: { titolo: task.titolo, clientId: task.clientId, assigneeId: task.assigneeId, scadenza: task.scadenza } });
    await collegaEmailDiOrigine(fd(formData, "emailId"), task, user.id);
    await notificaAssegnazione(task, user.id, task.client?.denominazione);
    revalidateTask(task);
    nuovoId = task.id;
  } catch (e) {
    return erroreUtente(e);
  }
  redirect(`/attivita/${nuovoId}`);
}

const rapidaSchema = z.object({
  titolo: z.string().trim().min(1, "Scrivi che cosa c'è da fare.").max(200, "Titolo troppo lungo (max 200 caratteri)."),
  scadenza: z.string().trim().min(1, "Manca la scadenza."),
  clientId: z.string().trim().optional(),
  assigneeId: z.string().trim().optional(),
  priorita: z.enum(PRIORITA_KEYS).optional(),
});

/** Quanto tempo resta per annullare un'attività appena aggiunta con l'aggiunta rapida. */
const MINUTI_PER_ANNULLARE = 10;

/**
 * Aggiunta rapida (la riga «Aggiungi un'attività»): titolo, scadenza e, se capiti dalla frase, cliente,
 * assegnatario e priorità. Senza assegnatario indicato l'attività è di chi la scrive.
 */
export async function creaAttivitaRapida(input: { titolo: string; scadenza: string; clientId?: string; assigneeId?: string; priorita?: string }): Promise<ActionResult & { id?: string; titolo?: string }> {
  try {
    const user = await requireStaffAction();
    const parsed = rapidaSchema.safeParse(input);
    if (!parsed.success) return { error: primoErrore(parsed.error) };
    const scadenza = parseDateInput(parsed.data.scadenza);
    if (!scadenza) return { error: "Data di scadenza non valida." };
    const rif = await validaRiferimenti({ clientId: parsed.data.clientId, assigneeId: parsed.data.assigneeId || user.id });
    if ("error" in rif) return { error: rif.error };
    const task = await prisma.task.create({
      data: {
        titolo: parsed.data.titolo,
        clientId: rif.clientId,
        scadenza,
        priorita: parsed.data.priorita ?? "MEDIA",
        assigneeId: rif.assigneeId,
        createdById: user.id,
        anno: scadenza.getFullYear(),
      },
      include: { client: { select: { denominazione: true } } },
    });
    await audit({ userId: user.id, azione: "TASK_CREATA", entita: "Task", entitaId: task.id, dettagli: { titolo: task.titolo, clientId: task.clientId, assigneeId: task.assigneeId, scadenza: task.scadenza, rapida: true } });
    await notificaAssegnazione(task, user.id, task.client?.denominazione);
    revalidateTask(task);
    return { ok: true, id: task.id, titolo: task.titolo };
  } catch (e) {
    return erroreUtente(e);
  }
}

/**
 * «Annulla» subito dopo un'aggiunta rapida: toglie l'attività appena creata. Vale solo per chi l'ha creata,
 * per pochi minuti e finché nessuno ci ha lavorato (stato, email o documenti collegati).
 */
export async function annullaAttivitaRapida(id: string): Promise<ActionResult> {
  try {
    const user = await requireStaffAction();
    const task = await prisma.task.findUnique({
      where: { id: z.string().min(1).parse(id) },
      select: { id: true, titolo: true, clientId: true, createdById: true, createdAt: true, stato: true, _count: { select: { emails: true, documenti: true } } },
    });
    if (!task) return { ok: true };
    const recente = Date.now() - task.createdAt.getTime() < MINUTI_PER_ANNULLARE * 60_000;
    if (task.createdById !== user.id || !recente || task.stato !== "DA_FARE" || task._count.emails > 0 || task._count.documenti > 0) {
      return { error: "Non si può più annullare da qui: apri l'attività per modificarla o eliminarla." };
    }
    await prisma.task.delete({ where: { id: task.id } });
    await audit({ userId: user.id, azione: "TASK_ELIMINATA", entita: "Task", entitaId: task.id, dettagli: { titolo: task.titolo, clientId: task.clientId, annullataSubito: true } });
    revalidateTask(task);
    return { ok: true };
  } catch (e) {
    return erroreUtente(e);
  }
}

export async function aggiornaTask(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    const user = await requireStaffAction();
    const id = fd(formData, "id");
    const esistente = await prisma.task.findUnique({ where: { id }, include: { client: { select: { denominazione: true } } } });
    if (!esistente) return { error: "Attività non trovata." };
    const parsed = taskSchema.safeParse({
      titolo: fd(formData, "titolo"),
      descrizione: fd(formData, "descrizione"),
      clientId: fd(formData, "clientId"),
      scadenza: fd(formData, "scadenza"),
      priorita: fd(formData, "priorita") || "MEDIA",
      assigneeId: fd(formData, "assigneeId"),
      giorniPreavviso: fd(formData, "giorniPreavviso") || "7",
      templateId: fd(formData, "templateId"),
    });
    if (!parsed.success) return { error: primoErrore(parsed.error) };
    const scadenza = parseDateInput(parsed.data.scadenza);
    if (!scadenza) return { error: "Data di scadenza non valida." };
    const rif = await validaRiferimenti(parsed.data, esistente.assigneeId);
    if ("error" in rif) return { error: rif.error };

    // Cambiando il cliente, email e documenti collegati all'attività restano del cliente precedente: si
    // scollegano dall'attività, altrimenti comparirebbero sotto il cliente nuovo.
    const cambiaCliente = rif.clientId !== esistente.clientId;
    const [emailScollegate, documentiScollegati] = cambiaCliente
      ? await prisma.$transaction([
          prisma.emailMessage.updateMany({
            where: { taskId: id, clientId: rif.clientId ? { not: rif.clientId } : { not: null } },
            data: { taskId: null },
          }),
          prisma.document.updateMany({
            where: { taskId: id, ...(rif.clientId ? { clientId: { not: rif.clientId } } : {}) },
            data: { taskId: null },
          }),
        ])
      : [{ count: 0 }, { count: 0 }];

    const task = await prisma.task.update({
      where: { id },
      data: {
        titolo: parsed.data.titolo,
        descrizione: parsed.data.descrizione || null,
        clientId: rif.clientId,
        templateId: rif.templateId,
        scadenza,
        priorita: parsed.data.priorita,
        assigneeId: rif.assigneeId,
        giorniPreavviso: parsed.data.giorniPreavviso,
        // se la scadenza cambia anno e l'attività è manuale, aggiorna l'anno di riferimento
        anno: esistente.chiave ? esistente.anno : scadenza.getFullYear(),
        // spostata a un altro cliente, non è più la scadenza generata per quello di prima: la chiave va
        // liberata, altrimenti la pianificazione di quel cliente non potrebbe più ricrearla
        ...(cambiaCliente ? { chiave: null } : {}),
        // se cambia la scadenza o l'assegnatario, i promemoria ripartono da zero (come in riassegnaTask)
        ...(scadenza.getTime() !== esistente.scadenza.getTime() || rif.assigneeId !== esistente.assigneeId ? { lastReminderKind: null, lastReminderAt: null } : {}),
      },
      include: { client: { select: { denominazione: true } } },
    });
    await audit({
      userId: user.id,
      azione: "TASK_MODIFICATA",
      entita: "Task",
      entitaId: task.id,
      dettagli: {
        prima: { titolo: esistente.titolo, scadenza: esistente.scadenza, assigneeId: esistente.assigneeId, priorita: esistente.priorita, clientId: esistente.clientId },
        dopo: { titolo: task.titolo, scadenza: task.scadenza, assigneeId: task.assigneeId, priorita: task.priorita, clientId: task.clientId },
        ...(cambiaCliente ? { emailScollegate: emailScollegate.count, documentiScollegati: documentiScollegati.count } : {}),
      },
    });
    if (task.assigneeId !== esistente.assigneeId) await notificaAssegnazione(task, user.id, task.client?.denominazione, false);
    revalidateTask(task);
    if (esistente.clientId && esistente.clientId !== task.clientId) revalidatePath(`/clienti/${esistente.clientId}`);
    return { ok: true };
  } catch (e) {
    return erroreUtente(e);
  }
}

// ---------------------------------------------------------------------------
// Stato, assegnazione, note
// ---------------------------------------------------------------------------

async function cambiaStatoInterno(id: string, stato: StatoTask, opts: { prendiInCarico?: boolean } = {}) {
  const user = await requireStaffAction();
  const esistente = await prisma.task.findUnique({ where: { id }, select: { id: true, stato: true, clientId: true, assigneeId: true } });
  if (!esistente) throw new AuthError("Attività non trovata.", 404);
  const chiusa = stato === "COMPLETATA" || stato === "ANNULLATA";
  const task = await prisma.task.update({
    where: { id },
    data: {
      stato,
      completatoAt: stato === "COMPLETATA" ? new Date() : null,
      ...(opts.prendiInCarico ? { assigneeId: user.id } : {}),
      // un'attività chiusa non aspetta più nessuno: se viene riaperta, la palla torna allo studio
      ...(chiusa ? { attesa: "STUDIO", attesaDal: null } : { lastReminderKind: null, lastReminderAt: null }),
    },
  });
  await audit({ userId: user.id, azione: "TASK_STATO", entita: "Task", entitaId: id, dettagli: { da: esistente.stato, a: stato, prendiInCarico: !!opts.prendiInCarico } });
  revalidateTask(task);
  return { task, precedente: esistente.stato };
}

/**
 * Cambio di stato da una riga dell'elenco (cerchio «Completa», «Riapri»): restituisce lo stato di prima,
 * così l'avviso può offrire «Annulla» e rimettere l'attività com'era.
 */
export async function cambiaStatoRapido(id: string, stato: string): Promise<ActionResult & { precedente?: string }> {
  try {
    if (!STATO_KEYS.includes(stato)) return { error: "Stato non valido." };
    const { precedente } = await cambiaStatoInterno(z.string().min(1).parse(id), stato as StatoTask);
    return { ok: true, precedente };
  } catch (e) {
    return erroreUtente(e);
  }
}

/** Cambio stato dal dettaglio (useActionState). */
export async function cambiaStato(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    const id = fd(formData, "id");
    const stato = fd(formData, "stato");
    if (!STATO_KEYS.includes(stato)) return { error: "Stato non valido." };
    await cambiaStatoInterno(id, stato as StatoTask);
    return { ok: true };
  } catch (e) {
    return erroreUtente(e);
  }
}

/** Azione rapida: prendi in carico (assegna a me + IN_CORSO). */
export async function prendiInCaricoRapida(formData: FormData) {
  return conSessione(() => prendiInCaricoRapidaInterna(formData));
}

async function prendiInCaricoRapidaInterna(formData: FormData) {
  await cambiaStatoInterno(fd(formData, "id"), "IN_CORSO", { prendiInCarico: true });
}

export async function riassegnaTask(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    const user = await requireStaffAction();
    const id = fd(formData, "id");
    const assigneeId = fd(formData, "assigneeId") || null;
    const esistente = await prisma.task.findUnique({ where: { id }, include: { client: { select: { denominazione: true } } } });
    if (!esistente) return { error: "Attività non trovata." };
    if (esistente.assigneeId === assigneeId) return { ok: true };
    const rif = await validaRiferimenti({ assigneeId: assigneeId ?? "" }, esistente.assigneeId);
    if ("error" in rif) return { error: rif.error };
    const task = await prisma.task.update({ where: { id }, data: { assigneeId, lastReminderKind: null, lastReminderAt: null } });
    await audit({ userId: user.id, azione: "TASK_RIASSEGNATA", entita: "Task", entitaId: id, dettagli: { da: esistente.assigneeId, a: assigneeId } });
    await notificaAssegnazione(task, user.id, esistente.client?.denominazione, false);
    revalidateTask(task);
    return { ok: true };
  } catch (e) {
    return erroreUtente(e);
  }
}

/** «Chi ha la palla»: segna se l'attività tocca allo studio o è ferma in attesa del cliente o di un ente. */
export async function impostaAttesa(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    const user = await requireStaffAction();
    const id = fd(formData, "id");
    const attesa = fd(formData, "attesa");
    if (!(attesa in ATTESE_TASK)) return { error: "Valore non valido." };
    const esistente = await prisma.task.findUnique({ where: { id }, select: { id: true, stato: true, attesa: true } });
    if (!esistente) return { error: "Attività non trovata." };
    if (!(STATI_TASK_APERTI as string[]).includes(esistente.stato)) return { error: "L'attività è chiusa: riaprila per cambiare a chi tocca." };
    if (esistente.attesa === attesa) return { ok: true };
    const task = await prisma.task.update({ where: { id }, data: { attesa: attesa as AttesaTask, attesaDal: attesa === "STUDIO" ? null : new Date() } });
    await audit({ userId: user.id, azione: "TASK_ATTESA", entita: "Task", entitaId: id, dettagli: { da: esistente.attesa, a: attesa } });
    revalidateTask(task);
    return { ok: true };
  } catch (e) {
    return erroreUtente(e);
  }
}

export async function salvaNote(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    const user = await requireStaffAction();
    const id = fd(formData, "id");
    const note = fd(formData, "note").trim().slice(0, 10000);
    const esistente = await prisma.task.findUnique({ where: { id }, select: { id: true } });
    if (!esistente) return { error: "Attività non trovata." };
    const task = await prisma.task.update({ where: { id }, data: { note: note || null } });
    await audit({ userId: user.id, azione: "TASK_NOTE", entita: "Task", entitaId: id });
    revalidateTask(task);
    return { ok: true };
  } catch (e) {
    return erroreUtente(e);
  }
}

export async function eliminaTask(formData: FormData) {
  return conSessione(() => eliminaTaskInterna(formData));
}

async function eliminaTaskInterna(formData: FormData) {
  const user = await requireStaffAction();
  const id = fd(formData, "id");
  const task = await prisma.task.findUnique({ where: { id }, select: { id: true, titolo: true, clientId: true, createdById: true } });
  if (!task) throw new AuthError("Attività non trovata.", 404);
  if (!isAdmin(user) && task.createdById !== user.id) throw new AuthError("Solo un amministratore o chi ha creato l'attività può eliminarla.", 403);
  await prisma.task.delete({ where: { id } });
  await audit({ userId: user.id, azione: "TASK_ELIMINATA", entita: "Task", entitaId: id, dettagli: { titolo: task.titolo, clientId: task.clientId } });
  revalidateTask(task);
  redirect(task.clientId ? `/clienti/${task.clientId}?tab=attivita` : "/attivita");
}

// ---------------------------------------------------------------------------
// Pianificazione adempimenti per cliente (scheda cliente, tab Attività)
// ---------------------------------------------------------------------------

export interface PianificazioneResult extends ActionResult {
  anno?: number;
  righe?: AnteprimaRiga[];
  creati?: number;
  esistenti?: number;
  /** attività aperte con una data diversa dal catalogo: non toccate, mostrate per decidere */
  dateDiverse?: { id: string; titolo: string; attuale: string; catalogo: string }[];
  senzaAssegnatario?: boolean;
  referenteNonAttivo?: boolean;
}

const annoSchema = z.coerce.number().int().min(2000).max(2100);

export async function anteprimaCliente(clientId: string, anno: number): Promise<PianificazioneResult> {
  try {
    await requireStaffAction();
    const a = annoSchema.safeParse(anno);
    if (!a.success) return { error: "Anno non valido." };
    const righe = serializzaAnteprima(await anteprimaPianificazione(clientId, a.data));
    return { ok: true, anno: a.data, righe };
  } catch (e) {
    return erroreUtente(e);
  }
}

export async function impostaOverride(clientId: string, templateId: string, valore: "auto" | "attiva" | "disattiva", anno: number): Promise<PianificazioneResult> {
  try {
    const user = await requireStaffAction();
    const a = annoSchema.safeParse(anno);
    if (!a.success) return { error: "Anno non valido." };
    const [client, template] = await Promise.all([
      prisma.client.findUnique({ where: { id: clientId }, select: { id: true } }),
      prisma.adempimentoTemplate.findUnique({ where: { id: templateId }, select: { id: true, nome: true } }),
    ]);
    if (!client || !template) return { error: "Cliente o adempimento non trovato." };
    if (valore === "auto") {
      await prisma.clientAdempimentoOverride.deleteMany({ where: { clientId, templateId } });
    } else {
      await prisma.clientAdempimentoOverride.upsert({
        where: { clientId_templateId: { clientId, templateId } },
        create: { clientId, templateId, attivo: valore === "attiva" },
        update: { attivo: valore === "attiva" },
      });
    }
    await audit({ userId: user.id, azione: "OVERRIDE_ADEMPIMENTO", entita: "Client", entitaId: clientId, dettagli: { templateId, template: template.nome, valore } });
    revalidatePath(`/clienti/${clientId}`);
    revalidatePath(`/attivita/cliente/${clientId}`);
    const righe = serializzaAnteprima(await anteprimaPianificazione(clientId, a.data));
    return { ok: true, anno: a.data, righe };
  } catch (e) {
    return erroreUtente(e);
  }
}

export async function pianificaCliente(clientId: string, anno: number, saltaPassate: boolean): Promise<PianificazioneResult> {
  try {
    const user = await requireStaffAction();
    const a = annoSchema.safeParse(anno);
    if (!a.success) return { error: "Anno non valido." };
    const client = await prisma.client.findUnique({ where: { id: clientId }, select: { id: true, denominazione: true, referenteId: true } });
    if (!client) return { error: "Cliente non trovato." };
    const esito = await pianificaAnno({ clientId, anno: a.data, createdById: user.id, saltaPassate });
    await audit({
      userId: user.id,
      azione: "PIANIFICAZIONE",
      entita: "Client",
      entitaId: clientId,
      dettagli: { anno: a.data, saltaPassate, creati: esito.creati, esistenti: esito.esistenti, dateDiverse: esito.dateDiverse.length },
    });
    if (esito.creati > 0 && !esito.senzaAssegnatario && client.referenteId && client.referenteId !== user.id) {
      await notify({
        userId: client.referenteId,
        tipo: "ATTIVITA_ASSEGNATA",
        titolo: `${esito.creati} nuove attività assegnate: ${client.denominazione} (${a.data})`,
        corpo: `${user.nome} ha pianificato gli adempimenti ${a.data} del cliente.`,
        link: `/attivita?assegnatario=${client.referenteId}&cliente=${clientId}&stato=aperte&ordina=scadenza`,
      });
    }
    revalidatePath("/attivita");
    revalidatePath("/scadenzario");
    revalidatePath("/dashboard");
    revalidatePath("/adempimenti");
    revalidatePath(`/clienti/${clientId}`);
    revalidatePath(`/attivita/cliente/${clientId}`);
    const righe = serializzaAnteprima(await anteprimaPianificazione(clientId, a.data));
    return {
      ok: true,
      anno: a.data,
      righe,
      creati: esito.creati,
      esistenti: esito.esistenti,
      dateDiverse: esito.dateDiverse.map((d) => ({ id: d.id, titolo: d.titolo, attuale: formatDate(d.attuale), catalogo: formatDate(d.catalogo) })),
      senzaAssegnatario: esito.senzaAssegnatario,
      referenteNonAttivo: esito.referenteNonAttivo,
    };
  } catch (e) {
    return erroreUtente(e);
  }
}
