"use client";
import { useState } from "react";
import { Download, Trash2 } from "lucide-react";
import { ConfirmButton } from "@/components/ui/ConfirmButton";
import { formatBytes } from "@/lib/utils";
import { AnteprimaDocumento, siApreFuori } from "@/modules/documenti/Anteprima";
import { FileIcon } from "@/modules/documenti/FileIcon";
import type { DocumentDto } from "@/modules/documenti/shared";
import { deletePortalDocumentAction } from "./actions";

/**
 * Elenco documenti nel portale: nome, dimensione, data, chi l'ha caricato; eliminazione dei propri
 * caricamenti. Un tocco sul nome apre il file in anteprima a tutto schermo (i PDF, su telefono, nel
 * lettore del dispositivo). La nota non c'è di proposito: è un appunto interno dello studio (vedi perIlPortale).
 */
export function PortalDocumentList({
  documents,
  currentUserId,
  folderId,
  folderNames,
}: {
  documents: DocumentDto[];
  currentUserId: string;
  /** se indicato, abilita l'eliminazione dei propri documenti (form nella pagina cartella) */
  folderId?: string;
  /** nomi delle cartelle, per id, per mostrare la cartella di ciascun documento (home) */
  folderNames?: Record<string, string>;
}) {
  const [apertoId, setApertoId] = useState<string | null>(null);
  const indice = apertoId ? documents.findIndex((d) => d.id === apertoId) : -1;
  const aperto = indice >= 0 ? documents[indice] : null;
  const vai = (verso: 1 | -1) => setApertoId(documents[indice + verso]?.id ?? apertoId);

  return (
    <>
      <ul className="divide-y divide-slate-100">
        {documents.map((d) => {
          const mio = d.daCliente && d.uploadedBy?.id === currentUserId;
          const cartella = folderNames && d.folderId ? folderNames[d.folderId] : undefined;
          return (
            <li key={d.id} className="flex items-center gap-3 px-4 py-3">
              <FileIcon nome={d.nome} mimeType={d.mimeType} className="h-6 w-6" />
              <div className="min-w-0 flex-1">
                <a
                  href={`/api/documenti/${d.id}`}
                  target="_blank"
                  rel="noopener"
                  onClick={(e) => {
                    // con Ctrl/⌘ o il tasto centrale resta un collegamento normale (nuova scheda)
                    if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0 || siApreFuori({ nome: d.nome, mimeType: d.mimeType })) return;
                    e.preventDefault();
                    setApertoId(d.id);
                  }}
                  className="block break-words text-sm font-medium text-slate-900 hover:text-slate-950 hover:underline"
                  title={`${d.nome} · apri`}
                >
                  {d.nome}
                </a>
                <p className="mt-0.5 flex flex-wrap gap-x-2 text-xs text-slate-500">
                  <span>{formatBytes(d.size)}</span>
                  <span>
                    · <time dateTime={d.createdAt}>{d.createdAtLabel}</time>
                  </span>
                  <span>· {mio ? "caricato da te" : d.daCliente ? "caricato dalla tua azienda" : "dallo studio"}</span>
                  {cartella && <span className="text-slate-400">· {cartella}</span>}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <a
                  href={`/api/documenti/${d.id}`}
                  download={d.nome}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                  title="Scarica"
                  aria-label={`Scarica ${d.nome}`}
                >
                  <Download className="h-5 w-5" />
                </a>
                {mio && folderId && (
                  <form action={deletePortalDocumentAction.bind(null, folderId, d.id)}>
                    <ConfirmButton
                      variant="ghost"
                      size="icon"
                      className="text-slate-500 hover:text-red-600"
                      message={`Eliminare «${d.nome}»? Lo studio non lo vedrà più.`}
                      title="Elimina"
                      aria-label={`Elimina ${d.nome}`}
                    >
                      <Trash2 className="h-5 w-5" />
                    </ConfirmButton>
                  </form>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      <AnteprimaDocumento
        file={
          aperto
            ? {
                id: aperto.id,
                nome: aperto.nome,
                mimeType: aperto.mimeType,
                size: aperto.size,
                dettaglio: [folderNames && aperto.folderId ? folderNames[aperto.folderId] : null, aperto.createdAtLabel].filter(Boolean).join(" · "),
              }
            : null
        }
        posizione={aperto && documents.length > 1 ? `${indice + 1} di ${documents.length}` : null}
        onPrecedente={aperto && indice > 0 ? () => vai(-1) : null}
        onSuccessivo={aperto && indice < documents.length - 1 ? () => vai(1) : null}
        onClose={() => setApertoId(null)}
      />
    </>
  );
}
