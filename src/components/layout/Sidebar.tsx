"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import useSWR from "swr";
import { LogOut, Settings } from "lucide-react";
import { EsciForm } from "./EsciForm";
import { CONTATORI_VUOTI, NAV_ITEMS, type Contatori } from "@/components/layout/nav";
import type { CurrentUser } from "@/lib/auth/guards";
import { cn } from "@/lib/utils";
import { Avatar } from "@/components/ui/Avatar";
import { Logo } from "@/components/ui/BrandMark";

const fetcher = (url: string) => fetch(url).then((r) => (r.ok ? r.json() : CONTATORI_VUOTI));

/** I contatori del menu, aggiornati ogni minuto e quando la finestra torna in primo piano. */
export function useContatori(): Contatori {
  const { data } = useSWR<Contatori>("/api/nav/contatori", fetcher, { refreshInterval: 60_000 });
  return data ?? CONTATORI_VUOTI;
}

/**
 * La colonna di navigazione: stretta, chiara, un'icona e una parola per voce. Lascia la larghezza
 * della pagina agli elenchi. La voce attiva ha l'icona su fondo blu.
 */
export function Sidebar({ user }: { user: CurrentUser }) {
  const pathname = usePathname();
  const contatori = useContatori();
  const voci = NAV_ITEMS.filter((i) => i.colonna !== false && (!i.adminOnly || user.ruolo === "ADMIN"));
  const inImpostazioni = pathname === "/impostazioni" || pathname.startsWith("/impostazioni/");
  return (
    <aside className="sticky top-0 hidden h-screen w-[84px] shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
      <Link href="/dashboard" className="flex h-[52px] shrink-0 items-center justify-center border-b border-slate-200" aria-label="Studio EMVAS: home">
        <Logo className="h-auto w-[66px]" />
      </Link>
      <nav className="flex-1 overflow-y-auto px-1.5 py-2.5" aria-label="Principale">
        <ul className="space-y-1">
          {voci.map((item) => {
            const active = pathname === item.href || pathname.startsWith(item.href + "/");
            const n = item.contatore ? contatori[item.contatore] : 0;
            const urgente = item.contatore === "attivita" && contatori.attivitaScadute > 0;
            return (
              <li key={item.href}>
                <Link href={item.href} aria-current={active ? "page" : undefined} title={item.label} className="group flex flex-col items-center gap-0.5 rounded-lg py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400">
                  <span
                    className={cn(
                      "relative flex h-8 w-12 items-center justify-center rounded-full transition-colors",
                      active ? "bg-brand-600 text-white" : "text-slate-500 group-hover:bg-slate-100 group-hover:text-slate-900",
                    )}
                  >
                    <item.icon className="h-[18px] w-[18px]" strokeWidth={1.75} />
                    {n > 0 && (
                      <span
                        className={cn(
                          "tabular absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-semibold leading-none text-white ring-2 ring-white",
                          urgente ? "bg-red-600" : "bg-brand-600",
                        )}
                        aria-label={`${n} da vedere`}
                      >
                        {n > 99 ? "99+" : n}
                      </span>
                    )}
                  </span>
                  <span className={cn("max-w-full truncate px-0.5 text-[10.5px] font-medium leading-4", active ? "text-slate-900" : "text-slate-500 group-hover:text-slate-900")}>{item.breve}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <div className="flex flex-col items-center gap-1 border-t border-slate-200 py-2.5">
        <Link
          href="/impostazioni"
          title="Impostazioni"
          aria-label="Impostazioni"
          aria-current={inImpostazioni ? "page" : undefined}
          className={cn("flex h-8 w-12 items-center justify-center rounded-full transition-colors", inImpostazioni ? "bg-brand-600 text-white" : "text-slate-500 hover:bg-slate-100 hover:text-slate-900")}
        >
          <Settings className="h-[18px] w-[18px]" strokeWidth={1.75} />
        </Link>
        <EsciForm>
          <button type="submit" className="flex h-8 w-12 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-900" title="Esci" aria-label="Esci">
            <LogOut className="h-[18px] w-[18px]" strokeWidth={1.75} />
          </button>
        </EsciForm>
        <Link href="/impostazioni" className="mt-1" title={`${user.nome}: impostazioni`}>
          <Avatar nome={user.nome} colore={user.colore} size="sm" />
        </Link>
      </div>
    </aside>
  );
}
