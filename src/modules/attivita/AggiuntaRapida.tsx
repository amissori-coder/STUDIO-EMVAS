"use client";
import Link from "next/link";
import { useRef, useState, useTransition, type ReactNode } from "react";
import { AlertTriangle, Building2, CalendarDays, Plus, UserRound, X } from "lucide-react";
import { avvisa } from "@/components/ui/avvisi";
import { Spinner } from "@/components/ui/Spinner";
import { cn, formatDate, parseDateInput, toDateInputValue } from "@/lib/utils";
import { annullaAttivitaRapida, creaAttivitaRapida } from "./actions";
import { interpretaAttivita, type ParteCapita } from "./interpreta";

/** «ven 18 dic» (con l'anno se non è quello corrente), o «oggi» / «domani». */
function etichettaGiorno(d: Date, oggi: Date) {
  const giorni = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - new Date(oggi.getFullYear(), oggi.getMonth(), oggi.getDate()).getTime()) / 86_400_000);
  const data = formatDate(d, d.getFullYear() === oggi.getFullYear() ? "EEE d MMM" : "EEE d MMM yyyy");
  if (giorni === 0) return `oggi, ${data}`;
  if (giorni === 1) return `domani, ${data}`;
  return data;
}

/**
 * La riga «Aggiungi un'attività», come in Google Tasks: si scrive una frase e si preme Invio.
 * Mentre si scrive, sotto compare che cosa è stato capito (scadenza, cliente, persona, priorità):
 * ogni pezzo si può togliere con la sua ✕, e allora torna a far parte del titolo.
 */
