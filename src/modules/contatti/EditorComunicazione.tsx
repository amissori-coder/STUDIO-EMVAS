"use client";
import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { emailComunicazione, GRUPPI_CONTATTI, type FiltroContatti, type GruppoContatti, type MotivoEsclusione, type TipoComunicazione } from "@/lib/contatti-regole";
import { cn, conta } from "@/lib/utils";
import { Alert } from "@/components/ui/Alert";
import { avvisa } from "@/components/ui/avvisi";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Field, Input, Textarea } from "@/components/ui/Input";
import { cambiaComunicazioneAction, contaDestinatariAction, eliminaComunicazioneAction, provaComunicazioneAction, salvaComunicazioneAction, type EsitoAzione } from "./actions";
import { CampiFiltro } from "./CampiFiltro";
import type { ContoDestinatari, ScelteFiltro } from "./queries";

export interface ComunicazioneIniziale {
  id: string | null;
  oggetto: string;
  testo: string;
  tipo: TipoComunicazione;
  filtro: FiltroContatti;
  aggiungiDopo: boolean;
  programmata: boolean;
  /** ISO, se c'è una data scelta */
  quando: string | null;
}

const PERCHE: Record<MotivoEsclusione, [string, string]> = {
  DISISCRITTO: ["non vuole email", "non vogliono email"],
  ERRATA: ["ha un indirizzo che non riceve", "hanno un indirizzo che non riceve"],
  SENZA_CONSENSO: ["non è cliente né iscritto", "non sono clienti né iscritti"],
  NON_CLIENTE: ["non è cliente", "non sono clienti"],
};

