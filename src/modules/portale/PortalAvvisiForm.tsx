"use client";
import { useActionState } from "react";
import { Alert } from "@/components/ui/Alert";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { salvaAvvisiPortaleAction, type AvvisiPortaleState } from "./actions";

function Scelta({ name, titolo, spiega, attiva }: { name: string; titolo: string; spiega: string; attiva: boolean }) {
  return (
    <li>
      <label className="flex min-h-11 cursor-pointer items-start justify-between gap-4 px-4 py-3">
        <span className="min-w-0">
          <span className="block text-sm font-medium text-slate-900">{titolo}</span>
          <span className="block text-sm text-slate-500">{spiega}</span>
        </span>
        <input type="checkbox" name={name} defaultChecked={attiva} className="mt-1 h-5 w-5 shrink-0 rounded border-slate-300" />
      </label>
    </li>
  );
}

export function PortalAvvisiForm({ email, notificaEmail, notificaPush, avvisoCircolari, conCircolari }: { email: string; notificaEmail: boolean; notificaPush: boolean; avvisoCircolari: boolean; conCircolari: boolean }) {
  const [state, action] = useActionState<AvvisiPortaleState, FormData>(salvaAvvisiPortaleAction, {});
  return (
    <form action={action}>
      <ul className="divide-y divide-slate-100">
        {conCircolari && <Scelta name="avvisoCircolari" titolo="Nuove circolari dello studio" spiega="Un avviso quando lo studio pubblica una circolare. Le trovi comunque nella sezione Circolari." attiva={avvisoCircolari} />}
        <Scelta name="notificaEmail" titolo="Avvisi per email" spiega={`Le richieste di documenti e gli altri avvisi arrivano a ${email}.`} attiva={notificaEmail} />
        <Scelta name="notificaPush" titolo="Avvisi sul telefono" spiega="Sui dispositivi dove hai attivato le notifiche." attiva={notificaPush} />
      </ul>
      <div className="space-y-3 border-t border-slate-100 px-4 py-3">
        {state.error && <Alert kind="error">{state.error}</Alert>}
        {state.ok && (
          <Alert kind="success" key={state.nonce}>
            Scelte salvate.
          </Alert>
        )}
        <SubmitButton pendingText="Salvataggio…">Salva</SubmitButton>
      </div>
    </form>
  );
}
