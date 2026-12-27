"use client";
import { useActionState, useState, useTransition } from "react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { conta } from "@/lib/utils";
import { attivaCircolariAction, controllaAdessoAction, provaCircolareAction, salvaScelteAction, spegniCircolariAction, type CircolariState } from "./actions";
import type { RiepilogoDestinatari } from "./queries";

const quante = (n: number, una: string, molte: string) => (n === 0 ? `nessuna ${una}` : conta(n, una, molte));

export function AvvisiCard({
  attiviDal,
  conferma,
  senzaAccesso,
  iscritti,
  mailchimp,
  destinatari,
  posta,
  push,
  sito,
}: {
  /** già scritta per esteso dal server; null = avvisi spenti */
  attiviDal: string | null;
  conferma: boolean;
  senzaAccesso: boolean;
  iscritti: boolean;
  /** gli iscritti arrivano da Mailchimp, che potrebbe già scrivere loro per conto suo */
  mailchimp: boolean;
  destinatari: RiepilogoDestinatari;
  posta: boolean;
  push: boolean;
  sito: string;
}) {
  const [pending, avvia] = useTransition();
  const [esito, setEsito] = useState<CircolariState>({});
  const [salvato, salva] = useActionState<CircolariState, FormData>(salvaScelteAction, {});
  const esegui = (azione: () => Promise<CircolariState>) => avvia(async () => setEsito(await azione()));
  const ultimo = (salvato.nonce ?? 0) > (esito.nonce ?? 0) ? salvato : esito.error || esito.message ? esito : salvato;

  return (
    <Card>
      <CardHeader
        title="Avvisi ai clienti"
        description={attiviDal ? `Accesi: valgono per le circolari pubblicate dal ${attiviDal}` : "Spenti"}
        actions={
          attiviDal ? (
            <Button variant="ghost" onClick={() => esegui(spegniCircolariAction)} disabled={pending}>
              Spegni gli avvisi
            </Button>
          ) : null
        }
      />
      <CardBody className="space-y-4 text-sm text-slate-700">
        {ultimo.error && <Alert kind="error">{ultimo.error}</Alert>}
        {ultimo.message && (
          <Alert kind="success" key={ultimo.nonce}>
            {ultimo.message}
          </Alert>
        )}

        {!attiviDal && (
          <p>
            Quando pubblichi su {sito} una circolare nella categoria «Circolari di studio», la piattaforma se ne accorge entro dieci minuti e avvisa i clienti. Aspetta
            un quarto d&apos;ora, così puoi ancora correggerla o toglierla, e non scrive a nessuno fra le 20 e le 8. Le circolari già pubblicate non fanno partire nulla.
          </p>
        )}

        <div>
          <p className="font-medium text-slate-900">Chi verrebbe avvisato oggi</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            <li>
              {destinatari.conAccesso === 0
                ? "Nessuno: nessun cliente ha ancora un accesso all'area clienti."
                : `${conta(destinatari.conAccesso, "persona", "persone")} con accesso all'area clienti: ${quante(posta ? destinatari.conEmail : 0, "riceve anche l'email", "ricevono anche l'email")}, ${quante(push ? destinatari.conTelefono : 0, "ha attivato le notifiche sul telefono", "hanno attivato le notifiche sul telefono")}.`}
            </li>
            {destinatari.senzaAccesso > 0 && (
              <li>
                {conta(destinatari.senzaAccesso, "cliente non ha", "clienti non hanno")} un accesso ma {destinatari.senzaAccesso === 1 ? "ha" : "hanno"} un&apos;email in anagrafica:{" "}
                {senzaAccesso && posta ? "ricevono l'email" : "non ricevono nulla"}.
              </li>
            )}
            {destinatari.iscritti > 0 && (
              <li>
                {conta(destinatari.iscritti, "iscritto alle comunicazioni che non è cliente", "iscritti alle comunicazioni che non sono clienti")}:{" "}
                {iscritti && posta ? (destinatari.iscritti === 1 ? "riceve l'email" : "ricevono l'email") : destinatari.iscritti === 1 ? "non riceve nulla" : "non ricevono nulla"}.
              </li>
            )}
          </ul>
        </div>

        {!posta && (
          <Alert kind="warning" title="Le email non partono">
            La posta in uscita non è configurata: la circolare arriva solo nell&apos;area clienti e sui telefoni dove le notifiche sono attive. Si configura sul Mac con questo comando:
            <code className="mt-1 block break-words">bash ~/StudioEMVAS/deploy/mac/configura-posta.sh</code>
          </Alert>
        )}
        {!push && <Alert kind="warning">Le notifiche sul telefono non sono configurate sul server (chiavi VAPID).</Alert>}

        {attiviDal ? (
          <form action={salva} className="space-y-3 border-t border-slate-200/80 pt-4">
            <fieldset>
              <legend className="font-medium text-slate-900">Quando esce una circolare nuova</legend>
              <label className="mt-1 flex min-h-10 cursor-pointer items-center gap-2.5">
                <input type="radio" name="conferma" value="0" defaultChecked={!conferma} className="h-4 w-4" /> Avvisa i clienti da sola
              </label>
              <label className="flex min-h-10 cursor-pointer items-center gap-2.5">
                <input type="radio" name="conferma" value="1" defaultChecked={conferma} className="h-4 w-4" /> Chiedi prima conferma agli amministratori
              </label>
            </fieldset>
            <label className="flex min-h-10 cursor-pointer items-center gap-2.5">
              <input type="checkbox" name="senzaAccesso" defaultChecked={senzaAccesso} className="h-4 w-4 shrink-0 rounded" /> Scrivi anche ai clienti che non hanno un accesso all&apos;area clienti
            </label>
            <label className="flex min-h-10 cursor-pointer items-start gap-2.5 py-2">
              <input type="checkbox" name="iscritti" defaultChecked={iscritti} className="mt-0.5 h-4 w-4 shrink-0 rounded" />
              <span>
                Scrivi anche agli iscritti che non sono clienti
                {mailchimp && <span className="block text-xs text-slate-500">Prima controlla in Mailchimp che non ci sia già una campagna automatica sulle circolari: arriverebbero due email.</span>}
              </span>
            </label>
            <div className="flex flex-wrap gap-2">
              <SubmitButton variant="outline" pendingText="Salvataggio…">
                Salva
              </SubmitButton>
              <Button variant="outline" onClick={() => esegui(provaCircolareAction)} disabled={pending}>
                Prova su di me
              </Button>
              <Button variant="outline" onClick={() => esegui(controllaAdessoAction)} disabled={pending}>
                Controlla il sito adesso
              </Button>
            </div>
          </form>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => esegui(attivaCircolariAction)} disabled={pending}>
              Accendi gli avvisi
            </Button>
            <Button variant="outline" onClick={() => esegui(provaCircolareAction)} disabled={pending}>
              Prova su di me
            </Button>
          </div>
        )}
      </CardBody>
    </Card>
  );
}
