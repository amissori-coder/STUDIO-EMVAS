"use client";
import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Bold, ExternalLink, Heading2, Heading3, Italic, List, Pilcrow, Redo2, Undo2 } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { avvisa } from "@/components/ui/avvisi";
import { Button } from "@/components/ui/Button";
import { Card, CardBody } from "@/components/ui/Card";
import { Field, Input, Textarea } from "@/components/ui/Input";
import { conta } from "@/lib/utils";
import { eliminaBozzaAction, salvaBozzaAction } from "./actions";

interface Bozza {
  id: string;
  titolo: string;
  numero: number | null;
  introduzione: string;
  html: string;
  link: string | null;
  sulSito: boolean;
  pubblicata: boolean;
  mancanti: string[];
}

/** Pochi comandi, quelli che servono a sistemare una trascrizione; il server accetta solo gli stessi elementi. */
const COMANDI = [
  { nome: "Titolo", icona: Heading2, comando: "formatBlock", valore: "h2" },
  { nome: "Sottotitolo", icona: Heading3, comando: "formatBlock", valore: "h3" },
  { nome: "Testo normale", icona: Pilcrow, comando: "formatBlock", valore: "p" },
  { nome: "Elenco", icona: List, comando: "insertUnorderedList" },
  { nome: "Grassetto", icona: Bold, comando: "bold" },
  { nome: "Corsivo", icona: Italic, comando: "italic" },
  { nome: "Annulla", icona: Undo2, comando: "undo" },
  { nome: "Ripeti", icona: Redo2, comando: "redo" },
] as const;

