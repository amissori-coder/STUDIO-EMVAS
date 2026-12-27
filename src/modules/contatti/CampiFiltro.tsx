"use client";
import { PERIODICITA_IVA, REGIMI_FISCALI, TIPI_SOGGETTO } from "@/lib/constants";
import type { FiltroContatti } from "@/lib/contatti-regole";
import { cn } from "@/lib/utils";
import { Select } from "@/components/ui/Input";
import type { ScelteFiltro } from "./queries";

/** Le condizioni del filtro (categorie e, per i clienti, le loro caratteristiche): le stesse nell'elenco e quando si scrive. */
export function CampiFiltro({ filtro, onChange, scelte }: { filtro: FiltroContatti; onChange: (f: FiltroContatti) => void; scelte: ScelteFiltro }) {
  const menu = (campo: "tipo" | "regime" | "iva" | "referente", etichetta: string, voci: [string, string][]) => (
    <Select aria-label={etichetta} className="w-full sm:w-auto sm:max-w-56" value={filtro[campo] ?? ""} onChange={(e) => onChange({ ...filtro, [campo]: e.target.value || undefined })}>
      <option value="">{etichetta}</option>
      {voci.map(([v, t]) => (
        <option key={v} value={v}>
          {t}
        </option>
      ))}
    </Select>
  );
  return (
    <div className="space-y-2.5">
      {filtro.chi === "clienti" && (
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
          {menu("tipo", "Ogni tipo", Object.entries(TIPI_SOGGETTO))}
          {menu("regime", "Ogni regime", Object.entries(REGIMI_FISCALI))}
          {menu("iva", "IVA: qualsiasi", Object.entries(PERIODICITA_IVA).map(([k, v]) => [k, `IVA ${v.toLowerCase()}`]))}
          {menu("referente", "Ogni referente", scelte.referenti.map((r) => [r.id, r.nome]))}
          <label className="col-span-2 flex min-h-10 cursor-pointer items-center gap-2 text-[13px] text-slate-700 sm:px-1">
            <input type="checkbox" className="h-4 w-4 rounded" checked={!!filtro.dipendenti} onChange={(e) => onChange({ ...filtro, dipendenti: e.target.checked || undefined })} /> Con dipendenti
          </label>
        </div>
      )}
      {scelte.categorie.length > 0 && (
        <div role="group" aria-label="Categorie" className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[12.5px] text-slate-500">Categorie</span>
          {scelte.categorie.map((c) => {
            const scelta = filtro.categorie.includes(c.id);
            return (
              <button
                key={c.id}
                type="button"
                aria-pressed={scelta}
                onClick={() => onChange({ ...filtro, categorie: scelta ? filtro.categorie.filter((x) => x !== c.id) : [...filtro.categorie, c.id] })}
                className={cn(
                  "inline-flex h-10 items-center rounded-full border px-3 text-[13px] lg:h-7 lg:px-2.5 lg:text-xs",
                  scelta ? "border-slate-600 bg-slate-600 text-white" : "border-slate-200 bg-white text-slate-700 hover:border-slate-400",
                )}
              >
                {c.nome}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
