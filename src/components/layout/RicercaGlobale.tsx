"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Briefcase, CornerDownLeft, FileText, ListChecks, Mail, Plus, Search, type LucideIcon } from "lucide-react";
import { NAV_ITEMS } from "@/components/layout/nav";
import { EVENTO_RICERCA } from "@/components/layout/Scorciatoie";
import { cn } from "@/lib/utils";
import type { RisultatoRicerca } from "@/app/api/cerca/route";

interface Voce {
  chiave: string;
  gruppo: string;
  titolo: string;
  dettaglio?: string;
  href: string;
  icon: LucideIcon;
}

const ICONE: Record<RisultatoRicerca["tipo"], LucideIcon> = { cliente: Briefcase, attivita: ListChecks, documento: FileText, email: Mail };
const GRUPPI: Record<RisultatoRicerca["tipo"], string> = { cliente: "Clienti", attivita: "Attività aperte", documento: "Documenti", email: "Email" };

/**
 * Ricerca globale (Ctrl+K o ⌘K): clienti, attività, documenti ed email da qualunque pagina.
 * Senza testo propone le pagine e le creazioni rapide, così funziona anche da «vai a…».
 */
export function RicercaGlobale({ admin }: { admin: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [risultati, setRisultati] = useState<RisultatoRicerca[]>([]);
  const [inCorso, setInCorso] = useState(false);
  const [attiva, setAttiva] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const attesa = useRef<ReturnType<typeof setTimeout> | null>(null);
  const richiesta = useRef<AbortController | null>(null);

  const chiudi = useCallback(() => {
    setOpen(false);
    setQ("");
    setRisultati([]);
    setAttiva(0);
    richiesta.current?.abort();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      }
    };
    // il tasto «/» (vedi Scorciatoie) apre la ricerca quando la pagina non ha un suo campo
    const apri = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener(EVENTO_RICERCA, apri);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(EVENTO_RICERCA, apri);
    };
  }, []);

  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);

  function cerca(testo: string) {
    setQ(testo);
    setAttiva(0);
    if (attesa.current) clearTimeout(attesa.current);
    richiesta.current?.abort();
    if (testo.trim().length < 2) {
      setRisultati([]);
      setInCorso(false);
      return;
    }
    setInCorso(true);
    attesa.current = setTimeout(async () => {
      const controller = new AbortController();
      richiesta.current = controller;
      try {
        const res = await fetch(`/api/cerca?q=${encodeURIComponent(testo.trim())}`, { signal: controller.signal });
        const dati = res.ok ? ((await res.json()) as { risultati: RisultatoRicerca[] }) : { risultati: [] };
        setRisultati(dati.risultati);
        setInCorso(false);
      } catch {
        // richiesta superata da una più recente: il risultato arriva da quella
      }
    }, 180);
  }

  const voci = useMemo<Voce[]>(() => {
    if (q.trim().length >= 2) {
      return risultati.map((r) => ({ chiave: `${r.tipo}-${r.id}`, gruppo: GRUPPI[r.tipo], titolo: r.titolo, dettaglio: r.dettaglio, href: r.href, icon: ICONE[r.tipo] }));
    }
    const crea: Voce[] = [
      { chiave: "nuova-attivita", gruppo: "Crea", titolo: "Nuova attività", href: "/attivita/nuova", icon: Plus },
      { chiave: "nuovo-cliente", gruppo: "Crea", titolo: "Nuovo cliente", href: "/clienti/nuovo", icon: Plus },
    ];
    const pagine: Voce[] = NAV_ITEMS.filter((i) => !i.adminOnly || admin).map((i) => ({ chiave: i.href, gruppo: "Vai a", titolo: i.label, href: i.href, icon: i.icon }));
    return [...crea, ...pagine];
  }, [q, risultati, admin]);

  function apri(v: Voce | undefined) {
    if (!v) return;
    chiudi();
    router.push(v.href);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") chiudi();
    else if (e.key === "ArrowDown") {
      e.preventDefault();
      setAttiva((i) => Math.min(i + 1, Math.max(voci.length - 1, 0)));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setAttiva((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      apri(voci[attiva]);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-10 w-10 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 lg:h-8 lg:w-full lg:justify-start lg:gap-2 lg:rounded-lg lg:bg-slate-100 lg:px-2.5 lg:text-[13px] lg:text-slate-500 lg:hover:bg-slate-200/70"
        aria-label="Cerca"
      >
        <Search className="h-[18px] w-[18px] shrink-0 lg:h-4 lg:w-4" />
        <span className="hidden flex-1 truncate text-left lg:inline">Cerca clienti, attività, documenti, email…</span>
        <kbd className="hidden rounded border border-slate-300 bg-white px-1.5 text-[10px] font-medium leading-[18px] text-slate-500 lg:inline">Ctrl K</kbd>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/40 p-3 pt-[10vh]" onClick={chiudi}>
          <div role="dialog" aria-modal="true" aria-label="Ricerca" className="w-full max-w-xl overflow-hidden rounded-xl bg-white shadow-2xl" onClick={(e) => e.stopPropagation()} onKeyDown={onKeyDown}>
            <div className="flex items-center gap-3 border-b border-slate-200 px-4">
              <Search className="h-[18px] w-[18px] shrink-0 text-slate-400" />
              <input
                ref={input}
                value={q}
                onChange={(e) => cerca(e.target.value)}
                placeholder="Cerca per nome, partita IVA, titolo, oggetto…"
                className="h-12 w-full bg-transparent text-[15px] text-slate-900 placeholder:text-slate-400 focus:outline-none"
                aria-label="Testo da cercare"
                autoComplete="off"
                spellCheck={false}
              />
              <kbd className="rounded border border-slate-200 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">Esc</kbd>
            </div>
            <div className="max-h-[60vh] overflow-y-auto p-2">
              {voci.length === 0 ? (
                <p className="px-3 py-8 text-center text-sm text-slate-500">{inCorso ? "Ricerca in corso…" : `Nessun risultato per «${q.trim()}».`}</p>
              ) : (
                voci.map((v, i) => (
                  <div key={v.chiave}>
                    {(i === 0 || voci[i - 1]!.gruppo !== v.gruppo) && <p className="etichetta px-3 pb-1 pt-2 text-slate-400">{v.gruppo}</p>}
                    <button
                      type="button"
                      onClick={() => apri(v)}
                      onMouseEnter={() => setAttiva(i)}
                      className={cn("flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left", i === attiva ? "bg-slate-100" : "hover:bg-slate-50")}
                    >
                      <v.icon className={cn("h-4 w-4 shrink-0", i === attiva ? "text-slate-900" : "text-slate-400")} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-medium text-slate-900">{v.titolo}</span>
                        {v.dettaglio && <span className="block truncate text-xs text-slate-500">{v.dettaglio}</span>}
                      </span>
                      {i === attiva && <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-slate-400" />}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
