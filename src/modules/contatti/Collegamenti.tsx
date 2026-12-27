"use client";
import { useActionState, useState, useTransition } from "react";
import { Alert } from "@/components/ui/Alert";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Field, Input } from "@/components/ui/Input";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { avvisa } from "@/components/ui/avvisi";
import type { PostaInUscita } from "@/lib/mailer";
import { collegaSitoAction, lasciaGmailAction, provaPostaAction, scegliGmailAction, scollegaSitoAction, type EsitoAzione } from "./actions";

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

const DAL_MAC = "bash ~/StudioEMVAS/deploy/mac/configura-posta.sh";

/** Da quale casella partono tutte le email della piattaforma. */
export function PostaCard({
  posta,
  mia,
  mio,
  googleAttivo,
}: {
  posta: PostaInUscita | null;
  /** il Gmail di chi guarda, se ha già dato il permesso di inviare */
  mia: string | null;
  /** la casella scelta è di chi guarda */
  mio: boolean;
  /** sul server ci sono le credenziali per collegarsi a Google */
  googleAttivo: boolean;
}) {
  const [modulo, invia] = useActionState<EsitoAzione, FormData>(scegliGmailAction, {});
  const { pending, esegui, avviso } = useEsiti(modulo);
  const gmail = posta?.via === "GMAIL" ? posta : null;
  const attivo = posta?.funziona ?? false;
  return (
    <Card>
      <CardHeader title="Da dove partono le email" description={!posta ? "Nessuna casella scelta" : !attivo ? "La casella scelta non è più collegata" : gmail ? `Dal Gmail ${gmail.email}, come «${gmail.nome}»` : `Da ${(posta as { da: string }).da}`} />
      <CardBody className="space-y-3 text-[13px] text-slate-700">
        {avviso}
        {attivo ? (
          <p>
            Circolari, email ai gruppi, inviti e avvisi partono da qui, e chi risponde scrive a questa casella.
            {gmail && " Ogni email mandata si ritrova nella Posta inviata di Gmail."}
          </p>
        ) : (
          <p>
            Circolari, email ai gruppi, inviti e avvisi partono dal tuo Gmail: chi li riceve vede il tuo indirizzo e può risponderti. {gmail ? "Per ora non parte nulla: la casella va collegata di nuovo, oppure scegline un'altra." : "Finché non scegli una casella non parte nulla."}
          </p>
        )}
        {attivo && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" disabled={pending} onClick={() => esegui(provaPostaAction)}>
              {pending ? "Mando…" : "Mandami una prova"}
            </Button>
            {gmail && (
              <Button
                variant="ghost"
                disabled={pending}
                onClick={() => {
                  if (window.confirm(`Non usare più ${gmail.email} per le email della piattaforma?`)) esegui(lasciaGmailAction);
                }}
              >
                Non usare più questa casella
              </Button>
            )}
          </div>
        )}
        {mia ? (
          <form action={invia} className={`space-y-3 ${attivo ? "border-t border-slate-200/80 pt-3" : ""}`}>
            <Field label="Nome che vede chi riceve" htmlFor="po-nome">
              <Input id="po-nome" name="nome" defaultValue={gmail?.nome ?? "Studio EMVAS"} required maxLength={80} />
            </Field>
            <SubmitButton variant={attivo ? "outline" : "primary"} pendingText="Salvo…">
              {attivo && mio ? "Cambia il nome" : `Manda da ${mia}`}
            </SubmitButton>
          </form>
        ) : googleAttivo ? (
          !(attivo && gmail) && (
            <>
              <p>Google ti chiede il permesso di leggere la posta (serve per la sezione Posta, dove si risponde ai clienti) e di inviarla. Poi torni qui e confermi.</p>
              <a href="/api/auth/google?mode=connect&servizi=invio&next=/contatti/collegamenti" className={buttonClasses({ variant: attivo ? "outline" : "primary" })}>
                Collega il mio Gmail
              </a>
            </>
          )
        ) : (
          !attivo && (
            <>
              <p>Si fa una volta sola dal Mac dello studio, con una «password per le app» di Google. Apri il Terminale ed esegui:</p>
              <code className="block break-words bg-slate-50 px-3 py-2">{DAL_MAC}</code>
              <p>Ti chiede l&apos;indirizzo e ti dice dove creare la password. Alla fine torna qui e mandati una prova.</p>
            </>
          )
        )}
      </CardBody>
    </Card>
  );
}

/** Il modulo «Iscriviti» del sito: l'indirizzo della pagina e il codice da incollare. */
export function ModuloSito({ indirizzo, sito }: { indirizzo: string; sito: string }) {
  const codice = `<form action="${indirizzo}" method="post">
  <label for="emvas-email">Email</label>
  <input id="emvas-email" type="email" name="email" required autocomplete="email">
  <input type="text" name="azienda_web" tabindex="-1" autocomplete="off" aria-hidden="true" style="position:absolute;left:-9999px">
  <input type="submit" value="Iscriviti">
</form>`;
  return (
    <Card>
      <CardHeader title="Iscrizioni dal sito" description="Chi si iscrive arriva direttamente in rubrica" />
      <CardBody className="space-y-3 text-[13px] text-slate-700">
        <p>Chi scrive il suo indirizzo riceve un&apos;email e diventa iscritto quando conferma da lì. Fino ad allora non viene salvato nulla.</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            Con il tema nuovo del sito: in WordPress, <em>Aspetto → Personalizza → Studio Emvas → Iscrizione alle circolari</em>, incolla{" "}
            <span className="break-all font-medium text-slate-900">{indirizzo}</span>
          </li>
          <li>
            Con il sito di adesso, metti questo codice al posto del modulo attuale: in WordPress, un blocco «HTML personalizzato».
          </li>
        </ul>
        <pre tabIndex={0} aria-label="Codice del modulo" className="max-h-44 overflow-auto bg-slate-50 px-3 py-2 text-xs text-slate-800">
          {codice}
        </pre>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Button
            variant="outline"
            onClick={() =>
              void navigator.clipboard.writeText(codice).then(
                () => avvisa("Codice copiato."),
                () => avvisa("Non riesco a copiarlo: selezionalo a mano."),
              )
            }
          >
            Copia il codice
          </Button>
          <a href="/iscriviti" target="_blank" className={FUORI}>
            Apri la pagina di iscrizione
          </a>
        </div>
        <p className="text-slate-500">Per portare qui chi si è già iscritto a {sito}, scarica l&apos;elenco e usa «Importa» nella Rubrica.</p>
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
