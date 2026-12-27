"use client";
import { useActionState, useState, useTransition } from "react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Field, Input } from "@/components/ui/Input";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { aggiornaIscrittiAction, collegaMailchimpAction, collegaSitoAction, scollegaMailchimpAction, scollegaSitoAction, type EsitoAzione } from "./actions";

/** L'esito più recente fra quello del modulo e quello dei pulsanti. */
function useEsiti(modulo: EsitoAzione) {
  const [pending, avvia] = useTransition();
  const [esito, setEsito] = useState<EsitoAzione>({});
  const esegui = (azione: () => Promise<EsitoAzione>) => avvia(async () => setEsito(await azione()));
  const ultimo = (modulo.nonce ?? 0) > (esito.nonce ?? 0) ? modulo : esito;
  const avviso = ultimo.error ? <Alert kind="error">{ultimo.error}</Alert> : ultimo.message ? <Alert kind="success">{ultimo.message}</Alert> : null;
  return { pending, esegui, avviso };
}

const FUORI = "font-medium text-brand-700 underline";

export function CollegaMailchimp({ stato }: { stato: { ultima: string | null } | null }) {
  const [modulo, invia] = useActionState<EsitoAzione, FormData>(collegaMailchimpAction, {});
  const { pending, esegui, avviso } = useEsiti(modulo);
  return (
    <Card>
      <CardHeader title="Iscritti dal sito (Mailchimp)" description={stato ? `Collegato${stato.ultima ? `, letto l'ultima volta ${stato.ultima}` : ""}` : "Non collegato"} />
      <CardBody className="space-y-3 text-[13px] text-slate-700">
        {avviso}
        {stato ? (
          <>
            <p>Gli iscritti si aggiornano da soli ogni ora e prima di ogni email programmata. Chi si cancella dalle email dello studio viene cancellato anche in Mailchimp.</p>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" disabled={pending} onClick={() => esegui(aggiornaIscrittiAction)}>
                {pending ? "Aggiorno…" : "Aggiorna adesso"}
              </Button>
              <Button
                variant="ghost"
                disabled={pending}
                onClick={() => {
                  if (window.confirm("Scollegare Mailchimp? Gli iscritti già letti restano, ma non si aggiornano più.")) esegui(scollegaMailchimpAction);
                }}
              >
                Scollega
              </Button>
            </div>
          </>
        ) : (
          <>
            <p>Il modulo «Iscriviti» del sito manda gli indirizzi a Mailchimp. Con una chiave la piattaforma li legge e li mette in rubrica.</p>
            <ol className="list-decimal space-y-1 pl-5">
              <li>
                Entra in Mailchimp e apri{" "}
                <a href="https://admin.mailchimp.com/account/api/" target="_blank" rel="noopener noreferrer" className={FUORI}>
                  la pagina delle chiavi API
                </a>
                .
              </li>
              <li>Premi «Create A Key», chiamala «Studio EMVAS» e copiala.</li>
              <li>Incollala qui sotto.</li>
            </ol>
            <form action={invia} className="space-y-3">
              <Field label="Chiave API" htmlFor="mc-chiave" hint="Finisce con un trattino e una sigla, per esempio -us21. Resta sul tuo server, cifrata.">
                <Input id="mc-chiave" name="chiave" type="password" autoComplete="off" required maxLength={200} />
              </Field>
              <SubmitButton pendingText="Collego e leggo gli iscritti…">Collega Mailchimp</SubmitButton>
            </form>
          </>
        )}
      </CardBody>
    </Card>
  );
}

export function CollegaSito({ collegato, sito }: { collegato: string | null; sito: string }) {
  const [modulo, invia] = useActionState<EsitoAzione, FormData>(collegaSitoAction, {});
  const { pending, esegui, avviso } = useEsiti(modulo);
  const nome = sito.replace(/^https?:\/\/(www\.)?/, "");
  return (
    <Card>
      <CardHeader title={`Il sito ${nome}`} description={collegato !== null ? `Collegato come ${collegato}` : "Non collegato: le circolari si leggono, ma non si possono pubblicare da qui"} />
      <CardBody className="space-y-3 text-[13px] text-slate-700">
        {avviso}
        {collegato !== null ? (
          <>
            <p>Le circolari preparate dalla piattaforma si pubblicano con questo utente.</p>
            <Button
              variant="ghost"
              disabled={pending}
              onClick={() => {
                if (window.confirm("Scollegare il sito? Le circolari già pubblicate restano dove sono.")) esegui(scollegaSitoAction);
              }}
            >
              Scollega
            </Button>
          </>
        ) : (
          <>
            <p>Serve una «password per le applicazioni» di WordPress: vale solo per la piattaforma, si revoca quando vuoi e non è la password con cui entri.</p>
            <ol className="list-decimal space-y-1 pl-5">
              <li>
                Apri{" "}
                <a href={`${sito}/wp-admin/authorize-application.php?app_name=Studio%20EMVAS`} target="_blank" rel="noopener noreferrer" className={FUORI}>
                  la pagina di autorizzazione del sito
                </a>{" "}
                ed entra con il tuo utente di WordPress.
              </li>
              <li>Approva il collegamento e copia la password che compare.</li>
              <li>Scrivi qui il tuo nome utente e incolla la password.</li>
            </ol>
            <form action={invia} className="space-y-3">
              <Field label="Nome utente di WordPress" htmlFor="ws-utente">
                <Input id="ws-utente" name="utente" autoComplete="off" required maxLength={200} />
              </Field>
              <Field label="Password per le applicazioni" htmlFor="ws-password" hint="Sono sei gruppi di quattro caratteri. Resta sul tuo server, cifrata.">
                <Input id="ws-password" name="password" type="password" autoComplete="off" required maxLength={200} />
              </Field>
              <SubmitButton variant="outline" pendingText="Controllo…">
                Collega il sito
              </SubmitButton>
            </form>
          </>
        )}
      </CardBody>
    </Card>
  );
}
