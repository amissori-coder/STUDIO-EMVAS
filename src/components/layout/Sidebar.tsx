"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import useSWR from "swr";
import { LogOut } from "lucide-react";
import { EsciForm } from "./EsciForm";
import { CONTATORI_VUOTI, NAV_GROUPS, type Contatori } from "@/components/layout/nav";
import type { CurrentUser } from "@/lib/auth/guards";
import { cn } from "@/lib/utils";
import { Avatar } from "@/components/ui/Avatar";
import { BrandLockup } from "@/components/ui/BrandMark";
import { RUOLI } from "@/lib/constants";

const fetcher = (url: string) => fetch(url).then((r) => (r.ok ? r.json() : CONTATORI_VUOTI));

/** I contatori del menu, aggiornati ogni minuto e quando la finestra torna in primo piano. */
export function useContatori(): Contatori {
  const { data } = useSWR<Contatori>("/api/nav/contatori", fetcher, { refreshInterval: 60_000 });
  return data ?? CONTATORI_VUOTI;
}

export function Sidebar({ user }: { user: CurrentUser }) {
  const pathname = usePathname();
  const contatori = useContatori();
  return (
    <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col bg-brand-950 text-brand-100 lg:flex">
      <Link href="/dashboard" className="flex h-16 shrink-0 items-center px-5">
        <BrandLockup tone="dark" sub="Area riservata" />
      </Link>
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 pb-4 pt-2" aria-label="Principale">
        {NAV_GROUPS.map((gruppo) => {
          const voci = gruppo.voci.filter((i) => !i.adminOnly || user.ruolo === "ADMIN");
          if (!voci.length) return null;
          return (
            <div key={gruppo.titolo}>
              <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-brand-300/60">{gruppo.titolo}</p>
              <ul className="space-y-0.5">
                {voci.map((item) => {
                  const active = pathname === item.href || pathname.startsWith(item.href + "/");
                  const n = item.contatore ? contatori[item.contatore] : 0;
                  const urgente = item.contatore === "attivita" && contatori.attivitaScadute > 0;
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "group relative flex items-center gap-3 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors",
                          active ? "bg-white/10 text-white" : "text-brand-100/80 hover:bg-white/5 hover:text-white",
                        )}
                      >
                        {active && <span className="absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-accent-300" aria-hidden="true" />}
                        <item.icon className={cn("h-[18px] w-[18px] shrink-0", active ? "text-accent-300" : "text-brand-300/80 group-hover:text-brand-100")} />
                        <span className="min-w-0 flex-1 truncate">{item.label}</span>
                        {n > 0 && (
                          <span
                            className={cn(
                              "tabular inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold",
                              urgente ? "bg-red-500 text-white" : "bg-white/10 text-brand-100",
                            )}
                            aria-label={`${n} da vedere`}
                          >
                            {n > 99 ? "99+" : n}
                          </span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>
      <div className="border-t border-white/10 p-3">
        <div className="flex items-center gap-3 rounded-lg px-2 py-1.5">
          <Avatar nome={user.nome} colore={user.colore} size="sm" className="ring-2 ring-white/15" />
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-[13px] font-medium text-white">{user.nome}</p>
            <p className="truncate text-[11px] text-brand-200/70">{RUOLI[user.ruolo]}</p>
          </div>
          <EsciForm>
            <button type="submit" className="rounded-md p-1.5 text-brand-200/70 hover:bg-white/10 hover:text-white" title="Esci" aria-label="Esci">
              <LogOut className="h-4 w-4" />
            </button>
          </EsciForm>
        </div>
      </div>
    </aside>
  );
}
