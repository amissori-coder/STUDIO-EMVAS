import Link from "next/link";
import { cn } from "@/lib/utils";

export interface Pillola {
  href: string;
  label: string;
  /** conteggio mostrato accanto al nome */
  n?: number;
  attiva?: boolean;
  /** il conteggio diventa rosso quando è maggiore di zero (scadute, da sistemare) */
  allarme?: boolean;
}

/**
 * Filtri rapidi in fila: ogni voce è un collegamento con il suo conteggio, quella scelta è nel grigio del logo.
 * Su telefono la fila scorre in orizzontale.
 */
export function Pillole({ voci, etichetta, className }: { voci: Pillola[]; etichetta: string; className?: string }) {
  return (
    <nav aria-label={etichetta} className={cn("-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0", className)}>
      {voci.map((v) => (
        <Link
          key={v.href + v.label}
          href={v.href}
          aria-current={v.attiva ? "true" : undefined}
          className={cn(
            "inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-[13px] font-medium transition-colors lg:h-8",
            v.attiva ? "border-slate-600 bg-slate-600 text-white" : "border-slate-200 bg-white text-slate-700 hover:border-slate-400",
          )}
        >
          {v.label}
          {v.n !== undefined && (
            <span className={cn("tabular text-xs", v.attiva ? "text-white/70" : v.allarme && v.n > 0 ? "font-semibold text-red-600" : "text-slate-500")}>{v.n}</span>
          )}
        </Link>
      ))}
    </nav>
  );
}
