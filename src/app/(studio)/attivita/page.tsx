import type { Metadata } from "next";
import type { Prisma } from "@prisma/client";
import { AlertTriangle, CalendarDays, ListChecks, Plus } from "lucide-react";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth/guards";
import { STATI_TASK_APERTI } from "@/lib/constants";
import { addDays, cn, endOfDayLocal, parseDateInput, startOfDayLocal } from "@/lib/utils";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { Button } from "@/components/ui/Button";
import { Pillole } from "@/components/ui/Pillole";
import { TaskFilters } from "@/modules/attivita/TaskFilters";
import { TaskRow } from "@/modules/attivita/TaskRow";
import { AggiuntaRapida } from "@/modules/attivita/AggiuntaRapida";
import { buildTaskQuery, PAGE_SIZE, parseTaskFilters, raggruppaPerGiorno, type TaskFilters as Filtri } from "@/modules/attivita/lib";
import { caricaPaginaTasks } from "@/modules/attivita/queries";

export const metadata: Metadata = { title: "Attività" };

function buildWhere(f: Filtri, userId: string): Prisma.TaskWhereInput {
  const where: Prisma.TaskWhereInput = {};
  if (f.stato === "aperte") where.stato = { in: STATI_TASK_APERTI };
  else if (f.stato !== "tutte") where.stato = f.stato;

  if (f.assegnatario === "me") where.assigneeId = userId;
  else if (f.assegnatario === "nessuno") where.assigneeId = null;
  else if (f.assegnatario) where.assigneeId = f.assegnatario;

  if (f.cliente) where.clientId = f.cliente;
  if (f.categoria) where.template = { categoria: f.categoria };
  if (f.template) where.templateId = f.template;
  if (f.anno) where.anno = f.anno;
  if (f.attesa) where.attesa = f.attesa;

  const oggi = startOfDayLocal(new Date());
  if (f.periodo === "scadute") where.scadenza = { lt: oggi };
  else if (f.periodo === "oggi") where.scadenza = { gte: oggi, lte: endOfDayLocal(oggi) };
  else if (f.periodo === "settimana") where.scadenza = { gte: oggi, lte: endOfDayLocal(addDays(oggi, 7)) };
  else if (f.periodo === "mese") where.scadenza = { gte: oggi, lte: endOfDayLocal(addDays(oggi, 30)) };

  // intervallo esplicito (?da=&a=): si combina con il periodo; "a" da solo include anche le scadute
  const da = parseDateInput(f.da);
  const a = parseDateInput(f.a);
  if (da || a) {
    const range: Prisma.DateTimeFilter<"Task"> = typeof where.scadenza === "object" && !(where.scadenza instanceof Date) ? { ...where.scadenza } : {};
    if (da) range.gte = startOfDayLocal(da);
    if (a) range.lte = endOfDayLocal(a);
    where.scadenza = range;
  }

  if (f.ricerca) {
    where.OR = [{ titolo: { contains: f.ricerca } }, { client: { denominazione: { contains: f.ricerca } } }, { descrizione: { contains: f.ricerca } }];
  }
  return where;
}

