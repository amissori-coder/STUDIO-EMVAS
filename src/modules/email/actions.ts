"use server";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { emailVisibile } from "./visibilita";
import { haServizio } from "@/lib/google/servizi";
import { AuthError, requireStaffAction } from "@/lib/auth/guards";
import { audit } from "@/lib/audit";
import { notify } from "@/lib/notifications";
import { fetchGmailAttachment, syncGoogleAccount, type SyncResult } from "@/lib/gmail";
import { riepilogoSincronizzazione } from "@/lib/gmail-regole";
import { postaRegistrata } from "@/lib/cron/jobs";
import { deleteUpload, getMaxUploadBytes, isAllowedFilename, saveUpload } from "@/lib/storage";
import { cartellaDiSalvataggio } from "./cartella-allegati";
import { formatBytes, truncate } from "@/lib/utils";
import { parseAttachments } from "./queries";
import { allegatiDopoAssociazione, fraseAllegati, ritiraAllegati, type EsitoAllegati } from "@/lib/allegati-posta";

export interface ActionResult {
  ok?: boolean;
  error?: string;
  message?: string;
}

/** Chiude la frase con il punto, senza raddoppiarlo quando il nome del cliente finisce già con un punto («S.r.l.»). */
function conPunto(testo: string) {
  return testo.endsWith(".") ? testo : `${testo}.`;
}

function maiuscola(frase: string) {
  return frase.charAt(0).toUpperCase() + frase.slice(1);
}

function errorMessage(e: unknown) {
  if (e instanceof AuthError) return e.message;
  const msg = (e as Error)?.message?.replace(/\s+/g, " ").trim();
  return msg ? truncate(msg, 300) : "Si è verificato un errore.";
}

/** Oltre questo numero di email associate insieme, gli allegati si salvano dopo aver risposto. */
const ALLEGATI_IN_ATTESA_DELLA_RISPOSTA = 3;

function revalidateEmail(id: string, clientIds: (string | null | undefined)[] = []) {
  revalidatePath("/email");
  revalidatePath(`/email/${id}`);
  revalidatePath("/documenti");
  for (const c of clientIds) if (c) revalidatePath(`/clienti/${c}`);
}

