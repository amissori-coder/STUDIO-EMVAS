import type { ReactNode } from "react";
import type { CurrentUser } from "@/lib/auth/guards";
import { Sidebar } from "@/components/layout/Sidebar";
import { MobileNav } from "@/components/layout/MobileNav";
import { TopBar } from "@/components/layout/TopBar";
import { Scorciatoie } from "@/components/layout/Scorciatoie";
import { Avvisi } from "@/components/ui/Avvisi";

export function AppShell({ user, children }: { user: CurrentUser; children: ReactNode }) {
  return (
    <div className="flex min-h-screen">
      <Sidebar user={user} />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar user={user} />
        <main className="flex-1 px-4 pb-24 pt-5 lg:px-6 lg:pb-10">
          <div className="mx-auto w-full max-w-[1400px]">{children}</div>
        </main>
        <MobileNav user={user} />
        <Avvisi />
        <Scorciatoie />
      </div>
    </div>
  );
}
