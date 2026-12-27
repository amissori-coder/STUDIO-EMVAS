"use client";
import { useActionState, useTransition } from "react";
import type { CategoriaBreve } from "@/lib/contatti-regole";
import { X } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { avvisa } from "@/components/ui/avvisi";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Field, Input, Textarea } from "@/components/ui/Input";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { categorizzaAction, eliminaContattoAction, iscrizioneContattoAction, salvaContattoAction, type EsitoAzione } from "./actions";
import { ScegliCategoria } from "./ScegliCategoria";

export function CategorieContatto({ email, sue, tutte }: { email: string; sue: CategoriaBreve[]; tutte: CategoriaBreve[] }) {
  const [pending, avvia] = useTransition();
  const cambia = (c: { id: string } | { nome: string }, togli: boolean, nome?: string) =>
    avvia(async () => {
      const r = await categorizzaAction({ email: [email] }, c, togli);
      if (r.error) avvisa(r.error);
      else if (togli) avvisa(`Tolto da «${nome}».`, { annulla: () => categorizzaAction({ email: [email] }, c, false) });
    });
  const altre = tutte.filter((c) => !sue.some((s) => s.id === c.id));
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {sue.map((c) => (
        <span key={c.id} className="inline-flex h-10 items-center rounded-full border border-slate-200 bg-white pl-3 text-[13px] text-slate-800 lg:h-8">
          {c.nome}
          <button type="button" aria-label={`Togli da ${c.nome}`} disabled={pending} onClick={() => cambia({ id: c.id }, true, c.nome)} className="flex h-10 w-9 items-center justify-center rounded-full text-slate-500 hover:text-slate-900 lg:h-8 lg:w-7">
            <X className="h-3.5 w-3.5" />
          </button>
        </span>
      ))}
      <ScegliCategoria etichetta="Aggiungi a una categoria" categorie={altre} conNuova disabled={pending} onScegli={(c) => cambia(c, false)} />
    </div>
  );
}

export function DatiContatto({ email, dati, inAnagrafica }: { email: string; dati: { nome: string | null; azienda: string | null; telefono: string | null; note: string | null }; inAnagrafica: boolean }) {
  const [stato, salva] = useActionState<EsitoAzione, FormData>(salvaContattoAction, {});
  return (
    <Card>
      <CardHeader title={inAnagrafica ? "Note" : "Dati"} description={inAnagrafica ? "Nome e telefono si cambiano dalla scheda del cliente." : undefined} />
      <CardBody>
        <form action={salva} className="space-y-3">
          <input type="hidden" name="email" value={email} />
          {stato.error && <Alert kind="error">{stato.error}</Alert>}
          {!inAnagrafica && (
            <>
              <Field label="Nome" htmlFor="dc-nome">
                <Input id="dc-nome" name="nome" defaultValue={dati.nome ?? ""} maxLength={160} />
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Azienda" htmlFor="dc-azienda">
                  <Input id="dc-azienda" name="azienda" defaultValue={dati.azienda ?? ""} maxLength={160} />
                </Field>
                <Field label="Telefono" htmlFor="dc-telefono">
                  <Input id="dc-telefono" name="telefono" type="tel" defaultValue={dati.telefono ?? ""} maxLength={40} />
                </Field>
              </div>
            </>
          )}
          <Field label={inAnagrafica ? <span className="sr-only">Note</span> : "Note"} htmlFor="dc-note">
            <Textarea id="dc-note" name="note" defaultValue={dati.note ?? ""} maxLength={4000} />
          </Field>
          <div className="flex items-center gap-3">
            <SubmitButton variant="outline" pendingText="Salvataggio…">
              Salva
            </SubmitButton>
            {stato.message && (
              <span key={stato.nonce} role="status" className="text-[13px] text-green-800">
                {stato.message}
              </span>
            )}
          </div>
        </form>
      </CardBody>
    </Card>
  );
}

export function IscrizioneContatto({ email, vuole, eliminabile }: { email: string; vuole: boolean; eliminabile: boolean }) {
  const [pending, avvia] = useTransition();
  const esegui = (lavoro: () => Promise<EsitoAzione>) =>
    avvia(async () => {
      const r = await lavoro();
      avvisa(r.error ?? r.message ?? "");
    });
  return (
    <div className="flex flex-wrap gap-2">
      {vuole ? (
        <Button variant="outline" size="sm" disabled={pending} onClick={() => esegui(() => iscrizioneContattoAction(email, false))}>
          Non vuole più email
        </Button>
      ) : (
        <Button
          variant="outline"
          size="sm"
          disabled={pending}
          onClick={() => {
            // il consenso è della persona: chi lo registra conferma di averlo ricevuto
            if (window.confirm("Confermi che questa persona ha chiesto di ricevere le comunicazioni dello studio?")) esegui(() => iscrizioneContattoAction(email, true));
          }}
        >
          Ha chiesto di ricevere le email
        </Button>
      )}
      {eliminabile && (
        <Button
          variant="danger"
          size="sm"
          disabled={pending}
          onClick={() => {
            if (window.confirm(`Eliminare ${email} dalla rubrica? Le email già mandate restano nella storia delle comunicazioni.`)) esegui(() => eliminaContattoAction(email));
          }}
        >
          Elimina
        </Button>
      )}
    </div>
  );
}
