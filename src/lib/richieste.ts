import "server-only";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { isMailerConfigured } from "@/lib/mailer";
import { notify, notifyAdmins } from "@/lib/notifications";
import { formatDate, truncate } from "@/lib/utils";
import { daSollecitareDaSola } from "@/lib/richieste-stato";

/**
 * Richieste di documenti dallo studio al cliente: avvisi al cliente, consegna e solleciti automatici.
 * Sta in lib perché la usano il caricamento dei file (API) e le elaborazioni giornaliere; elenchi e
 * azioni dello studio sono in src/modules/richieste.
 */

/** Le persone del cliente che entrano nell'area clienti (attive). */
export async function utentiPortale(clientId: string) {
  return prisma.user.findMany({
    where: { ruolo: "CLIENTE", attivo: true, accessiClienti: { some: { clientId } } },
    select: { id: true, nome: true, email: true, notificaEmail: true },
    orderBy: [{ nome: "asc" }, { id: "asc" }],
  });
}

export interface EsitoAvviso {
  /** persone che vedranno la richiesta entrando nell'area clienti */
  persone: number;
  /** a quante di loro è partita anche un'email (0 se la posta in uscita non è configurata) */
  email: number;
}

/**
 * Avvisa le persone del cliente: la richiesta la vedono comunque entrando nell'area clienti; l'email
 * parte solo se lo studio ha configurato la posta in uscita (SMTP) e la persona non l'ha disattivata.
 */
export async function avvisaCliente(r: { clientId: string; titolo: string; nota: string | null; scadenza: Date | null }, motivo: "nuova" | "sollecito" | "riaperta"): Promise<EsitoAvviso> {
  const persone = await utentiPortale(r.clientId);
  const entro = r.scadenza ? ` entro il ${formatDate(r.scadenza)}` : "";
  const titolo = motivo === "nuova" ? `Lo studio ti chiede: ${truncate(r.titolo, 80)}` : motivo === "sollecito" ? `Promemoria: lo studio aspetta «${truncate(r.titolo, 70)}»` : `Manca ancora qualcosa: ${truncate(r.titolo, 80)}`;
  const corpo = `${motivo === "sollecito" ? "Non abbiamo ancora ricevuto i documenti" : "Ci servono questi documenti"}${entro}.${r.nota ? ` ${truncate(r.nota, 300)}` : ""} Puoi caricarli dall'area clienti.`;
  let recapitati = 0;
  for (const p of persone) if (await notify({ userId: p.id, tipo: "RICHIESTA_DOCUMENTI", titolo, corpo, link: "/portale", email: true })) recapitati++;
  return { persone: recapitati, email: isMailerConfigured() ? persone.filter((p) => p.notificaEmail).length : 0 };
}

/** Detto a chi lavora in studio: chi è stato avvisato davvero, senza promettere un'email che non è partita. */
export function fraseAvviso(e: EsitoAvviso): string {
  if (e.persone === 0) return "Attenzione: questo cliente non ha ancora un accesso al portale, quindi non può vederla.";
  if (e.email === 0) return "Il cliente la vede entrando nel portale (nessuna email: la posta in uscita non è configurata, o il cliente ha disattivato gli avvisi).";
  return e.email === 1 ? "Il cliente è stato avvisato per email e la vede nel portale." : `Avvisate per email ${e.email} persone del cliente; la vedono nel portale.`;
}

/**
 * Il cliente ha caricato dei file per una richiesta (lo chiama l'upload dopo aver creato i documenti):
 * la richiesta passa a CONSEGNATA, l'attività collegata torna allo studio e lo studio viene avvisato
 * (chi l'ha chiesta e il referente; se nessuno dei due è raggiungibile, gli amministratori).
 */
