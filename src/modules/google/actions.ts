"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { AuthError, requireAdminAction, requireStaffAction } from "@/lib/auth/guards";
import { audit } from "@/lib/audit";
import { conta, normalizeEmail, parseDateInput } from "@/lib/utils";
import { syncGoogleAccount } from "@/lib/gmail";
import { INFO_SERVIZI, SERVIZI_GOOGLE, haServizio, scopeSenzaServizi, serviziDaScope, type ServizioGoogle } from "@/lib/google/servizi";
import { creaAppuntamento, sincronizzaCalendario, type EsitoSincronizzazione } from "@/lib/google/calendario";
import { sincronizzaContatti } from "@/lib/google/contatti";
import { attivaArchivio, condividiArchivio, disattivaArchivio, sincronizzaArchivio, statoArchivio } from "@/lib/google/drive";
import { inviaEmail } from "@/lib/google/invio";
import { postaInUscita } from "@/lib/mailer";
import { emailVisibile } from "@/modules/email/visibilita";

export interface GoogleState {
  error?: string;
  ok?: boolean;
  message?: string;
  fieldErrors?: Record<string, string>;
  /** collegamenti utili dopo l'operazione (evento creato, stanza Meet) */
  link?: string | null;
  meet?: string | null;
  nonce?: number;
}

function errore(e: unknown, fallback: string): GoogleState {
  if (e instanceof AuthError) return { error: e.message };
  console.error(e);
  return { error: e instanceof Error && e.message ? e.message : fallback };
}

/** Riepilogo in italiano, con l'accordo giusto: «3 scadenze … 2 create», «1 contatto … 1 aggiornato». */
function riepilogo(cosa: [string, string], femminile: boolean, r: EsitoSincronizzazione): string {
  const fine = (n: number) => (femminile ? (n === 1 ? "a" : "e") : n === 1 ? "o" : "i");
  const parti = [
    r.creati ? `${r.creati} creat${fine(r.creati)}` : null,
    r.aggiornati ? `${r.aggiornati} aggiornat${fine(r.aggiornati)}` : null,
    r.eliminati ? `${r.eliminati} rimoss${fine(r.eliminati)}` : null,
  ].filter(Boolean);
  const totale = r.creati + r.aggiornati + r.invariati;
  const testo = parti.length ? `${parti.join(", ")}.` : "Nessuna modifica: era già tutto aggiornato.";
  return `${conta(totale, cosa[0], cosa[1])} su Google. ${testo}${r.parziale ? " Il resto alla prossima sincronizzazione." : ""}`;
}

