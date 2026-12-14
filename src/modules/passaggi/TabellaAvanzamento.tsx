"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Check, Hourglass } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Input";
import { Spinner } from "@/components/ui/Spinner";
import { avvisa } from "@/components/ui/avvisi";
import { cn, conta } from "@/lib/utils";
import { annullaPortaAvantiAction, portaAvantiAction } from "./actions";
import { hrefTabella } from "./indirizzi";
import type { CellaTabella, ColonnaTabella, RigaTabella } from "./service";

/** Cambia periodo (es. da «Novembre 2026» a «Dicembre 2026») tenendo gli altri filtri. */
export function SceltaPeriodo({ templateId, periodi, scelto, chi }: { templateId: string; periodi: { chiave: string; etichetta: string; aperte: number }[]; scelto: string; chi: boolean }) {
  const router = useRouter();
  return (
    <Select value={scelto} onChange={(e) => router.push(hrefTabella(templateId, { p: e.target.value, chi }))} aria-label="Periodo" className="w-auto min-w-44">
      {periodi.map((p) => (
        <option key={p.chiave} value={p.chiave}>
          {p.etichetta}
          {p.aperte > 0 ? ` · ${conta(p.aperte, "aperta", "aperte")}` : ""}
        </option>
      ))}
    </Select>
  );
}

/**
 * La tabella di un adempimento: un cliente per riga, un passaggio per colonna. Si scelgono le righe e
 * «Porta avanti» segna fatto, per tutte insieme, il passaggio a cui ciascuna è arrivata.
 */
