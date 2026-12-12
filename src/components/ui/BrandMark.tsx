import { cn } from "@/lib/utils";

/**
 * Il marchio dello studio: la «E» con le grazie in un riquadro. `tone="dark"` per gli sfondi scuri
 * (barra laterale), `tone="light"` per quelli chiari (accesso, portale, barra superiore su telefono).
 */
export function BrandMark({ tone = "light", size = "md", className }: { tone?: "light" | "dark"; size?: "sm" | "md" | "lg"; className?: string }) {
  const sizes = { sm: "h-8 w-8 text-lg", md: "h-9 w-9 text-xl", lg: "h-12 w-12 text-[28px]" };
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex shrink-0 select-none items-center justify-center rounded-lg font-display font-semibold leading-none",
        tone === "dark" ? "bg-white/5 text-accent-300 ring-1 ring-inset ring-accent-300/50" : "bg-brand-950 text-accent-300",
        sizes[size],
        className,
      )}
    >
      E
    </span>
  );
}

/** Marchio con il nome dello studio e una riga descrittiva. */
export function BrandLockup({ tone = "light", sub, className }: { tone?: "light" | "dark"; sub?: string; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <BrandMark tone={tone} size="sm" />
      <span className="leading-tight">
        <span className={cn("block font-display text-[17px] font-semibold tracking-tight", tone === "dark" ? "text-white" : "text-slate-900")}>Studio EMVAS</span>
        {sub && <span className={cn("block text-[11px]", tone === "dark" ? "text-brand-200/70" : "text-slate-500")}>{sub}</span>}
      </span>
    </span>
  );
}
