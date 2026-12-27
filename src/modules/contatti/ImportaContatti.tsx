"use client";
import { useState, useTransition } from "react";
import { FileDown } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { avvisa } from "@/components/ui/avvisi";
import { Button } from "@/components/ui/Button";
import { Field, Input, Select } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { leggiElenco, tipoDalNome, TIPI_IMPORTAZIONE, type ElencoLetto, type TipoImportazione } from "@/lib/contatti-importa";
import { conta } from "@/lib/utils";
import { importaContattiAction } from "./actions";

export function ImportaContatti({ categorie }: { categorie: { id: string; nome: string }[] }) {
  const [aperto, setAperto] = useState(false);
  const [letto, setLetto] = useState<ElencoLetto | null>(null);
  const [tipo, setTipo] = useState<TipoImportazione | null>(null);
  const [categoria, setCategoria] = useState("");
  const [errore, setErrore] = useState<string | null>(null);
  const [pending, avvia] = useTransition();

  const chiudi = () => {
    setAperto(false);
    setLetto(null);
    setTipo(null);
    setErrore(null);
  };

  async function scegli(file: File | undefined) {
    setLetto(null);
    setErrore(null);
    if (!file) return;
    if (/\.(xlsx?|numbers|ods|zip)$/i.test(file.name)) return setErrore(/zip$/i.test(file.name) ? "Apri prima il file .zip e scegli uno dei file .csv che contiene." : "Serve un file .csv: in Excel usa «Salva con nome» e scegli CSV.");
    if (file.size > 10 * 1024 * 1024) return setErrore("Il file è troppo grande per un elenco di contatti.");
    const dati = await file.arrayBuffer();
    // Excel in italiano salva spesso i CSV nella codifica di Windows: se non è UTF-8 valido si legge così
    let testo;
    try {
      testo = new TextDecoder("utf-8", { fatal: true }).decode(dati);
    } catch {
      testo = new TextDecoder("windows-1252").decode(dati);
    }
    const elenco = leggiElenco(testo);
    if (elenco.righe.length === 0) return setErrore("In questo file non ci sono indirizzi email.");
    setLetto(elenco);
    setTipo(tipoDalNome(file.name));
  }

  return (
    <>
      <Button variant="ghost" onClick={() => setAperto(true)}>
        <FileDown className="h-4 w-4" /> Importa
      </Button>
      <Modal open={aperto} onClose={chiudi} title="Importa contatti da un file">
        <div className="space-y-4">
          {errore && <Alert kind="error">{errore}</Alert>}
          <Field label="File CSV" htmlFor="ic-file" hint="Quello scaricato da Mailchimp, o un foglio di Excel salvato come CSV. Basta la colonna con le email.">
            <Input id="ic-file" type="file" accept=".csv,.txt,text/csv,text/plain" onChange={(e) => void scegli(e.target.files?.[0])} className="h-auto py-2" />
          </Field>
          {letto && (
            <>
              <p className="text-[13px] text-slate-700" role="status">
                <strong>{conta(letto.righe.length, "indirizzo trovato", "indirizzi trovati")}</strong>
                {letto.ripetute > 0 && `, ${conta(letto.ripetute, "ripetuto", "ripetuti")}`}
                {letto.senzaEmail > 0 && `, ${conta(letto.senzaEmail, "riga senza un'email valida", "righe senza un'email valida")}`}. Per esempio: {letto.righe.slice(0, 2).map((r) => (r.nome ? `${r.nome} (${r.email})` : r.email)).join(", ")}.
              </p>
              <fieldset>
                <legend className="mb-1 text-[12.5px] font-medium text-slate-700">Chi sono</legend>
                {(Object.keys(TIPI_IMPORTAZIONE) as TipoImportazione[]).map((t) => (
                  <label key={t} className="flex min-h-10 cursor-pointer items-center gap-2.5 text-[13px] text-slate-700 lg:min-h-8">
                    <input type="radio" name="ic-tipo" checked={tipo === t} onChange={() => setTipo(t)} className="h-4 w-4 shrink-0" /> {TIPI_IMPORTAZIONE[t]}
                  </label>
                ))}
              </fieldset>
              {tipo !== "CANCELLATI" && categorie.length > 0 && (
                <Field label="Mettili in una categoria" htmlFor="ic-categoria">
                  <Select id="ic-categoria" value={categoria} onChange={(e) => setCategoria(e.target.value)}>
                    <option value="">Nessuna</option>
                    {categorie.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nome}
                      </option>
                    ))}
                  </Select>
                </Field>
              )}
            </>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={chiudi}>
              Annulla
            </Button>
            <Button
              disabled={!letto || !tipo || pending}
              onClick={() =>
                avvia(async () => {
                  const r = await importaContattiAction(letto!.righe, tipo!, tipo === "CANCELLATI" ? null : categoria || null);
                  if (r.error) return setErrore(r.error);
                  avvisa(r.message ?? "");
                  chiudi();
                })
              }
            >
              {pending ? "Importo…" : "Importa"}
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}
