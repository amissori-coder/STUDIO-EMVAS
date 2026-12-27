"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

/** Le sezioni dell'area clienti. «Circolari» compare solo se lo studio usa gli avvisi (daLeggere non è null). */
export function PortalNav({ daLeggere }: { daLeggere: number | null }) {
  const percorso = usePathname();
  const voci = [
    { href: "/portale", label: "Documenti", attiva: percorso === "/portale" || percorso.startsWith("/portale/cartelle") },
    ...(daLeggere === null ? [] : [{ href: "/portale/circolari", label: "Circolari", attiva: percorso.startsWith("/portale/circolari"), n: daLeggere }]),
    { href: "/portale/avvisi", label: "Avvisi", attiva: percorso.startsWith("/portale/avvisi") },
  ];
  return (
    <nav aria-label="Area clienti" className="mx-auto flex max-w-5xl gap-1 px-2">
      {voci.map((v) => (
        <Link
          key={v.href}
          href={v.href}
          aria-current={v.attiva ? "page" : undefined}
          className={cn(
            "-mb-px inline-flex h-11 items-center gap-1.5 border-b-2 px-3 text-sm font-medium",
            v.attiva ? "border-brand-600 text-slate-900" : "border-transparent text-slate-500 hover:text-slate-900",
          )}
        >
          {v.label}
          {"n" in v && v.n ? (
            <span className="rounded-full bg-brand-600 px-1.5 text-[11px] font-semibold leading-[18px] text-white" aria-label={`${v.n} da leggere`}>
              {v.n}
            </span>
          ) : null}
        </Link>
      ))}
    </nav>
  );
}
