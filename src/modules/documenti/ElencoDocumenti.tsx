"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Download, FolderInput, ListChecks, Mail } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { avvisa } from "@/components/ui/avvisi";
import { cn, formatBytes } from "@/lib/utils";
import { moveDocumentAction } from "./actions";
import { AnteprimaDocumento, type FileInAnteprima } from "./Anteprima";
import { FileIcon } from "./FileIcon";
import { SpostaDocumento, type DocumentoDaSpostare } from "./SpostaDocumento";
import type { DocumentoElenco } from "./elenco";

function perAnteprima(d: DocumentoElenco): FileInAnteprima {
  return {
    id: d.id,
    nome: d.nome,
    mimeType: d.mimeType,
    size: d.size,
    dettaglio: [d.cliente.nome, d.cartella, d.dataCompleta].filter(Boolean).join(" · "),
    cartellaHref: `/clienti/${d.cliente.id}?tab=documenti`,
  };
}

const AZIONE = "inline-flex h-10 w-10 items-center justify-center rounded-full text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 lg:h-8 lg:w-8";

/**
 * L'elenco dei documenti di tutto lo studio: un clic sul nome apre l'anteprima (come in Drive),
 * con j/k ci si sposta tra le righe e con o / Invio si apre quella evidenziata; «Sposta in…» (v) lo
 * mette in un'altra cartella dello stesso cliente, e con «Annulla» torna dov'era.
 */
