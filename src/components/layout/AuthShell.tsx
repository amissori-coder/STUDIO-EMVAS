import type { ReactNode } from "react";
import { FolderLock, CalendarCheck, MessagesSquare } from "lucide-react";
import { BrandLockup, BrandMark } from "@/components/ui/BrandMark";

const PUNTI = [
  { icon: CalendarCheck, titolo: "Scadenze sotto controllo", testo: "Adempimenti, attività e promemoria in un unico calendario." },
  { icon: FolderLock, titolo: "Documenti al sicuro", testo: "Lo scambio di file con i clienti avviene in un'area riservata." },
  { icon: MessagesSquare, titolo: "Tutto sul cliente", testo: "Email, note e documenti raccolti nella sua scheda." },
];

/**
 * Cornice delle pagine di accesso (accesso, codice di verifica, invito): a sinistra il marchio dello
 * studio su fondo scuro, a destra il modulo. Su telefono resta solo il modulo, con il marchio sopra.
 */
export function AuthShell({ titolo, sottotitolo, children, nota }: { titolo: string; sottotitolo?: string; children: ReactNode; nota?: ReactNode }) {
  return (
    <div className="flex min-h-screen bg-white">
      <aside className="relative hidden w-[44%] max-w-xl flex-col justify-between overflow-hidden bg-brand-950 p-10 text-brand-100 lg:flex">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{ backgroundImage: "linear-gradient(to right, #fff 1px, transparent 1px), linear-gradient(to bottom, #fff 1px, transparent 1px)", backgroundSize: "44px 44px" }}
        />
        <BrandLockup tone="dark" sub="Area riservata" className="relative" />
        <div className="relative">
          <p className="font-display text-[34px] font-semibold leading-tight tracking-tight text-white">
            Lo studio, i clienti
            <br />e le scadenze in un solo posto.
          </p>
          <ul className="mt-8 space-y-5">
            {PUNTI.map((p) => (
              <li key={p.titolo} className="flex gap-3">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/5 ring-1 ring-inset ring-white/10">
                  <p.icon className="h-4 w-4 text-accent-300" />
                </span>
                <span className="leading-snug">
                  <span className="block text-sm font-medium text-white">{p.titolo}</span>
                  <span className="block text-[13px] text-brand-200/80">{p.testo}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-brand-200/60">Accesso riservato allo studio e ai suoi clienti.</p>
      </aside>
      <main className="flex min-w-0 flex-1 flex-col items-center justify-center bg-slate-50 px-4 py-10">
        <div className="w-full max-w-sm">
          <div className="mb-6 flex flex-col items-center gap-3 text-center lg:items-start lg:text-left">
            <BrandMark size="lg" className="lg:hidden" />
            <div>
              <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">{titolo}</h1>
              {sottotitolo && <p className="mt-1 text-sm text-slate-500">{sottotitolo}</p>}
            </div>
          </div>
          {children}
          {nota && <div className="mt-6 text-center text-xs text-slate-500 lg:text-left">{nota}</div>}
        </div>
      </main>
    </div>
  );
}
