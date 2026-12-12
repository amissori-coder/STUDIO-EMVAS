import Link from "next/link";
import type { CurrentUser } from "@/lib/auth/guards";
import { NotificationBell } from "@/components/layout/NotificationBell";
import { RicercaGlobale } from "@/components/layout/RicercaGlobale";
import { MenuNuovo } from "@/components/layout/MenuNuovo";
import { Avatar } from "@/components/ui/Avatar";
import { BrandLockup } from "@/components/ui/BrandMark";

export function TopBar({ user }: { user: CurrentUser }) {
  return (
    <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-6 lg:px-8">
      <Link href="/dashboard" className="flex items-center lg:hidden" aria-label="Studio EMVAS: dashboard">
        <BrandLockup />
      </Link>
      <div className="flex min-w-0 flex-1 justify-end lg:justify-start">
        <RicercaGlobale admin={user.ruolo === "ADMIN"} />
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <MenuNuovo admin={user.ruolo === "ADMIN"} />
        <NotificationBell />
        <Link href="/impostazioni" className="ml-1 flex items-center gap-2 rounded-full p-0.5 hover:bg-slate-100 lg:rounded-lg lg:py-1 lg:pl-1 lg:pr-2.5" title="Impostazioni">
          <Avatar nome={user.nome} colore={user.colore} size="sm" />
          <span className="hidden max-w-40 truncate text-[13px] font-medium text-slate-700 lg:inline">{user.nome}</span>
        </Link>
      </div>
    </header>
  );
}
