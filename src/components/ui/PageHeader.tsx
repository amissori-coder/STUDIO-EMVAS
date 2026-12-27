import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";

export function PageHeader({
  title,
  description,
  actions,
  backHref,
  backLabel,
  backTasto,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  backHref?: string;
  backLabel?: string;
  /** tasto che riporta indietro (vedi Scorciatoie): `u` nell'email aperta, come in Gmail */
  backTasto?: string;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        {backHref && (
          <Link href={backHref} data-tasto={backTasto} className="mb-1 inline-flex min-h-10 items-center gap-0.5 text-[12.5px] text-slate-500 hover:text-slate-900 lg:min-h-0">
            <ChevronLeft className="h-3.5 w-3.5" /> {backLabel ?? "Indietro"}
          </Link>
        )}
        <h1 className="titolo-pagina break-words" title={typeof title === "string" ? title : undefined}>
          {title}
        </h1>
        {description && <p className="mt-0.5 text-[13px] text-slate-500 [overflow-wrap:anywhere]">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
