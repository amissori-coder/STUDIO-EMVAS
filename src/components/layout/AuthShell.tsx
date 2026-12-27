import type { ReactNode } from "react";
import { BrandLockup } from "@/components/ui/BrandMark";

/**
 * Cornice delle pagine di accesso (accesso, codice di verifica, invito): il marchio in alto, il modulo
 * al centro, una riga di servizio in fondo. Nessuna colonna illustrata: è una porta. `pubblica`: per chi
 * non ha un accesso (iscrizione alle circolari e cancellazione), senza parlare di area riservata.
 */
export function AuthShell({ titolo, sottotitolo, children, nota, pubblica }: { titolo: string; sottotitolo?: string; children: ReactNode; nota?: ReactNode; pubblica?: boolean }) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex h-[52px] shrink-0 items-center border-b border-slate-200 bg-white px-4 lg:px-6">
        <BrandLockup sub={pubblica ? "Circolari e comunicazioni" : "Area riservata"} />
      </header>
      <main className="flex flex-1 flex-col items-center justify-center px-4 py-10">
        <div className="w-full max-w-[380px]">
          <div className="mb-5">
            <h1 className="titolo-pagina">{titolo}</h1>
            {sottotitolo && <p className="mt-1 text-[13px] text-slate-500">{sottotitolo}</p>}
          </div>
          {children}
          {nota && <div className="mt-4 text-xs text-slate-500">{nota}</div>}
        </div>
      </main>
      {!pubblica && <footer className="px-4 pb-6 text-center text-xs text-slate-500">Accesso riservato allo studio e ai suoi clienti.</footer>}
    </div>
  );
}