// ---------------------------------------------------------------------------
// Servizi
// ---------------------------------------------------------------------------
/** Spegne un servizio: la piattaforma smette di usarlo e rimuove ciò che aveva registrato per quel servizio. */
export async function disattivaServizioAction(servizio: string): Promise<GoogleState> {
  try {
    const user = await requireStaffAction();
    const posta = await postaInUscita();
    const parsed = z.enum(SERVIZI_GOOGLE).safeParse(servizio);
    if (!parsed.success) return { error: "Servizio non valido." };
    const s: ServizioGoogle = parsed.data;
    const account = await prisma.googleAccount.findUnique({ where: { userId: user.id } });
    if (!account || !haServizio(account.scope, s)) return { error: "Il servizio non è attivo." };

    // chi spegne la lettura spegne anche l'invio, che ne dipende
    const daSpegnere: ServizioGoogle[] = s === "gmail" ? ["gmail", "invio"] : [s];
    const scope = scopeSenzaServizi(account.scope, daSpegnere);
    let emailRimosse = 0;
    if (s === "drive") {
      const archivio = await statoArchivio();
      if (archivio.accountId === account.id) await disattivaArchivio();
    }
    if (serviziDaScope(scope).length === 0) {
      // nessun servizio rimasto: si scollega l'account (e con lui email importate, eventi e contatti registrati)
      emailRimosse = await prisma.emailMessage.count({ where: { accountId: account.id } });
      await prisma.googleAccount.delete({ where: { id: account.id } });
    } else {
      if (s === "gmail") emailRimosse = (await prisma.emailMessage.deleteMany({ where: { accountId: account.id } })).count;
      await prisma.googleAccount.update({
        where: { id: account.id },
        data: {
          scope,
          ...(s === "gmail" ? { historyId: null, lastSyncAt: null, syncError: null } : {}),
          ...(s === "calendario" ? { calendarSyncAt: null, calendarError: null } : {}),
          ...(s === "contatti" ? { contactsSyncAt: null, contactsError: null } : {}),
        },
      });
    }
    await audit({
      userId: user.id,
      azione: s === "gmail" ? "GMAIL_SCOLLEGATO" : "GOOGLE_SERVIZIO_DISATTIVATO",
      entita: "GoogleAccount",
      entitaId: account.id,
      dettagli: { googleEmail: account.googleEmail, servizio: s, ...(s === "gmail" ? { emailRimosse } : {}) },
    });
    revalidatePath("/impostazioni");
    revalidatePath("/email");
    revalidatePath("/", "layout");
    const nome = INFO_SERVIZI.find((i) => i.chiave === s)?.nome ?? s;
    const nota =
      s === "calendario"
        ? " Il calendario «Studio EMVAS · Scadenze» resta nel tuo Google Calendar: puoi eliminarlo da lì."
        : s === "contatti"
          ? " I contatti già creati restano nella tua rubrica, sotto l'etichetta «Clienti Studio EMVAS»."
          : s === "drive"
            ? " I file già copiati restano su Drive."
            : s === "gmail"
              ? ` Rimosse ${conta(emailRimosse, "email importata", "email importate")}.`
              : "";
    const eraMittente = daSpegnere.includes("invio") && posta?.via === "GMAIL" && posta.userId === user.id;
    return { ok: true, message: `${nome} disattivato.${nota}${eraMittente ? " Le email della piattaforma partivano da qui: finché un amministratore non sceglie un'altra casella in Contatti → Collegamenti, non partono." : ""}`, nonce: Date.now() };
  } catch (e) {
    return errore(e, "Errore durante la disattivazione del servizio.");
  }
}

export async function sincronizzaCalendarioAction(): Promise<GoogleState> {
  try {
    const user = await requireStaffAction();
    const r = await sincronizzaCalendario(user.id);
    revalidatePath("/impostazioni");
    if (!r.ok) return { error: r.errore ?? "Sincronizzazione del calendario non riuscita." };
    return { ok: true, message: riepilogo(["scadenza", "scadenze"], true, r), nonce: Date.now() };
  } catch (e) {
    return errore(e, "Errore durante la sincronizzazione del calendario.");
  }
}

export async function sincronizzaContattiAction(): Promise<GoogleState> {
  try {
    const user = await requireStaffAction();
    const r = await sincronizzaContatti(user.id);
    revalidatePath("/impostazioni");
    if (!r.ok) return { error: r.errore ?? "Sincronizzazione dei contatti non riuscita." };
    return { ok: true, message: riepilogo(["contatto", "contatti"], false, r), nonce: Date.now() };
  } catch (e) {
    return errore(e, "Errore durante la sincronizzazione dei contatti.");
  }
}

// ---------------------------------------------------------------------------
// Archivio su Drive (amministratori)
// ---------------------------------------------------------------------------
export async function attivaArchivioAction(): Promise<GoogleState> {
  try {
    const user = await requireAdminAction();
    const stato = await attivaArchivio(user.id);
    await audit({ userId: user.id, azione: "DRIVE_ARCHIVIO_ATTIVATO", entita: "Setting", entitaId: "google.drive", dettagli: { proprietario: stato.proprietario } });
    revalidatePath("/impostazioni");
    return { ok: true, message: `Archivio creato su Google Drive (${stato.proprietario}). Premi «Copia ora» per la prima copia dei documenti.`, nonce: Date.now() };
  } catch (e) {
    return errore(e, "Errore durante l'attivazione dell'archivio.");
  }
}