export default async function AttivitaPage(props: PageProps<"/attivita">) {
  const user = await requireStaff();
  const sp = await props.searchParams;
  const filtri = parseTaskFilters(sp);
  const where = buildWhere(filtri, user.id);

  const oggi = startOfDayLocal(new Date());
  // i conteggi delle viste rapide seguono la vista scelta (tutto lo studio, le mie, un collega)
  const aperteStudio: Prisma.TaskWhereInput = { stato: { in: STATI_TASK_APERTI } };
  const aperteVista: Prisma.TaskWhereInput = { ...aperteStudio, ...(where.assigneeId !== undefined ? { assigneeId: where.assigneeId } : {}) };
  const [{ tasks: visibili, totale, pagine, pagina }, templateFiltro, utenti, clienti, nStudio, nMie, nNonAssegnate, nAperte, nScadute, nOggi, nSettimana, nMese, nAttesaCliente, nAttesaEnte] = await Promise.all([
    caricaPaginaTasks(where, filtri.ordina, filtri.pagina),
    filtri.template ? prisma.adempimentoTemplate.findUnique({ where: { id: filtri.template }, select: { nome: true } }) : null,
    // il collaboratore su cui si sta filtrando resta fra le opzioni anche se disattivato: altrimenti il menu
    // direbbe «Chiunque» mentre l'elenco è filtrato su di lui
    prisma.user.findMany({
      where: {
        ruolo: { in: ["ADMIN", "COLLABORATORE"] },
        OR: [{ attivo: true }, ...(filtri.assegnatario && !["me", "nessuno"].includes(filtri.assegnatario) ? [{ id: filtri.assegnatario }] : [])],
      },
      select: { id: true, nome: true, attivo: true },
      orderBy: { nome: "asc" },
    }),
    prisma.client.findMany({ where: { OR: [{ attivo: true }, ...(filtri.cliente ? [{ id: filtri.cliente }] : [])] }, select: { id: true, denominazione: true }, orderBy: { denominazione: "asc" } }),
    prisma.task.count({ where: aperteStudio }),
    prisma.task.count({ where: { ...aperteStudio, assigneeId: user.id } }),
    prisma.task.count({ where: { ...aperteStudio, assigneeId: null } }),
    prisma.task.count({ where: aperteVista }),
    prisma.task.count({ where: { ...aperteVista, scadenza: { lt: oggi } } }),
    prisma.task.count({ where: { ...aperteVista, scadenza: { gte: oggi, lte: endOfDayLocal(oggi) } } }),
    prisma.task.count({ where: { ...aperteVista, scadenza: { gte: oggi, lte: endOfDayLocal(addDays(oggi, 7)) } } }),
    prisma.task.count({ where: { ...aperteVista, scadenza: { gte: oggi, lte: endOfDayLocal(addDays(oggi, 30)) } } }),
    prisma.task.count({ where: { ...aperteVista, attesa: "CLIENTE" } }),
    prisma.task.count({ where: { ...aperteVista, attesa: "ENTE" } }),
  ]);

  const inizio = (pagina - 1) * PAGE_SIZE;
  const gruppi = filtri.ordina === "scadenza" ? raggruppaPerGiorno(visibili) : null;

  // viste rapide: chi (studio, le mie, non assegnate) e quando (scadute, oggi, 7 e 30 giorni)
  const vista = filtri.assegnatario === user.id ? "me" : filtri.assegnatario;
  const versoVista = (assegnatario: string) => `/attivita${buildTaskQuery({ assegnatario, periodo: filtri.periodo, attesa: filtri.attesa })}`;
  const versoPeriodo = (periodo: Filtri["periodo"]) => `/attivita${buildTaskQuery({ assegnatario: filtri.assegnatario, periodo, attesa: filtri.attesa })}`;
  // la pillola già scelta, toccata di nuovo, toglie il filtro
  const versoAttesa = (attesa: Filtri["attesa"]) => `/attivita${buildTaskQuery({ assegnatario: filtri.assegnatario, periodo: filtri.periodo, attesa: filtri.attesa === attesa ? "" : attesa })}`;
  const viste = [
    { label: "Tutto lo studio", n: nStudio, href: versoVista(""), attiva: vista === "" },
    { label: "Le mie", n: nMie, href: versoVista("me"), attiva: vista === "me" },
    ...(nNonAssegnate > 0 || vista === "nessuno" ? [{ label: "Non assegnate", n: nNonAssegnate, href: versoVista("nessuno"), attiva: vista === "nessuno", allarme: true }] : []),
  ];
  const periodi = [
    { label: "Tutte le aperte", n: nAperte, href: versoPeriodo("tutte"), attiva: filtri.periodo === "tutte" },
    { label: "Scadute", n: nScadute, href: versoPeriodo("scadute"), attiva: filtri.periodo === "scadute", allarme: true },
    { label: "Oggi", n: nOggi, href: versoPeriodo("oggi"), attiva: filtri.periodo === "oggi" },
    { label: "7 giorni", n: nSettimana, href: versoPeriodo("settimana"), attiva: filtri.periodo === "settimana" },
    { label: "30 giorni", n: nMese, href: versoPeriodo("mese"), attiva: filtri.periodo === "mese" },
  ];
  // chi ha la palla: le pillole compaiono solo se c'è qualcosa di fermo (o se il filtro è acceso)
  const attese = [
    ...(nAttesaCliente > 0 || filtri.attesa === "CLIENTE" ? [{ label: "Aspettiamo il cliente", n: nAttesaCliente, href: versoAttesa("CLIENTE"), attiva: filtri.attesa === "CLIENTE" }] : []),
    ...(nAttesaEnte > 0 || filtri.attesa === "ENTE" ? [{ label: "Aspettiamo l'ente", n: nAttesaEnte, href: versoAttesa("ENTE"), attiva: filtri.attesa === "ENTE" }] : []),
    ...(filtri.attesa === "STUDIO" ? [{ label: "Tocca a noi", href: versoAttesa("STUDIO"), attiva: true }] : []),
  ];

  return (
    <>
      <PageHeader
        title="Attività"
        description="Scadenze e attività dello studio, manuali e generate dagli adempimenti."
        actions={
          <>
            <Button href="/scadenzario" variant="outline">
              <CalendarDays className="h-4 w-4" /> Scadenzario
            </Button>
            <Button href="/attivita/nuova">
              <Plus className="h-4 w-4" /> Nuova attività
            </Button>
          </>
        }
      />

      <AggiuntaRapida clienti={clienti.map((c) => ({ id: c.id, denominazione: c.denominazione }))} utenti={utenti.filter((u) => u.attivo).map((u) => ({ id: u.id, nome: u.nome }))} userId={user.id} tasto="c" className="mb-4" />

      <div className="mb-3 flex flex-col gap-2 lg:flex-row lg:flex-wrap lg:items-center lg:gap-x-3">
        <Pillole etichetta="Di chi" voci={viste} />
        <span className="hidden h-5 w-px bg-slate-300 lg:block" aria-hidden="true" />
        <Pillole etichetta="Scadenza" voci={periodi} />
        {attese.length > 0 && (
          <>
            <span className="hidden h-5 w-px bg-slate-300 lg:block" aria-hidden="true" />
            <Pillole etichetta="Chi ha la palla" voci={attese} />
          </>
        )}
      </div>

      <TaskFilters filtri={filtri} utenti={utenti} clienti={clienti} userId={user.id} templateNome={filtri.template ? (templateFiltro?.nome ?? "adempimento non trovato") : null} />

      <div className="mt-4">
        {visibili.length === 0 ? (
          <EmptyState
            icon={<ListChecks />}
            title="Nessuna attività trovata"
            description={totale === 0 && filtri.stato === "aperte" && !filtri.ricerca ? "Non ci sono attività aperte con questi filtri. Crea una nuova attività o pianifica gli adempimenti dei clienti." : "Prova a modificare i filtri di ricerca."}
            action={
              <Button href="/attivita/nuova">
                <Plus className="h-4 w-4" /> Nuova attività
              </Button>
            }
          />
        ) : gruppi ? (
          <div className="space-y-4">
            {gruppi.map((g) => (
              <section key={g.key}>
                <h2 className={cn("etichetta mb-1.5 flex items-center gap-1.5", g.scaduto && "text-red-600")}>
                  {g.scaduto && <AlertTriangle className="h-3.5 w-3.5" />}
                  {g.label}
                  <span className="tabular font-medium text-slate-400">{g.items.length}</span>
                </h2>
                <ul className="divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200 bg-white">
                  {g.items.map((t) => (
                    <TaskRow key={t.id} task={t} userId={user.id} />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200 bg-white">
            {visibili.map((t) => (
              <TaskRow key={t.id} task={t} userId={user.id} />
            ))}
          </ul>
        )}

        {visibili.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-slate-500">
            <p>
              {inizio + 1}–{inizio + visibili.length} di {totale} attività
            </p>
            {pagine > 1 && (
              <div className="flex items-center gap-2">
                {pagina > 1 && (
                  <Button href={`/attivita${buildTaskQuery({ ...filtri, pagina: pagina - 1 })}`} variant="outline" size="sm">
                    Precedenti
                  </Button>
                )}
                <span>
                  Pagina {pagina} di {pagine}
                </span>
                {pagina < pagine && (
                  <Button href={`/attivita${buildTaskQuery({ ...filtri, pagina: pagina + 1 })}`} variant="outline" size="sm">
                    Successive
                  </Button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </>
  );
}
