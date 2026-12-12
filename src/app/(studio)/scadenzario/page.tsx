import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { CalendarDays, Check, ChevronLeft, ChevronRight, ListChecks, Plane, Plus, Video } from "lucide-react";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth/guards";
import { STATI_ASSENZA, TIPI_ASSENZA } from "@/lib/constants";
import { festivita } from "@/lib/adempimenti/calendario";
import { eventiNelPeriodo, type EventoAgenda } from "@/lib/google/calendario";
import { addDays, cn, conta, endOfDayLocal, formatDate, parseDateInput, startOfDayLocal } from "@/lib/utils";
import { PageHeader } from "@/components/ui/PageHeader";
import { Button } from "@/components/ui/Button";
import { Badge, STATO_ASSENZA_COLOR, TIPO_ASSENZA_COLOR } from "@/components/ui/Badge";
import { Avatar } from "@/components/ui/Avatar";
import { EmptyState } from "@/components/ui/EmptyState";
import { AggiuntaRapida } from "@/modules/attivita/AggiuntaRapida";
import { CalendarioFiltri } from "@/modules/attivita/CalendarioFiltri";
import { TaskRow } from "@/modules/attivita/TaskRow";
import { capitalize, isTaskScaduta, TASK_LIST_INCLUDE, type TaskListItem } from "@/modules/attivita/lib";

export const metadata: Metadata = { title: "Scadenzario" };

/** Le viste, con gli stessi tasti di Google Calendar. */
const VISTE = [
  { chiave: "giorno", label: "Giorno", tasto: "d" },
  { chiave: "settimana", label: "Settimana", tasto: "w" },
  { chiave: "mese", label: "Mese", tasto: "m" },
  { chiave: "programma", label: "Programma", tasto: "a" },
] as const;
type Vista = (typeof VISTE)[number]["chiave"];

const GIORNI = ["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"];
/** Quanti giorni mostra il Programma a partire dal giorno scelto. */
const GIORNI_PROGRAMMA = 42;
/** Quante voci per giorno mostra la Settimana prima di rimandare al giorno. */
const VOCI_SETTIMANA = 8;

function str(v: string | string[] | undefined) {
  return (Array.isArray(v) ? v[0] : v) ?? "";
}

function chiave(d: Date) {
  return formatDate(d, "yyyy-MM-dd");
}

function lunediDi(d: Date) {
  return addDays(d, -((d.getDay() + 6) % 7));
}

interface AssenzaVoce {
  id: string;
  tipo: string;
  stato: string;
  dataInizio: Date;
  dataFine: Date;
  user: { id: string; nome: string; colore: string };
}

/** Che cosa c'è in un giorno: scadenze, assenze e appuntamenti di Google Calendar. */
interface Giornata {
  d: Date;
  k: string;
  tasks: TaskListItem[];
  assenze: AssenzaVoce[];
  eventi: EventoAgenda[];
}

/** Classe colore del chip attività nel calendario. */
function tonoTask(t: TaskListItem) {
  if (t.stato === "COMPLETATA") return "bg-green-50 text-green-700 line-through decoration-green-300 hover:bg-green-100";
  if (isTaskScaduta(t)) return "bg-red-100 text-red-800 hover:bg-red-200";
  if (t.priorita === "ALTA") return "bg-orange-100 text-orange-800 hover:bg-orange-200";
  if (t.stato === "IN_CORSO") return "bg-brand-100 text-slate-900 hover:bg-brand-200";
  return "bg-slate-100 text-slate-700 hover:bg-slate-200";
}

function puntoTask(t: TaskListItem) {
  if (t.stato === "COMPLETATA") return "bg-green-400";
  if (isTaskScaduta(t)) return "bg-red-500";
  if (t.priorita === "ALTA") return "bg-orange-500";
  return "bg-brand-500";
}

function oraEvento(e: EventoAgenda) {
  return e.giornoIntero ? null : formatDate(new Date(e.inizio), "HH:mm");
}

