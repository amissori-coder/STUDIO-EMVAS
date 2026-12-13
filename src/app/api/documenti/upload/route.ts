import { NextResponse, type NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { AuthError, canAccessClient, isStaff, requireUserAction } from "@/lib/auth/guards";
import { audit } from "@/lib/audit";
import { notify, notifyAdmins } from "@/lib/notifications";
import { cartellaDaSmistare } from "@/lib/allegati-posta";
import { consegnaRichiesta } from "@/lib/richieste";
import { deleteUpload, getMaxUploadBytes, isAllowedFilename, saveUpload } from "@/lib/storage";
import { formatBytes } from "@/lib/utils";
import { DOCUMENT_INCLUDE, isFolderVisibleToClient, toDocumentDto, type DocumentWithRefs } from "@/modules/documenti/service";
import { guessMimeType, MAX_FILES_PER_UPLOAD, type UploadResponse } from "@/modules/documenti/shared";

export const runtime = "nodejs";

/** Margine per campi e intestazioni multipart oltre al contenuto dei file. */
const MULTIPART_OVERHEAD = 1024 * 1024;

function json(body: UploadResponse, status = 200) {
  return NextResponse.json(body, { status });
}

const fieldsSchema = z.object({
  clientId: z.string().trim().min(1, "Cliente mancante."),
  folderId: z.string().trim().optional().or(z.literal("")),
  note: z.string().trim().max(1000, "Nota troppo lunga (massimo 1000 caratteri).").optional().or(z.literal("")),
  requestId: z.string().trim().optional().or(z.literal("")),
});

/**
 * Carica uno o più file tra i documenti di un cliente.
 * Multipart: clientId, folderId (facoltativo per lo staff), note (facoltativa), files (uno o più),
 * requestId (facoltativo: i file rispondono a una richiesta dello studio, che decide la cartella).
 * Risposta: { ok, documenti } oppure { error }.
 */
export async function POST(request: NextRequest) {
  let user;
  try {
    user = await requireUserAction();
  } catch (e) {
    return json({ error: (e as Error).message }, e instanceof AuthError ? e.status : 401);
  }

  // request.formData() materializza l'intero corpo in memoria: rifiuta subito le richieste dichiaratamente
  // troppo grandi invece di allocarle e poi rispondere 413 file per file.
  const max = getMaxUploadBytes();
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(contentLength) && contentLength > MAX_FILES_PER_UPLOAD * max + MULTIPART_OVERHEAD) {
    return json({ error: `Caricamento troppo grande: al massimo ${MAX_FILES_PER_UPLOAD} file da ${formatBytes(max)} ciascuno.` }, 413);
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return json({ error: "Richiesta non valida: atteso un modulo multipart." }, 400);
  }

  const parsed = fieldsSchema.safeParse({
    clientId: formData.get("clientId"),
    folderId: formData.get("folderId") ?? "",
    note: formData.get("note") ?? "",
    requestId: formData.get("requestId") ?? "",
  });
  if (!parsed.success) return json({ error: parsed.error.issues[0]?.message ?? "Dati non validi." }, 400);
  const { clientId } = parsed.data;
  let folderId = parsed.data.folderId || null;
  const note = parsed.data.note || null;
  const requestId = parsed.data.requestId || null;

  if (!canAccessClient(user, clientId)) return json({ error: "Accesso al cliente non consentito." }, 403);
  const client = await prisma.client.findUnique({ where: { id: clientId }, select: { id: true, denominazione: true, referenteId: true, attivo: true } });
  if (!client) return json({ error: "Cliente non trovato." }, 404);

  const staff = isStaff(user);
  // Il portale nasconde i clienti archiviati: l'API deve fare altrettanto.
  if (!staff && !client.attivo) return json({ error: "Cliente non trovato." }, 404);

  // Risposta a una richiesta dello studio: la cartella l'ha scelta lo studio quando ha chiesto (senza
  // cartella i file arrivano in «Da smistare», che vede solo lo studio). La richiesta vale come permesso.
  if (requestId) {
    const richiesta = await prisma.documentRequest.findUnique({ where: { id: requestId }, select: { id: true, clientId: true, stato: true, folderId: true } });
    if (!richiesta || richiesta.clientId !== clientId) return json({ error: "Richiesta non trovata." }, 404);
    if (richiesta.stato !== "APERTA" && richiesta.stato !== "CONSEGNATA") return json({ error: "Lo studio ha già chiuso questa richiesta: ricarica la pagina." }, 409);
    folderId = richiesta.folderId ?? (await cartellaDaSmistare(clientId));
  } else if (!staff && !folderId) {
    return json({ error: "Scegli una cartella in cui caricare i documenti." }, 400);
  }

  if (folderId && !requestId) {
    const folder = await prisma.documentFolder.findUnique({ where: { id: folderId }, select: { id: true, clientId: true, clientePuoCaricare: true, nome: true } });
    if (!folder || folder.clientId !== clientId) return json({ error: "Cartella non trovata." }, 404);
    if (!staff) {
      if (!(await isFolderVisibleToClient(folder.id))) return json({ error: "Cartella non trovata." }, 404);
      if (!folder.clientePuoCaricare) return json({ error: "In questa cartella non è possibile caricare documenti: contatta lo studio." }, 403);
    }
  }

  const files = formData.getAll("files").filter((f): f is File => f instanceof File && f.size >= 0 && !!f.name);
  if (files.length === 0) return json({ error: "Nessun file selezionato." }, 400);
  if (files.length > MAX_FILES_PER_UPLOAD) return json({ error: `Puoi caricare al massimo ${MAX_FILES_PER_UPLOAD} file per volta.` }, 400);

  for (const f of files) {
    if (f.size <= 0) return json({ error: `Il file "${f.name}" è vuoto.` }, 400);
    if (f.size > max) return json({ error: `Il file "${f.name}" supera la dimensione massima di ${formatBytes(max)}.` }, 413);
    if (!isAllowedFilename(f.name)) return json({ error: `Il tipo di file "${f.name}" non è consentito.` }, 400);
  }

  const daCliente = user.ruolo === "CLIENTE";
  const created: DocumentWithRefs[] = [];
  const falliti: string[] = [];
  // Ogni file viene salvato indipendentemente: un errore su uno non blocca gli altri e non lascia file orfani su disco.
  for (const f of files) {
    let storagePath: string | null = null;
    try {
      const data = Buffer.from(await f.arrayBuffer());
      storagePath = await saveUpload({ clientId, originalName: f.name, data });
      const doc = await prisma.document.create({
        data: {
          clientId,
          folderId,
          nome: f.name.slice(0, 255),
          mimeType: guessMimeType(f.name, f.type),
          size: data.length,
          storagePath,
          uploadedById: user.id,
          daCliente,
          note,
          requestId,
        },
        include: DOCUMENT_INCLUDE,
      });
      created.push(doc);
    } catch (e) {
      console.error(`[documenti/upload] salvataggio di "${f.name}" fallito:`, e);
      falliti.push(f.name);
      if (storagePath) await deleteUpload(storagePath).catch((err) => console.error("[documenti/upload] pulizia file orfano fallita:", err));
    }
  }
  if (created.length === 0) return json({ error: "Errore durante il salvataggio dei file. Riprova.", falliti }, 500);

  await audit({
    userId: user.id,
    azione: daCliente ? "DOCUMENTO_CARICATO_CLIENTE" : "DOCUMENTO_CARICATO",
    entita: "Document",
    entitaId: created.length === 1 ? created[0]!.id : null,
    dettagli: { clientId, folderId, files: created.map((d) => ({ id: d.id, nome: d.nome, size: d.size })), note, ...(requestId ? { requestId } : {}) },
  });

  if (daCliente && requestId) {
    // la richiesta passa a «consegnata» e avvisa chi l'ha fatta e il referente: basta quell'avviso
    await consegnaRichiesta(requestId, { id: user.id, nome: user.nome }, created, note);
    revalidatePath("/documenti/richieste");
    revalidatePath("/documenti");
    revalidatePath("/dashboard");
  } else if (daCliente) {
    const nomi = created.map((d) => d.nome);
    const elenco = nomi.slice(0, 5).join(", ") + (nomi.length > 5 ? ` e altri ${nomi.length - 5}` : "");
    const avviso = {
      tipo: "DOCUMENTO_CARICATO",
      titolo: created.length === 1 ? `Nuovo documento da ${client.denominazione}` : `${created.length} nuovi documenti da ${client.denominazione}`,
      corpo: `${user.nome} ha caricato: ${elenco}${note ? ` — «${note}»` : ""}`,
      link: `/clienti/${clientId}?tab=documenti`,
    } as const;
    // Il portale promette che lo studio viene sempre avvisato: senza referente, o con il referente non più
    // attivo (notify non recapita nulla e restituisce null), l'avviso va agli amministratori.
    const alReferente = client.referenteId ? await notify({ userId: client.referenteId, ...avviso }) : null;
    if (!alReferente) await notifyAdmins(avviso);
  }

  revalidatePath(`/clienti/${clientId}`);
  revalidatePath("/portale");
  if (folderId) revalidatePath(`/portale/cartelle/${folderId}`);

  if (falliti.length > 0) {
    return json({ ok: true, documenti: created.map(toDocumentDto), falliti, error: `Non è stato possibile salvare: ${falliti.join(", ")}.` }, 207);
  }
  return json({ ok: true, documenti: created.map(toDocumentDto) }, 201);
}
