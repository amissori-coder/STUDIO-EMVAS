"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Search, X } from "lucide-react";
import { Select } from "@/components/ui/Input";
import { cn } from "@/lib/utils";

/**
 * Il campo di ricerca dell'archivio documenti (tasto «/») e, accanto, il menu del cliente.
 * Cambiano solo il proprio parametro e lasciano gli altri filtri come sono.
 */
export function RicercaDocumenti({
  parametri,
  q,
  cliente,
  clienti,
  segnaposto,
}: {
  /** i parametri della pagina così come sono (vista, tipo, periodo…) */
  parametri: Record<string, string>;
  q: string;
  cliente: string;
  /** null: il menu del cliente non serve (vista «Per cliente») */
  clienti: { id: string; denominazione: string }[] | null;
  segnaposto: string;
}) {
  const router = useRouter();
  const [testo, setTesto] = useState(q);
  const [pending, startTransition] = useTransition();

  function vai(cambia: { q?: string; cliente?: string }) {
    const p = new URLSearchParams(parametri);
    p.delete("pagina");
    p.delete("apri");
    for (const [k, v] of Object.entries(cambia)) {
      if (v) p.set(k, v);
      else p.delete(k);
    }
    const s = p.toString();
    startTransition(() => router.push(s ? `/documenti?${s}` : "/documenti"));
  }

  return (
    <div className={cn("flex flex-col gap-2 sm:flex-row", pending && "opacity-70")}>
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          vai({ q: testo.trim() });
        }}
        className="flex h-10 min-w-0 shrink-0 items-center gap-1 rounded-full border border-slate-300 bg-white pl-3.5 pr-1 focus-within:border-slate-900 focus-within:ring-2 focus-within:ring-slate-900/10 sm:flex-1"
      >
        <Search className="h-4 w-4 shrink-0 text-slate-400" />
        <input
          data-cerca
          value={testo}
          onChange={(e) => setTesto(e.target.value)}
          placeholder={segnaposto}
          aria-label={segnaposto}
          autoComplete="off"
          spellCheck={false}
          className="h-full min-w-0 flex-1 bg-transparent px-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
        />
        {(q || testo) && (
          <button
            type="button"
            onClick={() => {
              setTesto("");
              if (q) vai({ q: "" });
            }}
            title="Azzera la ricerca"
            aria-label="Azzera la ricerca"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </form>
      {clienti && (
        <Select value={cliente} onChange={(e) => vai({ cliente: e.target.value })} aria-label="Cliente" className="sm:w-60">
          <option value="">Tutti i clienti</option>
          {clienti.map((c) => (
            <option key={c.id} value={c.id}>
              {c.denominazione}
            </option>
          ))}
        </Select>
      )}
    </div>
  );
}
