import { Suspense, type ReactNode } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Briefcase, CalendarDays, CalendarOff, Check, ClipboardList, FileUp, ListChecks, Mail, Plus, UserRoundX } from "lucide-react";
import { requireStaff } from "@/lib/auth/guards";
import { TIPI_ASSENZA } from "@/lib/constants";
import { cn, conta, describeDeadline, daysUntil, formatDate, formatDateLong, formatRelative, toDateInputValue } from "@/lib/utils";
import { Alert } from "@/components/ui/Alert";
import { Avatar } from "@/components/ui/Avatar";
import { Badge, TIPO_ASSENZA_COLOR } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { completaTaskDashboardAction } from "@/modules/team/actions";
import { ATTESA_BREVE, daQuanto } from "@/modules/attivita/lib";
import { loadDashboard, type ColonnaInArrivo, type DashboardData } from "@/modules/team/dashboard";
import { AgendaGoogle } from "@/modules/google/AgendaGoogle";
import { DashTaskRow } from "./DashTaskRow";

export const metadata: Metadata = { title: "Home" };

/** Righe mostrate nell'elenco delle proprie attività: il resto si apre dalla pagina Attività. */
const MAX_RIGHE = 8;

function capitalizza(s: string) {
  return s ? s[0]!.toUpperCase() + s.slice(1) : s;
}

function saluto(d: Date) {
  const h = d.getHours();
  if (h < 5) return "Buonanotte";
  if (h < 13) return "Buongiorno";
  if (h < 18) return "Buon pomeriggio";
  return "Buonasera";
}

/** Collegamento dentro una frase: stesso corpo del testo, sottolineato, porta all'elenco di cui si parla. */
function Rimando({ href, children, allarme = false }: { href: string; children: ReactNode; allarme?: boolean }) {
  return (
    <Link href={href} className={cn("font-semibold underline decoration-slate-300 underline-offset-[3px] hover:decoration-current", allarme ? "text-red-700" : "text-slate-900")}>
      {children}
    </Link>
  );
}

/**
 * «Il punto di oggi»: poche frasi costruite dai dati (nessuna stima, nessun testo generato),
 * ognuna con il rimando all'elenco di cui parla.
 */
