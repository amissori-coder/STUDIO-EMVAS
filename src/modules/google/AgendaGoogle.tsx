import { CalendarDays, Video } from "lucide-react";
import { Card, CardHeader } from "@/components/ui/Card";
import { agendaGoogle, type EventoAgenda } from "@/lib/google/calendario";
import { formatDate, toDateInputValue } from "@/lib/utils";

function giornoDi(e: EventoAgenda) {
  return e.giornoIntero ? e.inizio : toDateInputValue(new Date(e.inizio));
}

function orario(e: EventoAgenda) {
  if (e.giornoIntero) return "Tutto il giorno";
  return `${formatDate(new Date(e.inizio), "HH:mm")} – ${formatDate(new Date(e.fine), "HH:mm")}`;
}

/**
 * Impegni di oggi e domani dal Google Calendar dell'utente (calendario principale).
 * Non mostra nulla se «Calendar e Meet» non è attivo; se Google non risponde lo dice senza rompere la pagina.
 */
export async function AgendaGoogle({ userId }: { userId: string }) {
  const { attivo, eventi, errore } = await agendaGoogle(userId);
  if (!attivo) return null;
  const oggi = toDateInputValue(new Date());
  const gruppi = [
    { titolo: "Oggi", eventi: eventi.filter((e) => giornoDi(e) <= oggi) },
    { titolo: "Domani", eventi: eventi.filter((e) => giornoDi(e) > oggi) },
  ].filter((g) => g.eventi.length > 0);

  return (
    <Card>
      <CardHeader
        title={
          <span className="inline-flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-slate-500" /> Agenda Google
          </span>
        }
        description="I tuoi impegni di oggi e domani."
        actions={
          <a href="https://calendar.google.com/" target="_blank" rel="noreferrer" className="inline-flex min-h-10 items-center text-[13px] font-medium text-slate-600 hover:text-slate-900 hover:underline lg:min-h-8">
            Apri Calendar
          </a>
        }
      />
      {errore ? (
        <p className="px-4 py-3 text-[13px] text-slate-500">Google Calendar non risponde in questo momento: riprova tra poco.</p>
      ) : gruppi.length === 0 ? (
        <p className="px-4 py-3 text-[13px] text-slate-500">Nessun impegno in agenda oggi e domani.</p>
      ) : (
        <div className="pb-1">
          {gruppi.map((g) => (
            <div key={g.titolo}>
              <p className="border-y border-slate-100 bg-slate-50/70 px-4 py-1.5 etichetta">{g.titolo}</p>
              <ul className="divide-y divide-slate-100">
                {g.eventi.map((e) => (
                  <li key={e.id} className="flex items-center gap-3 px-4 py-2.5">
                    <div className="min-w-0 flex-1">
                      {e.link ? (
                        <a href={e.link} target="_blank" rel="noreferrer" className="block truncate text-[13px] font-medium text-slate-900 hover:underline">
                          {e.titolo}
                        </a>
                      ) : (
                        <p className="truncate text-[13px] font-medium text-slate-900">{e.titolo}</p>
                      )}
                      <p className="tabular truncate text-xs text-slate-500">
                        {orario(e)}
                        {e.luogo ? ` · ${e.luogo}` : ""}
                      </p>
                    </div>
                    {e.meet && (
                      <a href={e.meet} target="_blank" rel="noreferrer" className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-full border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-800 hover:border-slate-400">
                        <Video className="h-3.5 w-3.5" /> Meet
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
