import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CalendarOff,
  CalendarRange,
  ClipboardList,
  FileUp,
  Inbox,
  ListChecks,
  Mail,
  MessageSquare,
  Plus,
  Sun,
  UserRoundX,
  type LucideIcon,
} from "lucide-react";
import { requireStaff } from "@/lib/auth/guards";
import { TIPI_ASSENZA } from "@/lib/constants";
import { cn, formatDate, formatDateLong, formatRelative, toDateInputValue } from "@/lib/utils";
import { Alert } from "@/components/ui/Alert";
import { Avatar } from "@/components/ui/Avatar";
import { Badge, TIPO_ASSENZA_COLOR } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { loadDashboard, type DashTask } from "@/modules/team/dashboard";
import { AgendaGoogle } from "@/modules/google/AgendaGoogle";
import { DashTaskRow } from "./DashTaskRow";

export const metadata: Metadata = { title: "Dashboard" };

/** Righe mostrate negli elenchi della dashboard: il resto si apre dalla pagina Attività. */
const MAX_RIGHE = 8;

function capitalizza(s: string) {
  return s ? s[0]!.toUpperCase() + s.slice(1) : s;
}

function saluto(d: Date) {
  const h = d.getHours();
  if (h < 6) return "Buonanotte";
  if (h < 13) return "Buongiorno";
  if (h < 18) return "Buon pomeriggio";
  return "Buonasera";
}

type Tono = "slate" | "red" | "amber" | "brand" | "teal" | "purple" | "yellow";
const TONI: Record<Tono, { icona: string; valore: string; barra: string }> = {
  slate: { icona: "text-slate-600 bg-slate-100", valore: "text-slate-900", barra: "bg-slate-300" },
  red: { icona: "text-red-600 bg-red-50", valore: "text-red-600", barra: "bg-red-500" },
  amber: { icona: "text-amber-600 bg-amber-50", valore: "text-amber-600", barra: "bg-amber-500" },
  brand: { icona: "text-brand-700 bg-brand-50", valore: "text-brand-800", barra: "bg-brand-600" },
  teal: { icona: "text-teal-700 bg-teal-50", valore: "text-teal-700", barra: "bg-teal-500" },
  purple: { icona: "text-purple-700 bg-purple-50", valore: "text-purple-700", barra: "bg-purple-500" },
  yellow: { icona: "text-yellow-700 bg-yellow-50", valore: "text-yellow-700", barra: "bg-yellow-500" },
};

/** Indicatore principale: etichetta, numero grande, riga di confronto. La barra colorata compare solo se c'è qualcosa da fare. */
function Kpi({ label, value, sub, href, icon: Icon, tone = "slate" }: { label: string; value: number; sub?: string; href: string; icon: LucideIcon; tone?: Tono }) {
  const t = TONI[tone];
  const attivo = value > 0 && tone !== "slate";
  return (
    <Link href={href} className="group relative overflow-hidden rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm transition-colors hover:border-brand-300 sm:p-4">
      {attivo && <span className={cn("absolute inset-y-0 left-0 w-[3px]", t.barra)} aria-hidden="true" />}
      <div className="flex items-start justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">{label}</p>
        <span className={cn("hidden h-7 w-7 shrink-0 items-center justify-center rounded-md sm:inline-flex", t.icona)}>
          <Icon className="h-4 w-4" />
        </span>
      </div>
      <p className={cn("tabular mt-1 text-[28px] font-semibold leading-none tracking-tight", attivo ? t.valore : "text-slate-900")}>{value}</p>
      <p className="mt-1.5 truncate text-xs text-slate-500">{sub ?? "\u00a0"}</p>
    </Link>
  );
}

/** Indicatore secondario, su una riga: icona, numero ed etichetta. */
function KpiCompatto({ label, value, href, icon: Icon, tone = "slate" }: { label: string; value: number; href: string; icon: LucideIcon; tone?: Tono }) {
  const t = TONI[tone];
  return (
    <Link href={href} className="flex min-h-10 shrink-0 items-center gap-2.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-2 text-[13px] shadow-sm transition-colors hover:border-brand-300">
      <Icon className={cn("h-4 w-4 shrink-0", value > 0 ? t.valore : "text-slate-400")} />
      <span className={cn("tabular font-semibold", value > 0 ? "text-slate-900" : "text-slate-500")}>{value}</span>
      <span className="truncate text-slate-600">{label}</span>
    </Link>
  );
}

function raggruppaPerGiorno(tasks: DashTask[]) {
  const map = new Map<string, { label: string; items: DashTask[] }>();
  for (const t of tasks) {
    const key = formatDate(t.scadenza, "yyyy-MM-dd");
    if (!map.has(key)) map.set(key, { label: formatDate(t.scadenza, "EEEE d MMMM"), items: [] });
    map.get(key)!.items.push(t);
  }
  return Array.from(map.values());
}