export function EditorCircolare({ bozza, admin, collegato, puoEliminare }: { bozza: Bozza; admin: boolean; collegato: boolean; puoEliminare: boolean }) {
  const router = useRouter();
  const [pending, avvia] = useTransition();
  const [titolo, setTitolo] = useState(bozza.titolo);
  const [numero, setNumero] = useState(bozza.numero?.toString() ?? "");
  const [introduzione, setIntroduzione] = useState(bozza.introduzione);
  const [errore, setErrore] = useState<string | null>(null);
  const testo = useRef<HTMLDivElement>(null);
  // il testo iniziale entra una volta sola: da lì in poi lo cambia chi scrive, e React non deve toccarlo
  const [iniziale] = useState(() => ({ __html: bozza.html }));

  const salva = (invio: null | "bozza" | "pubblica", sovrascrivi = false) =>
    avvia(async () => {
      setErrore(null);
      const n = numero.trim() ? Number(numero) : null;
      if (n !== null && !(Number.isInteger(n) && n > 0 && n < 1000)) return setErrore("Il numero della circolare va da 1 a 999.");
      const r = await salvaBozzaAction(bozza.id, { titolo, numero: n, introduzione, html: testo.current?.innerHTML ?? "" }, invio, sovrascrivi);
      if (r.modificataSulSito) {
        if (window.confirm("Dopo l'ultimo invio qualcuno ha modificato questo articolo sul sito. Vuoi sostituire quelle modifiche con il testo che hai qui?")) salva(invio, true);
        return;
      }
      if (r.error) return setErrore(r.error);
      avvisa(r.message ?? "");
      router.refresh();
    });

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] xl:items-start">
      <div className="space-y-4">
        {bozza.mancanti.length > 0 && !bozza.pubblicata && (
          <Alert kind="warning" title={`${conta(bozza.mancanti.length, "parola del PDF non si ritrova", "parole del PDF non si ritrovano")} nel testo`}>
            Controlla in particolare: {bozza.mancanti.slice(0, 30).join(", ")}
            {bozza.mancanti.length > 30 && "…"}
          </Alert>
        )}
        <Card>
          <CardBody className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_7rem]">
              <Field label="Titolo" htmlFor="bc-titolo" hint={titolo.length > 65 ? "Su Google si leggono circa 60 caratteri: metti all'inizio le parole che contano." : undefined}>
                <Input id="bc-titolo" value={titolo} onChange={(e) => setTitolo(e.target.value)} maxLength={200} />
              </Field>
              <Field label="Circolare n." htmlFor="bc-numero">
                <Input id="bc-numero" value={numero} onChange={(e) => setNumero(e.target.value.replace(/\D/g, ""))} inputMode="numeric" maxLength={3} />
              </Field>
            </div>
            <Field
              label="Introduzione"
              htmlFor="bc-introduzione"
              hint={`${introduzione.length} caratteri. Riscrivila con parole tue: a chi serve, che cosa cambia, entro quando. È la descrizione su Google (che ne mostra circa 155 caratteri) e il riassunto nell'email.`}
            >
              <Textarea id="bc-introduzione" value={introduzione} onChange={(e) => setIntroduzione(e.target.value)} maxLength={600} className="min-h-[88px]" />
            </Field>
          </CardBody>
        </Card>

        <Card>
          <div role="toolbar" aria-label="Formato del testo" className="sticky top-0 z-10 flex flex-wrap gap-0.5 rounded-t-xl border-b border-slate-200 bg-white px-2 py-1.5">
            {COMANDI.map((c) => (
              <button
                key={c.nome}
                type="button"
                title={c.nome}
                aria-label={c.nome}
                // onMouseDown: il pulsante non deve togliere la selezione dal testo
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  testo.current?.focus();
                  document.execCommand(c.comando, false, "valore" in c ? c.valore : undefined);
                }}
                className="flex h-10 w-10 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 hover:text-slate-900 lg:h-8 lg:w-8"
              >
                <c.icona className="h-4 w-4" />
              </button>
            ))}
          </div>
          <div
            ref={testo}
            contentEditable
            suppressContentEditableWarning
            role="textbox"
            aria-multiline="true"
            aria-label="Testo della circolare"
            tabIndex={0}
            className="testo-circolare px-4 py-4 focus:outline-none sm:px-6"
            onPaste={(e) => {
              // da Word e dai siti arriva solo il testo, senza i loro stili
              e.preventDefault();
              document.execCommand("insertText", false, e.clipboardData.getData("text/plain"));
            }}
            dangerouslySetInnerHTML={iniziale}
          />
        </Card>
      </div>

      <div className="space-y-4 xl:sticky xl:top-4">
        <Card>
          <CardBody className="space-y-3 text-[13px] text-slate-700">
            {errore && <Alert kind="error">{errore}</Alert>}
            {!admin ? (
              <p>Controlla il testo e salva: a pubblicarla è un amministratore.</p>
            ) : !collegato ? (
              <p>
                Per pubblicarla da qui{" "}
                <Link href="/contatti/collegamenti" className="font-medium text-brand-700 underline">
                  collega il sito
                </Link>
                .
              </p>
            ) : bozza.pubblicata ? (
              <p>Se correggi il testo, «Aggiorna» cambia l&apos;articolo sul sito. Nessuno riceve un secondo avviso.</p>
            ) : (
              <p>Confronta il testo con il PDF, poi pubblica. Il PDF si carica sul sito e resta in fondo all&apos;articolo.</p>
            )}
            <div className="flex flex-wrap gap-2">
              {admin && collegato && (
                <Button
                  disabled={pending}
                  onClick={() => {
                    if (bozza.pubblicata || window.confirm(`Pubblicare «${titolo}» sul sito?`)) salva("pubblica");
                  }}
                >
                  {pending ? "Un momento…" : bozza.pubblicata ? "Aggiorna l'articolo sul sito" : "Pubblica sul sito"}
                </Button>
              )}
              {admin && collegato && !bozza.pubblicata && (
                <Button variant="outline" disabled={pending} onClick={() => salva("bozza")}>
                  {bozza.sulSito ? "Aggiorna la bozza sul sito" : "Mandala in bozza sul sito"}
                </Button>
              )}
              <Button variant={admin && collegato ? "ghost" : "outline"} disabled={pending} onClick={() => salva(null)}>
                Salva
              </Button>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              {bozza.pubblicata && bozza.link && (
                <a href={bozza.link} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-1.5 font-medium text-brand-700 hover:underline lg:min-h-8">
                  Vedi l&apos;articolo <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
              <a href={`/api/circolari/bozze/${bozza.id}/pdf`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-1.5 font-medium text-brand-700 hover:underline lg:min-h-8">
                Apri il PDF <ExternalLink className="h-3.5 w-3.5" />
              </a>
              {puoEliminare && (
                <button
                  type="button"
                  disabled={pending}
                  className="min-h-10 font-medium text-red-700 hover:underline lg:min-h-8"
                  onClick={() => {
                    if (!window.confirm(bozza.sulSito ? "Toglierla dalla piattaforma? L'articolo sul sito resta." : "Eliminare questa bozza e il suo PDF?")) return;
                    avvia(async () => {
                      const r = await eliminaBozzaAction(bozza.id);
                      if (r.error) return setErrore(r.error);
                      avvisa(r.message ?? "");
                      router.push("/circolari");
                    });
                  }}
                >
                  {bozza.sulSito ? "Togli dall'elenco" : "Elimina"}
                </button>
              )}
            </div>
          </CardBody>
        </Card>
        <iframe src={`/api/circolari/bozze/${bozza.id}/pdf#toolbar=0&view=FitH`} title="PDF della circolare" className="hidden h-[calc(100vh-15rem)] w-full rounded-xl border border-slate-200 bg-white xl:block" />
      </div>
    </div>
  );
}
