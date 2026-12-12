"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { Briefcase, ChevronDown, ClipboardList, ListChecks, Plus } from "lucide-react";
import { buttonClasses } from "@/components/ui/Button";

const VOCI = [
  { href: "/attivita/nuova", label: "Attività", descrizione: "Una scadenza o un lavoro da fare", icon: ListChecks, admin: false },
  { href: "/clienti/nuovo", label: "Cliente", descrizione: "Anagrafica e cartelle documenti", icon: Briefcase, admin: false },
  { href: "/adempimenti/nuovo", label: "Adempimento", descrizione: "Una regola di scadenza nel catalogo", icon: ClipboardList, admin: true },
];

/** Pulsante «Nuovo» della barra superiore: le creazioni più frequenti, da qualunque pagina. */
export function MenuNuovo({ admin }: { admin: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  return (
    <div
      ref={ref}
      className="relative hidden sm:block"
      onBlur={(e) => {
        if (!ref.current?.contains(e.relatedTarget as Node | null)) setOpen(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") setOpen(false);
      }}
    >
      <button type="button" className={buttonClasses({ variant: "primary", size: "sm" })} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <Plus className="h-4 w-4" /> Nuovo <ChevronDown className="h-3.5 w-3.5 opacity-70" />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-full z-30 mt-1.5 w-64 overflow-hidden rounded-xl border border-slate-200 bg-white p-1 shadow-md">
          {VOCI.filter((v) => !v.admin || admin).map((v) => (
            <Link key={v.href} href={v.href} role="menuitem" onClick={() => setOpen(false)} className="flex items-start gap-3 rounded-lg px-3 py-2 hover:bg-slate-50 focus:bg-slate-50 focus:outline-none">
              <v.icon className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" strokeWidth={1.75} />
              <span className="leading-tight">
                <span className="block text-[13px] font-medium text-slate-900">{v.label}</span>
                <span className="block text-xs text-slate-500">{v.descrizione}</span>
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
