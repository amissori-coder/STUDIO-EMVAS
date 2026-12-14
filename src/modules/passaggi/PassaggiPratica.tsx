"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { Check, Circle, CircleCheck, Hourglass, Plus, X } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { Checkbox, Field, Input, Textarea } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Spinner } from "@/components/ui/Spinner";
import { avvisa } from "@/components/ui/avvisi";
import { cn, conta } from "@/lib/utils";
import { leggiDocumenti, MAX_DOCUMENTI } from "@/lib/adempimenti/passaggi";
import { aggiungiPassaggioAction, chiediDocumentiAction, segnaPassaggioAction, togliPassaggioAction } from "./actions";
import type { PassaggioVista } from "./service";

const STATO_RICHIESTA = { APERTA: "in attesa del cliente", CONSEGNATA: "arrivato, da controllare", CHIUSA: "a posto" } as const;

function documentiDi(p: PassaggioVista) {
  const totale = p.richieste.length;
  const aperte = p.richieste.filter((r) => r.stato === "APERTA").length;
  return { totale, aperte, arrivati: totale - aperte };
}

/**
 * I passaggi di una pratica, nella scheda dell'attività: a che punto è, che cosa fare adesso, e per la
 * raccolta documenti la richiesta al cliente già pronta da confermare. Ogni gesto ha il suo «Annulla».
 */
