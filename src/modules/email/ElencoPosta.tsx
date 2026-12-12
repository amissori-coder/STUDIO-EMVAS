"use client";
import Link from "next/link";
import { useEffect, useOptimistic, useRef, useState, useTransition, type MouseEvent, type ReactNode } from "react";
import { Archive, ArchiveRestore, ChevronLeft, ChevronRight, ListPlus, Mail, MailOpen, Paperclip, Star, UserRoundPlus } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import { Select } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { avvisa } from "@/components/ui/avvisi";
import { cn, conta } from "@/lib/utils";
import { aggiornaEmailAction, associaEmailAction, type OperazioneEmail } from "./actions";

/** Una riga dell'elenco, già pronta da mostrare (le date sono formattate dal server). */
export interface RigaPosta {
  id: string;
  mittente: string;
  oggetto: string;
  anteprima: string;
  data: string;
  dataCompleta: string;
  daLeggere: boolean;
  speciale: boolean;
  archiviata: boolean;
  allegati: boolean;
  cliente: { nome: string; auto: boolean } | null;
  attivita: string | null;
  /** indirizzo della casella, se ce n'è più d'una */
  casella: string | null;
  /** messaggi nella stessa conversazione (1: soltanto questo) */
  messaggi: number;
  creaAttivitaHref: string;
}

const CONTRARIA: Record<OperazioneEmail, OperazioneEmail> = {
  archivia: "ripristina",
  ripristina: "archivia",
  letta: "da-leggere",
  "da-leggere": "letta",
  stella: "togli-stella",
  "togli-stella": "stella",
};

function testoFatto(op: OperazioneEmail, n: number) {
  switch (op) {
    case "archivia":
      return n === 1 ? "Email archiviata." : `${n} email archiviate.`;
    case "ripristina":
      return n === 1 ? "Email riportata in arrivo." : `${n} email riportate in arrivo.`;
    case "letta":
      return n === 1 ? "Segnata come letta." : `${n} email segnate come lette.`;
    case "da-leggere":
      return n === 1 ? "Segnata come da leggere." : `${n} email segnate come da leggere.`;
    default:
      return "";
  }
}

/**
 * L'elenco della Posta, pensato come quello di Gmail: una riga per email, casella di selezione e stella a
 * sinistra, azioni rapide al passaggio del mouse, barra delle azioni per le email selezionate, «Annulla»
 * dopo ogni operazione. Le scorciatoie (j/k, x, e, s, Maiusc+i, Maiusc+u, t) passano da `data-tasto`.
 */
