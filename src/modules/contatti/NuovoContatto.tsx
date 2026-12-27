"use client";
import { useActionState, useState } from "react";
import { Plus } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Field, Input, Textarea } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { nuovoContattoAction, type EsitoAzione } from "./actions";

export function NuovoContatto({ categorie }: { categorie: { id: string; nome: string }[] }) {
  const [aperto, setAperto] = useState(false);
  const [stato, invia] = useActionState<EsitoAzione, FormData>(nuovoContattoAction, {});
  return (
    <>
      <Button variant="outline" onClick={() => setAperto(true)}>
        <Plus className="h-4 w-4" /> Nuovo contatto
      </Button>
      <Modal open={aperto} onClose={() => setAperto(false)} title="Nuovo contatto">
        <form action={invia} className="space-y-3">
          {stato.error && <Alert kind="error">{stato.error}</Alert>}
          <Field label="Email" htmlFor="nc-email">
            <Input id="nc-email" name="email" type="email" required maxLength={254} autoComplete="off" />
          </Field>
          <Field label="Nome" htmlFor="nc-nome">
            <Input id="nc-nome" name="nome" maxLength={160} autoComplete="off" />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Azienda" htmlFor="nc-azienda">
              <Input id="nc-azienda" name="azienda" maxLength={160} autoComplete="off" />
            </Field>
            <Field label="Telefono" htmlFor="nc-telefono">
              <Input id="nc-telefono" name="telefono" type="tel" maxLength={40} autoComplete="off" />
            </Field>
          </div>
          <Field label="Note" htmlFor="nc-note">
            <Textarea id="nc-note" name="note" maxLength={4000} className="min-h-[72px]" />
          </Field>
          {categorie.length > 0 && (
            <fieldset>
              <legend className="mb-1 text-[12.5px] font-medium text-slate-700">Categorie</legend>
              <div className="flex max-h-40 flex-wrap gap-x-4 overflow-y-auto">
                {categorie.map((c) => (
                  <label key={c.id} className="flex min-h-10 cursor-pointer items-center gap-2 text-[13px] text-slate-700 lg:min-h-8">
                    <input type="checkbox" name="categoria" value={c.id} className="h-4 w-4 rounded" /> {c.nome}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          <label className="flex min-h-10 cursor-pointer items-start gap-2.5 text-[13px] text-slate-700">
            <input type="checkbox" name="consenso" className="mt-0.5 h-4 w-4 shrink-0 rounded" />
            <span>
              Ha chiesto di ricevere le comunicazioni dello studio
              <span className="mt-0.5 block text-xs text-slate-500">Senza questo consenso resta in rubrica, ma le email a gruppi non gli arrivano.</span>
            </span>
          </label>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setAperto(false)}>
              Annulla
            </Button>
            <SubmitButton pendingText="Salvataggio…">Aggiungi</SubmitButton>
          </div>
        </form>
      </Modal>
    </>
  );
}
