"use client";
import { useState, useTransition } from "react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { confermaIscrizioneAction } from "./pubbliche";

export function FormConfermaIscrizione({ codice, email, fatto: gia }: { codice: string; email: string; fatto: boolean }) {
  const [pending, avvia] = useTransition();
  const [fatto, setFatto] = useState(gia);
  const [errore, setErrore] = useState(false);
  if (fatto) {
    return (
      <Alert kind="success">
        Iscrizione confermata: <strong className="break-words">{email}</strong> riceverà le circolari e le comunicazioni dello studio. In ogni email trovi come non riceverne più.
      </Alert>
    );
  }
  return (
    <div className="space-y-4 text-sm text-slate-700">
      <p>
        Vuoi ricevere le circolari e le comunicazioni dello studio su <strong className="break-words text-slate-900">{email}</strong>?
      </p>
      {errore && <Alert kind="error">Non è stato possibile registrare l&apos;iscrizione. Riprova fra poco.</Alert>}
      <Button
        disabled={pending}
        onClick={() =>
          avvia(async () => {
            const { ok } = await confermaIscrizioneAction(codice);
            setFatto(ok);
            setErrore(!ok);
          })
        }
      >
        Sì, iscrivimi
      </Button>
    </div>
  );
}
