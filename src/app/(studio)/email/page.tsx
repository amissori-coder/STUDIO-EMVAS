import type { Metadata } from "next";
import Link from "next/link";
import { Archive, Inbox, Mails, MailX, Send, Settings, Star, UserRoundSearch, type LucideIcon } from "lucide-react";
import { requireStaff } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import { isGoogleConfigured } from "@/lib/auth/google";
import { haServizio } from "@/lib/google/servizi";
import { addDays, cn, formatDataBreve, formatDateTime, formatRelative, startOfDayLocal, toDateInputValue } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Pillole, type Pillola } from "@/components/ui/Pillole";
import { EmailAccountsBar } from "@/modules/email/SyncButton";
import { ElencoPosta, type RigaPosta } from "@/modules/email/ElencoPosta";
import { RicercaPosta } from "@/modules/email/RicercaPosta";
import { ScriviEmailButton } from "@/modules/google/ScriviEmailButton";
import { descriviRicerca, interpretaRicerca, nuovaRicerca, scriviRicerca, type RicercaEmail } from "@/modules/email/ricerca";
import {
  EMAIL_PAGE_SIZE,
  VISTA_PREDEFINITA,
  VISTE_EMAIL,
  chiaveConversazione,
  contaConversazioni,
  contatoriPosta,
  listActiveClientsForSelect,
  listEmails,
  listGoogleAccounts,
  parseEmailFilters,
  type VistaEmail,
} from "@/modules/email/queries";

export const metadata: Metadata = { title: "Posta" };

const ICONE: Record<VistaEmail, LucideIcon> = { arrivo: Inbox, "da-associare": UserRoundSearch, speciali: Star, inviate: Send, archiviate: Archive, tutte: Mails };

const VUOTE: Record<VistaEmail, { titolo: string; testo?: string }> = {
  arrivo: { titolo: "Nessuna email in arrivo", testo: "Le email compaiono qui dopo la sincronizzazione. Quelle archiviate restano in «Archiviate»." },
  "da-associare": { titolo: "Nessuna email da associare", testo: "Tutte le email importate sono già associate a un cliente o archiviate." },
  speciali: { titolo: "Nessuna email con la stella", testo: "Metti la stella alle email da tenere d'occhio: le ritrovi qui." },
  inviate: { titolo: "Nessuna email inviata" },
  archiviate: { titolo: "Nessuna email archiviata" },
  tutte: { titolo: "Nessuna email importata" },
};