export async function sincronizzaArchivioAction(): Promise<GoogleState> {
  try {
    await requireAdminAction();
    const r = await sincronizzaArchivio();
    revalidatePath("/impostazioni");
    revalidatePath("/clienti", "layout");
    if (r.errore) return { error: r.errore };
    const testo = `${conta(r.copiati, "documento copiato", "documenti copiati")} su Drive${r.restanti ? `, ${r.restanti} ancora da copiare` : ""}.`;
    if (r.falliti) return { error: `${testo} ${conta(r.falliti, "copia non riuscita", "copie non riuscite")}: si riprova alla prossima esecuzione.` };
    return { ok: true, message: testo, nonce: Date.now() };
  } catch (e) {
    return errore(e, "Errore durante la copia su Drive.");
  }
}

export async function condividiArchivioAction(): Promise<GoogleState> {
  try {
    const user = await requireAdminAction();
    const r = await condividiArchivio();
    await audit({ userId: user.id, azione: "DRIVE_ARCHIVIO_CONDIVISO", entita: "Setting", entitaId: "google.drive", dettagli: { condivisi: r.condivisi, falliti: r.falliti.length } });
    if (r.falliti.length) return { error: `Condiviso con ${conta(r.condivisi, "collega", "colleghi")}. Non riuscito per: ${r.falliti.join(", ")} (l'indirizzo deve essere un account Google).` };
    return { ok: true, message: r.condivisi ? `Archivio condiviso in sola lettura con ${conta(r.condivisi, "collega", "colleghi")}.` : "Nessun altro collega attivo con cui condividere.", nonce: Date.now() };
  } catch (e) {
    return errore(e, "Errore durante la condivisione dell'archivio.");
  }
}

// ---------------------------------------------------------------------------
// Appuntamento con il cliente (Calendar + Meet)
// ---------------------------------------------------------------------------
const elencoEmail = z
  .string()
  .trim()
  .transform((v) => [...new Set(v.split(/[\s,;]+/).map(normalizeEmail).filter(Boolean))])
  .refine((v) => v.every((e) => z.email().safeParse(e).success), "Uno degli indirizzi non è valido.")
  .refine((v) => v.length <= 20, "Troppi destinatari.");

const appuntamentoSchema = z.object({
  clientId: z.string().min(1),
  titolo: z.string().trim().min(2, "Scrivi un titolo.").max(160),
  giorno: z.string().min(1, "Scegli il giorno."),
  ora: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Scegli l'ora."),
  durata: z.coerce.number().int().min(15).max(480),
  conMeet: z.boolean(),
  invitati: elencoEmail,
  note: z.string().trim().max(2000).optional(),
});

function campi(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  const flat = z.flattenError(error).fieldErrors as Record<string, string[] | undefined>;
  for (const [k, msgs] of Object.entries(flat)) if (msgs?.length) out[k] = msgs[0];
  return out;
}

