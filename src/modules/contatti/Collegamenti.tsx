"use client";
import { useActionState, useState, useTransition } from "react";
import { Alert } from "@/components/ui/Alert";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Field, Input } from "@/components/ui/Input";
import { SubmitButton } from "@/components/ui/SubmitButton";
import type { PostaInUscita } from "@/lib/mailer";
import { collegaSitoAction, lasciaGmailAction, newsletterAction, provaPostaAction, scegliGmailAction, scollegaSitoAction, type EsitoAzione } from "./actions";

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

/** Il modulo «Newsletter» del sito: si mostra quando c'è una casella da cui mandare l'email di conferma. */
export function ModuloSito({ mostrato, collegato, posta, sito }: { mostrato: boolean; collegato: boolean; posta: boolean; sito: string }) {
  const { pending, esegui, avviso } = useEsiti({});
  return (
    <Card>
      <CardHeader title="Iscrizioni dal sito" description={mostrato ? "Il modulo è in fondo a ogni pagina del sito" : "Il modulo sul sito è nascosto"} />
      <CardBody className="space-y-3 text-[13px] text-slate-700">
        {avviso}
        <p>Chi scrive il suo indirizzo riceve un&apos;email e diventa iscritto quando conferma da lì. Fino ad allora non viene salvato nulla.</p>
        {!collegato ? <p>Per mostrare il modulo, prima collega il sito.</p> : !mostrato && !posta && <p>Per mostrare il modulo, prima scegli da dove partono le email: serve per mandare la conferma.</p>}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {collegato && (mostrato || posta) && (
            <Button variant="outline" disabled={pending} onClick={() => esegui(() => newsletterAction(!mostrato))}>
              {pending ? "Un momento…" : mostrato ? "Nascondi il modulo sul sito" : "Mostra il modulo sul sito"}
            </Button>
          )}
          <a href="/iscriviti" target="_blank" className={`${FUORI} inline-flex min-h-10 items-center`}>
            Apri la pagina di iscrizione
          </a>
        </div>
        <p className="text-slate-500">Per portare qui chi si è già iscritto a {sito}, scarica l&apos;elenco e usa «Importa» nella Rubrica.</p>
      </CardBody>
    </Card>
  );
}

export function CollegaSito({ collegato, sito, archivio }: { collegato: boolean; sito: string; archivio: string }) {
  const [modulo, invia] = useActionState<EsitoAzione, FormData>(collegaSitoAction, {});
  const { pending, esegui, avviso } = useEsiti(modulo);
  const [proprietario, nome] = archivio.split("/");
  const nuova = `https://github.com/settings/personal-access-tokens/new?name=${encodeURIComponent("Gestionale: circolari sul sito")}&target_name=${proprietario}&expires_in=none&contents=write`;
  return (
    <Card>
      <CardHeader title={`Il sito ${sito}`} description={collegato ? `Collegato all'archivio ${archivio}` : "Non collegato: le circolari si leggono, ma non si possono pubblicare da qui"} />
      <CardBody className="space-y-3 text-[13px] text-slate-700">
        {avviso}
        {collegato ? (
          <>
            <p>Le circolari preparate qui si pubblicano sul sito con un clic, e il sito si aggiorna da solo in un paio di minuti.</p>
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
            <p>Serve una chiave di GitHub, dove stanno i file del sito. Si crea una volta sola e vale solo per il sito: non è la password con cui entri.</p>
            <ol className="list-decimal space-y-1 pl-5">
              <li>
                Apri{" "}
                <a href={nuova} target="_blank" rel="noopener noreferrer" className={FUORI}>
                  la pagina di GitHub per creare la chiave
                </a>
                : nome e permesso sono già compilati.
              </li>
              <li>
                Alla voce «Repository access» scegli «Only select repositories» e poi <strong className="font-medium text-slate-900">{nome}</strong>.
              </li>
              <li>In fondo premi «Generate token», copia la chiave che compare e incollala qui.</li>
            </ol>
            <form action={invia} className="space-y-3">
              <Field label="Chiave di GitHub" htmlFor="ws-chiave" hint="Comincia con github_pat_. Resta sul tuo server, cifrata.">
                <Input id="ws-chiave" name="chiave" type="password" autoComplete="off" required maxLength={300} />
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
