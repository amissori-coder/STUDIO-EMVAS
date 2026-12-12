"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Upload } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Field, Select } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { avvisa } from "@/components/ui/avvisi";
import { conta } from "@/lib/utils";
import { cartelleDelClienteAction, type CartellaVoce } from "./actions";
import { UploadDropzone } from "./UploadDropzone";

/**
 * «Carica» dalla pagina Documenti: si sceglie di quale cliente sono i file e in quale cartella vanno,
 * poi si trascinano. Un documento sta sempre nella cartella di un cliente.
 */
export function CaricaDocumenti({
  clienti,
  clientePredefinito,
  maxBytes,
  tasto,
}: {
  clienti: { id: string; denominazione: string }[];
  /** cliente già scelto (quando l'elenco è filtrato per cliente) */
  clientePredefinito?: string;
  maxBytes: number;
  tasto?: string;
}) {
  const router = useRouter();
  const [aperta, setAperta] = useState(false);
  const [clientId, setClientId] = useState(clientePredefinito ?? "");
  const [cartelle, setCartelle] = useState<{ clientId: string; voci: CartellaVoce[] } | null>(null);
  const [folderId, setFolderId] = useState("");
  const [errore, setErrore] = useState(false);
  const [, startTransition] = useTransition();

  function caricaCartelle(id: string) {
    setErrore(false);
    startTransition(async () => {
      try {
        const voci = await cartelleDelClienteAction(id);
        setCartelle({ clientId: id, voci });
      } catch {
        setErrore(true);
      }
    });
  }

  function scegliCliente(id: string) {
    setClientId(id);
    setFolderId("");
    setCartelle(null);
    if (id) caricaCartelle(id);
  }

  function apri() {
    setAperta(true);
    if (clientId && cartelle?.clientId !== clientId) caricaCartelle(clientId);
  }

  const pronte = cartelle?.clientId === clientId ? cartelle.voci : null;
  const nomeCliente = clienti.find((c) => c.id === clientId)?.denominazione ?? "";

  return (
    <>
      <Button type="button" onClick={apri} data-tasto={tasto} title={tasto ? `Carica documenti (${tasto})` : undefined}>
        <Upload className="h-4 w-4" /> Carica
      </Button>
      <Modal open={aperta} onClose={() => setAperta(false)} title="Carica documenti" size="lg">
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Cliente" htmlFor="carica-cliente">
              <Select id="carica-cliente" value={clientId} onChange={(e) => scegliCliente(e.target.value)}>
                <option value="">Scegli il cliente…</option>
                {clienti.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.denominazione}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Cartella" htmlFor="carica-cartella">
              <Select id="carica-cartella" value={folderId} onChange={(e) => setFolderId(e.target.value)} disabled={!pronte}>
                <option value="">{clientId && !pronte && !errore ? "Leggo le cartelle…" : "Senza cartella (la vede solo lo studio)"}</option>
                {(pronte ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {`${"  ".repeat(c.livello)}${c.nome}`}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          {errore && <p className="text-[13px] text-red-700">Non riesco a leggere le cartelle di questo cliente. Riprova tra un momento.</p>}
          {clientId ? (
            <UploadDropzone
              key={`${clientId}|${folderId}`}
              clientId={clientId}
              folderId={folderId || null}
              maxBytes={maxBytes}
              showNote
              compact
              onDone={(documenti) => {
                setAperta(false);
                avvisa(`${conta(documenti.length, "documento caricato", "documenti caricati")} per ${nomeCliente}`, {
                  collegamento: { href: `/clienti/${clientId}?tab=documenti`, etichetta: "Apri la cartella" },
                });
                router.refresh();
              }}
            />
          ) : (
            <p className="rounded-lg border border-dashed border-slate-300 px-4 py-6 text-center text-[13px] text-slate-500">Scegli prima il cliente: i documenti finiscono nella sua cartella.</p>
          )}
        </div>
      </Modal>
    </>
  );
}