export async function creaAppuntamentoAction(_prev: GoogleState | null, formData: FormData): Promise<GoogleState> {
  try {
    const user = await requireStaffAction();
    const parsed = appuntamentoSchema.safeParse({
      clientId: formData.get("clientId"),
      titolo: formData.get("titolo"),
      giorno: formData.get("giorno"),
      ora: formData.get("ora"),
      durata: formData.get("durata"),
      conMeet: formData.get("conMeet") === "on",
      invitati: formData.get("invitati") ?? "",
      note: formData.get("note") ?? undefined,
    });
    if (!parsed.success) return { error: "Controlla i campi evidenziati.", fieldErrors: campi(parsed.error) };
    const d = parsed.data;
    const giorno = parseDateInput(d.giorno);
    if (!giorno) return { error: "Controlla i campi evidenziati.", fieldErrors: { giorno: "Data non valida." } };
    const [h, m] = d.ora.split(":").map(Number);
    const inizio = new Date(giorno.getFullYear(), giorno.getMonth(), giorno.getDate(), h, m);
    if (inizio.getTime() < Date.now() - 5 * 60_000) return { error: "Controlla i campi evidenziati.", fieldErrors: { giorno: "L'appuntamento è nel passato." } };
    const client = await prisma.client.findUnique({ where: { id: d.clientId }, select: { id: true, denominazione: true } });
    if (!client) return { error: "Cliente non trovato." };

    const r = await creaAppuntamento(user.id, { clientId: client.id, titolo: d.titolo, inizio, durataMinuti: d.durata, conMeet: d.conMeet, invitati: d.invitati, note: d.note || null });
    await audit({ userId: user.id, azione: "APPUNTAMENTO_CREATO", entita: "Client", entitaId: client.id, dettagli: { titolo: d.titolo, inizio: inizio.toISOString(), meet: d.conMeet, invitati: d.invitati.length } });
    revalidatePath(`/clienti/${client.id}`);
    revalidatePath("/dashboard");
    const inviti = d.invitati.length ? ` Invito inviato a ${conta(d.invitati.length, "persona", "persone")}.` : "";
    return { ok: true, message: `Appuntamento creato nel tuo Google Calendar.${inviti}`, link: r.link, meet: r.meet, nonce: Date.now() };
  } catch (e) {
    return errore(e, "Errore durante la creazione dell'appuntamento.");
  }
}

// ---------------------------------------------------------------------------
// Invio email dalla casella Gmail dell'utente
// ---------------------------------------------------------------------------
const emailSchema = z.object({
  a: elencoEmail.refine((v) => v.length > 0, "Indica almeno un destinatario."),
  cc: elencoEmail,
  oggetto: z.string().trim().min(1, "Scrivi l'oggetto.").max(250),
  testo: z.string().trim().min(1, "Scrivi il messaggio.").max(50_000),
  rispostaA: z.string().optional(),
  clientId: z.string().optional(),
});

export async function inviaEmailAction(_prev: GoogleState | null, formData: FormData): Promise<GoogleState> {
  try {
    const user = await requireStaffAction();
    const parsed = emailSchema.safeParse({
      a: formData.get("a") ?? "",
      cc: formData.get("cc") ?? "",
      oggetto: formData.get("oggetto"),
      testo: formData.get("testo"),
      rispostaA: formData.get("rispostaA") || undefined,
      clientId: formData.get("clientId") || undefined,
    });
    if (!parsed.success) return { error: "Controlla i campi evidenziati.", fieldErrors: campi(parsed.error) };
    const d = parsed.data;
    // si può rispondere solo a un'email che si ha diritto di vedere
    if (d.rispostaA) {
      const visibile = await prisma.emailMessage.findFirst({ where: { AND: [{ id: d.rispostaA }, emailVisibile(user.id)] }, select: { id: true, clientId: true } });
      if (!visibile) return { error: "Email a cui rispondere non trovata." };
      d.clientId = d.clientId ?? visibile.clientId ?? undefined;
    }
    const r = await inviaEmail(user.id, user.nome, { a: d.a, cc: d.cc, oggetto: d.oggetto, testo: d.testo, rispostaA: d.rispostaA ?? null });
    await audit({ userId: user.id, azione: "EMAIL_INVIATA", entita: d.clientId ? "Client" : "GoogleAccount", entitaId: d.clientId ?? r.accountId, dettagli: { a: d.a, oggetto: d.oggetto, risposta: !!d.rispostaA } });
    // l'email inviata rientra con la sincronizzazione: la si avvia subito, senza far attendere l'utente
    void syncGoogleAccount(r.accountId).catch((e) => console.error("[gmail] sincronizzazione dopo l'invio:", e));
    revalidatePath("/email");
    if (d.clientId) revalidatePath(`/clienti/${d.clientId}`);
    return { ok: true, message: `Email inviata a ${d.a.join(", ")} dalla tua casella Gmail.`, nonce: Date.now() };
  } catch (e) {
    return errore(e, "Errore durante l'invio dell'email.");
  }
}
