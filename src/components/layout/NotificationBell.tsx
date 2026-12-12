"use client";
import Link from "next/link";
import useSWR from "swr";
import { Bell } from "lucide-react";
import { cn } from "@/lib/utils";

const fetcher = (url: string) => fetch(url).then((r) => (r.ok ? r.json() : { count: 0 }));

export function NotificationBell({ href = "/notifiche" }: { href?: string }) {
  const { data } = useSWR<{ count: number }>("/api/notifiche/unread", fetcher, { refreshInterval: 30_000 });
  const count = data?.count ?? 0;
  return (
    <Link href={href} className="relative flex h-10 w-10 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-900 lg:h-9 lg:w-9" aria-label={`Notifiche${count ? ` (${count} non lette)` : ""}`}>
      <Bell className="h-[18px] w-[18px]" strokeWidth={1.75} />
      {count > 0 && (
        <span className={cn("absolute right-0 top-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-white")}>
          {count > 99 ? "99+" : count}
        </span>
      )}
    </Link>
  );
}
