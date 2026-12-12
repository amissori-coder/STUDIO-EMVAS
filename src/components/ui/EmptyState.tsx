import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white px-6 py-9 text-center", className)}>
      {icon && <div className="mb-2.5 text-slate-400 [&>svg]:h-5 [&>svg]:w-5">{icon}</div>}
      <p className="text-[13.5px] font-semibold text-slate-900">{title}</p>
      {description && <p className="mt-1 max-w-md text-[13px] text-slate-500">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
