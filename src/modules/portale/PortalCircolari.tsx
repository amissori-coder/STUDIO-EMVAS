import { Badge } from "@/components/ui/Badge";
import { formatDateLong } from "@/lib/utils";

export interface CircolarePortale {
  id: string;
  titolo: string;
  numero: number | null;
  sommario: string | null;
  pdf: string | null;
  pubblicataIl: Date;
  nuova: boolean;
}

/** Elenco di circolari per il cliente. Il titolo passa da /circolare/[id], che segna letto l'avviso e apre il sito. */
export function PortalCircolari({ circolari, conSommario = true }: { circolari: CircolarePortale[]; conSommario?: boolean }) {
  return (
    <ul className="divide-y divide-slate-100">
      {circolari.map((c) => (
        <li key={c.id} className="px-4 py-3">
          <p className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
            {formatDateLong(c.pubblicataIl)}
            {c.numero !== null && <span>· n. {c.numero}</span>}
            {c.nuova && <Badge color="blue">Nuova</Badge>}
          </p>
          <a href={`/circolare/${c.id}`} target="_blank" rel="noopener" className="inline-flex min-h-10 items-center text-[15px] font-medium text-slate-900 underline decoration-slate-300 underline-offset-[3px] hover:decoration-current">
            {c.titolo}
          </a>
          {conSommario && c.sommario && <p className="text-sm text-slate-600">{c.sommario}</p>}
          {conSommario && c.pdf && (
            <a href={c.pdf} target="_blank" rel="noopener noreferrer" className="rimando inline-flex min-h-10 items-center text-sm">
              Scarica il PDF
            </a>
          )}
        </li>
      ))}
    </ul>
  );
}