export function ElencoPosta({
  righe,
  nascondeArchiviate,
  soloArchiviate,
  clienti,
  intervallo,
  precedente,
  successiva,
}: {
  righe: RigaPosta[];
  /** la vista non mostra le archiviate: archiviando, la riga esce dall'elenco */
  nascondeArchiviate: boolean;
  /** la vista mostra solo le archiviate: ripristinando, la riga esce dall'elenco */
  soloArchiviate: boolean;
  clienti: { id: string; denominazione: string }[];
  /** «1–50 di 234» */
  intervallo: string;
  precedente: string | null;
  successiva: string | null;
}) {
  const [selezione, setSelezione] = useState<Set<string>>(new Set());
  const [inCorso, avvia] = useTransition();
  const [associa, setAssocia] = useState(false);
  const [viste, muovi] = useOptimistic(righe, (stato, mossa: { ids: string[]; op: OperazioneEmail }) => {
    const ids = new Set(mossa.ids);
    const { op } = mossa;
    if ((op === "archivia" && nascondeArchiviate) || (op === "ripristina" && soloArchiviate)) return stato.filter((r) => !ids.has(r.id));
    return stato.map((r) => {
      if (!ids.has(r.id)) return r;
      if (op === "archivia" || op === "ripristina") return { ...r, archiviata: op === "archivia" };
      if (op === "letta" || op === "da-leggere") return { ...r, daLeggere: op === "da-leggere" };
      return { ...r, speciale: op === "stella" };
    });
  });

  const selezionate = viste.filter((r) => selezione.has(r.id));
  const tutte = viste.length > 0 && selezionate.length === viste.length;
  const master = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (master.current) master.current.indeterminate = selezionate.length > 0 && !tutte;
  }, [selezionate.length, tutte]);

  function esegui(ids: string[], op: OperazioneEmail) {
    if (ids.length === 0) return;
    avvia(async () => {
      muovi({ ids, op });
      const r = await aggiornaEmailAction(ids, op);
      if (r.error) {
        avvisa(r.error);
        return;
      }
      setSelezione(new Set());
      const cambiate = r.cambiate ?? [];
      const testo = testoFatto(op, cambiate.length);
      if (!testo || cambiate.length === 0) return;
      avvisa(testo, {
        annulla: async () => {
          const indietro = await aggiornaEmailAction(cambiate, CONTRARIA[op]);
          if (indietro.error) throw new Error(indietro.error);
        },
      });
    });
  }

  /**
   * Il bersaglio di un'azione sulla riga. Con il mouse è la riga; da tastiera (dove il «clic» arriva dalle
   * scorciatoie, con `detail` a zero) sono le email selezionate, se ce ne sono: come in Gmail.
   */
  function bersaglio(e: MouseEvent, id: string) {
    return e.detail === 0 && selezionate.length > 0 ? selezionate.map((r) => r.id) : [id];
  }

  function alterna(id: string) {
    setSelezione((prima) => {
      const dopo = new Set(prima);
      if (dopo.has(id)) dopo.delete(id);
      else dopo.add(id);
      return dopo;
    });
  }

  const idsSelezionati = selezionate.map((r) => r.id);
  const qualcunaDaLeggere = selezionate.some((r) => r.daLeggere);
  const qualcunaSenzaStella = selezionate.some((r) => !r.speciale);
  const tutteArchiviate = selezionate.length > 0 && selezionate.every((r) => r.archiviata);

  return (
    <div className={cn("overflow-hidden rounded-xl border border-slate-200 bg-white", inCorso && "opacity-80")}>
      <div className="flex min-h-11 items-center gap-1 border-b border-slate-200 pr-2">
        <label className="flex h-11 w-10 shrink-0 cursor-pointer items-center justify-center" title={tutte ? "Deseleziona tutte" : "Seleziona tutte"}>
          <input
            ref={master}
            type="checkbox"
            className="h-4 w-4 rounded border-slate-300 accent-slate-900"
            checked={tutte}
            onChange={() => setSelezione(tutte ? new Set() : new Set(viste.map((r) => r.id)))}
            aria-label={tutte ? "Deseleziona tutte le email della pagina" : "Seleziona tutte le email della pagina"}
          />
        </label>
        {selezionate.length > 0 ? (
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-0.5">
            <span className="tabular mr-1 text-[13px] font-medium text-slate-900">{conta(selezionate.length, "selezionata", "selezionate")}</span>
            <Barra onClick={() => esegui(idsSelezionati, tutteArchiviate ? "ripristina" : "archivia")} icon={tutteArchiviate ? <ArchiveRestore /> : <Archive />}>
              {tutteArchiviate ? "Riporta in arrivo" : "Archivia"}
            </Barra>
            <Barra onClick={() => esegui(idsSelezionati, qualcunaDaLeggere ? "letta" : "da-leggere")} icon={qualcunaDaLeggere ? <MailOpen /> : <Mail />}>
              {qualcunaDaLeggere ? "Segna come lette" : "Segna come da leggere"}
            </Barra>
            <Barra onClick={() => esegui(idsSelezionati, qualcunaSenzaStella ? "stella" : "togli-stella")} icon={<Star />}>
              {qualcunaSenzaStella ? "Metti la stella" : "Togli la stella"}
            </Barra>
            <Barra onClick={() => setAssocia(true)} icon={<UserRoundPlus />}>
              Associa a un cliente
            </Barra>
          </div>
        ) : (
          <span className="min-w-0 flex-1 truncate text-xs text-slate-500">Seleziona le email per archiviarle, segnarle o associarle insieme</span>
        )}
        <div className="ml-auto flex shrink-0 items-center gap-0.5 text-xs text-slate-500">
          <span className="tabular px-1">{intervallo}</span>
          <Freccia href={precedente} etichetta="Email più recenti">
            <ChevronLeft className="h-4 w-4" />
          </Freccia>
          <Freccia href={successiva} etichetta="Email meno recenti">
            <ChevronRight className="h-4 w-4" />
          </Freccia>
        </div>
      </div>

      <ul>
        {viste.map((r) => {
          const scelta = selezione.has(r.id);
          return (
            <li
              key={r.id}
              data-riga
              className={cn(
                "group relative flex items-stretch border-b border-slate-100 last:border-b-0 hover:bg-slate-100 focus-within:bg-slate-100",
                scelta ? "bg-accent-50" : r.daLeggere ? "bg-white" : "bg-slate-50",
              )}
            >
              <label className="flex w-10 shrink-0 cursor-pointer items-center justify-center">
                <input
                  type="checkbox"
                  data-riga-seleziona
                  className="h-4 w-4 rounded border-slate-300 accent-slate-900"
                  checked={scelta}
                  onChange={() => alterna(r.id)}
                  aria-label={`Seleziona l'email «${r.oggetto}» di ${r.mittente}`}
                />
              </label>
              <button
                type="button"
                data-tasto="s"
                onClick={(e) => esegui(bersaglio(e, r.id), r.speciale ? "togli-stella" : "stella")}
                aria-pressed={r.speciale}
                aria-label={r.speciale ? "Togli la stella" : "Metti la stella"}
                title={r.speciale ? "Speciale: togli la stella" : "Metti la stella"}
                className={cn("flex w-8 shrink-0 items-center justify-center", r.speciale ? "text-accent-500" : "text-slate-300 hover:text-slate-500")}
              >
                <Star className="h-4 w-4" fill={r.speciale ? "currentColor" : "none"} strokeWidth={1.75} />
              </button>

              <Link
                href={`/email/${r.id}`}
                data-riga-fuoco
                className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 py-2 pl-1 pr-3 text-[13px] focus:outline-none sm:flex sm:h-10 sm:items-center sm:py-0"
              >
                <span className={cn("min-w-0 truncate sm:w-44 sm:shrink-0 lg:w-52", r.daLeggere ? "font-semibold text-slate-900" : "text-slate-700")}>
                  {r.mittente}
                  {r.messaggi > 1 && <span className="tabular ml-1 text-xs font-normal text-slate-500">{r.messaggi}</span>}
                </span>
                <span className={cn("flex shrink-0 items-center gap-1.5 text-xs sm:order-3", r.daLeggere ? "font-semibold text-slate-900" : "text-slate-500")}>
                  {r.allegati && <Paperclip className="h-3.5 w-3.5 text-slate-400" aria-label="Con allegati" />}
                  <time className="tabular sm:w-14 sm:text-right" title={r.dataCompleta}>
                    {r.data}
                  </time>
                </span>
                <span className="col-span-2 min-w-0 sm:order-2 sm:flex-1 sm:truncate">
                  <span className="flex min-w-0 items-center gap-1.5 sm:inline">
                    {r.cliente && (
                      <span className="inline-block max-w-[45%] shrink-0 truncate rounded-[5px] bg-[#e8edf4] px-1.5 align-middle text-[11px] font-medium leading-[18px] text-[#2f4d78] sm:mr-1.5 sm:max-w-40" title={r.cliente.auto ? "Associata automaticamente" : undefined}>
                        {r.cliente.nome}
                      </span>
                    )}
                    <span className={cn("min-w-0 truncate", r.daLeggere ? "font-semibold text-slate-900" : "text-slate-800")}>{r.oggetto}</span>
                  </span>
                  <span className="block truncate text-slate-500 sm:inline">
                    <span className="hidden sm:inline"> — </span>
                    {r.anteprima}
                  </span>
                  {(r.attivita || r.archiviata || r.casella) && (
                    <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-slate-500 sm:ml-2 sm:mt-0 sm:inline-flex">
                      {r.attivita && <span className="truncate">Attività: {r.attivita}</span>}
                      {r.archiviata && !soloArchiviate && <span>Archiviata</span>}
                      {r.casella && <span className="truncate">{r.casella}</span>}
                    </span>
                  )}
                </span>
              </Link>

              {/* Azioni rapide: compaiono al passaggio del mouse e quando la riga ha il fuoco, al posto della data */}
              <div className="absolute inset-y-0 right-0 hidden items-center gap-0.5 bg-slate-100 pl-2 pr-2 lg:group-focus-within:flex lg:group-hover:flex">
                <Rapida
                  tasto="e"
                  titolo={r.archiviata ? "Riporta in arrivo (e)" : "Archivia (e)"}
                  onClick={(e) => esegui(bersaglio(e, r.id), r.archiviata ? "ripristina" : "archivia")}
                >
                  {r.archiviata ? <ArchiveRestore className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
                </Rapida>
                {r.daLeggere ? (
                  <Rapida tasto="I" titolo="Segna come letta (Maiusc+i)" onClick={(e) => esegui(bersaglio(e, r.id), "letta")}>
                    <MailOpen className="h-4 w-4" />
                  </Rapida>
                ) : (
                  <Rapida tasto="U" titolo="Segna come da leggere (Maiusc+u)" onClick={(e) => esegui(bersaglio(e, r.id), "da-leggere")}>
                    <Mail className="h-4 w-4" />
                  </Rapida>
                )}
                <Link
                  href={r.creaAttivitaHref}
                  data-tasto="t"
                  title="Crea un'attività da questa email (t)"
                  aria-label="Crea un'attività da questa email"
                  className="flex h-8 w-8 items-center justify-center rounded-full text-slate-600 hover:bg-slate-200 hover:text-slate-900"
                >
                  <ListPlus className="h-4 w-4" />
                </Link>
              </div>
            </li>
          );
        })}
      </ul>

      {associa && <AssociaInsieme ids={idsSelezionati} clienti={clienti} chiudi={() => setAssocia(false)} fatto={() => setSelezione(new Set())} />}
    </div>
  );
}

