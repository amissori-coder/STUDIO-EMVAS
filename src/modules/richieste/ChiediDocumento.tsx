"use client";
import { useState } from "react";
import { FilePlus2 } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Field, Input, Select, Textarea } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { avvisa } from "@/components/ui/avvisi";
import { creaRichiestaAction } from "./actions";

export interface DatiPerRichiesta {
  clientId: string;
  /** cartelle in cui il cliente può caricare (le uniche in cui può arrivare la risposta) */
  cartelle: { id: string; nome: string }[];
  /** attività aperte del cliente, per legare la richiesta a un lavoro */
  attivita: { id: string; titolo: string }[];
  /** persone del cliente con un accesso attivo all'area clienti */
  accessi: number;
  /** data di oggi (aaaa-mm-gg, fuso dello studio): la scadenza non può essere prima */
  oggi: string;
}

/**
 * «Chiedi un documento»: lo studio scrive che cosa serve, entro quando e dove devono arrivare i file.
 * Il cliente trova la richiesta in cima al portale.
 */
export function ChiediDocumento({ dati }: { dati: DatiPerRichiesta }) {
  const [aperto, setAperto] = useState(false);
  const [titolo, setTitolo] = useState("");
  const [nota, setNota] = useState("");
  const [scadenza, setScadenza] = useState("");
  const [cartella, setCartella] = useState("");
  const [attivita, setAttivita] = useState("");
  const [errore, setErrore] = useState<string | null>(null);
  // «in corso» dura solo quanto l'invio: non aspetta che la pagina dietro si aggiorni, così si può
  // chiedere subito un secondo documento
  const [inCorso, setInCorso] = useState(false);

  async function invia() {
    if (inCorso) return;
    setErrore(null);
    setInCorso(true);
    try {
      const r = await creaRichiestaAction({ clientId: dati.clientId, titolo, nota, scadenza, folderId: cartella, taskId: attivita });
      if (r.error) {
        setErrore(r.error);
        return;
      }
      setAperto(false);
      setTitolo("");
      setNota("");
      setScadenza("");
      setCartella("");
      setAttivita("");
      avvisa(r.messaggio ?? "Richiesta inviata.");
    } catch {
      setErrore("Non sono riuscito a inviare la richiesta. Controlla la connessione e riprova.");
    } finally {
      setInCorso(false);
    }
  }

  return (
    <>
      <Button size="sm" onClick={() => setAperto(true)}>
        <FilePlus2 className="h-4 w-4" /> Chiedi un documento
      </Button>
      <Modal
        open={aperto}
        onClose={() => setAperto(false)}
        title="Chiedi un documento al cliente"
        footer={
          <>
            <Button variant="ghost" onClick={() => setAperto(false)} disabled={inCorso}>
              Lascia stare
            </Button>
            <Button onClick={() => void invia()} disabled={inCorso || titolo.trim().length < 3}>
              {inCorso ? "Invio…" : "Invia la richiesta"}
            </Button>
          </>
        }
      >
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (titolo.trim().length >= 3) void invia();
          }}
        >
          {dati.accessi === 0 && (
            <Alert kind="warning" title="Il cliente non ha ancora un accesso al portale">
              La richiesta resta registrata, ma non può vederla né rispondere finché non gli crei un accesso (scheda Anagrafica, «Accesso al portale clienti»).
            </Alert>
          )}
          {errore && <Alert kind="error">{errore}</Alert>}
          <Field label="Che cosa serve" htmlFor="richiesta-titolo">
            <Input id="richiesta-titolo" value={titolo} onChange={(e) => setTitolo(e.target.value)} maxLength={160} placeholder="Es. estratto conto di novembre" autoFocus required />
          </Field>
          <Field label="Dettagli per il cliente (facoltativi)" htmlFor="richiesta-nota">
            <Textarea id="richiesta-nota" value={nota} onChange={(e) => setNota(e.target.value)} maxLength={1000} className="min-h-[72px]" placeholder="Es. tutti i conti, in PDF, dal 1° al 30 novembre" />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Entro il (facoltativo)" htmlFor="richiesta-scadenza" hint="Passata la data, il cliente riceve da solo fino a due solleciti.">
              <Input id="richiesta-scadenza" type="date" min={dati.oggi} value={scadenza} onChange={(e) => setScadenza(e.target.value)} />
            </Field>
            <Field label="Dove arrivano i file" htmlFor="richiesta-cartella" hint={cartella ? "Il cliente vede questa cartella." : "«Da smistare» la vede solo lo studio: poi li sposti tu."}>
              <Select id="richiesta-cartella" value={cartella} onChange={(e) => setCartella(e.target.value)}>
                <option value="">Da smistare (solo studio)</option>
                {dati.cartelle.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          {dati.attivita.length > 0 && (
            <Field label="Per quale attività (facoltativo)" htmlFor="richiesta-attivita" hint="L'attività passa ad «Aspettiamo il cliente» e torna allo studio quando il cliente consegna.">
              <Select id="richiesta-attivita" value={attivita} onChange={(e) => setAttivita(e.target.value)}>
                <option value="">Nessuna</option>
                {dati.attivita.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.titolo}
                  </option>
                ))}
              </Select>
            </Field>
          )}
        </form>
      </Modal>
    </>
  );
}
