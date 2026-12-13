import "server-only";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { conLucchetto } from "@/lib/cron/registro";
import type { OrigineJob } from "@/lib/cron/stato";
import { fetchGmailAttachment } from "@/lib/gmail";
import { parseAttachments } from "@/lib/gmail-parse";
import { cestinaSuDrive } from "@/lib/google/drive";
import { deleteUpload, getMaxUploadBytes, isAllowedFilename, saveUpload } from "@/lib/storage";
import { ALLEGATI, DA_SMISTARE, NOME_DA_SMISTARE, daSalvareAncora, motivoEsclusione } from "@/lib/allegati-filtro";

export { ALLEGATI, DA_SMISTARE, NOME_DA_SMISTARE };

/**
 * Allegati delle email salvati da soli tra i documenti del cliente.
 *
 * Quando un'email ricevuta ha un cliente (riconosciuto all'arrivo o associato a mano), i suoi allegati
 * finiscono nella cartella «Da smistare» di quel cliente: una cartella riservata allo studio, creata alla
 * prima occorrenza, da cui qualcuno li sposta poi nella cartella giusta. Nulla arriva da solo in una
 * cartella che il cliente vede nel portale.
 *
 * Lo stato sta sull'email (EmailMessage.allegatiStato):
 *   null        non previsto: posta inviata, senza allegati, oppure già associata quando la casella è
 *               stata collegata (un mese di posta vecchia non deve riversarsi tra i documenti)
 *   DA_SALVARE  da fare appena l'email ha un cliente
 *   SALVATI     fatto (anche quando non c'era niente che valesse la pena salvare)
 *   ERRORE      tre tentativi falliti: resta il pulsante «Salva tra i documenti» dell'email
 *
 * I documenti creati così hanno `automatico = true`: finché restano in «Da smistare» seguono
 * l'associazione dell'email (se l'email passa a un altro cliente vengono ritirati e salvati per il nuovo);
 * una volta spostati in un'altra cartella sono documenti come gli altri.
 */

const TENTATIVI_MASSIMI = 3;
/** Un solo salvataggio alla volta: l'importazione della posta e un'associazione a mano non si accavallano. */
const LUCCHETTO = "allegati";

export interface EsitoAllegati {
  /** allegati salvati adesso in «Da smistare» */
  salvati: number;
  /** allegati lasciati nell'email: loghi della firma, file tecnici, troppo grandi */
  esclusi: number;
  /** non è riuscito adesso: ci riprova la prossima importazione della posta */
  rimandato?: boolean;
}

const NIENTE: EsitoAllegati = { salvati: 0, esclusi: 0 };

/** La cartella «Da smistare» del cliente, creata alla prima occorrenza: in cima alle altre, mai visibile al cliente. */
export async function cartellaDaSmistare(clientId: string): Promise<string> {
  const cerca = () => prisma.documentFolder.findFirst({ where: { clientId, sistema: DA_SMISTARE }, select: { id: true } });
  const esistente = await cerca();
  if (esistente) return esistente.id;
  const prima = await prisma.documentFolder.aggregate({ where: { clientId, parentId: null }, _min: { ordine: true } });
  try {
    const creata = await prisma.documentFolder.create({
      data: {
        clientId,
        nome: NOME_DA_SMISTARE,
        descrizione: "Allegati arrivati per email e salvati da soli: da spostare nella cartella giusta. Il cliente non la vede.",
        visibileCliente: false,
        clientePuoCaricare: false,
        ordine: (prima._min.ordine ?? 0) - 1,
        sistema: DA_SMISTARE,
      },
      select: { id: true },
    });
    return creata.id;
  } catch (e) {
    // creata nel frattempo da un'altra richiesta: l'unicità (cliente, sistema) ne lascia passare una sola
    const altra = (e as { code?: string }).code === "P2002" ? await cerca() : null;
    if (altra) return altra.id;
    throw e;
  }
}

/**
 * Salva in «Da smistare» gli allegati di un'email che ha un cliente ed è in attesa (DA_SALVARE).
 * Non lancia mai: un allegato che non si scarica non deve fermare né l'importazione della posta né
 * l'associazione fatta da una persona. `autoreId` è chi ha associato l'email, null se è arrivata già associata.
 */