export function ElencoDocumenti({
  righe,
  aperto,
  chiudiHref,
  intervallo,
  precedente,
  successiva,
}: {
  righe: DocumentoElenco[];
  /** documento da mostrare subito in anteprima (arrivando da un collegamento) */
  aperto?: DocumentoElenco | null;
  /** indirizzo senza il documento aperto: ci si torna chiudendo l'anteprima */
  chiudiHref?: string | null;
  intervallo: string;
  precedente: string | null;
  successiva: string | null;
}) {
  const router = useRouter();
  const [anteprima, setAnteprima] = useState<{ lista: DocumentoElenco[]; indice: number } | null>(() => {
    if (!aperto) return null;
    const i = righe.findIndex((r) => r.id === aperto.id);
    return i >= 0 ? { lista: righe, indice: i } : { lista: [aperto], indice: 0 };
  });

  const [daSpostare, setDaSpostare] = useState<DocumentoDaSpostare | null>(null);

  const file = anteprima ? anteprima.lista[anteprima.indice] : undefined;
  const sposta = (verso: 1 | -1) => setAnteprima((a) => (a && a.lista[a.indice + verso] ? { ...a, indice: a.indice + verso } : a));
  function chiudi() {
    setAnteprima(null);
    if (aperto && chiudiHref) router.replace(chiudiHref, { scroll: false });
  }

  function spostato(d: DocumentoDaSpostare, cartella: { nome: string; visibileCliente: boolean }) {
    const prima = d.cartellaId;
    avvisa(`«${d.nome}» spostato in ${cartella.nome}${cartella.visibileCliente ? ": ora il cliente lo vede nel portale" : ""}`, {
      annulla: async () => {
        await moveDocumentAction(d.id, prima);
        router.refresh();
      },
    });
    router.refresh();
  }

  return (
    <>
      {righe.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="hidden items-center gap-3 border-b border-slate-200 bg-slate-50 px-4 py-2 etichetta lg:flex">
            <span className="w-5 shrink-0" />
            <span className="min-w-0 flex-1">Nome</span>
            <span className="w-52 shrink-0">Cliente</span>
            <span className="hidden w-28 shrink-0 xl:block">Caricato da</span>
            <span className="w-16 shrink-0 text-right">Data</span>
            <span className="w-16 shrink-0 text-right">Peso</span>
            <span className="w-[6.5rem] shrink-0" />
          </div>
          <ul>
            {righe.map((d, i) => (
              <li key={d.id} data-riga className="group flex items-center gap-3 border-b border-slate-100 px-3 py-1.5 last:border-b-0 hover:bg-slate-100 focus-within:bg-slate-100 sm:px-4">
                <FileIcon nome={d.nome} mimeType={d.mimeType} />
                <div className="min-w-0 flex-1 py-1">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      data-riga-fuoco
                      onClick={() => setAnteprima({ lista: righe, indice: i })}
                      title={`${d.nome} · apri l'anteprima`}
                      className="min-w-0 truncate text-left text-[13px] font-medium text-slate-900 hover:underline focus:outline-none focus-visible:underline"
                    >
                      {d.nome}
                    </button>
                    {d.daCliente && (
                      <Badge color="green" className="shrink-0">
                        Dal cliente
                      </Badge>
                    )}
                  </div>
                  <p className="mt-0.5 flex min-w-0 items-center gap-x-1.5 text-xs text-slate-500 lg:hidden">
                    <Link href={`/clienti/${d.cliente.id}?tab=documenti`} className="min-w-0 truncate rimando">
                      {d.cliente.nome}
                    </Link>
                    <span className="shrink-0">· {d.data}</span>
                    <span className="tabular hidden shrink-0 sm:inline">· {formatBytes(d.size)}</span>
                  </p>
                  {d.nota && <p className="mt-0.5 truncate text-xs italic text-slate-500">{d.nota}</p>}
                </div>
                <div className="hidden w-52 shrink-0 text-[13px] lg:block">
                  <Link href={`/clienti/${d.cliente.id}?tab=documenti`} className="block truncate text-slate-800 hover:underline" title={`Apri i documenti di ${d.cliente.nome}`}>
                    {d.cliente.nome}
                  </Link>
                  <span className="block truncate text-xs text-slate-500">{d.cartella ?? "Senza cartella"}</span>
                </div>
                <span className="hidden w-28 shrink-0 truncate text-xs text-slate-600 xl:block">{d.caricatoDa}</span>
                <time className="tabular hidden w-16 shrink-0 text-right text-xs text-slate-600 lg:block" title={d.dataCompleta}>
                  {d.data}
                </time>
                <span className="tabular hidden w-16 shrink-0 text-right text-xs text-slate-600 lg:block">{formatBytes(d.size)}</span>
                <div className={cn("flex shrink-0 items-center justify-end lg:w-[6.5rem]", d.daSmistare ? "w-20" : "w-10")}>
                  {d.email && (
                    <Link href={`/email/${d.email.id}`} className={cn(AZIONE, "hidden lg:inline-flex")} title={`Arrivato con l'email «${d.email.oggetto}»`} aria-label="Apri l'email da cui arriva">
                      <Mail className="h-4 w-4" />
                    </Link>
                  )}
                  {!d.email && d.attivita && (
                    <Link href={`/attivita/${d.attivita.id}`} className={cn(AZIONE, "hidden lg:inline-flex")} title={`Allegato all'attività «${d.attivita.titolo}»`} aria-label="Apri l'attività collegata">
                      <ListChecks className="h-4 w-4" />
                    </Link>
                  )}
                  <button
                    type="button"
                    data-tasto="v"
                    onClick={() => setDaSpostare({ id: d.id, nome: d.nome, clientId: d.cliente.id, cliente: d.cliente.nome, cartellaId: d.cartellaId })}
                    className={cn(AZIONE, !d.daSmistare && "hidden lg:inline-flex")}
                    title="Sposta in… (v)"
                    aria-label={`Sposta ${d.nome} in un'altra cartella`}
                  >
                    <FolderInput className="h-4 w-4" />
                  </button>
                  <a href={`/api/documenti/${d.id}`} download={d.nome} className={AZIONE} title="Scarica" aria-label={`Scarica ${d.nome}`}>
                    <Download className="h-4 w-4" />
                  </a>
                </div>
              </li>
            ))}
          </ul>
          <div className="flex items-center justify-end gap-1 border-t border-slate-200 px-3 py-1.5 text-xs text-slate-600">
            <span className="tabular mr-1">{intervallo}</span>
            {precedente ? (
              <Link href={precedente} className={AZIONE} title="Più recenti" aria-label="Pagina precedente">
                <ChevronLeft className="h-4 w-4" />
              </Link>
            ) : (
              <span className={cn(AZIONE, "pointer-events-none opacity-30")} aria-hidden>
                <ChevronLeft className="h-4 w-4" />
              </span>
            )}
            {successiva ? (
              <Link href={successiva} className={AZIONE} title="Meno recenti" aria-label="Pagina successiva">
                <ChevronRight className="h-4 w-4" />
              </Link>
            ) : (
              <span className={cn(AZIONE, "pointer-events-none opacity-30")} aria-hidden>
                <ChevronRight className="h-4 w-4" />
              </span>
            )}
          </div>
        </div>
      )}

      <SpostaDocumento documento={daSpostare} onClose={() => setDaSpostare(null)} onSpostato={spostato} />

      <AnteprimaDocumento
        file={file ? perAnteprima(file) : null}
        posizione={anteprima && anteprima.lista.length > 1 ? `${anteprima.indice + 1} di ${anteprima.lista.length}` : null}
        onPrecedente={anteprima && anteprima.indice > 0 ? () => sposta(-1) : null}
        onSuccessivo={anteprima && anteprima.indice < anteprima.lista.length - 1 ? () => sposta(1) : null}
        onClose={chiudi}
      />
    </>
  );
}
