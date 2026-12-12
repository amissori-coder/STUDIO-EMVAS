import Link from "next/link";
import { Building2, Check } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { Badge, PRIORITA_COLOR } from "@/components/ui/Badge";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { PRIORITA_TASK } from "@/lib/constants";
import { cn, daysUntil, describeDeadline, formatDate } from "@/lib/utils";
import { ATTESA_BREVE, daQuanto } from "@/modules/attivita/lib";
import { completaTaskDashboardAction } from "@/modules/team/actions";
import type { DashTask } from "@/modules/team/dashboard";

/** Riga compatta di un'attività nella dashboard, con azione rapida "Completa". */
export function DashTaskRow({ task, showAssignee = false, quickComplete = false }: { task: DashTask; showAssignee?: boolean; quickComplete?: boolean }) {
  const diff = daysUntil(task.scadenza);
  const scaduta = diff < 0;
  const oggi = diff === 0;
  return (
    <li className="flex items-center gap-3 px-4 py-2">
      <div className="min-w-0 flex-1">
        <Link href={`/attivita/${task.id}`} className="block truncate text-[13px] font-medium text-slate-900 hover:underline">
          {task.titolo}
        </Link>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
          <span className={cn(scaduta ? "font-medium text-red-700" : oggi ? "font-medium text-slate-900" : "text-slate-600")}>
            {formatDate(task.scadenza)} · {describeDeadline(task.scadenza)}
          </span>
          {task.client && (
            <Link href={`/clienti/${task.client.id}`} className="inline-flex min-w-0 items-center gap-1 hover:underline">
              <Building2 className="h-3 w-3 shrink-0" />
              <span className="truncate">{task.client.denominazione}</span>
            </Link>
          )}
          {task.priorita === "ALTA" && <Badge color={PRIORITA_COLOR.ALTA}>{PRIORITA_TASK.ALTA}</Badge>}
          {task.attesa !== "STUDIO" && (
            <Badge color="yellow">
              {ATTESA_BREVE[task.attesa] ?? task.attesa} {daQuanto(task.attesaDal)}
            </Badge>
          )}
        </div>
      </div>
      {showAssignee &&
        (task.assignee ? <Avatar nome={task.assignee.nome} colore={task.assignee.colore} size="xs" /> : <span className="text-[11px] text-slate-400">Non assegnata</span>)}
      {quickComplete && (
        <form action={completaTaskDashboardAction}>
          <input type="hidden" name="id" value={task.id} />
          <SubmitButton variant="outline" size="sm" title="Segna come completata" aria-label="Segna come completata">
            <Check className="h-4 w-4" />
            <span className="hidden sm:inline">Fatta</span>
          </SubmitButton>
        </form>
      )}
    </li>
  );
}
