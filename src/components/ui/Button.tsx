import Link from "next/link";
import type { ButtonHTMLAttributes, MouseEventHandler, ReactNode } from "react";
import { cn } from "@/lib/utils";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "outline";
type Size = "sm" | "md" | "lg" | "icon";

const variants: Record<Variant, string> = {
  // L'azione principale è nera: il verde resta per collegamenti e selezione
  primary: "bg-slate-900 text-white hover:bg-slate-700 focus-visible:ring-slate-900/40",
  secondary: "bg-slate-100 text-slate-800 hover:bg-slate-200 focus-visible:ring-slate-400",
  outline: "border border-slate-300 bg-white text-slate-800 hover:border-slate-400 hover:bg-slate-50 focus-visible:ring-slate-400",
  ghost: "text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-slate-400",
  // le azioni distruttive si riconoscono dal rosso del testo, senza riempire il pulsante
  danger: "border border-red-300 bg-white text-red-700 hover:border-red-400 hover:bg-red-50 focus-visible:ring-red-400",
};
const sizes: Record<Size, string> = {
  // su schermi touch (sotto lg) l'altezza resta 40px per rispettare il target minimo
  sm: "h-10 lg:h-8 px-3.5 text-[13px] gap-1.5",
  md: "h-10 lg:h-9 px-4 text-[13px] gap-2",
  lg: "h-11 px-5 text-sm gap-2",
  icon: "h-10 w-10 lg:h-9 lg:w-9 p-0",
};

export function buttonClasses(opts: { variant?: Variant; size?: Size; className?: string } = {}) {
  return cn(
    "inline-flex items-center justify-center rounded-full font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 whitespace-nowrap",
    variants[opts.variant ?? "primary"],
    sizes[opts.size ?? "md"],
    opts.className,
  );
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  href?: string;
  children?: ReactNode;
}

export function Button({ variant, size, className, href, children, type, ...rest }: ButtonProps) {
  const classes = buttonClasses({ variant, size, className });
  if (href) {
    // Inoltra al Link gli attributi utili (title, id, tabIndex, onClick, aria-*, data-*)
    const { title, id, tabIndex, onClick, ...others } = rest;
    const extra = Object.fromEntries(
      Object.entries(others).filter(([k]) => k.startsWith("aria-") || k.startsWith("data-")),
    ) as Record<string, string | undefined>;
    return (
      <Link
        href={href}
        className={classes}
        title={title}
        id={id}
        tabIndex={tabIndex}
        onClick={onClick as unknown as MouseEventHandler<HTMLAnchorElement> | undefined}
        {...extra}
      >
        {children}
      </Link>
    );
  }
  return (
    <button type={type ?? "button"} className={classes} {...rest}>
      {children}
    </button>
  );
}
