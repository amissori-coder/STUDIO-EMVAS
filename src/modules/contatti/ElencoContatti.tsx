"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import type { FiltroContatti, Persona } from "@/lib/contatti-regole";
import { conta } from "@/lib/utils";
import { avvisa } from "@/components/ui/avvisi";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { categorizzaAction, type EsitoAzione } from "./actions";
import { StatoContatto } from "./Etichette";
import { ScegliCategoria } from "./ScegliCategoria";

/** Le persone trovate, con la scelta multipla per metterle in una categoria. */
export function ElencoContatti({ elenco, totale, filtro, q, categorie }: { elenco: Persona[]; totale: number; filtro: FiltroContatti; q: string; categorie: { id: string; nome: string }[] }) {
  const [scelti, setScelti] = useState<string[]>([]);
  const [tutti, setTutti] = useState(false); // anche quelli delle altre pagine
  const [pending, avvia] = useTransition();
  const interaPagina = elenco.length > 0 && elenco.every((p) => scelti.includes(p.email));
  const quanti = tutti ? totale : scelti.length;
  const azzera = () => {
    setScelti([]);
    setTutti(false);
  };
  const applica = (categoria: { id: string } | { nome: string }, togli: boolean) =>
    avvia(async () => {
      const r: EsitoAzione = await categorizzaAction(tutti ? { filtro, q } : { email: scelti }, categoria, togli);
      avvisa(r.error ?? r.message ?? "");
      if (r.ok) azzera();
    });

  return (
    <div className="rounded-lg border border-slate-200 bg-white">
      <div className="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-2 border-b border-slate-200 px-3 py-1.5 text-[13px] text-slate-600">
        <label className="flex min-h-10 cursor-pointer items-center gap-2.5 lg:min-h-8">
          <input
            type="checkbox"
            className="h-4 w-4 rounded"
            checked={interaPagina}
            onChange={(e) => {
              setTutti(false);
              setScelti(e.target.checked ? elenco.map((p) => p.email) : []);
            }}
          />
          {quanti > 0 ? conta(quanti, "scelto", "scelti") : "Scegli tutti"}
        </label>
        {interaPagina && !tutti && totale > elenco.length && (
          <button type="button" className="min-h-10 font-medium text-brand-700 hover:underline lg:min-h-0" onClick={() => setTutti(true)}>
            Scegli tutti i {totale} trovati
          </button>
        )}
        {quanti > 0 && (
          <span className="flex flex-wrap items-center gap-2">
            <ScegliCategoria etichetta="Aggiungi a una categoria" categorie={categorie} conNuova disabled={pending} onScegli={(c) => applica(c, false)} />
            {categorie.length > 0 && <ScegliCategoria etichetta="Togli da una categoria" categorie={categorie} disabled={pending} onScegli={(c) => applica(c, true)} />}
            <Button variant="ghost" size="sm" onClick={azzera} disabled={pending}>
              Deseleziona
            </Button>
          </span>
        )}
      </div>
      <ul className="divide-y divide-slate-100">
        {elenco.map((p) => (
          <li key={p.email} className="flex items-start gap-1 px-3 py-2 hover:bg-slate-50">
            <label className="-ml-2 flex h-10 w-9 shrink-0 cursor-pointer items-center justify-center lg:h-8">
              <input
                type="checkbox"
                className="h-4 w-4 rounded"
                aria-label={`Scegli ${p.nome}`}
                checked={tutti || scelti.includes(p.email)}
                onChange={(e) => {
                  setTutti(false);
                  setScelti(e.target.checked ? [...scelti, p.email] : scelti.filter((x) => x !== p.email));
                }}
              />
            </label>
            <div className="min-w-0 flex-1 gap-3 sm:grid sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] sm:items-center">
              <Link href={`/contatti/scheda?email=${encodeURIComponent(p.email)}`} className="group block min-w-0 py-1 lg:py-0">
                <span className="block truncate text-[13.5px] font-medium text-slate-900 group-hover:underline">{p.nome}</span>
                <span className="block truncate text-xs text-slate-500">
                  {[p.nomeVero ? p.email : null, p.azienda, ...p.clienti.map((c) => c.denominazione).filter((d) => d !== p.nome)].filter(Boolean).join(" · ")}
                </span>
              </Link>
              <span className="flex flex-wrap gap-1.5 pb-1 sm:justify-end sm:pb-0">
                {p.categorie.map((c) => (
                  <Badge key={c.id} color="purple">
                    {c.nome}
                  </Badge>
                ))}
                <StatoContatto p={p} />
              </span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