export async function consegnaRichiesta(requestId: string, autore: { id: string; nome: string }, documenti: { nome: string }[], nota: string | null = null) {
  const r = await prisma.documentRequest.findUnique({
    where: { id: requestId },
    select: { id: true, stato: true, titolo: true, clientId: true, createdById: true, taskId: true, client: { select: { denominazione: true, referenteId: true } } },
  });
  if (!r) return;
  // solo se è ancora viva: se lo studio l'ha chiusa mentre il file saliva, resta chiusa (il file è comunque arrivato)
  await prisma.documentRequest.updateMany({ where: { id: r.id, stato: { in: ["APERTA", "CONSEGNATA"] } }, data: { stato: "CONSEGNATA", consegnataAt: new Date() } });
  let attivitaTornata = false;
  // l'attività torna allo studio solo se non ha altre richieste che aspettano ancora il cliente
  if (r.taskId && (await prisma.documentRequest.count({ where: { taskId: r.taskId, stato: "APERTA" } })) === 0) {
    const t = await prisma.task.updateMany({ where: { id: r.taskId, attesa: "CLIENTE" }, data: { attesa: "STUDIO", attesaDal: null } });
    attivitaTornata = t.count > 0;
  }
  await audit({
    userId: autore.id,
    azione: "RICHIESTA_DOCUMENTI_CONSEGNATA",
    entita: "DocumentRequest",
    entitaId: r.id,
    dettagli: { clientId: r.clientId, titolo: r.titolo, files: documenti.map((d) => d.nome), attivitaTornata },
  });
  const nomi = documenti.map((d) => d.nome);
  const elenco = nomi.slice(0, 4).join(", ") + (nomi.length > 4 ? ` e altri ${nomi.length - 4}` : "");
  const avviso = {
    tipo: "RICHIESTA_DOCUMENTI" as const,
    titolo: `${r.client.denominazione} ha risposto a «${truncate(r.titolo, 60)}»`,
    corpo: `${autore.nome} ha caricato: ${elenco}${nota ? ` — «${truncate(nota, 200)}»` : ""}.${attivitaTornata ? " L'attività collegata torna allo studio." : ""} Controlla e chiudi la richiesta.`,
    link: `/clienti/${r.clientId}?tab=documenti`,
  };
  let raggiunti = 0;
  for (const userId of new Set([r.createdById, r.client.referenteId].filter((x): x is string => !!x))) if (await notify({ userId, ...avviso })) raggiunti++;
  if (raggiunti === 0) await notifyAdmins(avviso);
}

/**
 * Solleciti automatici (elaborazione giornaliera): le richieste aperte e scadute da almeno un giorno,
 * al massimo due volte e a distanza di tre giorni. Restituisce quante ne ha sollecitate.
 * Se il cliente non ha nessun accesso al portale non c'è nessuno da sollecitare: il sollecito non si
 * consuma (un avviso non recapitato non conta) e la richiesta resta tra le scadute in Home.
 */
export async function sollecitaRichiesteScadute(adesso = new Date()) {
  const candidate = await prisma.documentRequest.findMany({
    where: { stato: "APERTA", scadenza: { lt: adesso }, client: { attivo: true } },
    select: { id: true, clientId: true, titolo: true, nota: true, scadenza: true, stato: true, solleciti: true, sollecitoAt: true },
    orderBy: [{ scadenza: "asc" }, { id: "asc" }],
    take: 200,
  });
  let sollecitate = 0;
  let senzaAccesso = 0;
  for (const r of candidate) {
    if (!daSollecitareDaSola(r, adesso)) continue;
    if ((await utentiPortale(r.clientId)).length === 0) {
      senzaAccesso++;
      continue;
    }
    // si segna prima di avvisare: se due elaborazioni partissero insieme, una sola trova la riga com'era
    const presa = await prisma.documentRequest.updateMany({ where: { id: r.id, stato: "APERTA", solleciti: r.solleciti }, data: { solleciti: { increment: 1 }, sollecitoAt: adesso } });
    if (presa.count === 0) continue;
    const esito = await avvisaCliente(r, "sollecito");
    await audit({ userId: null, azione: "RICHIESTA_DOCUMENTI_SOLLECITATA", entita: "DocumentRequest", entitaId: r.id, dettagli: { clientId: r.clientId, titolo: r.titolo, automatico: true, ...esito } });
    sollecitate++;
  }
  return { sollecitate, senzaAccesso };
}
