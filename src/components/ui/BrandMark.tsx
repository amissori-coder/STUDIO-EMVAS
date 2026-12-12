import { cn } from "@/lib/utils";

/**
 * Il marchio dello studio: una «E» fatta con le righe di un registro, la riga centrale in verde.
 * `tone="dark"` per gli sfondi scuri, `tone="light"` per quelli chiari.
 */
export function BrandMark({ tone = "light", size = "md", className }: { tone?: "light" | "dark"; size?: "sm" | "md" | "lg"; className?: string }) {
  const sizes = { sm: "h-7 w-7", md: "h-8 w-8", lg: "h-11 w-11" };
  const fondo = tone === "dark" ? "#ffffff" : "#171715";
  const segno = tone === "dark" ? "#171715" : "#ffffff";
  return (
    <svg aria-hidden="true" viewBox="0 0 32 32" className={cn("shrink-0 select-none", sizes[size], className)}>
      <rect width="32" height="32" rx="8" fill={fondo} />
      <rect x="9" y="8.5" width="3.2" height="15" rx="0.6" fill={segno} />
      <rect x="9" y="8.5" width="14" height="3.2" rx="0.6" fill={segno} />
      <rect x="9" y="14.4" width="10.5" height="3.2" rx="0.6" fill="#4fa07f" />
      <rect x="9" y="20.3" width="14" height="3.2" rx="0.6" fill={segno} />
    </svg>
  );
}

/** Marchio con il nome dello studio e una riga descrittiva. */
export function BrandLockup({ tone = "light", sub, className }: { tone?: "light" | "dark"; sub?: string; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <BrandMark tone={tone} size="sm" />
      <span className="leading-tight">
        <span className={cn("block text-[14px] font-semibold tracking-tight", tone === "dark" ? "text-white" : "text-slate-900")}>Studio EMVAS</span>
        {sub && <span className={cn("block text-[11px]", tone === "dark" ? "text-white/60" : "text-slate-500")}>{sub}</span>}
      </span>
    </span>
  );
}