export default async function ScadenzarioPage(props: PageProps<"/scadenzario">) {
  const user = await requireStaff();
  const sp = await props.searchParams;

  const oggi = startOfDayLocal(new Date());
  const chiaveOggi = chiave(oggi);
  const vista: Vista = VISTE.find((v) => v.chiave === str(sp.vista))?.chiave ?? "mese";
  // Giorno scelto: una data non valida (es. 2026-13-01 o 2026-02-31) equivale a nessuna selezione
  const giornoInput = parseDateInput(str(sp.giorno));
  const giornoSel = giornoInput && chiave(giornoInput) === str(sp.giorno).trim() ? startOfDayLocal(giornoInput) : null;
  const giornoParam = giornoSel ? chiave(giornoSel) : "";
  const assegnatario = str(sp.assegnatario);
  const cliente = str(sp.cliente);
  const mostraAssenze = str(sp.assenze) !== "no";
  const mostraGoogle = str(sp.google) !== "no";

  // Il mese mostrato nella vista Mese: quello indicato, altrimenti quello del giorno scelto, altrimenti questo
  const meseParam = /^\d{4}-\d{2}$/.test(str(sp.mese)) ? str(sp.mese) : formatDate(giornoSel ?? oggi, "yyyy-MM");
  const [annoStr, meseStr] = meseParam.split("-");
  const anno = Number(annoStr);
  const meseIdx = Math.min(12, Math.max(1, Number(meseStr))) - 1;
  const primo = new Date(anno, meseIdx, 1);
  const ultimo = new Date(anno, meseIdx + 1, 0);
  // Il giorno da cui partono le altre viste: quello scelto; senza scelta oggi, o il primo del mese che si sta guardando
  const ancora = giornoSel ?? (vista !== "mese" || (oggi >= primo && oggi <= ultimo) ? oggi : primo);

  // Il periodo che la vista mostra
  let inizio: Date;
  let fine: Date;
  if (vista === "mese") {
    // da lunedì della prima settimana a domenica dell'ultima
    inizio = lunediDi(primo);
    fine = addDays(lunediDi(ultimo), 6);
  } else if (vista === "settimana") {
    inizio = lunediDi(ancora);
    fine = addDays(inizio, 6);
  } else if (vista === "giorno") {
    inizio = ancora;
    fine = ancora;
  } else {
    inizio = ancora;
    fine = addDays(ancora, GIORNI_PROGRAMMA - 1);
  }

  const [tasks, assenze, utenti, clienti, google] = await Promise.all([
    prisma.task.findMany({
      where: {
        scadenza: { gte: startOfDayLocal(inizio), lte: endOfDayLocal(fine) },
        stato: { not: "ANNULLATA" },
        ...(assegnatario ? { assigneeId: assegnatario } : {}),
        ...(cliente ? { clientId: cliente } : {}),
      },
      include: TASK_LIST_INCLUDE,
      orderBy: [{ scadenza: "asc" }, { priorita: "asc" }, { id: "asc" }],
    }),
    mostraAssenze
      ? prisma.absence.findMany({
          where: {
            stato: { in: ["APPROVATA", "RICHIESTA"] },
            dataInizio: { lte: endOfDayLocal(fine) },
            dataFine: { gte: startOfDayLocal(inizio) },
            ...(assegnatario ? { userId: assegnatario } : {}),
          },
          select: { id: true, tipo: true, stato: true, dataInizio: true, dataFine: true, user: { select: { id: true, nome: true, colore: true } } },
          orderBy: [{ dataInizio: "asc" }, { id: "asc" }],
        })
      : Promise.resolve([] as AssenzaVoce[]),
    prisma.user.findMany({ where: { ruolo: { in: ["ADMIN", "COLLABORATORE"] }, attivo: true }, select: { id: true, nome: true }, orderBy: { nome: "asc" } }),
    prisma.client.findMany({ where: { OR: [{ attivo: true }, ...(cliente ? [{ id: cliente }] : [])] }, select: { id: true, denominazione: true }, orderBy: { denominazione: "asc" } }),
    // gli appuntamenti sono quelli del calendario Google di chi guarda (se ha attivato «Calendar e Meet»)
    eventiNelPeriodo(user.id, startOfDayLocal(inizio), addDays(startOfDayLocal(fine), 1)),
  ]);

  // Che cosa c'è in ciascun giorno del periodo
  const giornate = new Map<string, Giornata>();
  const giorni: Giornata[] = [];
  for (let d = inizio; d <= fine; d = addDays(d, 1)) {
    const g: Giornata = { d, k: chiave(d), tasks: [], assenze: [], eventi: [] };
    giornate.set(g.k, g);
    giorni.push(g);
  }
  for (const t of tasks) giornate.get(chiave(t.scadenza))?.tasks.push(t);
  for (const a of assenze) {
    for (let d = startOfDayLocal(a.dataInizio < inizio ? inizio : a.dataInizio); d <= a.dataFine && d <= fine; d = addDays(d, 1)) giornate.get(chiave(d))?.assenze.push(a);
  }
  if (mostraGoogle) {
    for (const e of google.eventi) {
      if (!e.giornoIntero) {
        giornate.get(chiave(new Date(e.inizio)))?.eventi.push(e);
        continue;
      }
      // un impegno di più giorni interi compare in ciascuno (la fine, per Google, è il giorno dopo l'ultimo)
      const dal = parseDateInput(e.inizio);
      const al = parseDateInput(e.fine);
      if (!dal) continue;
      for (let d = startOfDayLocal(dal); d < startOfDayLocal(al ?? addDays(dal, 1)); d = addDays(d, 1)) giornate.get(chiave(d))?.eventi.push(e);
    }
  }
  const festiviPerAnno = new Map<number, Set<string>>();
  const festivo = (d: Date) => {
    if (!festiviPerAnno.has(d.getFullYear())) festiviPerAnno.set(d.getFullYear(), festivita(d.getFullYear()));
    return d.getDay() === 0 || festiviPerAnno.get(d.getFullYear())!.has(`${d.getMonth() + 1}-${d.getDate()}`);
  };

  // Collegamenti: ogni cambio parte dai parametri attuali
  const parametri: Record<string, string> = {};
  if (vista !== "mese") parametri.vista = vista;
  if (vista === "mese") parametri.mese = meseParam;
  if (giornoParam) parametri.giorno = giornoParam;
  if (assegnatario) parametri.assegnatario = assegnatario;
  if (cliente) parametri.cliente = cliente;
  if (!mostraAssenze) parametri.assenze = "no";
  if (!mostraGoogle) parametri.google = "no";
  const vai = (patch: Record<string, string | null>) => {
    const p = new URLSearchParams(parametri);
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === "") p.delete(k);
      else p.set(k, v);
    }
    if (p.get("vista") === "mese") p.delete("vista");
    if (p.get("vista")) p.delete("mese");
    return `/scadenzario?${p.toString()}`;
  };
  const versoVista = (v: Vista) => (v === "mese" ? vai({ vista: null, mese: formatDate(ancora, "yyyy-MM") }) : vai({ vista: v, giorno: chiave(ancora) }));
  const sposta = (verso: 1 | -1) => {
    if (vista === "mese") return vai({ mese: formatDate(new Date(anno, meseIdx + verso, 1), "yyyy-MM"), giorno: null });
    const passo = vista === "settimana" ? 7 : vista === "giorno" ? 1 : 28;
    return vai({ giorno: chiave(addDays(ancora, verso * passo)) });
  };
  const versoOggi = vista === "mese" ? vai({ mese: formatDate(oggi, "yyyy-MM"), giorno: chiaveOggi }) : vai({ giorno: chiaveOggi });
  const versoGiorno = (k: string) => vai({ vista: "giorno", giorno: k });

  const titolo =
    vista === "mese"
      ? capitalize(formatDate(primo, "MMMM yyyy"))
      : vista === "giorno"
        ? capitalize(formatDate(ancora, "EEEE d MMMM yyyy"))
        : vista === "settimana"
          ? inizio.getMonth() === fine.getMonth()
            ? `${inizio.getDate()} – ${formatDate(fine, "d MMMM yyyy")}`
            : `${formatDate(inizio, "d MMM")} – ${formatDate(fine, "d MMM yyyy")}`
          : `Dal ${formatDate(ancora, "d MMMM yyyy")}`;
  const periodoPrecedente = { mese: "Mese precedente", settimana: "Settimana precedente", giorno: "Giorno precedente", programma: "Quattro settimane prima" }[vista];
  const periodoSuccessivo = { mese: "Mese successivo", settimana: "Settimana successiva", giorno: "Giorno successivo", programma: "Quattro settimane dopo" }[vista];

  const nelPeriodo = vista === "mese" ? tasks.filter((t) => t.scadenza >= primo && t.scadenza <= endOfDayLocal(ultimo)) : tasks;
  const nomePeriodo = { mese: "nel mese", settimana: "nella settimana", giorno: "nel giorno", programma: "nelle prossime sei settimane" }[vista];
  // l'aggiunta rapida propone il giorno che si sta guardando; nel mese, quello scelto (altrimenti oggi)
  const giornoAggiunta = vista === "mese" ? giornoSel : ancora;
  const giornoScelto = giornoSel ? giornate.get(giornoParam) : undefined;

  return (
    <>
      <PageHeader
        title="Scadenzario"
        description={`${conta(nelPeriodo.length, "attività", "attività")} ${nomePeriodo}${assenze.length ? ` · ${conta(assenze.length, "assenza", "assenze")}` : ""}${mostraGoogle && google.eventi.length ? ` · ${conta(google.eventi.length, "appuntamento", "appuntamenti")}` : ""}`}
        actions={
          <>
            <Button href="/attivita" variant="outline" className="hidden sm:inline-flex">
              <ListChecks className="h-4 w-4" /> Elenco attività
            </Button>
            <Button href={`/attivita/nuova${giornoAggiunta ? `?scadenza=${chiave(giornoAggiunta)}` : ""}`}>
              <Plus className="h-4 w-4" /> Nuova attività
            </Button>
          </>
        }
      />

      {/* Barra del calendario: Oggi, frecce, periodo, viste (tasti t, k/j, d w m a come in Google Calendar) */}
      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="flex items-center gap-1">
          <Button href={versoOggi} variant="outline" size="sm" data-tasto="t" title="Vai a oggi (t)">
            Oggi
          </Button>
          <Link href={sposta(-1)} data-tasto="k" title={`${periodoPrecedente} (k)`} aria-label={periodoPrecedente} className="inline-flex h-10 w-10 items-center justify-center rounded-full text-slate-600 hover:bg-slate-200/70 lg:h-8 lg:w-8">
            <ChevronLeft className="h-5 w-5" />
          </Link>
          <Link href={sposta(1)} data-tasto="j" title={`${periodoSuccessivo} (j)`} aria-label={periodoSuccessivo} className="inline-flex h-10 w-10 items-center justify-center rounded-full text-slate-600 hover:bg-slate-200/70 lg:h-8 lg:w-8">
            <ChevronRight className="h-5 w-5" />
          </Link>
        </div>
        <h2 className="min-w-0 flex-1 truncate text-lg font-semibold text-slate-900">{titolo}</h2>
        <nav aria-label="Vista del calendario" className="flex rounded-full border border-slate-300 bg-white p-0.5">
          {VISTE.map((v) => (
            <Link
              key={v.chiave}
              href={versoVista(v.chiave)}
              data-tasto={v.tasto}
              title={`${v.label} (${v.tasto})`}
              aria-current={v.chiave === vista ? "true" : undefined}
              className={cn("inline-flex h-9 items-center rounded-full px-3 text-[13px] font-medium lg:h-7", v.chiave === vista ? "bg-slate-900 text-white" : "text-slate-600 hover:text-slate-900")}
            >
              {v.label}
            </Link>
          ))}
        </nav>
      </div>

      <div className="mb-4 grid gap-2 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-start">
        <AggiuntaRapida
          key={giornoAggiunta ? chiave(giornoAggiunta) : "oggi"}
          clienti={clienti}
          utenti={utenti}
          userId={user.id}
          giornoPredefinito={giornoAggiunta ? chiave(giornoAggiunta) : undefined}
          clientePredefinito={cliente || undefined}
          segnaposto={
            giornoAggiunta && chiave(giornoAggiunta) !== chiaveOggi
              ? `Aggiungi un'attività per ${formatDate(giornoAggiunta, "EEEE d MMMM")}: «F24 per Rossi»`
              : "Aggiungi un'attività: «F24 per Rossi venerdì», «Chiamare Verdi domani»"
          }
          tasto="c"
        />
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-full sm:w-[24rem]">
            <CalendarioFiltri parametri={parametri} utenti={utenti} clienti={clienti} userId={user.id} />
          </div>
          <Mostra href={vai({ assenze: mostraAssenze ? "no" : null })} attivo={mostraAssenze}>
            Assenze
          </Mostra>
          {google.attivo && (
            <Mostra href={vai({ google: mostraGoogle ? "no" : null })} attivo={mostraGoogle}>
              Google Calendar
            </Mostra>
          )}
        </div>
      </div>
      {google.attivo && google.errore && mostraGoogle && <p className="mb-3 text-[13px] text-slate-500">Google Calendar non risponde in questo momento: gli appuntamenti torneranno tra poco.</p>}

      {vista === "mese" && (
        <>
          {/* Griglia desktop / tablet */}
          <div className="hidden overflow-hidden rounded-xl border border-slate-200 bg-white md:block">
            <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50 text-center etichetta">
              {GIORNI.map((g) => (
                <div key={g} className="py-2">
                  {g}
                </div>
              ))}
            </div>
            {Array.from({ length: giorni.length / 7 }, (_, i) => giorni.slice(i * 7, i * 7 + 7)).map((sett) => (
              <div key={sett[0]!.k} className="grid grid-cols-7 border-b border-slate-100 last:border-b-0">
                {sett.map((g) => {
                  const fuoriMese = g.d < primo || g.d > ultimo;
                  const fest = festivo(g.d);
                  const voci = g.eventi.length + g.tasks.length;
                  const eventiVisti = g.eventi.slice(0, 3);
                  const tasksVisti = g.tasks.slice(0, 3 - eventiVisti.length);
                  const altre = voci - eventiVisti.length - tasksVisti.length;
                  return (
                    <div
                      key={g.k}
                      className={cn(
                        "group min-h-[7rem] border-r border-slate-100 p-1.5 last:border-r-0",
                        fuoriMese ? "bg-slate-50/70" : fest ? "bg-rose-50/40" : g.d.getDay() === 6 ? "bg-slate-50/40" : "bg-white",
                        g.k === giornoParam && "ring-2 ring-inset ring-slate-900",
                      )}
                    >
                      <div className="mb-1 flex items-center justify-between">
                        <Link
                          href={vai({ giorno: g.k })}
                          className={cn(
                            "inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-medium hover:bg-slate-200",
                            g.k === chiaveOggi ? "bg-brand-600 text-white hover:bg-brand-700" : fuoriMese ? "text-slate-400" : fest ? "text-rose-600" : "text-slate-700",
                          )}
                          title="Mostra il giorno qui sotto"
                        >
                          {g.d.getDate()}
                        </Link>
                        {g.assenze.length > 0 && <AssentiDelGiorno assenze={g.assenze} />}
                      </div>
                      <ul className="space-y-0.5">
                        {eventiVisti.map((e) => (
                          <li key={e.id}>
                            <ChipEvento e={e} />
                          </li>
                        ))}
                        {tasksVisti.map((t) => (
                          <li key={t.id}>
                            <ChipTask t={t} />
                          </li>
                        ))}
                        {altre > 0 && (
                          <li>
                            <Link href={vai({ giorno: g.k })} className="block px-1.5 text-[11px] font-medium rimando">
                              {altre === 1 ? "+1 altra" : `+${altre} altre`}
                            </Link>
                          </li>
                        )}
                      </ul>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>

          {/* Griglia compatta mobile */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white md:hidden">
            <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50 text-center text-[11px] font-semibold uppercase text-slate-500">
              {GIORNI.map((g) => (
                <div key={g} className="py-1.5">
                  {g}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7">
              {giorni.map((g) => {
                const fuoriMese = g.d < primo || g.d > ultimo;
                return (
                  <Link
                    key={g.k}
                    href={`${vai({ giorno: g.k })}#giorno`}
                    className={cn(
                      "flex h-12 flex-col items-center justify-center gap-1 border-b border-r border-slate-100 text-sm",
                      fuoriMese ? "text-slate-300" : festivo(g.d) ? "text-rose-600" : "text-slate-800",
                      g.k === giornoParam && "bg-brand-50",
                    )}
                  >
                    <span className={cn("inline-flex h-6 w-6 items-center justify-center rounded-full", g.k === chiaveOggi && "bg-brand-600 font-semibold text-white")}>{g.d.getDate()}</span>
                    <span className="flex h-1.5 items-center gap-0.5">
                      {g.tasks.slice(0, 3).map((t) => (
                        <span key={t.id} className={cn("h-1.5 w-1.5 rounded-full", puntoTask(t))} />
                      ))}
                      {g.eventi.length > 0 && <span className="h-1.5 w-1.5 rounded-full border border-slate-500" />}
                      {g.assenze.length > 0 && <span className="h-1.5 w-1.5 rounded-full bg-purple-400" />}
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>

          <LegendaCalendario google={google.attivo && mostraGoogle} />

          {giornoScelto ? (
            <section id="giorno" className="mt-5 scroll-mt-16">
              <GiornoInElenco g={giornoScelto} oggi={chiaveOggi} userId={user.id} href={versoGiorno(giornoScelto.k)} sempre azione={<Link href={vai({ giorno: null })} className="text-[13px] text-slate-500 hover:text-slate-900">Chiudi</Link>} />
            </section>
          ) : (
            <>
              <section className="mt-5 md:hidden">
                <h3 className="mb-2 text-base font-semibold text-slate-900">Agenda di {titolo.toLowerCase()}</h3>
                <ElencoGiorni giorni={giorni.filter((g) => g.d >= primo && g.d <= ultimo)} oggi={chiaveOggi} userId={user.id} versoGiorno={(k) => `${vai({ giorno: k })}#giorno`} vuoto="Non ci sono scadenze o assenze con i filtri selezionati." />
              </section>
              <p className="mt-4 hidden text-sm text-slate-500 md:block">Scegli un giorno nel calendario per vederne le attività, gli appuntamenti e le assenze.</p>
            </>
          )}
        </>
      )}

      {vista === "settimana" && (
        <>
          <div className="hidden overflow-hidden rounded-xl border border-slate-200 bg-white md:block">
            <div className="grid grid-cols-7">
              {giorni.map((g) => (
                <div key={g.k} className={cn("min-h-[26rem] border-r border-slate-100 last:border-r-0", festivo(g.d) ? "bg-rose-50/40" : g.d.getDay() === 6 ? "bg-slate-50/40" : "bg-white")}>
                  <Link href={versoGiorno(g.k)} className="flex items-center justify-center gap-2 border-b border-slate-200 bg-slate-50 py-2 hover:bg-slate-100" title="Apri il giorno">
                    <span className="etichetta">{GIORNI[(g.d.getDay() + 6) % 7]}</span>
                    <span className={cn("inline-flex h-7 w-7 items-center justify-center rounded-full text-[13px] font-semibold", g.k === chiaveOggi ? "bg-brand-600 text-white" : festivo(g.d) ? "text-rose-600" : "text-slate-800")}>{g.d.getDate()}</span>
                  </Link>
                  <div className="space-y-1 p-1.5">
                    {g.assenze.length > 0 && <AssentiDelGiorno assenze={g.assenze} />}
                    {g.eventi.slice(0, VOCI_SETTIMANA).map((e) => (
                      <ChipEvento key={e.id} e={e} esteso />
                    ))}
                    {g.tasks.slice(0, Math.max(0, VOCI_SETTIMANA - g.eventi.length)).map((t) => (
                      <ChipTask key={t.id} t={t} esteso />
                    ))}
                    {g.eventi.length + g.tasks.length > VOCI_SETTIMANA && (
                      <Link href={versoGiorno(g.k)} className="block px-1.5 pt-0.5 text-[11px] font-medium rimando">
                        +{g.eventi.length + g.tasks.length - VOCI_SETTIMANA} altre
                      </Link>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="md:hidden">
            <ElencoGiorni giorni={giorni} oggi={chiaveOggi} userId={user.id} versoGiorno={versoGiorno} sempre />
          </div>
          <LegendaCalendario google={google.attivo && mostraGoogle} />
        </>
      )}

      {vista === "giorno" && <ElencoGiorni giorni={giorni} oggi={chiaveOggi} userId={user.id} sempre senzaTitolo />}

      {vista === "programma" && <ElencoGiorni giorni={giorni} oggi={chiaveOggi} userId={user.id} versoGiorno={versoGiorno} vuoto="Niente in programma nelle prossime sei settimane con i filtri selezionati." />}
    </>
  );
}

/** Interruttore «mostra / nascondi» di un tipo di voce, come le caselle dei calendari in Google Calendar. */
function Mostra({ href, attivo, children }: { href: string; attivo: boolean; children: ReactNode }) {
  return (
    <Link
      href={href}
      role="switch"
      aria-checked={attivo}
      className={cn("inline-flex h-10 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium lg:h-9", attivo ? "border-slate-300 bg-white text-slate-800" : "border-slate-200 bg-transparent text-slate-500")}
    >
      <span className={cn("flex h-4 w-4 items-center justify-center rounded border", attivo ? "border-slate-900 bg-slate-900 text-white" : "border-slate-400 bg-white")}>{attivo && <Check className="h-3 w-3" strokeWidth={3} />}</span>
      {children}
    </Link>
  );
}

function ChipTask({ t, esteso }: { t: TaskListItem; esteso?: boolean }) {
  return (
    <Link href={`/attivita/${t.id}`} className={cn("block rounded px-1.5 py-0.5 text-[11px] leading-4", esteso ? "line-clamp-3" : "truncate", tonoTask(t))} title={`${t.titolo}${t.client ? ` · ${t.client.denominazione}` : ""}`}>
      {t.titolo}
      {esteso && t.client && <span className="block truncate opacity-75">{t.client.denominazione}</span>}
    </Link>
  );
}

/** Un appuntamento di Google Calendar: bordo invece del fondo pieno, per distinguerlo dalle scadenze. */
function ChipEvento({ e, esteso }: { e: EventoAgenda; esteso?: boolean }) {
  const ora = oraEvento(e);
  const classi = cn("block rounded border border-slate-300 bg-white px-1.5 py-px text-[11px] leading-4 text-slate-800", esteso ? "line-clamp-3" : "truncate", e.link && "hover:border-slate-500");
  const dentro = (
    <>
      {ora && <span className="tabular mr-1 font-semibold">{ora}</span>}
      {e.titolo}
    </>
  );
  return e.link ? (
    <a href={e.link} target="_blank" rel="noreferrer" className={classi} title={`${e.titolo} · apri in Google Calendar`}>
      {dentro}
    </a>
  ) : (
    <span className={classi} title={e.titolo}>
      {dentro}
    </span>
  );
}

function AssentiDelGiorno({ assenze }: { assenze: AssenzaVoce[] }) {
  return (
    <span className="flex -space-x-1" title={assenze.map((a) => `${a.user.nome}: ${TIPI_ASSENZA[a.tipo as keyof typeof TIPI_ASSENZA] ?? a.tipo}`).join(", ")}>
      {assenze.slice(0, 3).map((a) => (
        <Avatar key={a.id} nome={a.user.nome} colore={a.user.colore} size="xs" className={cn("ring-2 ring-white", a.stato === "RICHIESTA" && "opacity-60")} />
      ))}
    </span>
  );
}

/** I giorni uno sotto l'altro (Giorno, Programma, e Settimana e Mese su telefono). Senza `sempre` salta i giorni vuoti. */
function ElencoGiorni({
  giorni,
  oggi,
  userId,
  versoGiorno,
  sempre,
  senzaTitolo,
  vuoto,
}: {
  giorni: Giornata[];
  oggi: string;
  userId: string;
  versoGiorno?: (k: string) => string;
  sempre?: boolean;
  senzaTitolo?: boolean;
  vuoto?: string;
}) {
  // Nel Programma un'assenza di più giorni si legge una volta sola, il primo giorno in cui compare (il periodo è scritto accanto)
  const viste = new Set<string>();
  const visibili = sempre
    ? giorni
    : giorni
        .map((g) => {
          const assenze = g.assenze.filter((a) => !viste.has(a.id));
          for (const a of assenze) viste.add(a.id);
          return { ...g, assenze };
        })
        .filter((g) => g.tasks.length || g.assenze.length || g.eventi.length);
  if (visibili.length === 0) return <EmptyState icon={<CalendarDays />} title="Niente in programma" description={vuoto} />;
  return (
    <div className="space-y-5">
      {visibili.map((g) => (
        <GiornoInElenco key={g.k} g={g} oggi={oggi} userId={userId} href={versoGiorno?.(g.k)} sempre={sempre} senzaTitolo={senzaTitolo} />
      ))}
    </div>
  );
}

function GiornoInElenco({ g, oggi, userId, href, sempre, senzaTitolo, azione }: { g: Giornata; oggi: string; userId: string; href?: string; sempre?: boolean; senzaTitolo?: boolean; azione?: ReactNode }) {
  const nome = capitalize(formatDate(g.d, "EEEE d MMMM"));
  const vuoto = g.tasks.length === 0 && g.eventi.length === 0 && g.assenze.length === 0;
  return (
    <section>
      {!senzaTitolo && (
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            {href ? (
              <Link href={href} className="hover:underline">
                {nome}
              </Link>
            ) : (
              nome
            )}
            {g.k === oggi && <Badge color="green">Oggi</Badge>}
            {g.tasks.length > 0 && <span className="tabular text-xs font-normal text-slate-500">{conta(g.tasks.length, "attività", "attività")}</span>}
          </h3>
          {azione}
        </div>
      )}
      {g.assenze.length > 0 && (
        <ul className="mb-2 flex flex-wrap gap-2">
          {g.assenze.map((a) => (
            <li key={a.id} className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-2 py-1 text-xs">
              <Plane className="h-3.5 w-3.5 text-purple-500" />
              <Avatar nome={a.user.nome} colore={a.user.colore} size="xs" />
              <span className="font-medium text-slate-800">{a.user.nome}</span>
              <Badge color={TIPO_ASSENZA_COLOR[a.tipo]}>{TIPI_ASSENZA[a.tipo as keyof typeof TIPI_ASSENZA] ?? a.tipo}</Badge>
              {a.stato !== "APPROVATA" && <Badge color={STATO_ASSENZA_COLOR[a.stato]}>{STATI_ASSENZA[a.stato as keyof typeof STATI_ASSENZA] ?? a.stato}</Badge>}
              <span className="text-slate-500">
                {formatDate(a.dataInizio)} – {formatDate(a.dataFine)}
              </span>
            </li>
          ))}
        </ul>
      )}
      {g.eventi.length > 0 && (
        <ul className="mb-2 divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200 bg-white">
          {g.eventi.map((e) => (
            <li key={e.id} className="flex items-center gap-3 px-3 py-2 text-[13px] sm:px-4">
              <span className="tabular w-24 shrink-0 text-xs font-medium text-slate-600">{e.giornoIntero ? "Tutto il giorno" : `${formatDate(new Date(e.inizio), "HH:mm")} – ${formatDate(new Date(e.fine), "HH:mm")}`}</span>
              <span className="min-w-0 flex-1">
                {e.link ? (
                  <a href={e.link} target="_blank" rel="noreferrer" className="block truncate font-medium text-slate-900 hover:underline">
                    {e.titolo}
                  </a>
                ) : (
                  <span className="block truncate font-medium text-slate-900">{e.titolo}</span>
                )}
                {e.luogo && <span className="block truncate text-xs text-slate-500">{e.luogo}</span>}
              </span>
              {e.meet && (
                <a href={e.meet} target="_blank" rel="noreferrer" className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-full border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-800 hover:border-slate-400">
                  <Video className="h-3.5 w-3.5" /> Meet
                </a>
              )}
              <span className="hidden shrink-0 text-[11px] text-slate-400 sm:inline">Google Calendar</span>
            </li>
          ))}
        </ul>
      )}
      {g.tasks.length > 0 && (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200 bg-white">
          {g.tasks.map((t) => (
            <TaskRow key={t.id} task={t} userId={userId} showDate={false} />
          ))}
        </ul>
      )}
      {vuoto && sempre && <p className="rounded-lg border border-dashed border-slate-300 px-4 py-3 text-[13px] text-slate-500">Niente in programma. Scrivi nella riga in alto per aggiungere un&apos;attività in questo giorno.</p>}
    </section>
  );
}

function LegendaCalendario({ google }: { google: boolean }) {
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
      <Legenda colore="bg-red-500">Scaduta</Legenda>
      <Legenda colore="bg-orange-500">Priorità alta</Legenda>
      <Legenda colore="bg-brand-500">Da fare / in corso</Legenda>
      <Legenda colore="bg-green-400">Completata</Legenda>
      <Legenda colore="bg-purple-400">Assenza</Legenda>
      {google && <Legenda colore="border border-slate-500 bg-white">Appuntamento di Google Calendar</Legenda>}
    </div>
  );
}

function Legenda({ colore, children }: { colore: string; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={cn("h-2.5 w-2.5 rounded-full", colore)} />
      {children}
    </span>
  );
}
