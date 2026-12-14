import Link from "next/link";
import { Building2, CalendarClock, Hand, Hourglass, ListChecks } from "lucide-react";
import { Badge, PRIORITA_COLOR, STATO_TASK_COLOR } from "@/components/ui/Badge";
import { Avatar } from "@/components/ui/Avatar";
import { buttonClasses } from "@/components/ui/Button";
import { PRIORITA_TASK, STATI_TASK } from "@/lib/constants";
import { cn, describeDeadline, formatDate } from "@/lib/utils";
import { ATTESA_BREVE, daQuanto, isTaskAperta, isTaskScaduta, puntoDellaPratica, type TaskListItem } from "@/modules/attivita/lib";
import { prendiInCaricoRapida } from "@/modules/attivita/actions";
import { CompletaAttivita } from "@/modules/attivita/CompletaAttivita";

/**
 * Riga/card di un'attività con azioni rapide (form inline con server action).
 * Utilizzabile in elenchi sia nella pagina Attività sia nella scheda cliente.
 */
export function TaskRow({
  task,
  userId,
  showClient = true,
  showDate = true,
  compact = false,
}: {
  task: TaskListItem;
  userId: string;
  showClient?: boolean;
  showDate?: boolean;
  compact?: boolean;
}) {
  const aperta = isTaskAperta(task.stato);
  const scaduta = isTaskScaduta(task);
  const miaInCorso = task.assigneeId === userId && task.stato === "IN_CORSO";
  const punto = puntoDellaPratica(task);

  return (
    <li data-riga className="flex flex-col gap-2 bg-white px-3 py-2 focus-within:bg-slate-50 sm:flex-row sm:items-center sm:gap-4 sm:px-4">
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-2">
          <Link
            href={`/attivita/${task.id}`}
            data-riga-fuoco
            className={cn("min-w-0 flex-1 text-[13px] font-medium text-slate-900 hover:text-slate-950 hover:underline", !aperta && "text-slate-500 line-through decoration-slate-300")}
          >
            {task.titolo}
          </Link>
          {task.assignee ? (
            <Avatar nome={task.assignee.nome} colore={task.assignee.colore} size="xs" className="mt-0.5 sm:hidden" />
          ) : null}
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
          {showClient && task.client && (
            <Link href={`/clienti/${task.client.id}`} className="inline-flex items-center gap-1 hover:text-slate-950 hover:underline">
              <Building2 className="h-3.5 w-3.5" />
              <span className="truncate">{task.client.denominazione}</span>
            </Link>
          )}
          {showDate && (
            <span className={cn("inline-flex items-center gap-1", scaduta && "font-medium text-red-600")}>
              <CalendarClock className="h-3.5 w-3.5" />
              {formatDate(task.scadenza)}
              {aperta ? <span>· {describeDeadline(task.scadenza)}</span> : task.completatoAt ? <span>· completata il {formatDate(task.completatoAt)}</span> : null}
            </span>
          )}
          {punto && (
            <span className="inline-flex items-center gap-1 text-slate-700">
              <ListChecks className="h-3.5 w-3.5" />
              {punto}
            </span>
          )}
          {task.template && !compact && <span className="hidden sm:inline">{task.template.nome}</span>}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
        {/* lo stato e la priorità si scrivono solo quando dicono qualcosa: «Da fare» e «Media» sono la norma */}
        {task.stato !== "DA_FARE" && <Badge color={STATO_TASK_COLOR[task.stato]}>{STATI_TASK[task.stato as keyof typeof STATI_TASK] ?? task.stato}</Badge>}
        {aperta && task.attesa !== "STUDIO" && (
          <Badge color="yellow">
            <Hourglass className="h-3 w-3" /> {ATTESA_BREVE[task.attesa] ?? task.attesa} {daQuanto(task.attesaDal)}
          </Badge>
        )}
        {task.priorita !== "MEDIA" && <Badge color={PRIORITA_COLOR[task.priorita]}>{PRIORITA_TASK[task.priorita as keyof typeof PRIORITA_TASK] ?? task.priorita}</Badge>}
        {task.assignee ? (
          // wrapper: la classe base `inline-flex` di Avatar prevarrebbe su `hidden`
          <span className="hidden sm:inline-flex">
            <Avatar nome={task.assignee.nome} colore={task.assignee.colore} size="xs" />
          </span>
        ) : (
          <span className="hidden text-xs text-slate-400 sm:inline">Non assegnata</span>
        )}
        <div className="ml-auto flex items-center gap-1 sm:ml-0">
          {aperta && !miaInCorso && (
            <form action={prendiInCaricoRapida}>
              <input type="hidden" name="id" value={task.id} />
              <button type="submit" className={buttonClasses({ variant: "ghost", size: "sm", className: "h-10 sm:h-8" })} title="Prendi in carico">
                <Hand className="h-4 w-4" />
                <span className="sm:sr-only lg:not-sr-only">In carico</span>
              </button>
            </form>
          )}
          <CompletaAttivita id={task.id} titolo={task.titolo} aperta={aperta} />
        </div>
      </div>
    </li>
  );
}
