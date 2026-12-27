"use server";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { AuthError, requireAdminAction } from "@/lib/auth/guards";
import { attivaCircolari, leggiImpostazioni, provaCircolare, riprovaEmail, salvaScelte, spegniCircolari } from "@/lib/circolari";
import { circolariRegistrate } from "@/lib/cron/jobs";
import { conLucchetto } from "@/lib/cron/registro";
import { isMailerConfigured } from "@/lib/mailer";
import { conta } from "@/lib/utils";

export interface CircolariState {
  ok?: boolean;
  error?: string;
  message?: string;
  nonce?: number;
}

const SITO_MUTO = "Il sito dello studio non risponde o ha dato un errore: riprova fra qualche minuto.";

function fatto(message: string): CircolariState {
  revalidatePath("/circolari");
  return { ok: true, message, nonce: Date.now() };
}

function errore(e: unknown, testo: string): CircolariState {
  if (e instanceof AuthError) return { error: e.message };
  console.error("[circolari]", e);
  return { error: testo };
}

/** L'invio può durare minuti: parte dopo la risposta, e chi ha premuto il pulsante non aspetta. */
function inSottofondo() {
  after(() => circolariRegistrate("MANUALE").then(() => undefined, (e) => console.error("[circolari] invio chiesto a mano:", e)));
}

export async function attivaCircolariAction(): Promise<CircolariState> {
  try {
    const user = await requireAdminAction();
    const n = await attivaCircolari();
    await audit({ userId: user.id, azione: "CIRCOLARI_ATTIVATE", entita: "Circolare" });
    revalidatePath("/portale", "layout");
    return fatto(`Avvisi accesi: varranno per le circolari che pubblichi da adesso. ${conta(n, "circolare già sul sito è entrata", "circolari già sul sito sono entrate")} nell'elenco, senza avvisare nessuno.`);
  } catch (e) {
    return errore(e, SITO_MUTO);
  }
}

export async function spegniCircolariAction(): Promise<CircolariState> {
  try {
    const user = await requireAdminAction();
    await spegniCircolari();
    await audit({ userId: user.id, azione: "CIRCOLARI_SPENTE", entita: "Circolare" });
    revalidatePath("/portale", "layout");
    return fatto("Avvisi spenti: i clienti non riceveranno più le circolari finché non li riaccendi.");
  } catch (e) {
    return errore(e, "Non è stato possibile spegnere gli avvisi.");
  }
}

export async function salvaScelteAction(_prev: CircolariState, formData: FormData): Promise<CircolariState> {
  try {
    const user = await requireAdminAction();
    const scelte = { conferma: formData.get("conferma") === "1", senzaAccesso: formData.get("senzaAccesso") === "on" };
    await salvaScelte(scelte);
    await audit({ userId: user.id, azione: "CIRCOLARI_SCELTE", entita: "Circolare", dettagli: scelte });
    return fatto("Scelte salvate.");
  } catch (e) {
    return errore(e, "Non è stato possibile salvare le scelte.");
  }
}

export async function controllaAdessoAction(): Promise<CircolariState> {
  try {
    await requireAdminAction();
    const r = await circolariRegistrate("MANUALE", true);
    if (!r.eseguito) return { error: r.motivo };
    const n = r.risultato.nuove;
    return fatto(n === 0 ? "Nessuna circolare nuova sul sito." : n === 1 ? "C'è una circolare nuova: è nell'elenco qui sotto." : `Ci sono ${n} circolari nuove: sono nell'elenco qui sotto.`);
  } catch (e) {
    return errore(e, SITO_MUTO);
  }
}

