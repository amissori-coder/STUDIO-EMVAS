import "server-only";
import { audit } from "@/lib/audit";
import { checkRateLimit, recordAttempt } from "@/lib/auth/rate-limit";
import { emailRichiestaRicevuta, emailValida } from "@/lib/contatti-regole";
import { prisma } from "@/lib/db";
import { sendEmail } from "@/lib/mailer";
import { notifyAdmins } from "@/lib/notifications";
import { parseDateInput, toDateInputValue } from "@/lib/utils";

/**
 * «Richiedi un appuntamento» del sito: diventa un'attività «Richiamare…» per oggi, senza assegnatario, e un avviso
 * agli amministratori (anche per email). Chi scrive non entra nella rubrica: ha chiesto di essere richiamato, non
 * di ricevere le comunicazioni dello studio. Se ha lasciato la sua email riceve una copia della richiesta.
 */
const ARGOMENTI = ["Fiscale", "Lavoro", "Legale", "Intelligenza artificiale", "Bandi e agevolazioni", "Altro"]; // le voci del modulo in sito/modelli.mjs
const ORA = 3600_000;
const LIMITI = { doppia: { max: 1, ms: ORA / 6 }, provenienza: { max: 5, ms: ORA }, tutti: { max: 60, ms: 24 * ORA }, copia: { max: 2, ms: 24 * ORA } };

/** «copia» dice se a chi ha scritto è partita davvero l'email con la copia della richiesta. */
export type EsitoRichiesta = { ok: true; copia: boolean } | { ok: false; stato: 400 | 429; messaggio: string };

/** «riferimento» è la riga in più che alcune pagine del sito aggiungono da sole, per esempio «Bando: Voucher…». */
export async function riceviRichiesta({ nome, telefono, email: scritta, argomento, riferimento = "", ip }: { nome: string; telefono: string; email: string; argomento: string; riferimento?: string; ip: string }): Promise<EsitoRichiesta> {
  const cifre = telefono.replace(/\D/g, "");
  const email = scritta ? emailValida(scritta) : null;
  if (nome.length < 2) return { ok: false, stato: 400, messaggio: "Scrivete il vostro nome." };
  if (cifre.length < 6 || cifre.length > 15) return { ok: false, stato: 400, messaggio: "Controllate il numero di telefono." };
  if (scritta && !email) return { ok: false, stato: 400, messaggio: "Controllate l’indirizzo email, oppure lasciatelo vuoto." };

  // chi preme due volte «Invia» ha già fatto: stessa risposta, una sola attività
  if (!checkRateLimit(`richiesta:tel:${cifre}`, LIMITI.doppia.max, LIMITI.doppia.ms).ok) return { ok: true, copia: false };
  if (!checkRateLimit(`richiesta:ip:${ip}`, LIMITI.provenienza.max, LIMITI.provenienza.ms).ok || !checkRateLimit("richiesta:tutti", LIMITI.tutti.max, LIMITI.tutti.ms).ok) {
    return { ok: false, stato: 429, messaggio: "Abbiamo già ricevuto troppe richieste da qui. Telefonate in studio." };
  }

  const tema = ARGOMENTI.includes(argomento) ? argomento : "Altro";
  const scadenza = parseDateInput(toDateInputValue(new Date()))!;
  const recapiti = [riferimento && `Riferimento: ${riferimento}`, `Telefono: ${telefono}`, email && `Email: ${email}`].filter(Boolean).join("\n");
  const task = await prisma.task.create({
    data: { titolo: `Richiamare ${nome}`, descrizione: `Ha chiesto un appuntamento dal sito.\nArgomento: ${tema}\n${recapiti}`, scadenza, priorita: "ALTA", giorniPreavviso: 0, anno: scadenza.getFullYear() },
    select: { id: true },
  });
  // si contano solo le richieste arrivate davvero: se il salvataggio fallisce si può riprovare subito
  recordAttempt(`richiesta:tel:${cifre}`, LIMITI.doppia.ms);
  recordAttempt(`richiesta:ip:${ip}`, LIMITI.provenienza.ms);
  recordAttempt("richiesta:tutti", LIMITI.tutti.ms);
  await audit({ userId: null, azione: "RICHIESTA_DAL_SITO", entita: "Task", entitaId: task.id, dettagli: { nome, argomento: tema, ...(riferimento && { riferimento }) } });
  await notifyAdmins({ tipo: "RICHIESTA_SITO", titolo: `${nome} chiede un appuntamento`, corpo: `Argomento: ${tema}\n${recapiti}`, link: `/attivita/${task.id}`, email: true });
  // la copia a chi ha scritto: non più di due al giorno allo stesso indirizzo, perché chi compila può scrivere quello di un altro
  let copia = false;
  if (email && checkRateLimit(`richiesta:copia:${email}`, LIMITI.copia.max, LIMITI.copia.ms).ok) {
    const m = emailRichiestaRicevuta({ nome, argomento: tema, riferimento, telefono });
    copia = await sendEmail({ to: email, subject: m.oggetto, text: m.testo, html: m.html });
    if (copia) recordAttempt(`richiesta:copia:${email}`, LIMITI.copia.ms);
  }
  return { ok: true, copia };
}
