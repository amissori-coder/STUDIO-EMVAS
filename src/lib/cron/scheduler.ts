import "server-only";
import cron from "node-cron";
import { circolariRegistrate, comunicazioniRegistrate, giornalieriRegistrati, postaRegistrata } from "@/lib/cron/jobs";

const g = globalThis as unknown as { __emvasSchedulerStarted?: boolean };

/** Avvia i job pianificati nel processo del server (una sola volta). */
export function startScheduler() {
  if (g.__emvasSchedulerStarted) return;
  g.__emvasSchedulerStarted = true;
  const tz = process.env.TZ || "Europe/Rome";

  // Ogni giorno alle 07:30: promemoria scadenze + allerta assenze
  cron.schedule(
    "30 7 * * *",
    async () => {
      try {
        const r = await giornalieriRegistrati("CRON");
        console.log("[cron] job giornalieri:", r.eseguito ? r.esito : r.motivo);
      } catch (e) {
        console.error("[cron] errore job giornalieri:", e);
      }
    },
    { timezone: tz },
  );

  // Ogni 10 minuti: sincronizzazione Gmail
  cron.schedule(
    "*/10 * * * *",
    async () => {
      try {
        const r = await postaRegistrata("CRON");
        if (r.eseguito && r.esito !== "OK") console.warn("[cron] sync Gmail:", r.esito);
      } catch (e) {
        console.error("[cron] errore sync Gmail:", e);
      }
    },
    { timezone: tz },
  );

  // Ogni 10 minuti, a metà fra due importazioni della posta: nuove circolari sul sito dello studio
  cron.schedule(
    "5-59/10 * * * *",
    async () => {
      try {
        const r = await circolariRegistrate("CRON");
        if (r.eseguito && (r.risultato.nuove || r.risultato.inviate)) console.log("[cron] circolari:", r.risultato);
      } catch (e) {
        console.error("[cron] errore circolari:", e);
      }
    },
    { timezone: tz },
  );

  // Ogni 10 minuti, appena dopo l'ora tonda (quella che si sceglie di solito): email programmate e iscritti al sito
  cron.schedule(
    "1-59/10 * * * *",
    async () => {
      try {
        const r = await comunicazioniRegistrate("CRON");
        if (r.eseguito && (r.risultato.inviate || r.risultato.erroreIscritti)) console.log("[cron] comunicazioni:", r.risultato);
      } catch (e) {
        console.error("[cron] errore comunicazioni:", e);
      }
    },
    { timezone: tz },
  );

  console.log("[cron] pianificatore avviato (fuso orario " + tz + ")");
}