export function TabellaAvanzamento({ colonne, righe }: { colonne: ColonnaTabella[]; righe: RigaTabella[] }) {
  const [scelte, setScelte] = useState<string[]>([]);
  const [inCorso, avvia] = useTransition();

  const selezionabili = righe.filter((r) => r.pronta && r.prossimo);
  // dopo un aggiornamento una riga scelta può non essere più pronta: non conta
  const valide = selezionabili.filter((r) => scelte.includes(r.taskId));
  const tutte = selezionabili.length > 0 && valide.length === selezionabili.length;

  function portaAvanti(daPortare: RigaTabella[]) {
    const voci = daPortare.flatMap((r) => (r.prossimo ? [{ taskId: r.taskId, rif: r.prossimo.rif }] : []));
    if (voci.length === 0) return;
    avvia(async () => {
      try {
        const r = await portaAvantiAction(voci);
        if (r.error) return avvisa(r.error);
        setScelte([]);
        const fatte = r.fatte ?? [];
        avvisa(r.messaggio ?? "Fatto.", {
          annulla: fatte.length
            ? async () => {
                const indietro = await annullaPortaAvantiAction(fatte);
                if (indietro.error) throw new Error(indietro.error);
              }
            : undefined,
        });
      } catch {
        avvisa("Non ci sono riuscito. Controlla la connessione e riprova.");
      }
    });
  }

  /** che cosa verrà segnato: se le righe scelte sono tutte allo stesso passaggio lo si dice per nome */
  const passaggiScelti = [...new Set(valide.map((r) => r.prossimo?.nome ?? ""))];

  return (
    <div>
      <div className="mb-2 flex min-h-10 flex-wrap items-center gap-x-3 gap-y-2">
        <Button onClick={() => portaAvanti(valide)} disabled={inCorso || valide.length === 0} data-tasto="f" title="Segna fatto il passaggio in corso delle righe scelte (f)">
          {inCorso ? <Spinner className="h-4 w-4" /> : <Check className="h-4 w-4" />} Porta avanti{valide.length > 0 ? ` (${valide.length})` : ""}
        </Button>
        <p className="text-[13px] text-slate-500">
          {valide.length === 0
            ? selezionabili.length > 0
              ? "Scegli le righe: il passaggio in corso di ognuna viene segnato come fatto."
              : "Nessuna pratica da portare avanti qui."
            : passaggiScelti.length === 1
              ? `Segna fatto «${passaggiScelti[0]}» per ${conta(valide.length, "pratica", "pratiche")}.`
              : `Segna fatto il passaggio in corso di ${conta(valide.length, "pratica", "pratiche")} (${passaggiScelti.length} passaggi diversi).`}
        </p>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="min-w-full border-separate border-spacing-0 text-[13px]">
          <thead>
            <tr className="text-left align-bottom">
              <th scope="col" className="sticky left-0 z-10 border-b border-slate-200 bg-white py-2 pl-2 pr-3 font-medium text-slate-500">
                <span className="flex items-center gap-1">
                  <span className="flex h-10 w-8 items-center justify-center lg:h-8">
                    <input
                      type="checkbox"
                      checked={tutte}
                      disabled={selezionabili.length === 0 || inCorso}
                      onChange={(e) => setScelte(e.target.checked ? selezionabili.map((r) => r.taskId) : [])}
                      aria-label="Seleziona tutte le pratiche che si possono portare avanti"
                      className="h-4 w-4 rounded border-slate-300 accent-slate-900"
                    />
                  </span>
                  Cliente
                </span>
              </th>
              <th scope="col" className="hidden border-b border-slate-200 px-2 py-2 font-medium text-slate-500 sm:table-cell">
                Chi
              </th>
              <th scope="col" className="hidden border-b border-slate-200 px-3 py-2 font-medium text-slate-500 sm:table-cell">
                Scadenza
              </th>
              {colonne.map((c, i) => (
                <th key={c.id} scope="col" className="min-w-[7.5rem] max-w-[11rem] border-b border-l border-slate-200 border-l-slate-100 px-3 py-2 font-medium">
                  <span className="block text-slate-900">
                    <span className="tabular text-slate-400">{i + 1}.</span> {c.nome}
                  </span>
                  <span className={cn("tabular text-xs", c.totale > 0 && c.fatti === c.totale ? "font-semibold text-brand-600" : "text-slate-500")} title={`Fatto per ${c.fatti} pratiche su ${c.totale}`}>
                    {c.fatti}/{c.totale}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {righe.map((r) => {
              const scelta = scelte.includes(r.taskId) && r.pronta;
              return (
                <tr key={r.taskId} data-riga className={cn("group", scelta && "bg-slate-50")}>
                  <td className={cn("sticky left-0 z-10 border-b border-slate-100 py-1 pl-2 pr-3 group-focus-within:bg-slate-50", scelta ? "bg-slate-50" : "bg-white")}>
                    <span className="flex items-center gap-1">
                      <span className="flex h-10 w-8 shrink-0 items-center justify-center lg:h-8">
                        <input
                          type="checkbox"
                          data-riga-seleziona
                          checked={scelta}
                          disabled={!r.pronta || inCorso}
                          onChange={(e) => setScelte((s) => (e.target.checked ? [...s, r.taskId] : s.filter((id) => id !== r.taskId)))}
                          aria-label={`Seleziona ${r.cliente?.nome ?? r.titolo}`}
                          className="h-4 w-4 rounded border-slate-300 accent-slate-900 disabled:opacity-30"
                        />
                      </span>
                      <Link href={`/attivita/${r.taskId}`} data-riga-fuoco title={r.titolo} className={cn("block max-w-[9rem] truncate font-medium hover:underline sm:max-w-[16rem]", r.finita ? "text-slate-500" : "text-slate-900")}>
                        {r.cliente?.nome ?? r.titolo}
                      </Link>
                    </span>
                  </td>
                  <td className="hidden border-b border-slate-100 px-2 py-1 sm:table-cell">{r.chi ? <Avatar nome={r.chi.nome} colore={r.chi.colore} size="xs" /> : <span className="text-slate-300">—</span>}</td>
                  <td className={cn("hidden whitespace-nowrap border-b border-slate-100 px-3 py-1 tabular sm:table-cell", !r.finita && r.giorni < 0 ? "font-medium text-red-600" : "text-slate-600")}>{r.scadenza}</td>
                  {r.celle.map((cella, i) => (
                    <td key={colonne[i]!.id} className="border-b border-l border-slate-100 px-3 py-1">
                      <Cella cella={cella} riga={r} colonna={colonne[i]!} occupato={inCorso} tasto={valide.length === 0} onFatto={() => portaAvanti([r])} />
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** `tasto`: il tasto «f» vale per la riga col fuoco solo finché non c'è una scelta; con delle righe scelte vale «Porta avanti». */
function Cella({ cella, riga, colonna, occupato, tasto, onFatto }: { cella: CellaTabella; riga: RigaTabella; colonna: ColonnaTabella; occupato: boolean; tasto: boolean; onFatto: () => void }) {
  if (cella.stato === "fatto") {
    return (
      <span title={`${colonna.nome}: fatto`}>
        <Check className="h-4 w-4 text-slate-900" aria-label="Fatto" />
      </span>
    );
  }
  if (cella.stato === "attesa") {
    const arrivatiTutti = cella.arrivati === cella.totale;
    return (
      <Link href={`/attivita/${riga.taskId}`} className="inline-flex items-center gap-1 whitespace-nowrap text-slate-700 hover:underline" title={`${colonna.nome}: ${cella.arrivati} di ${cella.totale} documenti arrivati`}>
        {!arrivatiTutti && <Hourglass className="h-3.5 w-3.5 text-amber-600" />}
        <span className="tabular">
          {cella.arrivati} di {cella.totale}
        </span>
      </Link>
    );
  }
  if (cella.stato === "adesso") {
    const classi = "inline-flex h-10 items-center lg:h-7 whitespace-nowrap rounded-full border border-slate-900 px-2.5 text-xs font-medium text-slate-900 hover:bg-slate-900 hover:text-white disabled:opacity-50";
    // la raccolta documenti si prepara dalla scheda della pratica: qui non si spunta alla cieca
    if (colonna.tipo === "DOCUMENTI") {
      return (
        <Link href={`/attivita/${riga.taskId}`} className={classi} title={`${colonna.nome}: prepara la richiesta al cliente`}>
          da chiedere
        </Link>
      );
    }
    return (
      <button type="button" onClick={onFatto} disabled={occupato} data-tasto={tasto ? "f" : undefined} className={classi} title={`Segna come fatto: ${colonna.nome}${tasto ? " (f)" : ""}`}>
        da fare
      </button>
    );
  }
  if (cella.stato === "dopo") return <span className="inline-block h-2 w-2 rounded-full border border-slate-300" title={`${colonna.nome}: da fare più avanti`} />;
  return (
    <span className="text-slate-300" title="Questa pratica non ha questo passaggio">
      —
    </span>
  );
}
