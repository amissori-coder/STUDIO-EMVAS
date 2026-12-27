"use server";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { AuthError, requireAdminAction, requireStaffAction } from "@/lib/auth/guards";
import { eliminaBozza, mandaSulSito } from "@/lib/bozze-circolari";
import { attivaCircolari, leggiImpostazioni, provaCircolare, riprovaEmail, salvaScelte, spegniCircolari } from "@/lib/circolari";
import { circolariRegistrate } from "@/lib/cron/jobs";
import { conLucchetto } from "@/lib/cron/registro";
import { pulisciTesto } from "@/lib/circolari-testo";
import { postaConfigurata } from "@/lib/mailer";
import { sitoCollegato, spiegaErroreSito } from "@/lib/sito";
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
    const scelte = { conferma: formData.get("conferma") === "1", senzaAccesso: formData.get("senzaAccesso") === "on", iscritti: formData.get("iscritti") === "on" };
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
    if (!(await postaConfigurata())) return { error: "La posta in uscita non è configurata." };
    const c = await prisma.circolare.findUnique({ where: { id: idValido.parse(id) }, select: { id: true, titolo: true } });
    if (!c) return { error: "Circolare non trovata." };
    await audit({ userId: user.id, azione: "CIRCOLARE_EMAIL_RIPROVATE", entita: "Circolare", entitaId: c.id, dettagli: { titolo: c.titolo } });
    after(() => conLucchetto(`circolare-email:${c.id}`, "MANUALE", () => riprovaEmail(c.id)).then(() => undefined, (e) => console.error("[circolari] email riprovate:", e)));
    return fatto("Riprovo le email non partite: ricarica la pagina fra un minuto per vedere l'esito.");
  } catch (e) {
    return errore(e, "Non è stato possibile riprovare.");
  }
}

// ---------------------------------------------------------------------------
// Circolari preparate da un PDF
// ---------------------------------------------------------------------------
const bozzaSchema = z.object({
  titolo: z.string().trim().min(5, "Scrivi il titolo.").max(200, "Titolo troppo lungo: massimo 200 caratteri."),
  numero: z.number().int().min(1).max(999).nullable(),
  introduzione: z.string().trim().max(600, "Introduzione troppo lunga: massimo 600 caratteri."),
  html: z.string().max(2_000_000),
});
export type DatiBozza = z.input<typeof bozzaSchema>;

export interface EsitoBozza extends CircolariState {
  /** l'articolo è stato cambiato sul sito dopo l'ultimo invio: serve una conferma per scriverci sopra */
  modificataSulSito?: boolean;
}

/** `invio`: null = salva qui; "bozza" = da rivedere in WordPress; "pubblica" = visibile a tutti. */
export async function salvaBozzaAction(id: string, dati: DatiBozza, invio: null | "bozza" | "pubblica", sovrascrivi = false): Promise<EsitoBozza> {
  try {
    const user = invio ? await requireAdminAction() : await requireStaffAction();
    const letti = bozzaSchema.safeParse(dati);
    if (!letti.success) return { error: letti.error.issues[0]?.message ?? "Dati non validi." };
    const d = { ...letti.data, html: pulisciTesto(letti.data.html) };
    if (invio && d.introduzione.length < 40) return { error: "Scrivi l'introduzione: due righe con parole tue. È quello che si legge su Google e nell'email ai clienti." };
    if (invio && d.html.length < 100) return { error: "Il testo è vuoto." };
    const b = await prisma.bozzaCircolare.update({ where: { id: idValido.parse(id) }, data: d });
    if (!invio) return fatto("Salvato.");
    if (!(await sitoCollegato())) return { error: "Il sito non è collegato: collegalo da Contatti, scheda Collegamenti." };
    // stesso lucchetto per due clic insieme: non devono nascere due articoli
    const r = await conLucchetto(`bozza-circolare:${b.id}`, "MANUALE", () => mandaSulSito(b.id, { pubblica: invio === "pubblica", sovrascrivi: sovrascrivi === true }));
    if (!r.preso) return { error: "La sto già mandando al sito: aspetta un momento." };
    if (!r.risultato.ok) return { modificataSulSito: true };
    await audit({ userId: user.id, azione: invio === "pubblica" ? "CIRCOLARE_PUBBLICATA" : "CIRCOLARE_IN_BOZZA_SUL_SITO", entita: "BozzaCircolare", entitaId: b.id, dettagli: { titolo: d.titolo, link: r.risultato.link } });
    if (invio === "pubblica") {
      const { attiviDal } = await leggiImpostazioni();
      // entra subito nell'elenco; gli avvisi seguono le regole di sempre (un quarto d'ora, di giorno, o dopo conferma)
      if (attiviDal) after(() => circolariRegistrate("MANUALE", true).then(() => undefined, (e) => console.error("[circolari] ricerca dopo la pubblicazione:", e)));
      return fatto(attiviDal ? "Pubblicata sul sito. Gli avvisi seguono le scelte della pagina Circolari." : "Pubblicata sul sito. Gli avvisi ai clienti sono spenti: nessuno riceve nulla.");
    }
    return fatto("È sul sito in bozza: la vedi in WordPress, fra gli articoli. Nessuno la vede finché non la pubblichi.");
  } catch (e) {
    if (e instanceof AuthError) return { error: e.message };
    console.error("[circolari] bozza:", e);
    return { error: invio ? `Testo salvato, ma non è arrivato al sito. ${spiegaErroreSito(e)}` : "Non è stato possibile salvare." };
  }
}

/** Toglie la bozza dalla piattaforma. Se era già sul sito, l'articolo resta dov'è. */
export async function eliminaBozzaAction(id: string): Promise<CircolariState> {
  try {
    const user = await requireStaffAction();
    const b = await prisma.bozzaCircolare.findUnique({ where: { id: idValido.parse(id) }, select: { creataDaId: true } });
    if (!b) return { error: "Bozza non trovata." };
    if (b.creataDaId !== user.id) await requireAdminAction();
    const tolta = await eliminaBozza(id);
    await audit({ userId: user.id, azione: "BOZZA_CIRCOLARE_ELIMINATA", entita: "BozzaCircolare", entitaId: id, dettagli: { titolo: tolta.titolo } });
    return fatto("Bozza eliminata.");
  } catch (e) {
    return errore(e, "Non è stato possibile eliminare la bozza.");
  }
}