function PuntoDiOggi({ d, isAdmin }: { d: DashboardData; isAdmin: boolean }) {
  const k = d.kpi;
  const mie = "/attivita?assegnatario=me";
  const restoSettimana = k.settimanaMie - k.oggiMie;
  const scaduteAltrui = k.scaduteTotali - k.scaduteMie;
  const settimanaAltrui = k.settimanaTotali - k.settimanaMie;
  const assentiSenzaAllerta = d.assentiSettimana.filter((a) => !d.allerte.some((al) => al.assenza.id === a.id));
  return (
    <div className="space-y-2 text-[14.5px] leading-relaxed text-slate-700">
      <p>
        {k.scaduteMie > 0 && k.oggiMie > 0 ? (
          <>
            Hai{" "}
            <Rimando href={`${mie}&periodo=scadute`} allarme>
              {conta(k.scaduteMie, "attività scaduta", "attività scadute")}
            </Rimando>{" "}
            e <Rimando href={`${mie}&periodo=oggi`}>{k.oggiMie} in scadenza oggi</Rimando>.
          </>
        ) : k.scaduteMie > 0 ? (
          <>
            Hai{" "}
            <Rimando href={`${mie}&periodo=scadute`} allarme>
              {conta(k.scaduteMie, "attività scaduta", "attività scadute")}
            </Rimando>
            , nessuna in scadenza oggi.
          </>
        ) : k.oggiMie > 0 ? (
          <>
            Hai <Rimando href={`${mie}&periodo=oggi`}>{conta(k.oggiMie, "attività", "attività")} in scadenza oggi</Rimando> e nessun arretrato.
          </>
        ) : (
          <>Non hai attività scadute né in scadenza oggi.</>
        )}{" "}
        {restoSettimana > 0 ? (
          <>
            Entro sette giorni ne arrivano <Rimando href={`${mie}&periodo=settimana`}>{k.scaduteMie + k.oggiMie > 0 ? `altre ${restoSettimana}` : restoSettimana}</Rimando>.
          </>
        ) : (
          <>Per i prossimi sette giorni non hai altro in scadenza.</>
        )}
      </p>
      {(scaduteAltrui > 0 || settimanaAltrui > 0 || k.senzaAssegnatario > 0) && (
        <p>
          Nel resto dello studio:{" "}
          {scaduteAltrui > 0 && (
            <>
              <Rimando href="/attivita?periodo=scadute" allarme>
                {conta(scaduteAltrui, "attività scaduta", "attività scadute")}
              </Rimando>
              {settimanaAltrui > 0 || k.senzaAssegnatario > 0 ? ", " : "."}
            </>
          )}
          {settimanaAltrui > 0 && (
            <>
              <Rimando href="/attivita?periodo=settimana">{settimanaAltrui} in scadenza entro sette giorni</Rimando>
              {k.senzaAssegnatario > 0 ? ", " : "."}
            </>
          )}
          {k.senzaAssegnatario > 0 && (
            <>
              <Rimando href="/attivita?assegnatario=nessuno" allarme>
                {k.senzaAssegnatario} senza assegnatario
              </Rimando>
              .
            </>
          )}
        </p>
      )}
      {d.allerte.map(({ assenza, totale }) => (
        <p key={assenza.id}>
          {assenza.user.nome} è assente fino al {formatDate(assenza.dataFine, "d MMMM")} e ha {conta(totale, "attività", "attività")} in scadenza:{" "}
          <Rimando href={`/attivita?assegnatario=${assenza.userId}&a=${toDateInputValue(assenza.dataFine)}`}>{totale === 1 ? "riassegnala" : "riassegnale"}</Rimando>.
        </p>
      ))}
      {assentiSenzaAllerta.length > 0 && (
        <p>
          In settimana {assentiSenzaAllerta.length === 1 ? "è assente" : "sono assenti"}{" "}
          {assentiSenzaAllerta.map((a, i) => (
            <span key={a.id}>
              {i > 0 && (i === assentiSenzaAllerta.length - 1 ? " e " : ", ")}
              {a.user.nome} ({formatDate(a.dataInizio, "d/M")}–{formatDate(a.dataFine, "d/M")})
            </span>
          ))}
          , senza attività scoperte.
        </p>
      )}
      {k.ferme > 0 && (
        <p>
          {k.ferme === 1 ? "Una tua attività è ferma" : `${k.ferme} tue attività sono ferme`} in attesa del cliente
          {d.fermaDal ? `, la più vecchia ${daQuanto(d.fermaDal)}` : ""}: <Rimando href="/attivita?assegnatario=me&attesa=CLIENTE">{k.ferme === 1 ? "valuta un sollecito" : "valuta i solleciti"}</Rimando>.
        </p>
      )}
      {isAdmin && k.assenzeInAttesa > 0 && (
        <p>
          Ci {k.assenzeInAttesa === 1 ? "è" : "sono"} <Rimando href="/team/assenze?stato=RICHIESTA">{conta(k.assenzeInAttesa, "richiesta di assenza", "richieste di assenza")} da approvare</Rimando>.
        </p>
      )}
    </div>
  );
}

/** Una colonna della striscia «In arrivo»: il giorno, quante attività, le prime tre. */
function Colonna({ c, oggi }: { c: ColonnaInArrivo; oggi: Date }) {
  const indietro = c.giorno === null;
  const eOggi = !indietro && c.giorno!.getTime() === oggi.getTime();
  const giornoIso = c.giorno ? toDateInputValue(c.giorno) : "";
  const href = indietro ? "/attivita?periodo=scadute" : `/attivita?da=${giornoIso}&a=${giornoIso}`;
  const festivo = !!c.giorno && (c.giorno.getDay() === 0 || c.giorno.getDay() === 6);
  return (
    <div className={cn("flex min-h-[124px] w-[150px] shrink-0 flex-col border-l border-slate-200 px-3 py-2.5 first:border-l-0 lg:w-auto lg:min-w-0", festivo && "bg-slate-50/70")}>
      <Link href={href} className="group flex items-baseline justify-between gap-2">
        <span className={cn("etichetta", indietro && c.totale > 0 ? "text-red-700" : eOggi ? "text-slate-900" : undefined)}>
          {indietro ? "Indietro" : eOggi ? `Oggi · ${formatDate(c.giorno, "d")}` : formatDate(c.giorno, "EEE d")}
        </span>
        <span className={cn("tabular text-[15px] font-semibold leading-none", c.totale === 0 ? "text-slate-300" : indietro ? "text-red-700" : "text-slate-900")}>{c.totale}</span>
      </Link>
      {c.totale === 0 ? (
        <p className="mt-2 text-xs text-slate-400">{indietro ? "Nessun arretrato" : "Niente in scadenza"}</p>
      ) : (
        <>
          <p className="mt-0.5 text-[11.5px] text-slate-500">{c.mie === 0 ? "nessuna tua" : c.totale === 1 ? "tua" : c.mie === c.totale ? "tutte tue" : c.mie === 1 ? "1 tua" : `${c.mie} tue`}</p>
          <ul className="mt-1.5 space-y-1">
            {c.prime.map((v) => (
              <li key={v.id}>
                <Link href={`/attivita/${v.id}`} title={v.cliente ? `${v.titolo} · ${v.cliente}` : v.titolo} className="flex items-start gap-1.5 text-xs leading-snug text-slate-700 hover:text-slate-950">
                  <span className={cn("mt-[5px] h-1.5 w-1.5 shrink-0 rounded-full", v.mia ? "bg-slate-900" : "border border-slate-400")} aria-hidden="true" />
                  <span className="line-clamp-2 min-w-0">{v.titolo}</span>
                </Link>
              </li>
            ))}
          </ul>
          {c.totale > c.prime.length && (
            <Link href={href} className="mt-auto pt-1.5 text-[11.5px] font-medium text-slate-500 hover:text-slate-900">
              +{c.totale - c.prime.length} {c.totale - c.prime.length === 1 ? "altra" : "altre"}
            </Link>
          )}
        </>
      )}
    </div>
  );
}

