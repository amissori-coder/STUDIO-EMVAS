import Link from "next/link";
import type { CurrentUser } from "@/lib/auth/guards";
import { NotificationBell } from "@/components/layout/NotificationBell";
import { RicercaGlobale } from "@/components/layout/RicercaGlobale";
import { MenuNuovo } from "@/components/layout/MenuNuovo";
import { Briciole } from "@/components/layout/Briciole";
import { PulsanteScorciatoie } from "@/components/layout/Scorciatoie";
import { Avatar } from "@/components/ui/Avatar";
import { BrandLockup } from "@/components/ui/BrandMark";

/** Barra superiore: a sinistra il percorso, al centro la ricerca, a destra «Nuovo» e le notifiche. */
export function TopBar({ user }: { user: CurrentUser }) {
  return (
    <header className="sticky top-0 z-20 flex h-[52px] items-center gap-3 border-b border-slate-200 bg-white px-4 lg:px-6">
      <Link href="/dashboard" className="flex items-center lg:hidden" aria-label="Studio EMVAS: home">
        <BrandLockup />
      </Link>
      <div className="hidden min-w-0 flex-1 lg:block">
        <Briciole />
      </div>
      <div className="flex flex-1 justify-end lg:w-[420px] lg:flex-none lg:justify-center">
        <RicercaGlobale admin={user.ruolo === "ADMIN"} />
      </div>
      <div className="flex shrink-0 items-center justify-end gap-1 lg:flex-1">
        <MenuNuovo admin={user.ruolo === "ADMIN"} />
        <PulsanteScorciatoie />
        <NotificationBell />
        <Link href="/impostazioni" className="ml-1 rounded-full lg:hidden" title="Impostazioni">
          <Avatar nome={user.nome} colore={user.colore} size="sm" />
        </Link>
      </div>
    </header>
  );
}
