"use client";
import { useActionState, useState } from "react";
import Link from "next/link";
import { Reply, Send } from "lucide-react";
import { Alert, Button, Field, Input, Modal, SubmitButton, Textarea, buttonClasses, type ButtonProps } from "@/components/ui";
import { inviaEmailAction, type GoogleState } from "./actions";

interface Props {
  /** vero se l'utente ha attivato «Gmail · invio» */
  attivo: boolean;
  /** casella da cui parte l'email */
  mittente: string | null;
  a?: string;
  oggetto?: string;
  /** testo dell'email a cui si risponde, riportato in fondo */
  citazione?: string;
  clientId?: string;
  /** id dell'email a cui si risponde: la risposta resta nella stessa conversazione di Gmail */
  rispostaA?: string;
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  /** testo del pulsante, se diverso da «Scrivi email» / «Rispondi» */
  etichetta?: string;
  /** tasto che apre la finestra (vedi Scorciatoie): `c` nella Posta, `r` nell'email aperta */
  tasto?: string;
}

/** Scrive (o risponde a) un'email dalla casella Gmail dell'utente, senza uscire dalla piattaforma. */
export function ScriviEmailButton(props: Props) {
  const [open, setOpen] = useState(false);
  // a ogni apertura il contenuto riparte da zero (niente esito della volta precedente)
  const [giro, setGiro] = useState(0);
  const risposta = !!props.rispostaA;
  const apri = () => {
    setGiro((g) => g + 1);
    setOpen(true);
  };
  return (
    <>
      <Button variant={props.variant ?? "outline"} size={props.size} onClick={apri} data-tasto={props.tasto} title={props.tasto ? `Tasto ${props.tasto}` : undefined}>
        {risposta ? <Reply className="h-4 w-4" /> : <Send className="h-4 w-4" />} {props.etichetta ?? (risposta ? "Rispondi" : "Scrivi email")}
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title={risposta ? "Rispondi" : "Nuova email"} size="lg">
        <Corpo key={giro} {...props} chiudi={() => setOpen(false)} />
      </Modal>
    </>
  );
}

function Corpo({ attivo, mittente, a = "", oggetto = "", citazione, clientId, rispostaA, chiudi }: Props & { chiudi: () => void }) {
  const [state, action] = useActionState<GoogleState | null, FormData>(inviaEmailAction, null);
  const err = state?.fieldErrors ?? {};

  if (!attivo) {
    return (
      <div className="space-y-3">
        <Alert kind="info" title="L'invio da Gmail non è attivo">
          Per scrivere ai clienti dalla piattaforma attiva «Gmail · invio» nelle Impostazioni: l&apos;email parte dalla tua casella e resta nella tua Posta inviata.
        </Alert>
        <Link href="/impostazioni#google" className={buttonClasses()}>
          Vai alle Impostazioni
        </Link>
      </div>
    );
  }
  if (state?.ok) {
    return (
      <div className="space-y-3">
        <Alert kind="success">{state.message}</Alert>
        <p className="text-[13px] text-slate-600">La trovi nella Posta inviata di Gmail; compare nella sezione Email dopo la prossima sincronizzazione.</p>
        <Button variant="outline" onClick={chiudi}>
          Chiudi
        </Button>
      </div>
    );
  }
  return (
    <form action={action} className="space-y-4">
      {clientId && <input type="hidden" name="clientId" value={clientId} />}
      {rispostaA && <input type="hidden" name="rispostaA" value={rispostaA} />}
      {state?.error && <Alert kind="error">{state.error}</Alert>}
      {mittente && <p className="text-[13px] text-slate-500">Da: {mittente}</p>}
      <Field label="A" htmlFor="em-a" error={err.a}>
        <Input id="em-a" name="a" defaultValue={a} required placeholder="nome@azienda.it" />
      </Field>
      <Field label="Cc" htmlFor="em-cc" error={err.cc}>
        <Input id="em-cc" name="cc" placeholder="Facoltativo" />
      </Field>
      <Field label="Oggetto" htmlFor="em-oggetto" error={err.oggetto}>
        <Input id="em-oggetto" name="oggetto" defaultValue={oggetto} required maxLength={250} />
      </Field>
      <Field label="Messaggio" htmlFor="em-testo" error={err.testo}>
        <Textarea id="em-testo" name="testo" rows={10} required defaultValue={citazione ? `\n\n${citazione}` : ""} />
      </Field>
      <div className="flex justify-end gap-2 pt-1">
        <Button variant="ghost" onClick={chiudi}>
          Annulla
        </Button>
        <SubmitButton pendingText="Invio…">
          <Send className="h-4 w-4" /> Invia
        </SubmitButton>
      </div>
    </form>
  );
}
