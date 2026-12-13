"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import { BellRing, Check, CircleDashed, FileCheck2, FileText, Hourglass, Undo2, X } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Field, Textarea } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { avvisa } from "@/components/ui/avvisi";
import { cn, conta } from "@/lib/utils";
import { fraseScadenza } from "@/lib/richieste-stato";
import { annullaRichiestaAction, chiudiRichiestaAction, riapriRichiestaAction, ripristinaRichiestaAction, sollecitaRichiestaAction, type EsitoRichiesta } from "./actions";
import type { RichiestaDto } from "./service";

/** «scade oggi», «scaduta da 3 giorni»… con il rosso solo quando è scaduta e il cliente non ha ancora risposto. */
function Scadenza({ r }: { r: RichiestaDto }) {
  if (r.scadenza === null || r.giorni === null) return <span>senza scadenza</span>;
  const scaduta = r.stato === "APERTA" && r.giorni < 0;
  return (
    <span className={cn(scaduta && "font-medium text-red-700")} title={`Entro il ${r.scadenza}`}>
      {r.stato === "APERTA" ? fraseScadenza(r.giorni) : `entro il ${r.scadenza}`}
    </span>
  );
}

/**
 * Le richieste di documenti ai clienti, una per riga, con le azioni dello studio:
 * sollecita, chiudi, «manca ancora…», annulla. Ogni operazione si conferma con un avviso in basso
 * e, dove ha senso, si può annullare.
 */
