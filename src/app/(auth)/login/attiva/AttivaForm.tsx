"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Input";
import { CodiciRecupero } from "@/modules/sicurezza/DuePassaggiCard";
import { annullaCodiceAction } from "../codice/actions";

interface Esito {
  ok: boolean;
  messaggio?: string;
  ricomincia?: boolean;
  codici?: string[];
  dopo?: string;
}

/** Collegare l'app di autenticazione durante l'accesso: codice QR, primo codice, poi i codici di recupero. */
export function AttivaForm({ nome, segreto, qr }: { nome: string; segreto: string; qr: string }) {
  const [errore, setErrore] = useState("");
  const [inCorso, setInCorso] = useState(false);
  const [scaduta, setScaduta] = useState(false);
  const [fatto, setFatto] = useState<{ codici: string[]; dopo: string } | null>(null);

  async function invia(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (inCorso) return;
    const codice = String(new FormData(e.currentTarget).get("codice") ?? "");
    setInCorso(true);
    setErrore("");
    try {
      const r = await fetch("/api/auth/attiva", { method: "POST", headers: { "Content-Type": "application/json", "X-Emvas-Richiesta": "attiva" }, body: JSON.stringify({ codice }) });
      const j = (await r.json()) as Esito;
      if (j.ok && j.codici && j.dopo) setFatto({ codici: j.codici, dopo: j.dopo });
      else {
        setErrore(j.messaggio ?? "Operazione non riuscita. Riprova.");
        if (j.ricomincia) setScaduta(true);
      }
    } catch {
      setErrore("Non è stato possibile contattare la piattaforma. Controlla la connessione e riprova.");
    } finally {
      setInCorso(false);
    }
  }

  if (fatto) {
    return (
      <div className="w-full rounded-xl border border-slate-200 bg-white p-6">
        <Alert kind="success" className="mb-4">
          Verifica in due passaggi attivata. Da ora per entrare servono la password e il codice dell&apos;app.
        </Alert>
        {/* la sessione è già aperta: «Li ho salvati» porta dentro */}
        <CodiciRecupero codici={fatto.codici} onChiudi={() => window.location.assign(fatto.dopo)} etichettaChiudi="Li ho salvati: entra" />
      </div>
    );
  }

  if (scaduta) {
    return (
      <div className="w-full rounded-xl border border-slate-200 bg-white p-6">
        <Alert kind="error" className="mb-4">
          {errore}
        </Alert>
        <Link href="/login" className="text-sm font-medium rimando">
          Torna all&apos;accesso
        </Link>
      </div>
    );
  }

  return (
    <div className="w-full rounded-xl border border-slate-200 bg-white p-6">
      <p className="text-sm text-slate-600">
        {nome}, la password è corretta. Per chi lavora nello studio l&apos;accesso richiede anche un codice dal telefono: lo colleghi adesso, una volta sola.
      </p>
      <ol className="mt-4 space-y-3 text-sm text-slate-700">
        <li>
          <span className="font-medium text-slate-900">1. Installa sul telefono un&apos;app di autenticazione</span>, per esempio Google Authenticator o Microsoft Authenticator. Se ne usi già una va bene quella.
        </li>
        <li>
          <span className="font-medium text-slate-900">2. Nell&apos;app scegli «aggiungi account» e inquadra questo codice.</span>
          <div className="mt-2 w-44 rounded-lg border border-slate-200 bg-white p-2" dangerouslySetInnerHTML={{ __html: qr }} />
          <p className="mt-2 text-xs text-slate-500">
            Non riesci a inquadrarlo? Scegli «inserisci chiave» e digita: <span className="select-all font-mono text-slate-800">{segreto}</span> (tipo: basato sull&apos;ora).
          </p>
        </li>
        <li>
          <span className="font-medium text-slate-900">3. Scrivi qui il codice di 6 cifre</span> che l&apos;app mostra per «Studio EMVAS».
        </li>
      </ol>
      {errore && (
        <Alert kind="error" className="mt-4">
          {errore}
        </Alert>
      )}
      <form onSubmit={invia} className="mt-4 space-y-4">
        <Field label="Codice a 6 cifre" htmlFor="codice">
          <Input id="codice" name="codice" required autoComplete="one-time-code" inputMode="numeric" pattern="[0-9 ]{6,7}" maxLength={7} placeholder="123456" className="text-center text-lg tracking-widest" />
        </Field>
        <Button type="submit" className="w-full" size="lg" disabled={inCorso}>
          {inCorso ? "Verifica in corso…" : "Attiva ed entra"}
        </Button>
      </form>
      <form action={annullaCodiceAction} className="mt-4 text-right text-sm">
        <button type="submit" className="text-slate-500 hover:underline">
          Annulla
        </button>
      </form>
    </div>
  );
}