export async function archiviaAllegati(emailId: string, opts: { autoreId?: string | null; origine?: OrigineJob } = {}): Promise<EsitoAllegati> {
  try {
    const r = await conLucchetto(LUCCHETTO, opts.origine ?? "MANUALE", () => archivia(emailId, opts.autoreId ?? null));
    return r.preso ? r.risultato : { ...NIENTE, rimandato: true };
  } catch (e) {
    console.error("[allegati] salvataggio automatico fallito:", (e as Error).message ?? e);
    return { ...NIENTE, rimandato: true };
  }
}

async function archivia(emailId: string, autoreId: string | null): Promise<EsitoAllegati> {
  const email = await prisma.emailMessage.findUnique({
    where: { id: emailId },
    select: { id: true, accountId: true, gmailId: true, clientId: true, taskId: true, attachments: true, allegatiStato: true, allegatiTentativi: true },
  });
  if (!email?.clientId || email.allegatiStato !== ALLEGATI.DA_SALVARE) return NIENTE;
  const clientId = email.clientId;
  const max = getMaxUploadBytes();
  const tutti = parseAttachments(email.attachments);
  const buoni = tutti.filter((a) => motivoEsclusione(a, { maxBytes: max, tipoConsentito: isAllowedFilename }) === null);
  const esito: EsitoAllegati = { salvati: 0, esclusi: tutti.length - buoni.length };
  const creati: { id: string; nome: string; storagePath: string }[] = [];

  try {
    // quel che è già tra i documenti del cliente per questa email (salvato a mano, o da un tentativo
    // interrotto a metà) non si salva una seconda volta
    const presenti = buoni.length ? await prisma.document.findMany({ where: { emailId: email.id, clientId }, select: { nome: true } }) : [];
    const daSalvare = daSalvareAncora(buoni, presenti.map((d) => d.nome));
    if (daSalvare.length) {
      const folderId = await cartellaDaSmistare(clientId);
      for (const a of daSalvare) {
        const data = await fetchGmailAttachment(email.accountId, email.gmailId, a.attachmentId, { partId: a.partId, filename: a.filename, size: a.size });
        if (data.length > max) {
          esito.esclusi++;
          continue;
        }
        const storagePath = await saveUpload({ clientId, originalName: a.filename, data });
        // se la riga non si crea, il file appena scritto non deve restare sul disco senza documento
        const doc = await prisma.document
          .create({
            data: {
              clientId,
              folderId,
              nome: a.filename,
              mimeType: a.mimeType || "application/octet-stream",
              size: data.length,
              storagePath,
              uploadedById: null,
              emailId: email.id,
              taskId: email.taskId,
              automatico: true,
            },
            select: { id: true },
          })
          .catch(async (e: unknown) => {
            await deleteUpload(storagePath).catch(() => {});
            throw e;
          });
        creati.push({ id: doc.id, nome: a.filename, storagePath });
      }
    }
    // fatto, purché nel frattempo l'email non abbia cambiato cliente: in quel caso quel che è stato
    // appena salvato è finito dal cliente sbagliato e va tolto (ci ripensa il prossimo giro)
    const chiusa = await prisma.emailMessage.updateMany({ where: { id: email.id, clientId, allegatiStato: ALLEGATI.DA_SALVARE }, data: { allegatiStato: ALLEGATI.SALVATI } });
    if (chiusa.count === 0) {
      await eliminaDocumenti(creati);
      return { ...NIENTE, rimandato: true };
    }
    esito.salvati = creati.length;
  } catch (e) {
    console.error(`[allegati] email ${email.id}:`, (e as Error).message ?? e);
    // quel che è stato salvato prima dell'errore resta: al prossimo tentativo non viene rifatto
    esito.salvati = creati.length;
    esito.rimandato = true;
    const tentativi = email.allegatiTentativi + 1;
    await prisma.emailMessage
      .updateMany({ where: { id: email.id, allegatiStato: ALLEGATI.DA_SALVARE }, data: { allegatiTentativi: tentativi, allegatiStato: tentativi >= TENTATIVI_MASSIMI ? ALLEGATI.ERRORE : ALLEGATI.DA_SALVARE } })
      .catch(() => {});
  }

  if (creati.length) {
    await audit({
      userId: autoreId,
      azione: "EMAIL_ALLEGATI_ARCHIVIATI",
      entita: "EmailMessage",
      entitaId: email.id,
      dettagli: { clientId, salvati: creati.map((c) => c.nome), esclusi: esito.esclusi },
    });
  }
  return esito;
}

