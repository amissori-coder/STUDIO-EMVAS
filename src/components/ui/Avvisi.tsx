"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { avvisa, chiudiAvviso, useAvviso } from "./avvisi";

/** Quanto resta visibile un avviso: più a lungo se offre «Annulla», perché serve il tempo di leggerlo e decidere. */
const DURATA_MS = 5000;
const DURATA_CON_ANNULLA_MS = 9000;

/**
 * Il punto in cui compaiono gli avvisi (vedi `avvisa`). Montato una volta in AppShell.
 * Sta in basso a sinistra; su telefono sopra la barra di navigazione.
 */
export function Avvisi() {
  const avviso = useAvviso();
  const [inCorso, setInCorso] = useState(false);
  const sospeso = useRef(false);

  useEffect(() => {
    if (!avviso) return;
    const durata = avviso.annulla ? DURATA_CON_ANNULLA_MS : DURATA_MS;
    // col puntatore o il fuoco sull'avviso il conto si ferma: nessuno perde «Annulla» mentre lo sta raggiungendo
    const timer = setInterval(() => {
      if (!sospeso.current) chiudiAvviso(avviso.id);
    }, durata);
    return () => clearInterval(timer);
  }, [avviso]);

  if (!avviso) return <div role="status" aria-live="polite" className="sr-only" />;

  const annulla = avviso.annulla;
  return (
    <div
      role="status"
      aria-live="polite"
      onMouseEnter={() => (sospeso.current = true)}
      onMouseLeave={() => (sospeso.current = false)}
      onFocus={() => (sospeso.current = true)}
      onBlur={() => (sospeso.current = false)}
      className="fixed bottom-20 left-3 right-3 z-40 flex items-center gap-1 rounded-lg bg-slate-900 py-1.5 pl-4 pr-1.5 text-[13px] text-white shadow-lg sm:right-auto sm:max-w-md lg:bottom-5 lg:left-[104px]"
    >
      <span className="min-w-0 flex-1 py-1.5">{avviso.testo}</span>
      {avviso.collegamento && (
        <Link href={avviso.collegamento.href} onClick={() => chiudiAvviso(avviso.id)} className="shrink-0 rounded-md px-2.5 py-1.5 font-semibold text-accent-300 hover:bg-white/10">
          {avviso.collegamento.etichetta}
        </Link>
      )}
      {annulla && (
        <button
          type="button"
          disabled={inCorso}
          onClick={async () => {
            setInCorso(true);
            try {
              await annulla();
              chiudiAvviso(avviso.id);
            } catch {
              avvisa("Non è stato possibile annullare. Riprova dalla pagina.");
            } finally {
              setInCorso(false);
            }
          }}
          className="shrink-0 rounded-md px-2.5 py-1.5 font-semibold text-accent-300 hover:bg-white/10 disabled:opacity-60"
        >
          {inCorso ? "Annullo…" : "Annulla"}
        </button>
      )}
      <button type="button" onClick={() => chiudiAvviso(avviso.id)} aria-label="Chiudi l'avviso" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-white/70 hover:bg-white/10 hover:text-white">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