export default async function EmailPage(props: PageProps<"/email">) {
  const user = await requireStaff();
  const sp = await props.searchParams;
  const filters = parseEmailFilters(sp);

  const accounts = await listGoogleAccounts();
  if (accounts.length === 0) {
    const configured = isGoogleConfigured();
    const isAdmin = user.ruolo === "ADMIN";
    let description: string;
    if (configured) {
      description =
        "Per vedere qui le email dello studio, collega il tuo account Gmail dalla pagina Impostazioni: le email verranno importate e associate automaticamente ai clienti in base agli indirizzi.";
    } else if (isAdmin) {
      description =
        "Il collegamento con Google non è ancora configurato su questo server: va fatto una volta sola, seguendo il punto 8 della guida di installazione («Collegare Gmail»). Dopo, ogni collaboratore potrà collegare la propria casella dalle Impostazioni.";
    } else {
      description = "L'integrazione Gmail non è ancora attiva per lo studio: contatta l'amministratore.";
    }
    return (
      <>
        <PageHeader title="Posta" description="Casella unificata delle email Gmail dello studio" />
        <EmptyState
          icon={<MailX />}
          title="Nessuna casella Gmail collegata"
          description={description}
          action={
            configured ? (
              <Button href="/impostazioni" variant="primary">
                <Settings className="h-4 w-4" /> Vai alle Impostazioni
              </Button>
            ) : undefined
          }
        />
      </>
    );
  }

  const oggi = new Date();
  const [clienti, result, contatori, mioAccount] = await Promise.all([
    listActiveClientsForSelect(),
    listEmails(filters, user.id),
    contatoriPosta(user.id),
    prisma.googleAccount.findUnique({ where: { userId: user.id }, select: { googleEmail: true, scope: true } }),
  ]);
  const conversazioni = await contaConversazioni(result.items, user.id);

  const canSync = user.ruolo === "ADMIN" || accounts.some((a) => a.userId === user.id);
  const chips = accounts.map((a) => ({
    id: a.id,
    googleEmail: a.googleEmail,
    userName: a.user.nome,
    lastSyncLabel: a.lastSyncAt ? formatRelative(a.lastSyncAt) : null,
    syncError: a.syncError,
  }));

  const href = (cambia: { vista?: VistaEmail; pagina?: number; q?: string }) => {
    const p = new URLSearchParams();
    const vista = cambia.vista ?? filters.vista;
    if (vista !== VISTA_PREDEFINITA) p.set("vista", vista);
    const q = cambia.q ?? filters.q ?? "";
    if (q) p.set("q", q);
    if (filters.cliente) p.set("cliente", filters.cliente);
    if (filters.casella) p.set("casella", filters.casella);
    if (cambia.pagina && cambia.pagina > 1) p.set("pagina", String(cambia.pagina));
    const s = p.toString();
    return s ? `/email?${s}` : "/email";
  };

  // Le viste, come le etichette di Gmail: accanto a «Posta in arrivo» le email da leggere, accanto a «Da associare» quante ne restano
  const numeri: Partial<Record<VistaEmail, number>> = { arrivo: contatori.daLeggere, "da-associare": contatori.daAssociare };
  const viste = (Object.keys(VISTE_EMAIL) as VistaEmail[]).map((k) => ({ chiave: k, label: VISTE_EMAIL[k], href: href({ vista: k }), n: numeri[k], attiva: k === filters.vista, icon: ICONE[k] }));
  const pillole: Pillola[] = viste.map((v) => ({ href: v.href, label: v.label, n: v.n || undefined, attiva: v.attiva }));

  // La ricerca: com'è stata capita, i campi per la finestra «Opzioni» e i filtri rapidi
  const ricerca = interpretaRicerca(filters.q ?? "", oggi);
  const capito = descriviRicerca(ricerca);
  const settimana = startOfDayLocal(addDays(oggi, -7));
  const ultimi7 = ricerca.dal?.getTime() === settimana.getTime();
  const con = (cambia: Partial<RicercaEmail>) => href({ q: scriviRicerca({ ...ricerca, ...cambia }) });
  const rapidi: Pillola[] = [
    { label: "Da leggere", href: con({ daLeggere: ricerca.daLeggere === true ? undefined : true }), attiva: ricerca.daLeggere === true },
    { label: "Con allegati", href: con({ conAllegati: ricerca.conAllegati ? undefined : true }), attiva: !!ricerca.conAllegati },
    { label: "Ultimi 7 giorni", href: con({ dal: ultimi7 ? undefined : settimana }), attiva: ultimi7 },
  ];
  const campi = {
    parole: ricerca.parole.map((p) => (/\s/.test(p) ? `"${p}"` : p)).join(" "),
    da: ricerca.da.join(" "),
    a: ricerca.a.join(" "),
    oggetto: ricerca.oggetto.join(" "),
    conAllegati: !!ricerca.conAllegati,
    dal: ricerca.dal ? toDateInputValue(ricerca.dal) : "",
    al: ricerca.al ? toDateInputValue(addDays(ricerca.al, -1)) : "",
  };
  const resto = scriviRicerca({ ...nuovaRicerca(), cliente: ricerca.cliente, allegato: ricerca.allegato, escluse: ricerca.escluse, daLeggere: ricerca.daLeggere, speciali: ricerca.speciali });

  const first = (filters.pagina - 1) * EMAIL_PAGE_SIZE + 1;
  const last = Math.min(result.total, filters.pagina * EMAIL_PAGE_SIZE);
  const clienteSelezionato = filters.cliente ? clienti.find((c) => c.id === filters.cliente) : null;
  const filtrata = !!(filters.q || filters.cliente || filters.casella);

  const righe: RigaPosta[] = result.items.map((e) => ({
    id: e.id,
    mittente: e.fromName || e.fromAddr,
    oggetto: e.subject || "(senza oggetto)",
    anteprima: e.snippet ?? "",
    data: formatDataBreve(e.receivedAt, oggi),
    dataCompleta: formatDateTime(e.receivedAt),
    daLeggere: e.isUnread,
    speciale: e.speciale,
    archiviata: e.archiviata,
    allegati: e.hasAttachments,
    cliente: e.client ? { nome: e.client.denominazione, auto: e.linkAuto } : null,
    attivita: e.task?.titolo ?? null,
    casella: accounts.length > 1 ? e.account.googleEmail : null,
    messaggi: conversazioni[chiaveConversazione(e)] ?? 1,
    creaAttivitaHref: `/attivita/nuova?email=${e.id}`,
  }));

  return (
    <>
      <PageHeader
        title="Posta"
        description="Le email delle caselle Gmail collegate dallo staff, in un posto solo"
        actions={
          isGoogleConfigured() ? (
            <ScriviEmailButton attivo={haServizio(mioAccount?.scope, "invio")} mittente={mioAccount?.googleEmail ?? null} variant="primary" etichetta="Scrivi" tasto="c" />
          ) : undefined
        }
      />

      <div className="space-y-4">
        <EmailAccountsBar accounts={chips} canSync={canSync} />

        <div className="lg:grid lg:grid-cols-[200px_minmax(0,1fr)] lg:items-start lg:gap-5">
          <Pillole voci={pillole} etichetta="Viste della posta" className="mb-3 lg:hidden" />
          <nav aria-label="Viste della posta" className="hidden lg:block">
            <ul className="space-y-0.5">
              {viste.map((v) => (
                <li key={v.chiave}>
                  <Link
                    href={v.href}
                    aria-current={v.attiva ? "true" : undefined}
                    className={cn(
                      "flex h-8 items-center gap-2.5 rounded-full px-3 text-[13px] transition-colors",
                      v.attiva ? "bg-slate-900 font-medium text-white" : "text-slate-700 hover:bg-slate-200/70",
                    )}
                  >
                    <v.icon className={cn("h-4 w-4 shrink-0", v.attiva ? "text-white" : "text-slate-500")} strokeWidth={1.75} />
                    <span className="min-w-0 flex-1 truncate">{v.label}</span>
                    {!!v.n && <span className={cn("tabular text-xs", v.attiva ? "text-white/80" : "font-semibold text-slate-900")}>{v.n}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <div className="min-w-0 space-y-3">
            <RicercaPosta
              key={`${filters.vista}|${filters.q ?? ""}|${filters.cliente ?? ""}|${filters.casella ?? ""}`}
              vista={filters.vista}
              q={filters.q ?? ""}
              cliente={filters.cliente}
              casella={filters.casella}
              clienti={clienti}
              caselle={accounts.map((a) => ({ id: a.id, googleEmail: a.googleEmail }))}
              campi={campi}
              resto={resto}
            />
            <Pillole voci={rapidi} etichetta="Filtri rapidi" />

            {(capito.length > 0 || clienteSelezionato) && (
              <p className="text-[13px] text-slate-600">
                {capito.length > 0 && (
                  <>
                    Cerco: <span className="text-slate-900">{capito.join(" · ")}</span>
                  </>
                )}
                {capito.length > 0 && clienteSelezionato && " · "}
                {clienteSelezionato && (
                  <>
                    email del cliente{" "}
                    <Link href={`/clienti/${clienteSelezionato.id}`} className="font-medium rimando">
                      {clienteSelezionato.denominazione}
                    </Link>
                  </>
                )}
              </p>
            )}

            {righe.length === 0 ? (
              <EmptyState icon={<Inbox />} title={filtrata ? "Nessuna email corrisponde alla ricerca" : VUOTE[filters.vista].titolo} description={filtrata ? "Prova con meno parole, o cerca in «Tutta la posta»." : VUOTE[filters.vista].testo} />
            ) : (
              <ElencoPosta
                key={`${filters.vista}|${filters.pagina}|${filters.q ?? ""}|${filters.cliente ?? ""}|${filters.casella ?? ""}`}
                righe={righe}
                nascondeArchiviate={filters.vista === "arrivo" || filters.vista === "da-associare"}
                soloArchiviate={filters.vista === "archiviate"}
                clienti={clienti}
                intervallo={`${first}–${last} di ${result.total}`}
                precedente={filters.pagina > 1 ? href({ pagina: filters.pagina - 1 }) : null}
                successiva={filters.pagina < result.pages ? href({ pagina: filters.pagina + 1 }) : null}
              />
            )}
          </div>
        </div>
      </div>
    </>
  );
}
