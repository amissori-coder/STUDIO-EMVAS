"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Download, ExternalLink, FileQuestion, FileText, FolderOpen, X } from "lucide-react";
import { formatBytes } from "@/lib/utils";
import { FileIcon } from "./FileIcon";
import { extensionOf, isInlineMime, safeMimeType } from "./shared";

/** Quello che serve per mostrare un file in anteprima. */
export interface FileInAnteprima {
  id: string;
  nome: string;
  mimeType: string;
  size: number;
  /** riga sotto il nome (cliente, cartella, data) */
  dettaglio?: string | null;
  /** dove porta «Apri la cartella» (la scheda del cliente) */
  cartellaHref?: string | null;
}

/** I file di testo si leggono in anteprima solo se piccoli. */
const TESTO_MAX = 300_000;

type Tipo = "pdf" | "immagine" | "testo" | "nessuna";

const TOCCO = "(pointer: coarse)";

/**
 * Telefono o tablet (si usa col dito). Lì un PDF dentro la pagina non si legge: su iPhone se ne vede
 * solo il primo foglio, su Android viene scaricato. Meglio aprirlo nel lettore del dispositivo.
 */
export function useTocco() {
  return useSyncExternalStore(
    (avvisa) => {
      const m = window.matchMedia(TOCCO);
      m.addEventListener("change", avvisa);
      return () => m.removeEventListener("change", avvisa);
    },
    () => window.matchMedia(TOCCO).matches,
    () => false,
  );
}

/** Vero se, cliccando il nome di questo file, conviene aprirlo direttamente invece dell'anteprima. */
export function siApreFuori(f: { nome: string; mimeType: string }) {
  return safeMimeType(f.mimeType) === "application/pdf" && typeof window !== "undefined" && window.matchMedia(TOCCO).matches;
}

function tipoDi(f: FileInAnteprima): Tipo {
  const mime = safeMimeType(f.mimeType);
  if (mime === "application/pdf") return "pdf";
  if (isInlineMime(mime)) return "immagine";
  if (f.size <= TESTO_MAX && (["txt", "csv", "xml"].includes(extensionOf(f.nome)) || mime.startsWith("text/"))) return "testo";
  return "nessuna";
}

/** Il contenuto di un file di testo (txt, csv, xml): si scarica e si mostra così com'è, senza interpretarlo. */
function Testo({ id }: { id: string }) {
  const [stato, setStato] = useState<{ testo: string } | { errore: true } | null>(null);
  useEffect(() => {
    let vivo = true;
    fetch(`/api/documenti/${id}`)
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))))
      .then((testo) => {
        if (vivo) setStato({ testo });
      })
      .catch(() => {
        if (vivo) setStato({ errore: true });
      });
    return () => {
      vivo = false;
    };
  }, [id]);
  if (!stato) return <p className="text-sm text-white/70">Apro il file…</p>;
  if ("errore" in stato) return <p className="text-sm text-white/80">Non riesco a leggere il file. Prova a scaricarlo.</p>;
  return <pre className="h-full w-full max-w-4xl overflow-auto whitespace-pre-wrap break-words rounded-md bg-white p-4 text-left text-xs leading-5 text-slate-800">{stato.testo}</pre>;
}

const TASTO = "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium text-white hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white";
const FRECCIA = "absolute top-1/2 z-10 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-white sm:inline-flex";

/**
 * Anteprima di un documento a tutto schermo, come in Drive: PDF, immagini e testi si guardano senza scaricarli;
 * con le frecce si passa al file prima e dopo, Esc chiude. `file` nullo = chiusa.
 */