export function AggiuntaRapida({
  clienti,
  utenti,
  userId,
  giornoPredefinito,
  clientePredefinito,
  segnaposto = "Aggiungi un'attività: «F24 per Rossi venerdì», «Chiamare Verdi domani»",
  tasto,
  className,
}: {
  clienti: { id: string; denominazione: string }[];
  utenti: { id: string; nome: string }[];
  userId: string;
  /** yyyy-MM-dd: la scadenza quando la frase non ne indica una (nello Scadenzario, il giorno scelto); altrimenti oggi */
  giornoPredefinito?: string;
  /** nella scheda di un cliente: l'attività è sua anche se la frase non lo nomina */
  clientePredefinito?: string;
  segnaposto?: string;
  /** tasto che porta il cursore nel campo (vedi Scorciatoie) */
  tasto?: string;
  className?: string;
}) {
  const [testo, setTesto] = useState("");
  const [ignora, setIgnora] = useState<Set<ParteCapita>>(new Set());
  const [errore, setErrore] = useState<string | null>(null);
  // «oggi» è quello di chi scrive: si fissa nel browser quando si comincia a scrivere
  const [oggi, setOggi] = useState<Date | null>(null);
  const [inCorso, avvia] = useTransition();
  const campo = useRef<HTMLInputElement>(null);

  const scritto = testo.trim().length > 0;
  const capita = scritto && oggi ? interpretaAttivita(testo, oggi, clienti, utenti, ignora) : null;
  const predefinita = parseDateInput(giornoPredefinito);
  const scadenza = capita?.scadenza ?? predefinita ?? (oggi ? new Date(oggi.getFullYear(), oggi.getMonth(), oggi.getDate(), 12) : null);
  const clientId = capita?.clientId ?? clientePredefinito ?? null;
  const cliente = clientId ? clienti.find((c) => c.id === clientId) : null;
  const persona = capita?.assigneeId ? utenti.find((u) => u.id === capita.assigneeId) : null;

  const togli = (parte: ParteCapita) => setIgnora((prima) => new Set(prima).add(parte));

  function aggiungi() {
    if (!capita || !scadenza || inCorso) return;
    const dati = {
      titolo: capita.titolo,
      scadenza: toDateInputValue(scadenza),
      clientId: clientId ?? undefined,
      assigneeId: capita.assigneeId ?? userId,
      priorita: capita.priorita ?? undefined,
    };
    avvia(async () => {
      const r = await creaAttivitaRapida(dati);
      if (r.error || !r.id) {
        setErrore(r.error ?? "Non è stato possibile aggiungere l'attività.");
        return;
      }
      const id = r.id;
      setErrore(null);
      setTesto("");
      setIgnora(new Set());
      setOggi(null);
      campo.current?.focus();
      avvisa(`Aggiunta: «${r.titolo}» · ${formatDate(scadenza, "EEE d MMM")}`, {
        collegamento: { href: `/attivita/${id}`, etichetta: "Apri" },
        annulla: async () => {
          const indietro = await annullaAttivitaRapida(id);
          if (indietro.error) throw new Error(indietro.error);
        },
      });
    });
  }

  const tuttiICampi =
    capita &&
    `/attivita/nuova?${new URLSearchParams({
      titolo: capita.titolo,
      ...(scadenza ? { scadenza: toDateInputValue(scadenza) } : {}),
      ...(clientId ? { cliente: clientId } : {}),
      ...(capita.assigneeId ? { assegnatario: capita.assigneeId } : {}),
      ...(capita.priorita ? { priorita: capita.priorita } : {}),
    }).toString()}`;

  return (
    <div className={className}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          aggiungi();
        }}
        className="flex h-11 items-center gap-1 rounded-xl border border-slate-200 bg-white pl-1 pr-1.5 focus-within:border-slate-900 focus-within:ring-2 focus-within:ring-slate-900/10"
      >
        <button
          type="button"
          data-tasto={tasto}
          onClick={() => campo.current?.focus()}
          tabIndex={-1}
          aria-hidden="true"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-500"
        >
          {inCorso ? <Spinner className="h-4 w-4" /> : <Plus className="h-[18px] w-[18px]" />}
        </button>
        <input
          ref={campo}
          value={testo}
          onChange={(e) => {
            setTesto(e.target.value);
            setOggi((prima) => prima ?? new Date());
            if (!e.target.value.trim()) setIgnora(new Set());
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setTesto("");
              setIgnora(new Set());
              e.currentTarget.blur();
            }
          }}
          placeholder={segnaposto}
          aria-label="Aggiungi un'attività"
          maxLength={300}
          autoComplete="off"
          className="h-full min-w-0 flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
        />
        {scritto && (
          <button type="submit" disabled={inCorso} className="h-8 shrink-0 rounded-full bg-slate-900 px-3.5 text-[13px] font-medium text-white hover:bg-slate-700 disabled:opacity-60">
            Aggiungi
          </button>
        )}
      </form>

      {capita && scadenza && oggi && (
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 px-1 text-xs text-slate-600" aria-live="polite">
          <span className="font-medium text-slate-900">«{capita.titolo}»</span>
          <Pezzo icona={<CalendarDays />} togli={capita.scadenza ? () => togli("scadenza") : undefined} cosa="la scadenza">
            {etichettaGiorno(scadenza, oggi)}
          </Pezzo>
          {cliente && (
            <Pezzo icona={<Building2 />} togli={capita.clientId ? () => togli("cliente") : undefined} cosa="il cliente">
              {cliente.denominazione}
            </Pezzo>
          )}
          {persona && (
            <Pezzo icona={<UserRound />} togli={() => togli("assegnatario")} cosa="la persona">
              {persona.nome}
            </Pezzo>
          )}
          {capita.priorita && (
            <Pezzo icona={<AlertTriangle />} togli={() => togli("priorita")} cosa="la priorità" allarme>
              Priorità alta
            </Pezzo>
          )}
          <span className="text-slate-400">·</span>
          <span>Invio per aggiungere</span>
          {tuttiICampi && (
            <Link href={tuttiICampi} className="rimando">
              Tutti i campi
            </Link>
          )}
        </div>
      )}
      {errore && <p className="mt-1.5 px-1 text-xs text-red-600">{errore}</p>}
    </div>
  );
}

function Pezzo({ icona, children, togli, cosa, allarme }: { icona: ReactNode; children: ReactNode; togli?: () => void; cosa: string; allarme?: boolean }) {
  return (
    <span className={cn("inline-flex h-6 max-w-full items-center gap-1 rounded-full border pl-2 text-xs font-medium [&_svg]:h-3.5 [&_svg]:w-3.5", togli ? "pr-0.5" : "pr-2", allarme ? "border-red-200 bg-red-50 text-red-700" : "border-slate-200 bg-white text-slate-800")}>
      {icona}
      <span className="truncate">{children}</span>
      {togli && (
        <button type="button" onClick={togli} title={`Non è ${cosa}: rimettilo nel titolo`} aria-label={`Togli ${cosa}`} className="flex h-5 w-5 items-center justify-center rounded-full text-slate-500 hover:bg-slate-200 hover:text-slate-900">
          <X />
        </button>
      )}
    </span>
  );
}
