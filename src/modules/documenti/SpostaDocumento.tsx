"use client";
import { useEffect, useState, useTransition } from "react";
import { Eye, Folder, Inbox } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { Modal } from "@/components/ui/Modal";
import { cn } from "@/lib/utils";
import { cartelleDelClienteAction, moveDocumentAction, type CartellaVoce } from "./actions";

export interface DocumentoDaSpostare {
  id: string;
  nome: string;
  clientId: string;
  cliente: string;
  cartellaId: string | null;
}

/**
 * «Sposta in…»: l'elenco delle cartelle del cliente, un clic e il documento è nella cartella scelta
 * (come «Sposta» in Drive). Accanto a ogni cartella è scritto se il cliente la vede nel portale:
 * spostare lì un documento vuol dire mostrarglielo.
 */
export function SpostaDocumento({
  documento,
  onClose,
  onSpostato,
}: {
  documento: DocumentoDaSpostare | null;
  onClose: () => void;
  /** chiamata a spostamento fatto, con la cartella di arrivo */
  onSpostato: (documento: DocumentoDaSpostare, cartella: { id: string; nome: string; visibileCliente: boolean }) => void;
}) {
  const [cartelle, setCartelle] = useState<{ clientId: string; voci: CartellaVoce[] } | null>(null);
  const [errore, setErrore] = useState<string | null>(null);
  const [inCorso, avvia] = useTransition();
  const clientId = documento?.clientId ?? null;

  useEffect(() => {
    if (!clientId) return;
    let attuale = true;
    cartelleDelClienteAction(clientId).then(
      (voci) => {
        if (attuale) setCartelle({ clientId, voci });
      },
      () => {
        if (attuale) setErrore("Non riesco a leggere le cartelle di questo cliente. Riprova tra un momento.");
      },
    );
    return () => {
      attuale = false;
    };
  }, [clientId]);

  const pronte = documento && cartelle?.clientId === documento.clientId ? cartelle.voci : null;

  function chiudi() {
    setErrore(null);
    onClose();
  }

  function sposta(c: CartellaVoce) {
    if (!documento) return;
    setErrore(null);
    avvia(async () => {
      const r = await moveDocumentAction(documento.id, c.id);
      if (r.error) {
        setErrore(r.error);
        return;
      }
      onSpostato(documento, { id: c.id, nome: c.nome, visibileCliente: c.visibileCliente });
      onClose();
    });
  }

  return (
    <Modal open={!!documento} onClose={chiudi} title="Sposta in…">
      {documento && (
        <div className="space-y-3">
          <p className="text-[13px] text-slate-600">
            <span className="font-medium text-slate-900">{documento.nome}</span> · {documento.cliente}
          </p>
          {errore && <Alert kind="error">{errore}</Alert>}
          {!pronte && !errore && <p className="py-4 text-center text-[13px] text-slate-500">Leggo le cartelle…</p>}
          {pronte && pronte.length === 0 && <p className="py-4 text-center text-[13px] text-slate-500">Questo cliente non ha ancora cartelle: creane una dalla sua scheda, nella sezione Documenti.</p>}
          {pronte && pronte.length > 0 && (
            <ul className={cn("-mx-2 max-h-[55vh] overflow-y-auto", inCorso && "pointer-events-none opacity-60")}>
              {pronte.map((c) => {
                const qui = c.id === documento.cartellaId;
                return (
                  <li key={c.id}>
                    <button
                      type="button"
                      disabled={qui || inCorso}
                      onClick={() => sposta(c)}
                      style={{ paddingLeft: `${0.5 + c.livello * 1.25}rem` }}
                      className={cn(
                        "flex min-h-10 w-full items-center gap-2.5 rounded-lg pr-2 text-left text-[13px] focus:outline-none focus-visible:bg-slate-100",
                        qui ? "cursor-default text-slate-400" : "text-slate-800 hover:bg-slate-100",
                      )}
                    >
                      {c.sistema ? <Inbox className="h-4 w-4 shrink-0 text-slate-400" /> : <Folder className="h-4 w-4 shrink-0 text-slate-500" strokeWidth={1.75} />}
                      <span className="min-w-0 flex-1 truncate">{c.nome}</span>
                      {qui ? (
                        <span className="shrink-0 text-xs">è qui</span>
                      ) : c.visibileCliente ? (
                        <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-slate-800" title="Il cliente vede questa cartella nel portale">
                          <Eye className="h-3.5 w-3.5" /> la vede il cliente
                        </span>
                      ) : (
                        <span className="shrink-0 text-xs text-slate-500">solo studio</span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </Modal>
  );
}
