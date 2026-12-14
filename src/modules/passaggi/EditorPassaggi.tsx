"use client";
import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, RotateCcw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input, Select, Textarea } from "@/components/ui/Input";
import { MAX_PASSAGGI, TIPI_PASSAGGIO, type PassaggioModello, type TipoPassaggio } from "@/lib/adempimenti/passaggi";

interface Riga {
  /** chiave per React; l'identificativo vero (`id`) resta quello salvato, vuoto per un passaggio nuovo */
  uid: number;
  id: string;
  nome: string;
  tipo: TipoPassaggio;
  documenti: string;
}

function versoRighe(passaggi: PassaggioModello[], da = 0): Riga[] {
  return passaggi.map((p, i) => ({ uid: da + i, id: p.id, nome: p.nome, tipo: p.tipo, documenti: p.documenti.join("\n") }));
}

/**
 * I passaggi di un adempimento nel modulo del catalogo: nome, tipo, ordine e, per la raccolta documenti,
 * che cosa chiedere al cliente. Manda al salvataggio l'elenco (campo `passaggi`) e se è stato toccato
 * (campo `passaggiStato`): finché nessuno lo tocca valgono i passaggi proposti dalla piattaforma.
 */
export function EditorPassaggi({ iniziali, proposti, seguePropostaAllInizio }: { iniziali: PassaggioModello[]; /** i passaggi proposti per questo adempimento, se ce ne sono */ proposti: PassaggioModello[] | null; seguePropostaAllInizio: boolean }) {
  const [righe, setRighe] = useState<Riga[]>(() => versoRighe(iniziali));
  const [stato, setStato] = useState<"invariati" | "modificati" | "proposti">("invariati");
  const [prossimoUid, setProssimoUid] = useState(iniziali.length);

  const json = JSON.stringify(righe.map((r) => ({ id: r.id, nome: r.nome, tipo: r.tipo, documenti: r.tipo === "DOCUMENTI" ? r.documenti.split("\n") : [] })));
  const segueProposta = stato === "proposti" || (stato === "invariati" && seguePropostaAllInizio);

  function cambia(nuove: Riga[]) {
    setRighe(nuove);
    setStato("modificati");
  }
  function aggiorna(uid: number, patch: Partial<Riga>) {
    cambia(righe.map((r) => (r.uid === uid ? { ...r, ...patch } : r)));
  }
  function sposta(i: number, passo: 1 | -1) {
    const j = i + passo;
    if (j < 0 || j >= righe.length) return;
    const nuove = [...righe];
    [nuove[i], nuove[j]] = [nuove[j]!, nuove[i]!];
    cambia(nuove);
  }
  function aggiungi() {
    cambia([...righe, { uid: prossimoUid, id: "", nome: "", tipo: "NORMALE", documenti: "" }]);
    setProssimoUid((n) => n + 1);
  }
  function riprendiProposti() {
    if (!proposti) return;
    setRighe(versoRighe(proposti, prossimoUid));
    setProssimoUid((n) => n + proposti.length);
    setStato("proposti");
  }

  return (
    <section id="passaggi" className="scroll-mt-20 space-y-3">
      <input type="hidden" name="passaggi" value={json} />
      <input type="hidden" name="passaggiStato" value={stato} />
      <div>
        <h3 className="text-sm font-semibold text-slate-900">Passaggi</h3>
        <p className="mt-0.5 text-xs text-slate-500">
          Le tappe del lavoro, nell&apos;ordine in cui si fanno: ogni attività di questo adempimento le segue e nella tabella diventano le colonne. Le modifiche valgono per le attività non ancora iniziate; quelle con un passaggio già fatto tengono i loro.
          {segueProposta && proposti ? " Questi sono i passaggi proposti dalla piattaforma: cambiali come lavora lo studio." : ""}
        </p>
      </div>

      {righe.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-300 px-3 py-3 text-sm text-slate-500">Nessun passaggio: le attività di questo adempimento si completano in un colpo solo.</p>
      ) : (
        <ol className="space-y-2">
          {righe.map((r, i) => (
            <li key={r.uid} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <div className="grid grid-cols-[1fr_auto] items-end gap-2 sm:grid-cols-[1.5rem_1fr_15rem_auto]">
                <span className="hidden pb-2 text-sm tabular text-slate-400 sm:block">{i + 1}.</span>
                <label className="text-xs font-medium text-slate-600">
                  Nome del passaggio
                  <Input value={r.nome} onChange={(e) => aggiorna(r.uid, { nome: e.target.value })} maxLength={80} placeholder="Es. Invio telematico" className="mt-1" />
                </label>
                <label className="col-span-2 text-xs font-medium text-slate-600 sm:col-span-1">
                  Chi lo fa
                  <Select value={r.tipo} onChange={(e) => aggiorna(r.uid, { tipo: e.target.value === "DOCUMENTI" ? "DOCUMENTI" : "NORMALE" })} className="mt-1">
                    {Object.entries(TIPI_PASSAGGIO).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </Select>
                </label>
                <div className="col-start-2 row-start-1 flex items-center sm:col-start-4">
                  <Button type="button" variant="ghost" size="icon" onClick={() => sposta(i, -1)} disabled={i === 0} aria-label={`Sposta su il passaggio ${i + 1}`} title="Sposta su">
                    <ArrowUp className="h-4 w-4" />
                  </Button>
                  <Button type="button" variant="ghost" size="icon" onClick={() => sposta(i, 1)} disabled={i === righe.length - 1} aria-label={`Sposta giù il passaggio ${i + 1}`} title="Sposta giù">
                    <ArrowDown className="h-4 w-4" />
                  </Button>
                  <Button type="button" variant="ghost" size="icon" onClick={() => cambia(righe.filter((x) => x.uid !== r.uid))} aria-label={`Togli il passaggio ${i + 1}`} title="Togli">
                    <Trash2 className="h-4 w-4 text-red-600" />
                  </Button>
                </div>
              </div>
              {r.tipo === "DOCUMENTI" && (
                <label className="mt-2 block text-xs font-medium text-slate-600 sm:ml-8">
                  Documenti da chiedere al cliente (uno per riga)
                  <Textarea value={r.documenti} onChange={(e) => aggiorna(r.uid, { documenti: e.target.value })} className="mt-1 min-h-[72px]" placeholder={"Es. Estratti conto al 31 dicembre\nInventario di magazzino"} />
                  <span className="mt-1 block font-normal text-slate-500">La richiesta al cliente si prepara con queste voci, ma parte solo quando una persona la conferma. Il passaggio si chiude da solo quando arrivano tutti.</span>
                </label>
              )}
            </li>
          ))}
        </ol>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" size="sm" onClick={aggiungi} disabled={righe.length >= MAX_PASSAGGI}>
          <Plus className="h-4 w-4" /> Aggiungi un passaggio
        </Button>
        {proposti && !segueProposta && (
          <Button type="button" variant="ghost" size="sm" onClick={riprendiProposti}>
            <RotateCcw className="h-4 w-4" /> Riprendi quelli proposti
          </Button>
        )}
      </div>
    </section>
  );
}