/** Da ISO al valore di un campo data e ora, nell'ora di chi guarda. */
function perCampo(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export function EditorComunicazione({ iniziale, conto: contoIniziale, scelte, admin, posta, puoEliminare }: { iniziale: ComunicazioneIniziale; conto: ContoDestinatari; scelte: ScelteFiltro; admin: boolean; posta: boolean; puoEliminare: boolean }) {
  const router = useRouter();
  const [pending, avvia] = useTransition();
  const [oggetto, setOggetto] = useState(iniziale.oggetto);
  const [testo, setTesto] = useState(iniziale.testo);
  const [tipo, setTipo] = useState(iniziale.tipo);
  const [filtro, setFiltro] = useState(iniziale.filtro);
  const [aggiungiDopo, setAggiungiDopo] = useState(iniziale.aggiungiDopo);
  const [programma, setProgramma] = useState(iniziale.quando !== null);
  const [quando, setQuando] = useState(perCampo(iniziale.quando));
  const [conto, setConto] = useState<ContoDestinatari | null>(contoIniziale);
  const [errore, setErrore] = useState<string | null>(null);

  useEffect(() => {
    let buono = true;
    // un attimo di attesa: chi sceglie tre condizioni di fila fa contare una volta sola
    const t = setTimeout(() => contaDestinatariAction(filtro, tipo).then((c) => buono && setConto(c)), 250);
    return () => {
      buono = false;
      clearTimeout(t);
    };
  }, [filtro, tipo]);

  const anteprima = useMemo(
    () => emailComunicazione({ oggetto: oggetto || "(senza oggetto)", testo: testo || "Il testo dell'email comparirà qui." }, { nome: "Mario Rossi", cliente: filtro.chi !== "iscritti", disiscrizione: tipo === "SERVIZIO" ? null : "#" }),
    [oggetto, testo, tipo, filtro.chi],
  );

  const dati = { oggetto, testo, tipo, filtro, aggiungiDopo };
  const esegui = (lavoro: () => Promise<EsitoAzione>, dopo?: (r: EsitoAzione) => void) =>
    avvia(async () => {
      setErrore(null);
      const r = await lavoro();
      if (r.error) return setErrore(r.error);
      avvisa(r.message ?? "");
      dopo?.(r);
    });
  const salva = (invio: null | string) =>
    esegui(
      () => salvaComunicazioneAction(iniziale.id, dati, invio),
      (r) => (iniziale.id ? router.refresh() : router.replace(`/contatti/comunicazioni/${r.id}`)),
    );
  const quanti = conto?.quanti ?? 0;
  const esclusi = Object.entries(conto?.esclusi ?? {}) as [MotivoEsclusione, number][];

  function manda() {
    if (programma) {
      if (!quando) return setErrore("Scegli il giorno e l'ora.");
      return salva(new Date(quando).toISOString());
    }
    // un'email partita non si può richiamare: qui la conferma serve davvero
    if (window.confirm(`Mandare adesso «${oggetto}» a ${conta(quanti, "persona", "persone")}?`)) salva("adesso");
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-start">
      <div className="space-y-4">
        <Card>
          <CardHeader title="A chi" />
          <CardBody className="space-y-3">
            <div role="group" aria-label="Gruppo" className="flex flex-wrap gap-1.5">
              {(["clienti", "iscritti", "tutti"] as GruppoContatti[]).map((g) => (
                <button
                  key={g}
                  type="button"
                  aria-pressed={filtro.chi === g}
                  onClick={() => setFiltro(g === "clienti" ? { ...filtro, chi: g } : { chi: g, categorie: filtro.categorie })}
                  className={cn("inline-flex h-10 items-center rounded-full border px-3.5 text-[13px] font-medium lg:h-8", filtro.chi === g ? "border-slate-600 bg-slate-600 text-white" : "border-slate-200 bg-white text-slate-700 hover:border-slate-400")}
                >
                  {g === "tutti" ? "Clienti e iscritti" : GRUPPI_CONTATTI[g]}
                </button>
              ))}
            </div>
            <CampiFiltro filtro={filtro} onChange={setFiltro} scelte={scelte} />
            {conto && (
              <div aria-live="polite" className="text-[13px] text-slate-700">
                <p>
                  <strong className="text-slate-900">Oggi la riceverebbero {conta(quanti, "persona", "persone")}</strong>
                  {quanti > 0 && `: ${conto.esempi.join(", ")}${quanti > conto.esempi.length ? "…" : "."}`}
                </p>
                {esclusi.length > 0 && <p className="mt-0.5 text-slate-500">Esclusi: {esclusi.map(([m, n]) => `${n} ${PERCHE[m][n === 1 ? 0 : 1]}`).join(", ")}.</p>}
                <p className="mt-0.5 text-slate-500">I destinatari si ricalcolano quando l&apos;email parte: chi entra prima nel gruppo la riceve.</p>
              </div>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Email" />
          <CardBody className="space-y-3">
            <fieldset className="grid gap-x-4 sm:grid-cols-2">
              <legend className="sr-only">Tipo di email</legend>
              {(
                [
                  ["INFORMATIVA", "Informativa", "Novità, scadenze, inviti. Ha in fondo il collegamento per non riceverne più."],
                  ["SERVIZIO", "Di servizio", "Riguarda il rapporto con lo studio (chiusure, documenti da portare). Va solo ai clienti, anche a chi non vuole le informative."],
                ] as const
              ).map(([v, t, s]) => (
                <label key={v} className="flex cursor-pointer items-start gap-2.5 py-1.5 text-[13px] text-slate-800">
                  <input type="radio" name="tipo" className="mt-0.5 h-4 w-4" checked={tipo === v} onChange={() => setTipo(v)} />
                  <span>
                    {t}
                    <span className="block text-xs text-slate-500">{s}</span>
                  </span>
                </label>
              ))}
            </fieldset>
            <Field label="Oggetto" htmlFor="ec-oggetto">
              <Input id="ec-oggetto" value={oggetto} onChange={(e) => setOggetto(e.target.value)} maxLength={200} />
            </Field>
            <Field label="Testo" htmlFor="ec-testo" hint="{nome} diventa il nome di chi riceve. Per il grassetto **due asterischi**, per un elenco una riga che comincia con un trattino.">
              <Textarea id="ec-testo" value={testo} onChange={(e) => setTesto(e.target.value)} maxLength={20_000} className="min-h-[260px]" />
            </Field>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Quando" />
          <CardBody className="space-y-2 text-[13px] text-slate-800">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
              <label className="flex min-h-10 cursor-pointer items-center gap-2.5">
                <input type="radio" name="quando" className="h-4 w-4" checked={!programma} onChange={() => setProgramma(false)} /> Subito
              </label>
              <label className="flex min-h-10 cursor-pointer items-center gap-2.5">
                <input type="radio" name="quando" className="h-4 w-4" checked={programma} onChange={() => setProgramma(true)} /> In un giorno preciso
              </label>
              {programma && <Input type="datetime-local" aria-label="Giorno e ora dell'invio" value={quando} onChange={(e) => setQuando(e.target.value)} className="w-auto" />}
            </div>
            <label className="flex cursor-pointer items-start gap-2.5 py-1.5">
              <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 rounded" checked={aggiungiDopo} onChange={(e) => setAggiungiDopo(e.target.checked)} />
              <span>
                Mandala anche a chi entra nel gruppo dopo l&apos;invio
                <span className="block text-xs text-slate-500">Un nuovo iscritto o un nuovo cliente la riceve appena si aggiunge, di giorno, finché non la chiudi.</span>
              </span>
            </label>
          </CardBody>
        </Card>

        {errore && <Alert kind="error">{errore}</Alert>}
        {!posta && <Alert kind="warning">La posta in uscita non è configurata: puoi preparare la bozza, ma non mandarla.</Alert>}
        {!admin && <Alert>Puoi preparare la bozza e provarla su di te: a mandarla è un amministratore.</Alert>}
        <div className="flex flex-wrap gap-2">
          {admin && (
            <Button onClick={manda} disabled={pending || !posta}>
              {programma ? (iniziale.programmata ? "Salva e lascia programmata" : "Programma l'invio") : "Manda adesso"}
            </Button>
          )}
          {iniziale.programmata ? (
            admin && (
              <Button variant="outline" disabled={pending} onClick={() => esegui(() => cambiaComunicazioneAction(iniziale.id!, "sospendi"), () => router.refresh())}>
                Non mandarla, torna in bozza
              </Button>
            )
          ) : (
            <Button variant="outline" onClick={() => salva(null)} disabled={pending}>
              Salva la bozza
            </Button>
          )}
          <Button variant="outline" onClick={() => esegui(() => provaComunicazioneAction(dati))} disabled={pending || !posta}>
            Prova su di me
          </Button>
          {puoEliminare && !iniziale.programmata && (
            <Button
              variant="danger"
              disabled={pending}
              onClick={() => {
                if (window.confirm("Eliminare questa bozza?")) esegui(() => eliminaComunicazioneAction(iniziale.id!));
              }}
            >
              Elimina
            </Button>
          )}
        </div>
      </div>

      <Card className="lg:sticky lg:top-4">
        <CardHeader title="Come arriva" description={`Oggetto: ${anteprima.oggetto}`} />
        <CardBody className="overflow-x-auto [&_p]:my-3 [&_ul]:my-3 [&_ul]:list-disc [&_ul]:pl-6">
          {/* il testo è scritto dallo studio e testoInHtml ne trasforma ogni carattere speciale: qui non entra HTML altrui */}
          <div onClick={(e) => e.preventDefault()} dangerouslySetInnerHTML={{ __html: anteprima.html }} />
        </CardBody>
      </Card>
    </div>
  );
}
