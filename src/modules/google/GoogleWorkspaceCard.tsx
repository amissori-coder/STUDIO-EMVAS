"use client";
import { useState, useTransition } from "react";
import { CalendarDays, Contact, ExternalLink, FolderSync, RefreshCw, Send, Share2, type LucideIcon } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonClasses } from "@/components/ui/Button";
import type { ServizioGoogle } from "@/lib/google/servizi";
import {
  attivaArchivioAction,
  condividiArchivioAction,
  disattivaServizioAction,
  sincronizzaArchivioAction,
  sincronizzaCalendarioAction,
  sincronizzaContattiAction,
  type GoogleState,
} from "./actions";

export interface StatoServizio {
  chiave: ServizioGoogle;
  nome: string;
  descrizione: string;
  permesso: string;
  attivo: boolean;
  /** etichetta dell'ultima sincronizzazione, calcolata sul server */
  ultima: string | null;
  errore: string | null;
}

export interface StatoArchivioVista {
  attivo: boolean;
  /** vero se l'archivio è sull'account Google di chi guarda */
  mio: boolean;
  proprietario: string | null;
  link: string | null;
  copiati: number;
  daCopiare: number;
  ultima: string | null;
  errore: string | null;
}

const ICONE: Record<ServizioGoogle, LucideIcon> = {
  gmail: Send,
  invio: Send,
  calendario: CalendarDays,
  contatti: Contact,
  drive: FolderSync,
};

const SINCRONIZZA: Partial<Record<ServizioGoogle, () => Promise<GoogleState>>> = {
  calendario: sincronizzaCalendarioAction,
  contatti: sincronizzaContattiAction,
};

export function GoogleWorkspaceCard({
  account,
  servizi,
  archivio,
  attivati,
}: {
  account: string | null;
  servizi: StatoServizio[];
  archivio: StatoArchivioVista | null;
  /** nomi dei servizi appena attivati (ritorno dalla schermata di Google) */
  attivati: string[];
}) {
  const [pending, startTransition] = useTransition();
  const [inCorso, setInCorso] = useState<string | null>(null);
  const [state, setState] = useState<GoogleState | null>(null);
  const run = (chiave: string, fn: () => Promise<GoogleState>) => {
    setInCorso(chiave);
    startTransition(async () => {
      setState(await fn());
      setInCorso(null);
    });
  };

  return (
    <div className="space-y-4">
      {attivati.length > 0 && (
        <Alert kind="success">
          {attivati.length === 1 ? `${attivati[0]} attivato.` : `Attivati: ${attivati.join(", ")}.`} La prima sincronizzazione parte entro pochi minuti, oppure subito con
          «Sincronizza ora».
        </Alert>
      )}
      {state?.error && <Alert kind="error">{state.error}</Alert>}
      {state?.ok && state.message && (
        <Alert kind="success" key={state.nonce}>
          {state.message}
        </Alert>
      )}

      <p className="text-sm text-slate-600">
        {account ? (
          <>
            Account Google collegato: <span className="font-medium text-slate-900">{account}</span>. Ogni servizio si attiva da solo e chiede a Google soltanto il permesso che gli
            serve.
          </>
        ) : (
          "Ogni servizio si attiva da solo e chiede a Google soltanto il permesso che gli serve. Puoi disattivarlo quando vuoi."
        )}
      </p>

      <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
        {servizi.map((s) => {
          const Icona = ICONE[s.chiave];
          const sincronizza = SINCRONIZZA[s.chiave];
          return (
            <li key={s.chiave} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-slate-900">
                <Icona className="h-[18px] w-[18px]" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-semibold text-slate-900">{s.nome}</h3>
                  <Badge color={s.attivo ? "green" : "slate"}>{s.attivo ? "Attivo" : "Non attivo"}</Badge>
                </div>
                <p className="mt-0.5 text-[13px] leading-5 text-slate-600">{s.descrizione}</p>
                <p className="mt-1 text-xs text-slate-500">
                  Permesso richiesto a Google: {s.permesso.toLowerCase()}.{s.attivo && s.ultima ? ` Ultima sincronizzazione: ${s.ultima}.` : ""}
                </p>
                {s.attivo && s.errore && <p className="mt-1 text-xs text-red-700">Ultimo errore: {s.errore}</p>}

                {s.chiave === "drive" && s.attivo && archivio && (
                  <div className="mt-3 rounded-lg bg-slate-50 p-3 text-[13px] text-slate-700">
                    {archivio.attivo ? (
                      <>
                        <p>
                          Archivio su <span className="font-medium">{archivio.proprietario}</span>: {archivio.copiati}{" "}
                          {archivio.copiati === 1 ? "documento copiato" : "documenti copiati"}
                          {archivio.daCopiare > 0 ? `, ${archivio.daCopiare} da copiare` : ""}.{archivio.ultima ? ` Ultima copia: ${archivio.ultima}.` : ""}
                        </p>
                        {archivio.errore && <p className="mt-1 text-xs text-red-700">{archivio.errore}</p>}
                        {archivio.mio && (
                          <div className="mt-2.5 flex flex-wrap gap-2">
                            <Button size="sm" onClick={() => run("drive-copia", sincronizzaArchivioAction)} disabled={pending}>
                              <RefreshCw className={inCorso === "drive-copia" ? "h-4 w-4 animate-spin" : "h-4 w-4"} /> Copia ora
                            </Button>
                            <Button size="sm" variant="outline" onClick={() => run("drive-condividi", condividiArchivioAction)} disabled={pending}>
                              <Share2 className="h-4 w-4" /> Condividi con il team
                            </Button>
                            {archivio.link && (
                              <a
                                href={archivio.link}
                                target="_blank"
                                rel="noreferrer"
                                className={buttonClasses({
                                  variant: "outline",
                                  size: "sm",
                                })}
                              >
                                <ExternalLink className="h-4 w-4" /> Apri in Drive
                              </a>
                            )}
                          </div>
                        )}
                      </>
                    ) : (
                      <>
                        <p>
                          Il permesso è attivo. Crea ora la cartella «Studio EMVAS · Archivio clienti» nel tuo Drive: da quel momento i documenti dei clienti vengono copiati lì.
                        </p>
                        <Button size="sm" className="mt-2.5" onClick={() => run("drive-attiva", attivaArchivioAction)} disabled={pending}>
                          <FolderSync className="h-4 w-4" /> Crea l&apos;archivio
                        </Button>
                      </>
                    )}
                  </div>
                )}
              </div>
              <div className="flex shrink-0 flex-wrap gap-2 sm:justify-end">
                {!s.attivo ? (
                  <a href={`/api/auth/google?mode=connect&servizi=${s.chiave}`} className={buttonClasses({ size: "sm" })}>
                    Attiva
                  </a>
                ) : (
                  <>
                    {sincronizza && (
                      <Button size="sm" variant="outline" onClick={() => run(s.chiave, sincronizza)} disabled={pending}>
                        <RefreshCw className={inCorso === s.chiave ? "h-4 w-4 animate-spin" : "h-4 w-4"} /> Sincronizza ora
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={pending}
                      onClick={() => {
                        if (window.confirm(`Disattivare ${s.nome}? La piattaforma smette di usare questo servizio.`))
                          run(`off-${s.chiave}`, () => disattivaServizioAction(s.chiave));
                      }}
                    >
                      Disattiva
                    </Button>
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {archivio?.attivo && !archivio.mio && (
        <p className="text-xs text-slate-500">L&apos;archivio dei documenti su Drive è attivo sull&apos;account {archivio.proprietario}: lo gestisce chi lo ha creato.</p>
      )}
    </div>
  );
}
