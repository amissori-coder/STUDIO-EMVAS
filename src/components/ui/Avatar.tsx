import { cn, initials } from "@/lib/utils";

/**
 * Le iniziali su una tinta chiara del colore della persona: si riconosce chi è senza riempire la pagina
 * di cerchi colorati.
 */
export function Avatar({ nome, colore, size = "md", className }: { nome: string; colore?: string | null; size?: "xs" | "sm" | "md" | "lg"; className?: string }) {
  const sizes = { xs: "h-6 w-6 text-[10px]", sm: "h-8 w-8 text-[11px]", md: "h-10 w-10 text-[13px]", lg: "h-14 w-14 text-lg" };
  const c = colore ?? "#6e6d68";
  return (
    <span
      className={cn("inline-flex shrink-0 items-center justify-center rounded-full font-semibold ring-1 ring-inset ring-black/5", sizes[size], className)}
      style={{ backgroundColor: `color-mix(in srgb, ${c} 17%, white)`, color: `color-mix(in srgb, ${c} 62%, black)` }}
      title={nome}
      aria-label={nome}
    >
      {initials(nome)}
    </span>
  );
}