// ---------------------------------------------------------------------------
// Sincronizzazione
// ---------------------------------------------------------------------------
export async function syncNowAction(): Promise<ActionResult> {
  try {
    const user = await requireStaffAction();
    let results: SyncResult[] = [];
    if (user.ruolo === "ADMIN") {
      const r = await postaRegistrata("MANUALE");
      if (!r.eseguito) return { error: r.motivo };
      results = Object.values(r.risultato);
    } else {
      const account = await prisma.googleAccount.findUnique({ where: { userId: user.id }, select: { id: true, scope: true } });
      if (!account || !haServizio(account.scope, "gmail")) return { error: "Non hai una casella Gmail collegata: collegala dalle Impostazioni." };
      results = [await syncGoogleAccount(account.id)];
    }
    revalidatePath("/email");
    if (!results.length) return { error: "Nessuna casella Gmail collegata." };
    const imported = results.reduce((s, r) => s + r.imported, 0);
    const linked = results.reduce((s, r) => s + r.linked, 0);
    const errors = results.map((r) => r.error?.replace(/\s+/g, " ")).filter(Boolean) as string[];
    await audit({ userId: user.id, azione: "EMAIL_SYNC", entita: "GoogleAccount", dettagli: { caselle: results.length, imported, linked, errors } });
    const riepilogo = riepilogoSincronizzazione(results);
    return riepilogo.ok ? { ok: true, message: riepilogo.testo } : { error: riepilogo.testo };
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

// ---------------------------------------------------------------------------
// Associazione cliente / attività
// ---------------------------------------------------------------------------
const linkSchema = z.object({
  emailId: z.string().min(1),
  clientId: z.string().min(1, "Seleziona un cliente."),
  taskId: z.string().optional(),
});

export async function linkEmailAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    const user = await requireStaffAction();
    const parsed = linkSchema.safeParse({
      emailId: String(formData.get("emailId") ?? ""),
      clientId: String(formData.get("clientId") ?? ""),
      taskId: String(formData.get("taskId") ?? "") || undefined,
    });
    if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Dati non validi." };
    const { emailId, clientId, taskId } = parsed.data;

    const email = await prisma.emailMessage.findFirst({ where: { AND: [{ id: emailId }, emailVisibile(user.id)] }, select: { id: true, clientId: true, subject: true } });
    if (!email) return { error: "Email non trovata." };
    const client = await prisma.client.findUnique({ where: { id: clientId }, select: { id: true, denominazione: true, referenteId: true } });
    if (!client) return { error: "Cliente non trovato." };

    let validTaskId: string | null = null;
    if (taskId) {
      const task = await prisma.task.findUnique({ where: { id: taskId }, select: { id: true, clientId: true } });
      if (!task || task.clientId !== clientId) return { error: "L'attività selezionata non appartiene al cliente scelto." };
      validTaskId = task.id;
    }

    await prisma.emailMessage.update({
      where: { id: emailId },
      data: { clientId, taskId: validTaskId, linkAuto: false, linkedById: user.id, linkedAt: new Date() },
    });
    await audit({
      userId: user.id,
      azione: "EMAIL_ASSOCIATA",
      entita: "EmailMessage",
      entitaId: emailId,
      dettagli: { clientId, taskId: validTaskId, precedente: email.clientId },
    });
    // gli allegati seguono l'email: via dalla «Da smistare» del cliente di prima, dentro quella del nuovo
    const allegati = fraseAllegati(await allegatiDopoAssociazione(emailId, { da: email.clientId, a: clientId }, user.id));
    if (client.referenteId && client.referenteId !== user.id && email.clientId !== clientId) {
      await notify({
        userId: client.referenteId,
        tipo: "EMAIL_CLIENTE",
        titolo: `Email associata a ${client.denominazione}`,
        corpo: `${user.nome}: ${truncate(email.subject, allegati ? 90 : 120)}${allegati ? ` · ${allegati}` : ""}`,
        link: `/email/${emailId}`,
      });
    }
    revalidateEmail(emailId, [clientId, email.clientId]);
    return { ok: true, message: `${conPunto(`Email associata a ${client.denominazione}`)}${allegati ? ` ${maiuscola(allegati)}.` : ""}` };
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

export async function unlinkEmailAction(emailId: string): Promise<ActionResult> {
  try {
    const user = await requireStaffAction();
    const id = z.string().min(1).parse(emailId);
    const email = await prisma.emailMessage.findFirst({ where: { AND: [{ id }, emailVisibile(user.id)] }, select: { id: true, clientId: true, taskId: true } });
    if (!email) return { error: "Email non trovata." };
    await prisma.emailMessage.update({
      where: { id },
      data: { clientId: null, taskId: null, linkAuto: false, linkedById: user.id, linkedAt: new Date() },
    });
    await audit({
      userId: user.id,
      azione: "EMAIL_DISSOCIATA",
      entita: "EmailMessage",
      entitaId: id,
      dettagli: { precedenteClientId: email.clientId, precedenteTaskId: email.taskId },
    });
    // gli allegati salvati da soli e non ancora smistati non restano tra i documenti di chi non c'entra più
    const ritirati = email.clientId ? await ritiraAllegati(id, email.clientId, user.id) : 0;
    revalidateEmail(id, [email.clientId]);
    return { ok: true, message: `Associazione rimossa.${ritirati ? ` ${ritirati === 1 ? "1 allegato tolto" : `${ritirati} allegati tolti`} da «Da smistare».` : ""}` };
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

// ---------------------------------------------------------------------------
// Operazioni dall'elenco, su una o più email: archivia, letta / da leggere, stella
// ---------------------------------------------------------------------------
const OPERAZIONI_EMAIL = ["archivia", "ripristina", "letta", "da-leggere", "stella", "togli-stella"] as const;
export type OperazioneEmail = (typeof OPERAZIONI_EMAIL)[number];
const idsSchema = z.array(z.string().min(1)).min(1).max(200);

/**
 * Applica la stessa operazione a più email (quelle selezionate nell'elenco, o una sola).
 * Tocca soltanto le email che l'utente può vedere; restituisce quelle cambiate davvero, così «Annulla»
 * rimette com'erano soltanto quelle.
 * Letta / da leggere e stella non finiscono nel registro: non cambiano nulla per lo studio.
 */
export async function aggiornaEmailAction(ids: string[], operazione: OperazioneEmail): Promise<ActionResult & { cambiate?: string[] }> {
  try {
    const user = await requireStaffAction();
    const richieste = idsSchema.parse(ids);
    const op = z.enum(OPERAZIONI_EMAIL).parse(operazione);
    const data =
      op === "archivia"
        ? { archiviata: true }
        : op === "ripristina"
          ? { archiviata: false }
          : op === "letta"
            ? { isUnread: false }
            : op === "da-leggere"
              ? { isUnread: true }
              : { speciale: op === "stella" };
    const campo = Object.keys(data)[0] as "archiviata" | "isUnread" | "speciale";
    const valore = Object.values(data)[0] as boolean;
    // solo quelle visibili e che cambiano davvero: il registro non si riempie di operazioni a vuoto
    const daCambiare = await prisma.emailMessage.findMany({
      where: { AND: [{ id: { in: richieste } }, { [campo]: !valore }, emailVisibile(user.id)] },
      select: { id: true, clientId: true },
    });
    if (daCambiare.length) {
      await prisma.emailMessage.updateMany({ where: { id: { in: daCambiare.map((e) => e.id) } }, data });
      if (op === "archivia" || op === "ripristina") {
        await Promise.all(daCambiare.map((e) => audit({ userId: user.id, azione: op === "archivia" ? "EMAIL_ARCHIVIATA" : "EMAIL_RIPRISTINATA", entita: "EmailMessage", entitaId: e.id })));
      }
    }
    revalidatePath("/email");
    for (const c of new Set(daCambiare.map((e) => e.clientId))) if (c) revalidatePath(`/clienti/${c}`);
    return { ok: true, cambiate: daCambiare.map((e) => e.id) };
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

/**
 * Segna come letta l'email appena aperta. La chiama la pagina dell'email dal browser, una volta:
 * così «Segna come da leggere» non viene annullato dal ricaricamento della pagina stessa.
 */
export async function segnaLettaAction(emailId: string): Promise<void> {
  try {
    const user = await requireStaffAction();
    const id = z.string().min(1).parse(emailId);
    const r = await prisma.emailMessage.updateMany({ where: { AND: [{ id }, { isUnread: true }, emailVisibile(user.id)] }, data: { isUnread: false } });
    if (r.count) revalidatePath("/email");
  } catch {
    // resta da leggere: non è un errore da mostrare
  }
}

/** Associa più email allo stesso cliente (le selezionate nell'elenco). Quelle già del cliente restano come sono. */
export async function associaEmailAction(ids: string[], clientId: string): Promise<ActionResult & { fatte?: number }> {
  try {
    const user = await requireStaffAction();
    const richieste = idsSchema.parse(ids);
    const cliente = await prisma.client.findUnique({ where: { id: z.string().min(1).parse(clientId) }, select: { id: true, denominazione: true, referenteId: true } });
    if (!cliente) return { error: "Cliente non trovato." };
    const daAssociare = await prisma.emailMessage.findMany({
      where: { AND: [{ id: { in: richieste } }, { OR: [{ clientId: null }, { clientId: { not: cliente.id } }] }, emailVisibile(user.id)] },
      select: { id: true, clientId: true },
    });
    if (daAssociare.length === 0) return { ok: true, fatte: 0, message: conPunto(`Erano già associate a ${cliente.denominazione}`) };
    // cambiando cliente l'attività collegata (che era dell'altro cliente) non vale più
    await prisma.emailMessage.updateMany({
      where: { id: { in: daAssociare.map((e) => e.id) } },
      data: { clientId: cliente.id, taskId: null, linkAuto: false, linkedById: user.id, linkedAt: new Date() },
    });
    await Promise.all(
      daAssociare.map((e) =>
        audit({ userId: user.id, azione: "EMAIL_ASSOCIATA", entita: "EmailMessage", entitaId: e.id, dettagli: { clientId: cliente.id, taskId: null, precedente: e.clientId, insieme: daAssociare.length } }),
      ),
    );
    if (cliente.referenteId && cliente.referenteId !== user.id) {
      await notify({
        userId: cliente.referenteId,
        tipo: "EMAIL_CLIENTE",
        titolo: `${daAssociare.length === 1 ? "Email associata" : `${daAssociare.length} email associate`} a ${cliente.denominazione}`,
        corpo: `Da ${user.nome}`,
        link: `/email?vista=tutte&cliente=${cliente.id}`,
      });
    }
    // Gli allegati seguono le email. Poche email: subito, così il messaggio dice quanti ne sono arrivati;
    // tante: dopo aver risposto (scaricarli tutti farebbe aspettare chi ha premuto «Associa»).
    const seguiAllegati = async () => {
      const totale: EsitoAllegati = { salvati: 0, esclusi: 0 };
      for (const e of daAssociare) totale.salvati += (await allegatiDopoAssociazione(e.id, { da: e.clientId, a: cliente.id }, user.id)).salvati;
      return totale;
    };
    let allegati = "";
    if (daAssociare.length <= ALLEGATI_IN_ATTESA_DELLA_RISPOSTA) allegati = fraseAllegati(await seguiAllegati());
    else after(() => seguiAllegati().then(() => undefined, (e) => console.error("[email] allegati dopo l'associazione:", e)));
    revalidatePath("/email");
    revalidatePath("/documenti");
    for (const c of new Set([cliente.id, ...daAssociare.map((e) => e.clientId)])) if (c) revalidatePath(`/clienti/${c}`);
    return {
      ok: true,
      fatte: daAssociare.length,
      message: `${conPunto(`${daAssociare.length === 1 ? "Email associata" : `${daAssociare.length} email associate`} a ${cliente.denominazione}`)}${allegati ? ` ${maiuscola(allegati)}.` : ""}`,
    };
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

// ---------------------------------------------------------------------------
// Salvataggio allegato tra i documenti del cliente
// ---------------------------------------------------------------------------
const attachmentSchema = z.object({
  emailId: z.string().min(1),
  attachmentId: z.string().min(1),
  folderId: z.string().optional(),
});

export async function saveAttachmentAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    const user = await requireStaffAction();
    const parsed = attachmentSchema.safeParse({
      emailId: String(formData.get("emailId") ?? ""),
      attachmentId: String(formData.get("attachmentId") ?? ""),
      folderId: String(formData.get("folderId") ?? "") || undefined,
    });
    if (!parsed.success) return { error: "Dati non validi." };
    const { emailId, attachmentId, folderId } = parsed.data;

    const email = await prisma.emailMessage.findUnique({
      where: { id: emailId },
      select: { id: true, accountId: true, gmailId: true, clientId: true, taskId: true, attachments: true },
    });
    if (!email) return { error: "Email non trovata." };
    if (!email.clientId) return { error: "Associa prima l'email a un cliente per salvarne gli allegati." };
    const att = parseAttachments(email.attachments).find((a) => a.attachmentId === attachmentId);
    if (!att) return { error: "Allegato non trovato." };
    if (!isAllowedFilename(att.filename)) return { error: "Tipo di file non consentito." };
    const max = getMaxUploadBytes();
    if (att.size > max) return { error: `Allegato troppo grande (massimo ${formatBytes(max)}).` };

    const cartelle = await prisma.documentFolder.findMany({
      where: { clientId: email.clientId },
      select: { id: true, nome: true, ordine: true, visibileCliente: true },
    });
    const scelta = cartellaDiSalvataggio(folderId, cartelle);
    if (!scelta.ok) return { error: scelta.errore };
    const folder = scelta.folderId ? { id: scelta.folderId } : null;

    const data = await fetchGmailAttachment(email.accountId, email.gmailId, attachmentId, { partId: att.partId, filename: att.filename, size: att.size });
    if (data.length > max) return { error: `Allegato troppo grande (massimo ${formatBytes(max)}).` };
    const storagePath = await saveUpload({ clientId: email.clientId, originalName: att.filename, data });
    // Se la riga non si crea, il file appena scritto non deve restare sul disco senza nessun documento che
    // lo richiami. Ogni salvataggio crea un documento nuovo: non si sovrascrive mai un documento esistente,
    // nemmeno se ha lo stesso nome (due allegati diversi possono chiamarsi entrambi «scansione.pdf»).
    const doc = await prisma.document
      .create({
        data: {
        clientId: email.clientId,
        folderId: folder?.id ?? null,
        nome: att.filename,
        mimeType: att.mimeType || "application/octet-stream",
        size: data.length,
        storagePath,
        uploadedById: user.id,
        emailId: email.id,
        taskId: email.taskId,
        },
      })
      .catch(async (e: unknown) => {
        await deleteUpload(storagePath).catch(() => {});
        throw e;
      });
    await audit({
      userId: user.id,
      azione: "EMAIL_ALLEGATO_SALVATO",
      entita: "Document",
      entitaId: doc.id,
      dettagli: { emailId: email.id, clientId: email.clientId, folderId: folder?.id ?? null, nome: att.filename, size: data.length },
    });
    revalidateEmail(emailId, [email.clientId]);
    return { ok: true, message: `"${att.filename}" salvato tra i documenti del cliente.` };
  } catch (e) {
    return { error: errorMessage(e) };
  }
}