export async function provaCircolareAction(): Promise<CircolariState> {
  try {
    const user = await requireAdminAction();
    const r = await provaCircolare(user);
    const vie = [r.email ? `per email a ${user.email}` : null, r.telefoni ? "sui dispositivi dove hai attivato le notifiche" : null].filter(Boolean);
    const manca = [
      r.email === null ? "l'email non parte perché la posta in uscita non è configurata" : r.email === false ? "l'email non è partita: controlla i dati della posta in uscita" : null,
      r.telefoni === 0 ? "nessun telefono raggiunto: attiva le notifiche su questo dispositivo dalle Impostazioni" : null,
    ].filter(Boolean);
    if (vie.length === 0) return { error: `Prova non recapitata: ${manca.join("; ")}.` };
    return fatto(`«${r.titolo}» mandata solo a te, ${vie.join(" e ")}.${manca.length ? ` Attenzione: ${manca.join("; ")}.` : ""}`);
  } catch (e) {
    return errore(e, SITO_MUTO);
  }
}

const idValido = z.string().min(1).max(64);

/** Avvisa subito i clienti per una circolare: vale anche per quelle in archivio o da confermare. */
export async function avvisaAdessoAction(id: string): Promise<CircolariState> {
  try {
    const user = await requireAdminAction();
    if (!(await leggiImpostazioni()).attiviDal) return { error: "Gli avvisi sono spenti: accendili prima di mandare una circolare." };
    const c = await prisma.circolare.findUnique({ where: { id: idValido.parse(id) }, select: { id: true, titolo: true } });
    if (!c) return { error: "Circolare non trovata." };
    const r = await prisma.circolare.updateMany({ where: { id: c.id, stato: { in: ["ARCHIVIO", "DA_CONFERMARE", "IN_ATTESA"] } }, data: { stato: "IN_ATTESA", subito: true } });
    if (r.count === 0) return { error: "Questa circolare è già stata inviata, oppure non è più sul sito." };
    await audit({ userId: user.id, azione: "CIRCOLARE_CONFERMATA", entita: "Circolare", entitaId: c.id, dettagli: { titolo: c.titolo } });
    inSottofondo();
    return fatto("Gli avvisi stanno partendo: l'esito compare qui e fra le notifiche.");
  } catch (e) {
    return errore(e, "Non è stato possibile avviare l'invio.");
  }
}

/** Resta nell'area clienti, ma nessuno viene avvisato. Si può sempre cambiare idea con «Avvisa adesso». */
export async function nonAvvisareAction(id: string): Promise<CircolariState> {
  try {
    const user = await requireAdminAction();
    const c = await prisma.circolare.findUnique({ where: { id: idValido.parse(id) }, select: { id: true, titolo: true } });
    if (!c) return { error: "Circolare non trovata." };
    const r = await prisma.circolare.updateMany({ where: { id: c.id, stato: { in: ["DA_CONFERMARE", "IN_ATTESA"] } }, data: { stato: "ARCHIVIO", subito: false } });
    if (r.count === 0) return { error: "Gli avvisi stanno già partendo, o sono già partiti." };
    await audit({ userId: user.id, azione: "CIRCOLARE_SENZA_AVVISO", entita: "Circolare", entitaId: c.id, dettagli: { titolo: c.titolo } });
    return fatto("Nessun avviso per questa circolare. I clienti la trovano comunque nella loro area.");
  } catch (e) {
    return errore(e, "Non è stato possibile annullare gli avvisi.");
  }
}

export async function riprovaEmailAction(id: string): Promise<CircolariState> {
  try {
    const user = await requireAdminAction();
    if (!isMailerConfigured()) return { error: "La posta in uscita non è configurata." };
    const c = await prisma.circolare.findUnique({ where: { id: idValido.parse(id) }, select: { id: true, titolo: true } });
    if (!c) return { error: "Circolare non trovata." };
    await audit({ userId: user.id, azione: "CIRCOLARE_EMAIL_RIPROVATE", entita: "Circolare", entitaId: c.id, dettagli: { titolo: c.titolo } });
    after(() => conLucchetto(`circolare-email:${c.id}`, "MANUALE", () => riprovaEmail(c.id)).then(() => undefined, (e) => console.error("[circolari] email riprovate:", e)));
    return fatto("Riprovo le email non partite: ricarica la pagina fra un minuto per vedere l'esito.");
  } catch (e) {
    return errore(e, "Non è stato possibile riprovare.");
  }
}
