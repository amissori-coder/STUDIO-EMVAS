import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type BadgeColor = "slate" | "blue" | "green" | "yellow" | "red" | "purple" | "orange" | "teal";

// Tinte spente, senza bordo: lo stato si legge, ma non domina la riga
const colors: Record<BadgeColor, string> = {
  slate: "bg-slate-100 text-slate-700",
  blue: "bg-[#e8edf4] text-[#2f4d78]",
  green: "bg-green-100 text-green-800",
  yellow: "bg-yellow-100 text-yellow-800",
  red: "bg-red-100 text-red-700",
  purple: "bg-[#eeeaf4] text-[#59467d]",
  orange: "bg-orange-100 text-orange-800",
  teal: "bg-[#e3efed] text-[#2b625e]",
};

export function Badge({ children, color = "slate", className }: { children: ReactNode; color?: BadgeColor; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-[5px] px-1.5 py-px text-[11px] font-medium leading-[18px]", colors[color], className)}>
      {children}
    </span>
  );
}

/** Colori standard per stati/priorità (usati in tutta l'app per coerenza). */
export const STATO_TASK_COLOR: Record<string, BadgeColor> = {
  DA_FARE: "slate",
  IN_CORSO: "blue",
  COMPLETATA: "green",
  ANNULLATA: "red",
};
export const PRIORITA_COLOR: Record<string, BadgeColor> = { BASSA: "slate", MEDIA: "yellow", ALTA: "red" };
export const STATO_ASSENZA_COLOR: Record<string, BadgeColor> = { RICHIESTA: "yellow", APPROVATA: "green", RIFIUTATA: "red" };
export const TIPO_ASSENZA_COLOR: Record<string, BadgeColor> = { FERIE: "blue", MALATTIA: "red", PERMESSO: "purple", ALTRO: "slate" };
export const REGIME_COLOR: Record<string, BadgeColor> = { ORDINARIO: "blue", SEMPLIFICATO: "teal", FORFETTARIO: "green", NON_TITOLARE: "slate" };