function Barra({ onClick, icon, children }: { onClick: () => void; icon: ReactNode; children: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={children}
      className="inline-flex h-10 items-center gap-1.5 rounded-full px-2.5 text-[13px] font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900 lg:h-8 [&_svg]:h-4 [&_svg]:w-4"
    >
      {icon}
      <span className="hidden md:inline">{children}</span>
      <span className="sr-only md:hidden">{children}</span>
    </button>
  );
}

function Rapida({ tasto, titolo, onClick, children }: { tasto: string; titolo: string; onClick: (e: MouseEvent) => void; children: ReactNode }) {
  return (
    <button
      type="button"
      data-tasto={tasto}
      onClick={onClick}
      title={titolo}
      aria-label={titolo.replace(/\s*\(.*\)$/, "")}
      className="flex h-8 w-8 items-center justify-center rounded-full text-slate-600 hover:bg-slate-200 hover:text-slate-900"
    >
      {children}
    </button>
  );
}

function Freccia({ href, etichetta, children }: { href: string | null; etichetta: string; children: ReactNode }) {
  const classi = "flex h-10 w-10 items-center justify-center rounded-full lg:h-8 lg:w-8";
  if (!href)
    return (
      <span className={cn(classi, "text-slate-300")} aria-hidden="true">
        {children}
      </span>
    );
  return (
    <Link href={href} title={etichetta} aria-label={etichetta} className={cn(classi, "text-slate-600 hover:bg-slate-100 hover:text-slate-900")}>
      {children}
    </Link>
  );
}