async function eliminaDocumenti(documenti: { id: string; storagePath: string }[]) {
  for (const d of documenti) {
    const copia = await prisma.document.findUnique({ where: { id: d.id }, select: { driveFileId: true } });
    await prisma.document.delete({ where: { id: d.id } }).catch(() => {});
    await cestinaSuDrive(copia?.driveFileId);
    await deleteUpload(d.storagePath).catch((e) => console.error("[allegati] eliminazione file fallita:", e));
  }
}

/**
 * L'email non è più di `clientId`: gli allegati salvati da soli che sono ancora nella sua «Da smistare»
 * vengono tolti (i documenti di un cliente non restano nell'archivio di un altro) e l'email torna in
 * attesa, così verranno salvati per il prossimo cliente a cui sarà associata. Quelli che qualcuno ha
 * già spostato in un'altra cartella restano dove sono: è stata una scelta di una persona.
 */
export async function ritiraAllegati(emailId: string, clientId: string, autoreId: string | null): Promise<number> {
  try {
    const documenti = await prisma.document.findMany({
      where: { emailId, clientId, automatico: true, folder: { sistema: DA_SMISTARE } },
      select: { id: true, nome: true, storagePath: true },
    });
    await eliminaDocumenti(documenti);
    await prisma.emailMessage.updateMany({ where: { id: emailId, allegatiStato: { not: null } }, data: { allegatiStato: ALLEGATI.DA_SALVARE, allegatiTentativi: 0 } });
    if (documenti.length) {
      await audit({
        userId: autoreId,
        azione: "EMAIL_ALLEGATI_RITIRATI",
        entita: "EmailMessage",
        entitaId: emailId,
        dettagli: { clientId, ritirati: documenti.map((d) => d.nome) },
      });
    }
    return documenti.length;
  } catch (e) {
    console.error("[allegati] ritiro fallito:", (e as Error).message ?? e);
    return 0;
  }
}

/**
 * Da chiamare dopo ogni cambio di associazione di un'email (a mano, in gruppo, creando un'attività):
 * ritira gli allegati dal cliente di prima e li salva per quello nuovo.
 */
export async function allegatiDopoAssociazione(emailId: string, cambio: { da: string | null; a: string | null }, autoreId: string | null): Promise<EsitoAllegati> {
  if (cambio.da && cambio.da !== cambio.a) await ritiraAllegati(emailId, cambio.da, autoreId);
  if (!cambio.a) return NIENTE;
  return archiviaAllegati(emailId, { autoreId });
}

/**
 * Riprende le email rimaste in attesa (un allegato che non si è scaricato, un salvataggio rimandato
 * perché ce n'era un altro in corso). La chiama l'importazione della posta, casella per casella.
 */
export async function archiviaAllegatiInSospeso(opts: { accountId?: string; limite?: number; origine?: OrigineJob } = {}): Promise<{ email: number; salvati: number }> {
  const inSospeso = await prisma.emailMessage.findMany({
    where: { allegatiStato: ALLEGATI.DA_SALVARE, clientId: { not: null }, ...(opts.accountId ? { accountId: opts.accountId } : {}) },
    select: { id: true },
    orderBy: [{ receivedAt: "asc" }, { id: "asc" }],
    take: opts.limite ?? 20,
  });
  let salvati = 0;
  for (const e of inSospeso) salvati += (await archiviaAllegati(e.id, { origine: opts.origine ?? "CRON" })).salvati;
  return { email: inSospeso.length, salvati };
}

/** «2 allegati in «Da smistare»», per gli avvisi e i messaggi di conferma; vuoto se non ne è stato salvato nessuno. */
export function fraseAllegati(esito: EsitoAllegati): string {
  if (esito.salvati === 0) return "";
  return `${esito.salvati === 1 ? "1 allegato salvato" : `${esito.salvati} allegati salvati`} in «${NOME_DA_SMISTARE}»`;
}
