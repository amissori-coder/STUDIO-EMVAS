import { CalendarClock, Video } from "lucide-react";
import { appuntamentiCliente } from "@/lib/google/calendario";
import { formatDate } from "@/lib/utils";

function quando(inizio: string, giornoIntero: boolean) {
  const d = new Date(giornoIntero ? `${inizio}T00:00:00` : inizio);
  return giornoIntero ? formatDate(d, "EEE d MMM") : formatDate(d, "EEE d MMM, HH:mm");
}

/**
 * Prossimi appuntamenti fissati dalla piattaforma con il cliente, letti dal Google Calendar dell'utente.
 * Non mostra nulla se Calendar non è attivo, se non ce ne sono o se Google non risponde.
 */
export async function ProssimiAppuntamenti({ userId, clientId }: { userId: string; clientId: string }) {
  const { attivo, eventi } = await appuntamentiCliente(userId, clientId);
  if (!attivo || eventi.length === 0) return null;
  return (
    <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-brand-100 bg-brand-50/60 px-3.5 py-2.5 text-[13px] text-slate-700">
      <span className="inline-flex items-center gap-1.5 font-medium text-slate-950">
        <CalendarClock className="h-4 w-4" /> {eventi.length === 1 ? "Prossimo appuntamento" : "Prossimi appuntamenti"}
      </span>
      {eventi.slice(0, 3).map((e) => (
        <span key={e.id} className="inline-flex items-center gap-2">
          {e.link ? (
            <a href={e.link} target="_blank" rel="noreferrer" className="hover:underline">
              <span className="font-medium capitalize">{quando(e.inizio, e.giornoIntero)}</span> · {e.titolo}
            </a>
          ) : (
            <span>
              <span className="font-medium capitalize">{quando(e.inizio, e.giornoIntero)}</span> · {e.titolo}
            </span>
          )}
          {e.meet && (
            <a href={e.meet} target="_blank" rel="noreferrer" className="inline-flex min-h-8 items-center gap-1 rounded-md bg-white px-2 text-xs font-medium text-slate-900 ring-1 ring-brand-200 hover:bg-brand-50">
              <Video className="h-3.5 w-3.5" /> Meet
            </a>
          )}
        </span>
      ))}
    </div>
  );
}