export function PassaggiPratica({
  taskId,
  aperta,
  passaggi,
  segueModello,
  cliente,
  oggi,
  tabella,
}: {
  taskId: string;
  aperta: boolean;
  passaggi: PassaggioVista[];
  /** la pratica non ha ancora passaggi suoi: mostra quelli del suo adempimento */
  segueModello: boolean;
  /** null: attività interna allo studio, senza nessuno a cui chiedere documenti */
  cliente: { id: string; attivo: boolean; accessi: number } | null;
  /** oggi (aaaa-mm-gg): la scadenza di una richiesta non può essere prima */
  oggi: string;
  /** la tabella dell'adempimento, dove la stessa pratica si vede accanto a quelle degli altri clienti */
  tabella: { href: string; nome: string } | null;
}) {
  const [inCorso, avvia] = useTransition();
  const [attivo, setAttivo] = useState<string | null>(null);
  const [aggiungi, setAggiungi] = useState(false);
  const [nuovo, setNuovo] = useState("");
  const [richiesta, setRichiesta] = useState<PassaggioVista | null>(null);

  const fatti = passaggi.filter((p) => p.fatto).length;
  const prossimo = passaggi.find((p) => !p.fatto) ?? null;
  const puoChiedere = !!cliente && cliente.attivo;

  function esegui(rif: string, lavoro: () => Promise<void>) {
    setAttivo(rif);
    avvia(async () => {
      try {
        await lavoro();
      } catch {
        avvisa("Non ci sono riuscito. Controlla la connessione e riprova.");
      } finally {
        setAttivo(null);
      }
    });
  }

  function segna(p: PassaggioVista) {
    esegui(p.rif, async () => {
      const r = await segnaPassaggioAction(taskId, p.rif, !p.fatto);
      if (r.error) return avvisa(r.error);
      if (p.fatto) return avvisa(`Riaperto: «${p.nome}»`);
      const { stepId, prima } = r;
      const testo = r.completata
        ? "Ultimo passaggio fatto: attività completata."
        : `Fatto: «${p.nome}»${r.richiesteAperte ? `. ${conta(r.richiesteAperte, "richiesta resta aperta", "richieste restano aperte")} per il cliente.` : ""}`;
      avvisa(testo, {
        annulla:
          stepId && prima
            ? async () => {
                const indietro = await segnaPassaggioAction(taskId, stepId, false, prima);
                if (indietro.error) throw new Error(indietro.error);
              }
            : undefined,
      });
    });
  }

  function togli(p: PassaggioVista) {
    esegui(p.rif, async () => {
      const r = await togliPassaggioAction(taskId, p.rif);
      if (r.error) return avvisa(r.error);
      const tolto = r.tolto;
      avvisa(`Passaggio tolto: «${p.nome}»`, {
        annulla: tolto
          ? async () => {
              const indietro = await aggiungiPassaggioAction({ taskId, ...tolto });
              if (indietro.error) throw new Error(indietro.error);
            }
          : undefined,
      });
    });
  }

  function aggiungiPassaggio() {
    const nome = nuovo.trim();
    if (nome.length < 2) return;
    esegui("nuovo", async () => {
      const r = await aggiungiPassaggioAction({ taskId, nome });
      if (r.error) return avvisa(r.error);
      setNuovo("");
    });
  }

  // un'attività chiusa e senza passaggi non ha nulla da mostrare
  if (passaggi.length === 0 && !aperta) return null;

  return (
    <Card>
      <CardHeader
        title="Passaggi"
        description={
          passaggi.length === 0
            ? "Dividi il lavoro in tappe: si vede a che punto è e che cosa manca."
            : `${fatti} di ${passaggi.length} fatti${segueModello && tabella ? ` · sono quelli di «${tabella.nome}»` : ""}`
        }
        actions={
          tabella && (
            <Link href={tabella.href} className="text-[12.5px] rimando">
              Tabella di tutti i clienti
            </Link>
          )
        }
      />

      {aperta && prossimo && (
        <div className="border-b border-slate-200/80 bg-slate-50 px-4 py-3">
          <p className="etichetta">Cosa fare adesso</p>
          <CosaFare
            passaggio={prossimo}
            puoChiedere={puoChiedere}
            clienteId={cliente?.id ?? null}
            occupato={inCorso}
            onFatto={() => segna(prossimo)}
            onChiedi={() => setRichiesta(prossimo)}
          />
        </div>
      )}

      {passaggi.length > 0 && (
        <ol className="divide-y divide-slate-100">
          {passaggi.map((p, i) => {
            const doc = p.tipo === "DOCUMENTI" ? documentiDi(p) : null;
            const adesso = aperta && prossimo?.rif === p.rif;
            const occupato = inCorso && attivo === p.rif;
            return (
              <li key={p.rif} className="flex items-start gap-1 px-2 py-1.5 sm:px-3">
                <button
                  type="button"
                  onClick={() => segna(p)}
                  disabled={!aperta || inCorso}
                  aria-pressed={p.fatto}
                  title={!aperta ? undefined : p.fatto ? "Riapri il passaggio" : "Segna come fatto"}
                  aria-label={`${p.fatto ? "Riapri" : "Segna come fatto"}: ${p.nome}`}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-900 disabled:pointer-events-none lg:h-9 lg:w-9"
                >
                  {occupato ? <Spinner className="h-4 w-4" /> : p.fatto ? <CircleCheck className="h-5 w-5 text-slate-900" /> : doc && doc.aperte > 0 ? <Hourglass className="h-[18px] w-[18px] text-amber-600" /> : <Circle className={cn("h-5 w-5", adesso ? "text-slate-900" : "text-slate-300")} />}
                </button>
                <div className="min-w-0 flex-1 py-2 lg:py-1.5">
                  <p className={cn("text-[13px]", p.fatto ? "text-slate-500" : adesso ? "font-semibold text-slate-900" : "text-slate-800")}>
                    <span className="mr-1.5 tabular text-slate-400">{i + 1}.</span>
                    {p.nome}
                  </p>
                  <DettaglioPassaggio passaggio={p} />
                  {doc && doc.totale > 0 && (
                    <ul className="mt-1 space-y-0.5 text-xs text-slate-600">
                      {p.richieste.map((r) => (
                        <li key={r.id} className="flex gap-1.5">
                          <span className={cn("shrink-0", r.stato === "APERTA" ? "text-amber-700" : "text-slate-500")}>{r.stato === "APERTA" ? "manca" : "c'è"}</span>
                          <span className="min-w-0 truncate" title={`${r.titolo}: ${STATO_RICHIESTA[r.stato]}`}>
                            {r.titolo}
                            {r.stato === "CONSEGNATA" && <span className="text-slate-400"> · da controllare</span>}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                {aperta && !p.fatto && (
                  <div className="flex shrink-0 items-center">
                    {p.tipo === "DOCUMENTI" && puoChiedere && !adesso && (
                      <Button variant="ghost" size="sm" onClick={() => setRichiesta(p)} disabled={inCorso}>
                        Chiedi
                      </Button>
                    )}
                    <button
                      type="button"
                      onClick={() => togli(p)}
                      disabled={inCorso}
                      title="Togli questo passaggio da questa pratica"
                      aria-label={`Togli il passaggio: ${p.nome}`}
                      className="flex h-10 w-10 items-center justify-center rounded-full text-slate-300 hover:bg-slate-100 hover:text-red-700 disabled:pointer-events-none lg:h-9 lg:w-9"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}

      {aperta && (
        <div className={cn("px-3 py-2", passaggi.length > 0 && "border-t border-slate-100")}>
          {aggiungi || passaggi.length === 0 ? (
            <form
              className="flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                aggiungiPassaggio();
              }}
            >
              <Input value={nuovo} onChange={(e) => setNuovo(e.target.value)} maxLength={80} placeholder="Nome del passaggio, es. Invio telematico" aria-label="Nome del nuovo passaggio" autoFocus={aggiungi} />
              <Button type="submit" variant="outline" disabled={inCorso || nuovo.trim().length < 2}>
                Aggiungi
              </Button>
            </form>
          ) : (
            <Button variant="ghost" size="sm" onClick={() => setAggiungi(true)}>
              <Plus className="h-4 w-4" /> Aggiungi un passaggio
            </Button>
          )}
        </div>
      )}

      {richiesta && cliente && <PreparaRichiesta key={richiesta.rif} taskId={taskId} passaggio={richiesta} accessi={cliente.accessi} oggi={oggi} onClose={() => setRichiesta(null)} />}
    </Card>
  );
}

function DettaglioPassaggio({ passaggio: p }: { passaggio: PassaggioVista }) {
  if (p.fatto) {
    return <p className="text-xs text-slate-500">{p.automatico ? `Chiuso da solo il ${p.fattoIl}: i documenti sono arrivati` : `Fatto il ${p.fattoIl}${p.fattoDa ? ` da ${p.fattoDa}` : ""}`}</p>;
  }
  if (p.tipo !== "DOCUMENTI") return null;
  const d = documentiDi(p);
  if (d.totale > 0) return <p className="text-xs text-slate-500">{`${d.arrivati} di ${d.totale} documenti arrivati`}</p>;
  return p.documenti.length > 0 ? <p className="text-xs text-slate-500">{`${conta(p.documenti.length, "documento", "documenti")} da chiedere al cliente`}</p> : null;
}

/** La riga «Cosa fare adesso»: per un lavoro dello studio basta «Fatto»; per la raccolta documenti dipende da che cosa è già stato chiesto. */
function CosaFare({
  passaggio: p,
  puoChiedere,
  clienteId,
  occupato,
  onFatto,
  onChiedi,
}: {
  passaggio: PassaggioVista;
  puoChiedere: boolean;
  clienteId: string | null;
  occupato: boolean;
  onFatto: () => void;
  onChiedi: () => void;
}) {
  const fatto = (etichetta: string, tasto = true) => (
    <Button variant="outline" size="sm" onClick={onFatto} disabled={occupato} data-tasto={tasto ? "f" : undefined} title={tasto ? `${etichetta} (f)` : undefined}>
      <Check className="h-4 w-4" /> {etichetta}
    </Button>
  );
  const riga = (testo: React.ReactNode, azioni: React.ReactNode) => (
    <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <p className="min-w-0 text-sm text-slate-800">{testo}</p>
      <div className="flex shrink-0 flex-wrap items-center gap-2">{azioni}</div>
    </div>
  );

  if (p.tipo !== "DOCUMENTI" || !puoChiedere) return riga(<strong className="font-semibold">{p.nome}</strong>, fatto("Fatto"));

  const d = documentiDi(p);
  if (d.totale === 0) {
    return riga(
      <>
        <strong className="font-semibold">{p.nome}</strong>: {p.documenti.length > 0 ? `la richiesta al cliente è pronta (${conta(p.documenti.length, "documento", "documenti")}). Non parte finché non la confermi.` : "scrivi al cliente che cosa serve."}
      </>,
      <>
        <Button variant="outline" size="sm" onClick={onChiedi} disabled={occupato}>
          Prepara la richiesta
        </Button>
        {fatto("Li ho già")}
      </>,
    );
  }
  if (d.aperte > 0) {
    return riga(
      <>
        <strong className="font-semibold">Aspettiamo il cliente</strong>: {d.arrivati} di {d.totale} documenti arrivati. Il passaggio si chiude da solo quando arrivano tutti.
      </>,
      <>
        {clienteId && (
          <Link href={`/clienti/${clienteId}?tab=documenti`} className="text-[13px] rimando">
            Vedi le richieste
          </Link>
        )}
        <Button variant="ghost" size="sm" onClick={onChiedi} disabled={occupato}>
          Chiedi altro
        </Button>
      </>,
    );
  }
  return riga(
    <>
      <strong className="font-semibold">{p.nome}</strong>: i documenti chiesti sono arrivati.
    </>,
    fatto("Fatto"),
  );
}

/**
 * La richiesta di documenti preparata dal passaggio: l'elenco proposto si può sfoltire e completare.
 * Non parte nulla finché non si conferma; il cliente riceve un solo avviso.
 */
function PreparaRichiesta({ taskId, passaggio, accessi, oggi, onClose }: { taskId: string; passaggio: PassaggioVista; accessi: number; oggi: string; onClose: () => void }) {
  // ciò che è già stato chiesto (anche se è già arrivato) non si ripropone
  const giaChiesti = new Set(passaggio.richieste.map((r) => r.titolo.toLowerCase()));
  const proposti = passaggio.documenti.filter((d) => !giaChiesti.has(d.toLowerCase()));
  const [scelti, setScelti] = useState<string[]>(proposti);
  const [altro, setAltro] = useState("");
  const [scadenza, setScadenza] = useState("");
  const [nota, setNota] = useState("");
  const [errore, setErrore] = useState<string | null>(null);
  const [inCorso, setInCorso] = useState(false);

  const documenti = leggiDocumenti([...proposti.filter((d) => scelti.includes(d)), ...altro.split("\n")]);

  async function invia() {
    if (inCorso || documenti.length === 0) return;
    setErrore(null);
    setInCorso(true);
    try {
      const r = await chiediDocumentiAction({ taskId, rif: passaggio.rif, documenti, scadenza, nota });
      if (r.error) {
        setErrore(r.error);
        return;
      }
      onClose();
      avvisa(r.messaggio ?? "Richieste inviate.");
    } catch {
      setErrore("Non sono riuscito a inviare le richieste. Controlla la connessione e riprova.");
    } finally {
      setInCorso(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Chiedi i documenti al cliente"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={inCorso}>
            Lascia stare
          </Button>
          <Button onClick={() => void invia()} disabled={inCorso || documenti.length === 0}>
            {inCorso ? "Invio…" : documenti.length <= 1 ? "Invia la richiesta" : `Invia ${documenti.length} richieste`}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {accessi === 0 && (
          <Alert kind="warning" title="Il cliente non ha ancora un accesso al portale">
            Le richieste restano registrate, ma non può vederle né rispondere finché non gli crei un accesso (scheda Anagrafica, «Accesso al portale clienti»).
          </Alert>
        )}
        {errore && <Alert kind="error">{errore}</Alert>}
        {proposti.length > 0 && (
          <fieldset>
            <legend className="mb-1 text-[12.5px] font-medium text-slate-700">Che cosa serve</legend>
            <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
              {proposti.map((d) => (
                <Checkbox
                  key={d}
                  label={d}
                  checked={scelti.includes(d)}
                  onChange={(e) => setScelti((s) => (e.target.checked ? [...s, d] : s.filter((x) => x !== d)))}
                  className="flex min-h-10 w-full px-3 py-1.5"
                />
              ))}
            </div>
          </fieldset>
        )}
        <Field label={proposti.length > 0 ? "Altro da chiedere (uno per riga, facoltativo)" : "Che cosa serve (un documento per riga)"} htmlFor="passaggio-altro">
          <Textarea id="passaggio-altro" value={altro} onChange={(e) => setAltro(e.target.value)} className="min-h-[64px]" placeholder="Es. visura camerale aggiornata" autoFocus={proposti.length === 0} />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Entro il (facoltativo)" htmlFor="passaggio-scadenza" hint="Passata la data, il cliente riceve da solo fino a due solleciti.">
            <Input id="passaggio-scadenza" type="date" min={oggi} value={scadenza} onChange={(e) => setScadenza(e.target.value)} />
          </Field>
          <Field label="Dettagli per il cliente (facoltativi)" htmlFor="passaggio-nota">
            <Input id="passaggio-nota" value={nota} onChange={(e) => setNota(e.target.value)} maxLength={1000} placeholder="Es. in PDF, anche da telefono" />
          </Field>
        </div>
        <p className="text-xs text-slate-500">
          Una richiesta per documento (al massimo {MAX_DOCUMENTI}), così si vede che cosa è arrivato e che cosa manca; il cliente riceve un solo avviso con l&apos;elenco. I file arrivano in «Da smistare». Quando sono arrivati tutti il passaggio si chiude da solo.
        </p>
      </div>
    </Modal>
  );
}
