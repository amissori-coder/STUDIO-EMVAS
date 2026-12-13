"use client";
import { useRouter } from "next/navigation";
import { CheckCircle2, FileText, ListChecks } from "lucide-react";
import { cn } from "@/lib/utils";
import { fraseScadenza } from "@/lib/richieste-stato";
import { UploadDropzone } from "@/modules/documenti/UploadDropzone";
import type { RichiestaPortale } from "@/modules/richieste/service";

function Caricati({ documenti }: { documenti: RichiestaPortale["documenti"] }) {
  if (documenti.length === 0) return null;
  return (
    <ul className="mt-2 flex flex-wrap gap-1.5">
      {documenti.map((d) =>
        d.apribile ? (
          <li key={d.id}>
            <a
              href={`/api/documenti/${d.id}`}
              target="_blank"
              rel="noopener"
              className="inline-flex min-h-10 max-w-[16rem] items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 text-[13px] text-slate-700 hover:border-slate-400 sm:min-h-8"
              title={`Apri ${d.nome}`}
            >
              <FileText className="h-4 w-4 shrink-0 text-slate-400" />
              <span className="truncate">{d.nome}</span>
            </a>
          </li>
        ) : (
          <li key={d.id} className="inline-flex min-h-8 max-w-[16rem] items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 text-[13px] text-slate-600" title="Caricato da un'altra persona della tua azienda">
            <FileText className="h-4 w-4 shrink-0 text-slate-400" />
            <span className="truncate">{d.nome}</span>
          </li>
        ),
      )}
    </ul>
  );
}

/**
 * «Lo studio ti chiede»: i documenti che lo studio aspetta, in cima all'area clienti. Ogni richiesta ha
 * il suo caricamento: i file arrivano allo studio già legati alla richiesta, senza dover scegliere una cartella.
 */
export function PortalRichieste({ clientId, richieste, maxBytes }: { clientId: string; richieste: RichiestaPortale[]; maxBytes: number }) {
  const router = useRouter();
  if (richieste.length === 0) return null;
  const daFare = richieste.filter((r) => r.stato === "APERTA").length;

  return (
    <section aria-labelledby="richieste-studio">
      <h2 id="richieste-studio" className="mb-1 flex items-center gap-2 text-base font-semibold text-slate-900">
        <ListChecks className="h-5 w-5 text-slate-600" /> Lo studio ti chiede
      </h2>
      <p className="mb-3 text-sm text-slate-600">
        {daFare === 0
          ? "Hai risposto a tutto: lo studio sta controllando quello che hai caricato."
          : daFare === 1
            ? "C'è un documento da mandare allo studio: caricalo qui sotto."
            : `Ci sono ${daFare} documenti da mandare allo studio: caricali qui sotto, uno per richiesta.`}
      </p>
      <ul className="space-y-3">
        {richieste.map((r) => {
          const aperta = r.stato === "APERTA";
          const scaduta = aperta && r.giorni !== null && r.giorni < 0;
          return (
            <li key={r.id} data-richiesta={r.id} className={cn("rounded-xl border bg-white p-4", aperta ? "border-slate-300" : "border-slate-200")}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <h3 className="min-w-0 text-[15px] font-semibold text-slate-900">{r.titolo}</h3>
                {aperta && r.scadenza && r.giorni !== null && (
                  <p className={cn("text-[13px]", scaduta ? "font-semibold text-red-700" : "text-slate-600")}>
                    entro il {r.scadenza}
                    {/* «entro 5 giorni» ripeterebbe la data: si aggiunge solo quando stringe (oggi, domani, scaduta) */}
                    {r.giorni <= 1 && ` · ${fraseScadenza(r.giorni)}`}
                  </p>
                )}
              </div>
              {r.nota && <p className="mt-1 whitespace-pre-line text-sm text-slate-600">{r.nota}</p>}

              {aperta ? (
                <>
                  {r.documenti.length > 0 && <p className="mt-3 text-[13px] text-slate-600">Già caricati:</p>}
                  <Caricati documenti={r.documenti} />
                  <UploadDropzone
                    className="mt-3"
                    clientId={clientId}
                    requestId={r.id}
                    maxBytes={maxBytes}
                    allowCamera
                    showNote
                    compact
                    notePlaceholder="Messaggio per lo studio (facoltativo), es. «Manca la pagina 3, la mando domani»"
                    onDone={() => router.refresh()}
                  />
                </>
              ) : (
                <>
                  <p className="mt-3 flex items-start gap-2 text-sm text-slate-700">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
                    <span>Consegnato{r.consegnata ? ` il ${r.consegnata}` : ""}: lo studio sta controllando. Se manca qualcosa te lo scrive qui.</span>
                  </p>
                  <Caricati documenti={r.documenti} />
                  <details className="mt-2">
                    <summary className="inline-flex min-h-10 cursor-pointer items-center text-[13px] font-medium text-slate-700 hover:text-slate-900">Hai dimenticato un file? Aggiungilo</summary>
                    <UploadDropzone
                      className="mt-2"
                      clientId={clientId}
                      requestId={r.id}
                      maxBytes={maxBytes}
                      allowCamera
                      showNote
                      compact
                      notePlaceholder="Messaggio per lo studio (facoltativo)"
                      onDone={() => router.refresh()}
                    />
                  </details>
                </>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