export function AnteprimaDocumento({
  file,
  posizione,
  onPrecedente,
  onSuccessivo,
  onClose,
}: {
  file: FileInAnteprima | null;
  /** «3 di 50» */
  posizione?: string | null;
  onPrecedente?: (() => void) | null;
  onSuccessivo?: (() => void) | null;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const aperta = file !== null;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (aperta && !el.open) el.showModal();
    if (!aperta && el.open) el.close();
  }, [aperta]);

  const tocco = useTocco();
  const tipo = file ? tipoDi(file) : "nessuna";
  const href = file ? `/api/documenti/${file.id}` : "";

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft" && onPrecedente) onPrecedente();
        if (e.key === "ArrowRight" && onSuccessivo) onSuccessivo();
      }}
      aria-label={file ? `Anteprima di ${file.nome}` : "Anteprima"}
      className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none flex-col bg-slate-950/[0.97] p-0 text-white backdrop:bg-transparent open:flex"
    >
      {file && (
        <>
          <header className="flex h-14 shrink-0 items-center gap-1 px-2 sm:gap-2 sm:px-3">
            <button type="button" onClick={onClose} className={`${TASTO} w-10 justify-center px-0`} title="Chiudi (Esc)" aria-label="Chiudi l'anteprima" autoFocus>
              <X className="h-5 w-5" />
            </button>
            <FileIcon nome={file.nome} mimeType={file.mimeType} className="hidden sm:block" />
            <div className="min-w-0 flex-1 px-1">
              <p className="truncate text-sm font-medium" title={file.nome}>
                {file.nome}
              </p>
              <p className="truncate text-xs text-white/60">{[file.dettaglio, formatBytes(file.size)].filter(Boolean).join(" · ")}</p>
            </div>
            {posizione && <span className="tabular hidden px-2 text-xs text-white/60 md:inline">{posizione}</span>}
            {file.cartellaHref && (
              <Link href={file.cartellaHref} className={`${TASTO} hidden md:inline-flex`} title="Apri la cartella del cliente">
                <FolderOpen className="h-4 w-4" /> Cartella
              </Link>
            )}
            <a href={href} target="_blank" rel="noopener" className={`${TASTO} w-10 justify-center px-0 sm:w-auto sm:px-3`} title="Apri in una nuova scheda" aria-label="Apri in una nuova scheda">
              <ExternalLink className="h-4 w-4" /> <span className="hidden sm:inline">Nuova scheda</span>
            </a>
            <a href={href} download={file.nome} className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-white px-3.5 text-[13px] font-medium text-slate-900 hover:bg-slate-100">
              <Download className="h-4 w-4" /> Scarica
            </a>
          </header>

          <div
            className="relative flex min-h-0 flex-1 items-center justify-center px-2 pb-2 sm:px-16 sm:pb-5"
            onClick={(e) => {
              // un clic sul fondo scuro, fuori dal file, chiude
              if (e.target === e.currentTarget) onClose();
            }}
          >
            {onPrecedente && (
              <button type="button" onClick={onPrecedente} className={`${FRECCIA} left-3`} title="File precedente (←)" aria-label="File precedente">
                <ChevronLeft className="h-6 w-6" />
              </button>
            )}
            {onSuccessivo && (
              <button type="button" onClick={onSuccessivo} className={`${FRECCIA} right-3`} title="File successivo (→)" aria-label="File successivo">
                <ChevronRight className="h-6 w-6" />
              </button>
            )}

            {tipo === "pdf" && !tocco && <iframe key={file.id} src={href} title={file.nome} className="h-full w-full max-w-5xl rounded-md bg-white" />}
            {tipo === "pdf" && tocco && (
              <div className="max-w-sm rounded-xl bg-white/10 px-6 py-7 text-center">
                <FileText className="mx-auto h-8 w-8 text-white/70" strokeWidth={1.5} />
                <p className="mt-3 text-sm font-medium">Su telefono e tablet il PDF si apre nel lettore del dispositivo</p>
                <a href={href} target="_blank" rel="noopener" className="mt-4 inline-flex h-10 items-center gap-1.5 rounded-full bg-white px-4 text-[13px] font-medium text-slate-900 hover:bg-slate-100">
                  <ExternalLink className="h-4 w-4" /> Apri il PDF
                </a>
              </div>
            )}
            {tipo === "immagine" && (
              // il file arriva dall'archivio protetto dello studio: niente ottimizzazione di next/image
              // eslint-disable-next-line @next/next/no-img-element
              <img key={file.id} src={href} alt={file.nome} className="max-h-full max-w-full rounded-md object-contain" />
            )}
            {tipo === "testo" && <Testo key={file.id} id={file.id} />}
            {tipo === "nessuna" && (
              <div className="max-w-sm rounded-xl bg-white/10 px-6 py-7 text-center">
                <FileQuestion className="mx-auto h-8 w-8 text-white/70" strokeWidth={1.5} />
                <p className="mt-3 text-sm font-medium">Per questo tipo di file non c&apos;è l&apos;anteprima</p>
                <p className="mt-1 text-[13px] text-white/70">Scaricalo per aprirlo con il suo programma.</p>
                <a href={href} download={file.nome} className="mt-4 inline-flex h-10 items-center gap-1.5 rounded-full bg-white px-4 text-[13px] font-medium text-slate-900 hover:bg-slate-100">
                  <Download className="h-4 w-4" /> Scarica
                </a>
              </div>
            )}
          </div>

          {(onPrecedente || onSuccessivo) && (
            <div className="flex shrink-0 items-center justify-between px-3 pb-3 sm:hidden">
              <button type="button" onClick={onPrecedente ?? undefined} disabled={!onPrecedente} className={`${TASTO} disabled:opacity-30`}>
                <ChevronLeft className="h-5 w-5" /> Precedente
              </button>
              {posizione && <span className="tabular text-xs text-white/60">{posizione}</span>}
              <button type="button" onClick={onSuccessivo ?? undefined} disabled={!onSuccessivo} className={`${TASTO} disabled:opacity-30`}>
                Successivo <ChevronRight className="h-5 w-5" />
              </button>
            </div>
          )}
        </>
      )}
    </dialog>
  );
}
