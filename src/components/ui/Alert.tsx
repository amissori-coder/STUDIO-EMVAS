import type { ReactNode } from "react";
import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";

type Kind = "info" | "success" | "warning" | "error";
const styles: Record<Kind, string> = {
  info: "bg-white text-slate-800 border-slate-200",
  success: "bg-green-50 text-green-900 border-green-200",
  warning: "bg-yellow-50 text-yellow-900 border-yellow-200",
  error: "bg-red-50 text-red-800 border-red-200",
};
const icons: Record<Kind, ReactNode> = {
  info: <Info className="h-4 w-4" />,
  success: <CheckCircle2 className="h-4 w-4" />,
  warning: <AlertTriangle className="h-4 w-4" />,
  error: <XCircle className="h-4 w-4" />,
};

export function Alert({ kind = "info", title, children, className }: { kind?: Kind; title?: ReactNode; children?: ReactNode; className?: string }) {
  return (
    <div role="alert" className={cn("flex gap-2.5 rounded-lg border px-3.5 py-2.5 text-[13px]", styles[kind], className)}>
      <div className="mt-0.5 shrink-0">{icons[kind]}</div>
      <div className="min-w-0">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={title ? "mt-0.5" : ""}>{children}</div>}
      </div>
    </div>
  );
}