export default async function DashboardPage(props: PageProps<"/dashboard">) {
  const user = await requireStaff();
  const sp = await props.searchParams;
  const isAdmin = user.ruolo === "ADMIN";
  const d = await loadDashboard(user);
  const now = new Date();
  const nomeBreve = user.nome.split(/\s+/)[0] ?? user.nome;
  const mieTotali = d.kpi.scaduteMie + d.kpi.settimanaMie;

  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[13px] font-medium text-slate-500">{capitalizza(formatDateLong(now))}</p>
          <h1 className="mt-0.5 font-display text-2xl font-semibold tracking-tight text-slate-900 sm:text-[30px] sm:leading-9">
            {saluto(now)}, {nomeBreve}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button href="/scadenzario" variant="outline" size="sm">
            <CalendarRange className="h-4 w-4" /> Scadenzario
          </Button>
          <Button href="/attivita/nuova" size="sm">
            <Plus className="h-4 w-4" /> Nuova attività
          </Button>
        </div>
      </div>

      {sp.errore === "solo-admin" && (
        <Alert kind="warning" className="mb-4">
          La pagina richiesta è riservata agli amministratori.
        </Alert>
      )}

      {d.pianificazioneMancante && (
        <Alert kind="info" className="mb-4" title={`Nessun adempimento pianificato per il ${d.oggi.getFullYear()}`}>
          <p>Genera le scadenze fiscali dell&apos;anno per tutti i clienti con la pianificazione massiva.</p>
          <Link href="/adempimenti" className="mt-1 inline-flex min-h-10 items-center gap-1 text-sm font-medium text-brand-700 hover:underline sm:min-h-0">
            Vai agli adempimenti <ArrowRight className="h-4 w-4" />
          </Link>
        </Alert>
      )}

      {!d.pianificazioneMancante && d.clientiSenzaPianificazione > 0 && (
        <Alert
          kind="info"
          className="mb-4"
          title={
            d.clientiSenzaPianificazione === 1
              ? `1 cliente senza adempimenti pianificati per il ${d.oggi.getFullYear()}`
              : `${d.clientiSenzaPianificazione} clienti senza adempimenti pianificati per il ${d.oggi.getFullYear()}`
          }
        >
          <p>
            Di solito sono clienti inseriti dopo la pianificazione. Rilancia la pianificazione per tutti i clienti: le scadenze già create non vengono duplicate. Se
            un cliente non ha adempimenti previsti dal suo regime, l&apos;avviso resta: puoi ignorarlo.
          </p>
          <Link href="/adempimenti" className="mt-1 inline-flex min-h-10 items-center gap-1 text-sm font-medium text-brand-700 hover:underline sm:min-h-0">
            Vai agli adempimenti <ArrowRight className="h-4 w-4" />
          </Link>
        </Alert>
      )}

      {/* Indicatori */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        <Kpi label="Scadute" value={d.kpi.scaduteMie} sub={`${d.kpi.scaduteTotali} in tutto lo studio`} href="/attivita?assegnatario=me&stato=aperte&periodo=scadute&ordina=scadenza" icon={AlertTriangle} tone="red" />
        <Kpi label="In scadenza oggi" value={d.kpi.oggiMie} sub={`${d.kpi.oggiTotali} in tutto lo studio`} href="/attivita?assegnatario=me&stato=aperte&periodo=oggi&ordina=scadenza" icon={Sun} tone="amber" />
        <Kpi label="Prossimi 7 giorni" value={d.kpi.settimanaMie} sub={`${d.kpi.settimanaTotali} in tutto lo studio`} href="/attivita?assegnatario=me&stato=aperte&periodo=settimana&ordina=scadenza" icon={CalendarRange} tone="brand" />
        <Kpi label="Email da associare" value={d.kpi.emailDaAssociare} sub="non ancora collegate a un cliente" href="/email?vista=da-associare" icon={Inbox} tone="teal" />
      </div>
      <div className="-mx-4 mt-2.5 flex gap-2.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:mt-3 sm:flex-wrap sm:gap-3 sm:overflow-visible sm:px-0 sm:pb-0">
        <KpiCompatto label="chat con messaggi nuovi" value={d.kpi.chatNonLette} href="/chat" icon={MessageSquare} tone="purple" />
        <KpiCompatto label={d.kpi.documentiClienti7g === 1 ? "documento dai clienti in 7 giorni" : "documenti dai clienti in 7 giorni"} value={d.kpi.documentiClienti7g} href="#documenti-clienti" icon={FileUp} tone="teal" />
        {d.kpi.senzaAssegnatario > 0 && (
          <KpiCompatto label="attività senza assegnatario" value={d.kpi.senzaAssegnatario} href="/attivita?assegnatario=nessuno&stato=aperte&ordina=scadenza" icon={UserRoundX} tone="red" />
        )}
        {isAdmin && <KpiCompatto label={d.kpi.assenzeInAttesa === 1 ? "assenza da approvare" : "assenze da approvare"} value={d.kpi.assenzeInAttesa} href="/team/assenze?stato=RICHIESTA" icon={CalendarClock} tone="yellow" />}
        {isAdmin && (
          <Link href="/adempimenti" className="flex min-h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-dashed border-slate-300 px-3 py-2 text-[13px] text-slate-600 transition-colors hover:border-brand-300 hover:text-brand-800">
            <ClipboardList className="h-4 w-4 shrink-0" /> Pianificazione annuale
          </Link>
        )}
      </div>

      <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-5">
        {/* Colonna principale */}
        <div className="space-y-5 lg:col-span-3">
          <Card>
            <CardHeader
              title="Le mie attività"
              description="Scadute e in scadenza nei prossimi 7 giorni."
              actions={
                <Button href="/attivita?assegnatario=me&stato=aperte&ordina=scadenza" variant="ghost" size="sm" className="h-10 sm:h-8">
                  Tutte <ArrowRight className="h-4 w-4" />
                </Button>
              }
            />
            {d.mieAttivita.length === 0 ? (
              <CardBody>
                <p className="flex items-center gap-2 text-sm text-slate-500">
                  <ListChecks className="h-4 w-4 text-green-600" /> Nessuna attività urgente assegnata a te. Ottimo lavoro!
                </p>
              </CardBody>
            ) : (
              <ul className="divide-y divide-slate-100">
                {d.mieAttivita.slice(0, MAX_RIGHE).map((t) => (
                  <DashTaskRow key={t.id} task={t} quickComplete />
                ))}
                {mieTotali > MAX_RIGHE && (
                  <li>
                    <Link href="/attivita?assegnatario=me&stato=aperte&ordina=scadenza" className="flex min-h-10 items-center justify-center gap-1 px-4 py-2 text-[13px] font-medium text-brand-700 hover:bg-slate-50">
                      Vedi tutte le {mieTotali} <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </li>
                )}
              </ul>
            )}
          </Card>

          <Card>
            <CardHeader
              title="Prossime scadenze dello studio"
              description={`${d.prossimeScadenzeTotale} ${d.prossimeScadenzeTotale === 1 ? "attività aperta" : "attività aperte"} nei prossimi 7 giorni.`}
              actions={
                <Button href="/attivita?stato=aperte&periodo=settimana&ordina=scadenza" variant="ghost" size="sm" className="h-10 sm:h-8">
                  Tutte <ArrowRight className="h-4 w-4" />
                </Button>
              }
            />
            {d.prossimeScadenze.length === 0 ? (
              <CardBody>
                <p className="text-sm text-slate-500">Nessuna scadenza nei prossimi 7 giorni.</p>
              </CardBody>
            ) : (
              <div className="divide-y divide-slate-100">
                {raggruppaPerGiorno(d.prossimeScadenze.slice(0, MAX_RIGHE)).map((g) => (
                  <section key={g.label}>
                    <h3 className="bg-slate-50/70 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 sm:px-5">{g.label}</h3>
                    <ul className="divide-y divide-slate-100">
                      {g.items.map((t) => (
                        <DashTaskRow key={t.id} task={t} showAssignee />
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* Colonna laterale */}
        <div className="space-y-5 lg:col-span-2">
          <Suspense fallback={null}>
            <AgendaGoogle userId={user.id} />
          </Suspense>
          {d.allerte.length > 0 && (
            <Card className="border-orange-200">
              <CardHeader
                title={
                  <span className="inline-flex items-center gap-2 text-orange-800">
                    <UserRoundX className="h-5 w-5" /> Allerta assenze
                  </span>
                }
                description="Colleghi assenti con attività in scadenza: valuta la riassegnazione."
              />
              <ul className="divide-y divide-slate-100">
                {d.allerte.map(({ assenza, tasks, totale }) => (
                  <li key={assenza.id} className="px-4 py-3 sm:px-5">
                    <div className="flex items-center gap-2">
                      <Avatar nome={assenza.user.nome} colore={assenza.user.colore} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-slate-900">{assenza.user.nome}</p>
                        <p className="text-xs text-slate-500">
                          {TIPI_ASSENZA[assenza.tipo as keyof typeof TIPI_ASSENZA] ?? assenza.tipo} dal {formatDate(assenza.dataInizio)} al {formatDate(assenza.dataFine)}
                        </p>
                      </div>
                      <Badge color="orange">{totale} attività</Badge>
                    </div>
                    <ul className="mt-2 space-y-1 text-xs text-slate-600">
                      {tasks.map((t) => (
                        <li key={t.id} className="flex items-center gap-2">
                          <span className={cn("shrink-0 font-medium", t.scadenza < d.oggi ? "text-red-600" : "text-slate-500")}>{formatDate(t.scadenza)}</span>
                          <Link href={`/attivita/${t.id}`} className="min-w-0 truncate hover:text-brand-700">
                            {t.titolo}
                            {t.client ? ` (${t.client.denominazione})` : ""}
                          </Link>
                        </li>
                      ))}
                      {totale > tasks.length && <li className="text-slate-400">…e altre {totale - tasks.length}</li>}
                    </ul>
                    <Link
                      href={`/attivita?assegnatario=${assenza.userId}&stato=aperte&ordina=scadenza&a=${toDateInputValue(assenza.dataFine)}`}
                      className="mt-2 inline-flex min-h-10 items-center gap-1 text-xs font-medium text-orange-800 hover:underline sm:min-h-0"
                    >
                      Riassegna le attività <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <Card>
            <CardHeader
              title="Chi è assente questa settimana"
              actions={
                <Button href="/team/assenze" variant="ghost" size="sm" className="h-10 sm:h-8">
                  Assenze <ArrowRight className="h-4 w-4" />
                </Button>
              }
            />
            <CardBody>
              {d.assentiSettimana.length === 0 ? (
                <p className="flex items-center gap-2 text-sm text-slate-500">
                  <CalendarOff className="h-4 w-4 text-slate-400" /> Nessuna assenza approvata nei prossimi 7 giorni.
                </p>
              ) : (
                <ul className="space-y-2">
                  {d.assentiSettimana.map((a) => (
                    <li key={a.id} className="flex items-center gap-2 text-sm">
                      <Avatar nome={a.user.nome} colore={a.user.colore} size="xs" />
                      <span className="min-w-0 flex-1 truncate font-medium text-slate-800">{a.user.nome}</span>
                      <Badge color={TIPO_ASSENZA_COLOR[a.tipo]}>{TIPI_ASSENZA[a.tipo as keyof typeof TIPI_ASSENZA] ?? a.tipo}</Badge>
                      <span className="shrink-0 text-xs text-slate-500">
                        {formatDate(a.dataInizio, "d/M")} – {formatDate(a.dataFine, "d/M")}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Ultime email da clienti"
              actions={
                <Button href="/email" variant="ghost" size="sm" className="h-10 sm:h-8">
                  Email <ArrowRight className="h-4 w-4" />
                </Button>
              }
            />
            {d.ultimeEmail.length === 0 ? (
              <CardBody>
                <p className="flex items-center gap-2 text-sm text-slate-500">
                  <Mail className="h-4 w-4 text-slate-400" /> Nessuna email associata a clienti.
                </p>
              </CardBody>
            ) : (
              <ul className="divide-y divide-slate-100">
                {d.ultimeEmail.map((e) => (
                  <li key={e.id}>
                    <Link href={`/email/${e.id}`} className="block px-4 py-2.5 hover:bg-slate-50 sm:px-5">
                      <p className="truncate text-sm font-medium text-slate-900">{e.subject || "(senza oggetto)"}</p>
                      <p className="truncate text-xs text-slate-500">
                        {e.fromName || e.fromAddr}
                        {e.client ? ` · ${e.client.denominazione}` : ""} · {formatRelative(e.receivedAt)}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card id="documenti-clienti" className="scroll-mt-20">
            <CardHeader title="Ultimi documenti dai clienti" description="I cinque caricati più di recente dal portale" />
            {d.ultimiDocumenti.length === 0 ? (
              <CardBody>
                <p className="flex items-center gap-2 text-sm text-slate-500">
                  <FileUp className="h-4 w-4 text-slate-400" /> Nessun documento caricato dai clienti.
                </p>
              </CardBody>
            ) : (
              <ul className="divide-y divide-slate-100">
                {d.ultimiDocumenti.map((doc) => (
                  <li key={doc.id}>
                    <Link href={`/clienti/${doc.client.id}?tab=documenti`} className="block px-4 py-2.5 hover:bg-slate-50 sm:px-5">
                      <p className="truncate text-sm font-medium text-slate-900">{doc.nome}</p>
                      <p className="truncate text-xs text-slate-500">
                        {doc.client.denominazione}
                        {doc.uploadedBy ? ` · ${doc.uploadedBy.nome}` : ""} · {formatRelative(doc.createdAt)}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
