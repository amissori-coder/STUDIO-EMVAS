"use client";
import { useActionState, useState } from "react";
import Link from "next/link";
import { CalendarPlus, ExternalLink, Video } from "lucide-react";
import { Alert, Button, Checkbox, Field, Input, Modal, Select, SubmitButton, Textarea, buttonClasses } from "@/components/ui";
import { creaAppuntamentoAction, type GoogleState } from "./actions";

interface Props {
  clientId: string;
  cliente: string;
  /** vero se l'utente ha attivato «Calendar e Meet» */
  attivo: boolean;
  /** indirizzi proposti come invitati (email del cliente) */
  invitati: string;
  /** oggi in formato AAAA-MM-GG, calcolato sul server */
  oggi: string;
}

/** Fissa un appuntamento con il cliente nel Google Calendar dell'utente, con collegamento Meet. */
export function AppuntamentoButton(props: Props) {
  const [open, setOpen] = useState(false);
  // a ogni apertura il contenuto riparte da zero (niente esito della volta precedente)
  const [giro, setGiro] = useState(0);
  const apri = () => {
    setGiro((g) => g + 1);
    setOpen(true);
  };
  return (
    <>
      <Button variant="outline" onClick={apri}>
        <CalendarPlus className="h-4 w-4" /> Appuntamento
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title={`Appuntamento con ${props.cliente}`}>
        <Corpo key={giro} {...props} chiudi={() => setOpen(false)} />
      </Modal>
    </>
  );
}

function Corpo({ clientId, cliente, attivo, invitati, oggi, chiudi }: Props & { chiudi: () => void }) {
  const [state, action] = useActionState<GoogleState | null, FormData>(creaAppuntamentoAction, null);
  const err = state?.fieldErrors ?? {};

  if (!attivo) {
    return (
      <div className="space-y-3">
        <Alert kind="info" title="Calendar e Meet non sono attivi">
          Per fissare appuntamenti dalla piattaforma attiva «Calendar e Meet» nelle Impostazioni: l&apos;evento viene creato nel tuo Google Calendar.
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
        <div className="flex flex-wrap gap-2">
          {state.meet && (
            <a href={state.meet} target="_blank" rel="noreferrer" className={buttonClasses()}>
              <Video className="h-4 w-4" /> Apri la stanza Meet
            </a>
          )}
          {state.link && (
            <a href={state.link} target="_blank" rel="noreferrer" className={buttonClasses({ variant: "outline" })}>
              <ExternalLink className="h-4 w-4" /> Apri in Calendar
            </a>
          )}
          <Button variant="ghost" onClick={chiudi}>
            Chiudi
          </Button>
        </div>
        {state.meet && <p className="break-all text-xs text-slate-500">Collegamento Meet: {state.meet}</p>}
      </div>
    );
  }
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="clientId" value={clientId} />
      {state?.error && <Alert kind="error">{state.error}</Alert>}
      <Field label="Titolo" htmlFor="app-titolo" error={err.titolo}>
        <Input id="app-titolo" name="titolo" defaultValue={`Incontro con ${cliente}`} required maxLength={160} />
      </Field>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Field label="Giorno" htmlFor="app-giorno" error={err.giorno}>
          <Input id="app-giorno" name="giorno" type="date" min={oggi} defaultValue={oggi} required />
        </Field>
        <Field label="Ora" htmlFor="app-ora" error={err.ora}>
          <Input id="app-ora" name="ora" type="time" defaultValue="10:00" step={300} required />
        </Field>
        <Field label="Durata" htmlFor="app-durata" error={err.durata}>
          <Select id="app-durata" name="durata" defaultValue="60">
            <option value="30">30 minuti</option>
            <option value="45">45 minuti</option>
            <option value="60">1 ora</option>
            <option value="90">1 ora e mezza</option>
            <option value="120">2 ore</option>
          </Select>
        </Field>
      </div>
      <Field label="Invitati" htmlFor="app-invitati" error={err.invitati} hint="Indirizzi separati da virgola: ricevono l'invito di Google con il collegamento. Lascia vuoto per non invitare nessuno.">
        <Input id="app-invitati" name="invitati" defaultValue={invitati} placeholder="nome@azienda.it" />
      </Field>
      <Field label="Note" htmlFor="app-note" error={err.note}>
        <Textarea id="app-note" name="note" rows={3} maxLength={2000} placeholder="Argomenti, documenti da portare…" />
      </Field>
      <Checkbox name="conMeet" defaultChecked label="Aggiungi una videochiamata Google Meet" />
      <div className="flex justify-end gap-2 pt-1">
        <Button variant="ghost" onClick={chiudi}>
          Annulla
        </Button>
        <SubmitButton pendingText="Creazione…">
          <CalendarPlus className="h-4 w-4" /> Crea appuntamento
        </SubmitButton>
      </div>
    </form>
  );
}
