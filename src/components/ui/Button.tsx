import Link from "next/link";
import type { ButtonHTMLAttributes, MouseEventHandler, ReactNode } from "react";
import { cn } from "@/lib/utils";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "outline";
type Size = "sm" | "md" | "lg" | "icon";

const variants: Record<Variant, string> = {
  primary: "bg-brand-800 text-white hover:bg-brand-900 focus-visible:ring-brand-500 shadow-sm",
  secondary: "bg-slate-100 text-slate-800 hover:bg-slate-200 focus-visible:ring-slate-400",
  outline: "border border-slate-300 bg-white text-slate-700 shadow-sm hover:bg-slate-50 hover:text-slate-900 focus-visible:ring-slate-400",
  ghost: "text-slate-700 hover:bg-slate-100 focus-visible:ring-slate-400",
  danger: "bg-red-600 text-white hover:bg-red-700 focus-visible:ring-red-500 shadow-sm",
};
const sizes: Record<Size, string> = {
  // su schermi touch (sotto lg) l'altezza resta 40px per rispettare il target minimo
  sm: "h-10 lg:h-8 px-3 text-[13px] gap-1.5",
  md: "h-10 lg:h-9 px-3.5 text-sm gap-2",
  lg: "h-11 px-5 text-[15px] gap-2",
  icon: "h-10 w-10 lg:h-9 lg:w-9 p-0",
};

export function buttonClasses(opts: { variant?: Variant; size?: Size; className?: string } = {}) {
  return cn(
    "inline-flex items-center justify-center rounded-lg font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 whitespace-nowrap",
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