/** Riga di un elenco «da smistare»: nome, numero, freccia. */
function DaSmistare({ href, label, n, allarme = false }: { href: string; label: string; n: number; allarme?: boolean }) {
  return (
    <li>
      <Link href={href} className="flex min-h-10 items-center gap-3 px-4 py-1.5 text-[13px] hover:bg-slate-50 lg:min-h-9">
        <span className={cn("min-w-0 flex-1 truncate", n > 0 ? "text-slate-800" : "text-slate-500")}>{label}</span>
        <span className={cn("tabular font-semibold", n === 0 ? "text-slate-300" : allarme ? "text-red-700" : "text-slate-900")}>{n}</span>
      </Link>
    </li>
  );
}

export default async function DashboardPage(props: PageProps<"/dashboard">) {
  const user = await requireStaff();
  const sp = await props.searchParams;
  const isAdmin = user.ruolo === "ADMIN";
  const d = await loadDashboard(user);
  const now = new Date();
  const nomeBreve = user.nome.split(/\s+/)[0] ?? user.nome;
  const mieTotali = d.kpi.scaduteMie + d.kpi.settimanaMie;
  // la prima cosa da fare è la più urgente fra quelle che toccano allo studio: quelle ferme dal cliente vengono dopo
  const prima = d.mieAttivita.find((t) => t.attesa === "STUDIO") ?? d.mieAttivita[0];
  const primaScaduta = prima ? daysUntil(prima.scadenza) < 0 : false;
  const azioni = [
    { href: "/attivita/nuova", label: "Nuova attività", icon: Plus },
    { href: "/clienti/nuovo", label: "Nuovo cliente", icon: Briefcase },
    { href: "/email", label: "Apri la posta", icon: Mail },
    { href: "/scadenzario", label: "Scadenzario", icon: CalendarDays },
    { href: "/team/assenze", label: "Segna un'assenza", icon: CalendarOff },
    ...(isAdmin ? [{ href: "/adempimenti", label: "Pianificazione annuale", icon: ClipboardList }] : []),
  ];

  return (
    <>
      <div className="mb-4">
        <p className="etichetta">{capitalizza(formatDateLong(now))}</p>
        <h1 className="titolo-pagina mt-1">
          {saluto(now)}, {nomeBreve}
        </h1>
      </div>

      {sp.errore === "solo-admin" && (
        <Alert kind="warning" className="mb-4">
          La pagina richiesta è riservata agli amministratori.
        </Alert>
      )}

      {d.pianificazioneMancante && (
        <Alert kind="info" className="mb-4" title={`Nessun adempimento pianificato per il ${d.oggi.getFullYear()}`}>
          <p>Genera le scadenze fiscali dell&apos;anno per tutti i clienti con la pianificazione massiva.</p>
          <Link href="/adempimenti" className="mt-1 inline-flex min-h-10 items-center gap-1 text-sm font-medium text-slate-900 underline decoration-slate-300 underline-offset-[3px] sm:min-h-0">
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
          <Link href="/adempimenti" className="mt-1 inline-flex min-h-10 items-center gap-1 text-sm font-medium text-slate-900 underline decoration-slate-300 underline-offset-[3px] sm:min-h-0">
            Vai agli adempimenti <ArrowRight className="h-4 w-4" />
          </Link>
        </Alert>
      )}

      {/* Il punto di oggi e la prima cosa da fare */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardBody className="flex h-full flex-col">
            <h2 className="etichetta mb-2">Il punto di oggi</h2>
            <PuntoDiOggi d={d} isAdmin={isAdmin} />
            <div className="-mx-4 mt-auto flex gap-1.5 overflow-x-auto px-4 pb-0.5 pt-4 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
              {azioni.map((a) => (
                <Link
                  key={a.href}
                  href={a.href}
                  className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-slate-200 bg-white px-3.5 text-[13px] font-medium text-slate-700 transition-colors hover:border-slate-400 hover:text-slate-900 lg:h-8"
                >
                  <a.icon className="h-3.5 w-3.5 text-slate-500" strokeWidth={1.75} /> {a.label}
                </Link>
              ))}
            </div>
          </CardBody>
        </Card>

        <Card className="lg:col-span-2">
          <CardBody className="flex h-full flex-col">
            <h2 className="etichetta mb-2">La prima cosa da fare</h2>
            {prima ? (
              <>
                <Link href={`/attivita/${prima.id}`} className="text-[16px] font-semibold leading-snug tracking-[-0.01em] text-slate-900 hover:underline">
                  {prima.titolo}
                </Link>
                <p className="mt-1.5 text-[13px] text-slate-600">
                  {prima.client && (
                    <>
                      <Link href={`/clienti/${prima.client.id}`} className="hover:text-slate-900 hover:underline">
                        {prima.client.denominazione}
                      </Link>
                      {" · "}
                    </>
                  )}
                  <span className={cn(primaScaduta && "font-medium text-red-700")}>
                    {formatDate(prima.scadenza)}, {describeDeadline(prima.scadenza)}
                  </span>
                  {prima.priorita === "ALTA" && " · priorità alta"}
                  {prima.attesa !== "STUDIO" && ` · ${(ATTESA_BREVE[prima.attesa] ?? "").toLowerCase()} ${daQuanto(prima.attesaDal)}`}
                </p>
                <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
                  <Button href={`/attivita/${prima.id}`} size="sm">
                    Apri <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                  <form action={completaTaskDashboardAction}>
                    <input type="hidden" name="id" value={prima.id} />
                    <SubmitButton variant="outline" size="sm">
                      <Check className="h-4 w-4" /> Segna come fatta
                    </SubmitButton>
                  </form>
                </div>
              </>
            ) : (
              <>
                <p className="text-[14.5px] leading-relaxed text-slate-700">Niente di urgente assegnato a te nei prossimi sette giorni.</p>
                <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
                  <Button href="/attivita" variant="outline" size="sm">
                    Guarda le attività dello studio <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </>
            )}
          </CardBody>
        </Card>
      </div>

      {/* In arrivo: arretrato e sette giorni */}
      <Card className="mt-4 overflow-hidden">
        <CardHeader
          title="In arrivo"
          description="Le scadenze aperte di tutto lo studio: l'arretrato e i prossimi sette giorni."
          actions={
            <Button href="/scadenzario" variant="ghost" size="sm">
              Scadenzario <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          }
        />
        <div className="flex overflow-x-auto lg:grid lg:grid-cols-8 lg:overflow-visible">
          {d.inArrivo.map((c) => (
            <Colonna key={c.giorno ? c.giorno.getTime() : "indietro"} c={c} oggi={d.oggi} />
          ))}
        </div>
      </Card>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-5">
        {/* Colonna principale */}
        <div className="space-y-4 lg:col-span-3">
          <Card>
            <CardHeader
              title="Le mie attività"
              description="Scadute e in scadenza nei prossimi sette giorni."
              actions={
                <Button href="/attivita?assegnatario=me" variant="ghost" size="sm">
                  Tutte <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              }
            />
            {d.mieAttivita.length === 0 ? (
              <CardBody>
                <p className="flex items-center gap-2 text-[13px] text-slate-500">
                  <ListChecks className="h-4 w-4 text-slate-400" /> Nessuna attività urgente assegnata a te.
                </p>
              </CardBody>
            ) : (
              <ul className="divide-y divide-slate-100">
                {d.mieAttivita.slice(0, MAX_RIGHE).map((t) => (
                  <DashTaskRow key={t.id} task={t} quickComplete />
                ))}
                {mieTotali > MAX_RIGHE && (
                  <li>
                    <Link href="/attivita?assegnatario=me" className="flex min-h-10 items-center justify-center gap-1 px-4 py-2 text-[13px] font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900">
                      Vedi tutte le {mieTotali} <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </li>
                )}
              </ul>
            )}
          </Card>
          <Card>
            <CardHeader
              title="Ultime email da clienti"
              actions={
                <Button href="/email" variant="ghost" size="sm">
                  Email <ArrowRight className="h-3.5 w-3.5" />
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
                    <Link href={`/email/${e.id}`} className="block px-4 py-2 hover:bg-slate-50">
                      <p className="truncate text-[13px] font-medium text-slate-900">{e.subject || "(senza oggetto)"}</p>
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
                    <Link href={`/clienti/${doc.client.id}?tab=documenti`} className="block px-4 py-2 hover:bg-slate-50">
                      <p className="truncate text-[13px] font-medium text-slate-900">{doc.nome}</p>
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

        {/* Colonna laterale */}
        <div className="space-y-4 lg:col-span-2">
          <Card>
            <CardHeader title="Da smistare" />
            <ul className="divide-y divide-slate-100">
              <DaSmistare href="/email?vista=da-associare" label="Email da associare a un cliente" n={d.kpi.emailDaAssociare} />
              <DaSmistare href="/chat" label="Chat con messaggi nuovi" n={d.kpi.chatNonLette} />
              <DaSmistare href="/documenti?vista=da-smistare" label="Documenti arrivati da mettere in cartella" n={d.kpi.documentiDaSmistare} />
              <DaSmistare href="/documenti/richieste" label="Documenti richiesti: consegne da controllare" n={d.kpi.richiesteConsegnate} />
              <DaSmistare href="/documenti/richieste" label="Documenti richiesti e non arrivati alla scadenza" n={d.kpi.richiesteScadute} allarme />
              <DaSmistare href="#documenti-clienti" label="Documenti arrivati dai clienti in 7 giorni" n={d.kpi.documentiClienti7g} />
              <DaSmistare href="/attivita?assegnatario=nessuno" label="Attività senza assegnatario" n={d.kpi.senzaAssegnatario} allarme />
              {isAdmin && <DaSmistare href="/team/assenze?stato=RICHIESTA" label="Assenze da approvare" n={d.kpi.assenzeInAttesa} />}
            </ul>
          </Card>

          <Suspense fallback={null}>
            <AgendaGoogle userId={user.id} />
          </Suspense>
          {d.allerte.length > 0 && (
            <Card>
              <CardHeader
                title={
                  <span className="inline-flex items-center gap-2">
                    <UserRoundX className="h-4 w-4 text-red-700" /> Assenti con attività in scadenza
                  </span>
                }
                description="Valuta se riassegnarle a chi è in studio."
              />
              <ul className="divide-y divide-slate-100">
                {d.allerte.map(({ assenza, tasks, totale }) => (
                  <li key={assenza.id} className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <Avatar nome={assenza.user.nome} colore={assenza.user.colore} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-slate-900">{assenza.user.nome}</p>
                        <p className="text-xs text-slate-500">
                          {TIPI_ASSENZA[assenza.tipo as keyof typeof TIPI_ASSENZA] ?? assenza.tipo} dal {formatDate(assenza.dataInizio)} al {formatDate(assenza.dataFine)}
                        </p>
                      </div>
                      <span className="tabular shrink-0 text-xs font-semibold text-red-700">{totale} attività</span>
                    </div>
                    <ul className="mt-2 space-y-1 text-xs text-slate-600">
                      {tasks.map((t) => (
                        <li key={t.id} className="flex items-center gap-2">
                          <span className={cn("shrink-0 font-medium", t.scadenza < d.oggi ? "text-red-600" : "text-slate-500")}>{formatDate(t.scadenza)}</span>
                          <Link href={`/attivita/${t.id}`} className="min-w-0 truncate hover:text-slate-950 hover:underline">
                            {t.titolo}
                            {t.client ? ` (${t.client.denominazione})` : ""}
                          </Link>
                        </li>
                      ))}
                      {totale > tasks.length && <li className="text-slate-400">…e altre {totale - tasks.length}</li>}
                    </ul>
                    <Link
                      href={`/attivita?assegnatario=${assenza.userId}&a=${toDateInputValue(assenza.dataFine)}`}
                      className="mt-2 inline-flex min-h-10 items-center gap-1 text-xs font-medium text-slate-900 underline decoration-slate-300 underline-offset-[3px] sm:min-h-0"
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
                <Button href="/team/assenze" variant="ghost" size="sm">
                  Assenze <ArrowRight className="h-3.5 w-3.5" />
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

        </div>
      </div>
    </>
  );
}