function AssociaInsieme({ ids, clienti, chiudi, fatto }: { ids: string[]; clienti: { id: string; denominazione: string }[]; chiudi: () => void; fatto: () => void }) {
  const [clientId, setClientId] = useState("");
  const [errore, setErrore] = useState<string | null>(null);
  const [inCorso, avvia] = useTransition();
  return (
    <Modal
      open
      onClose={chiudi}
      title={`Associa ${conta(ids.length, "email", "email")} a un cliente`}
      footer={
        <>
          <Button variant="ghost" onClick={chiudi}>
            Annulla
          </Button>
          <Button
            disabled={!clientId || inCorso}
            onClick={() =>
              avvia(async () => {
                const r = await associaEmailAction(ids, clientId);
                if (r.error) {
                  setErrore(r.error);
                  return;
                }
                fatto();
                chiudi();
                avvisa(r.message ?? "Email associate.");
              })
            }
          >
            {inCorso ? "Associo…" : "Associa"}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {errore && <Alert kind="error">{errore}</Alert>}
        <Select value={clientId} onChange={(e) => setClientId(e.target.value)} aria-label="Cliente">
          <option value="">Scegli il cliente…</option>
          {clienti.map((c) => (
            <option key={c.id} value={c.id}>
              {c.denominazione}
            </option>
          ))}
        </Select>
        <p className="text-[13px] text-slate-600">
          Le email associate a un cliente fanno parte della corrispondenza dello studio: le vede tutto lo staff, nella scheda del cliente e nella Posta.
        </p>
      </div>
    </Modal>
  );
}