export function ElencoRichieste({ richieste, mostraCliente = false, passate = false }: { richieste: RichiestaDto[]; mostraCliente?: boolean; passate?: boolean }) {
  const [inCorso, avvia] = useTransition();
  const [errore, setErrore] = useState<string | null>(null);
  const [daRiaprire, setDaRiaprire] = useState<RichiestaDto | null>(null);
  const [manca, setManca] = useState("");
  const [erroreManca, setErroreManca] = useState<string | null>(null);

  function esegui(azione: () => Promise<EsitoRichiesta>, fatto: (r: EsitoRichiesta) => void) {
    setErrore(null);
    avvia(async () => {
      const r = await azione();
      if (r.error) setErrore(r.error);
      else fatto(r);
    });
  }

  const ripristina = (id: string) => async () => {
    const r = await ripristinaRichiestaAction(id);
    if (r.error) avvisa(r.error);
  };

  function riapri() {
    if (!daRiaprire) return;
    setErroreManca(null);
    const richiesta = daRiaprire;
    avvia(async () => {
      const r = await riapriRichiestaAction(richiesta.id, manca);
      if (r.error) {
        setErroreManca(r.error);
        return;
      }
      setDaRiaprire(null);
      setManca("");
      avvisa(r.messaggio ?? "Richiesta riaperta.");
    });
  }

  return (
    <>
      {errore && (
        <div className="px-4 pt-3">
          <Alert kind="error">{errore}</Alert>
        </div>
      )}
      <ul className={cn("divide-y divide-slate-100", inCorso && "opacity-70")}>
        {richieste.map((r) => {
          const Icona = r.stato === "CONSEGNATA" ? FileCheck2 : r.stato === "APERTA" ? Hourglass : r.stato === "CHIUSA" ? Check : X;
          return (
            <li key={r.id} data-richiesta={r.id} className="flex gap-3 px-4 py-3">
              <Icona className={cn("mt-0.5 h-5 w-5 shrink-0", r.stato === "CONSEGNATA" ? "text-brand-600" : "text-slate-400")} strokeWidth={1.75} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <p className="min-w-0 text-[13.5px] font-medium text-slate-900">{r.titolo}</p>
                  {r.stato === "CONSEGNATA" && <span className="text-xs font-semibold text-brand-600">consegnata: da controllare</span>}
                  {r.stato === "CHIUSA" && <span className="text-xs text-slate-500">chiusa</span>}
                  {r.stato === "ANNULLATA" && <span className="text-xs text-slate-500">annullata</span>}
                </div>
                {mostraCliente && (
                  <p className="text-[13px]">
                    <Link href={`/clienti/${r.clientId}?tab=documenti`} className="font-medium rimando">
                      {r.cliente}
                    </Link>
                  </p>
                )}
                {r.nota && <p className="mt-0.5 line-clamp-3 whitespace-pre-line text-[13px] text-slate-600">{r.nota}</p>}
                <p className="mt-1 flex flex-wrap gap-x-1.5 text-xs text-slate-500">
                  <Scadenza r={r} />
                  <span>· arrivo in {r.cartella ? `«${r.cartella.nome}»` : "«Da smistare»"}</span>
                  <span>
                    · chiesta il {r.creata}
                    {r.creataDa ? ` da ${r.creataDa}` : ""}
                  </span>
                  {r.solleciti > 0 && (
                    <span>
                      · {conta(r.solleciti, "sollecito", "solleciti")}
                      {r.ultimoSollecito ? ` (ultimo il ${r.ultimoSollecito})` : ""}
                    </span>
                  )}
                  {r.attivita && (
                    <span>
                      · per l&apos;attività{" "}
                      <Link href={`/attivita/${r.attivita.id}`} className="rimando">
                        {r.attivita.titolo}
                      </Link>
                    </span>
                  )}
                </p>
                {r.documenti.length > 0 && (
                  <ul className="mt-1.5 flex flex-wrap gap-1.5">
                    {r.documenti.map((d) => (
                      <li key={d.id}>
                        <Link
                          href={`/documenti?cliente=${r.clientId}&apri=${d.id}`}
                          className="inline-flex min-h-8 max-w-[16rem] items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 text-xs text-slate-700 hover:border-slate-400"
                          title={`Apri ${d.nome}`}
                        >
                          <FileText className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span className="truncate">{d.nome}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
                {r.stato === "CONSEGNATA" && r.consegnata && <p className="mt-1 text-xs text-slate-500">Consegnata il {r.consegnata}.</p>}

                <div className="mt-2 flex flex-wrap gap-1.5">
                  {r.stato === "CONSEGNATA" && (
                    <>
                      <Button
                        size="sm"
                        disabled={inCorso}
                        onClick={() => esegui(() => chiudiRichiestaAction(r.id), () => avvisa(`«${r.titolo}» chiusa: a posto`, { annulla: ripristina(r.id) }))}
                      >
                        <Check className="h-4 w-4" /> A posto, chiudi
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={inCorso}
                        onClick={() => {
                          setErroreManca(null);
                          setManca("");
                          setDaRiaprire(r);
                        }}
                      >
                        <CircleDashed className="h-4 w-4" /> Manca ancora…
                      </Button>
                    </>
                  )}
                  {r.stato === "APERTA" && (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={inCorso || !r.sollecitabile}
                        title={r.sollecitabile ? "Manda al cliente un promemoria" : "Già sollecitato oggi"}
                        onClick={() => esegui(() => sollecitaRichiestaAction(r.id), (e) => avvisa(e.messaggio ?? "Sollecito inviato."))}
                      >
                        <BellRing className="h-4 w-4" /> Sollecita
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={inCorso}
                        title="I documenti sono arrivati per altra via"
                        onClick={() => esegui(() => chiudiRichiestaAction(r.id), () => avvisa(`«${r.titolo}» chiusa`, { annulla: ripristina(r.id) }))}
                      >
                        <Check className="h-4 w-4" /> Già arrivata, chiudi
                      </Button>
                    </>
                  )}
                  {(r.stato === "APERTA" || r.stato === "CONSEGNATA") && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-red-700 hover:bg-red-50 hover:text-red-800"
                      disabled={inCorso}
                      title="Non serve più: il cliente non la vede più"
                      onClick={() => esegui(() => annullaRichiestaAction(r.id), () => avvisa(`Richiesta «${r.titolo}» annullata`, { annulla: ripristina(r.id) }))}
                    >
                      <X className="h-4 w-4" /> Annulla richiesta
                    </Button>
                  )}
                  {passate && (
                    <Button size="sm" variant="ghost" disabled={inCorso} onClick={() => esegui(() => ripristinaRichiestaAction(r.id), () => avvisa(`«${r.titolo}» è di nuovo tra le richieste aperte`))}>
                      <Undo2 className="h-4 w-4" /> Riapri
                    </Button>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      <Modal
        open={!!daRiaprire}
        onClose={() => setDaRiaprire(null)}
        title="Manca ancora qualcosa"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDaRiaprire(null)} disabled={inCorso}>
              Lascia stare
            </Button>
            <Button onClick={riapri} disabled={inCorso || manca.trim().length < 3}>
              Riapri e avvisa il cliente
            </Button>
          </>
        }
      >
        {daRiaprire && (
          <div className="space-y-3">
            <p className="text-[13px] text-slate-600">
              <span className="font-medium text-slate-900">{daRiaprire.titolo}</span> · {daRiaprire.cliente}
            </p>
            {erroreManca && <Alert kind="error">{erroreManca}</Alert>}
            <Field label="Che cosa manca" htmlFor="richiesta-manca" hint="Il cliente lo legge nel portale, sotto la richiesta, e viene avvisato.">
              <Textarea id="richiesta-manca" value={manca} onChange={(e) => setManca(e.target.value)} maxLength={500} placeholder="Es. manca la pagina 2 dell'estratto conto" autoFocus />
            </Field>
          </div>
        )}
      </Modal>
    </>
  );
}
