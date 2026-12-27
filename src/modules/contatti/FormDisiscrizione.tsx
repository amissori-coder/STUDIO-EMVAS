"use client";
import { useState, useTransition } from "react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { disiscriviAction } from "./disiscrizione";

export function FormDisiscrizione({ codice, email, fatto: gia }: { codice: string; email: string; fatto: boolean }) {
  const [pending, avvia] = useTransition();
  const [fatto, setFatto] = useState(gia);
  const [errore, setErrore] = useState(false);
  if (fatto) {
    return (
      <Alert kind="success">
        <strong className="break-words">{email}</strong> non riceverà più comunicazioni né circolari. Se sei cliente dello studio continueremo a scriverti solo per ciò che riguarda le tue pratiche.
      </Alert>
    );
  }
  return (
    <div className="space-y-4 text-sm text-slate-700">
      <p>
        Vuoi che <strong className="break-words text-slate-900">{email}</strong> non riceva più comunicazioni e circolari dello studio?
      </p>
      {errore && <Alert kind="error">Non è stato possibile registrare la richiesta. Riprova, oppure rispondi all&apos;email e ti togliamo noi.</Alert>}
      <Button
        disabled={pending}
        onClick={() =>
          avvia(async () => {
            const { ok } = await disiscriviAction(codice);
            setFatto(ok);
            setErrore(!ok);
          })
        }
      >
        Sì, non voglio più riceverne
      </Button>
    </div>
  );
}
