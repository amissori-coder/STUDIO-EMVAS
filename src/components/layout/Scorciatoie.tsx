"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Keyboard } from "lucide-react";
import { Modal } from "@/components/ui/Modal";

/**
 * Scorciatoie da tastiera, le stesse di Gmail e Google Calendar dove esistono (j/k, e, s, c, /, g poi lettera…).
 *
 * Due livelli:
 * - globali, scritte qui: `?` elenco, `/` cerca, `g`+lettera per cambiare pagina, `j`/`k` tra le righe, `x` seleziona, `o` apre;
 * - dichiarate dalla pagina: qualunque pulsante o collegamento con `data-tasto="e"` viene «premuto» dal tasto `e`.
 *   Se il fuoco è dentro una riga (`data-riga`) vale il pulsante di quella riga, altrimenti quello fuori dagli elenchi.
 *
 * Non scattano mai mentre si scrive in un campo né con una finestra di dialogo aperta.
 */

const EVENTO_ELENCO = "studio:scorciatoie";
/** Chiede alla ricerca globale di aprirsi (la ascolta RicercaGlobale). */
export const EVENTO_RICERCA = "studio:apri-ricerca";

const VAI_A: Record<string, string> = {
  h: "/dashboard",
  a: "/attivita",
  s: "/scadenzario",
  c: "/clienti",
  i: "/email",
  p: "/email",
  d: "/documenti",
  m: "/chat",
  t: "/team",
};

const GUIDA: { titolo: string; voci: [tasti: string, cosa: string][] }[] = [
  {
    titolo: "Ovunque",
    voci: [
      ["/", "Cerca nella pagina; se non c'è un campo, in tutto lo studio"],
      ["Ctrl K", "Ricerca in tutto lo studio"],
      ["c", "Crea: nuova attività (in Posta: scrivi un'email; in Documenti: carica)"],
      ["g poi h", "Vai a Home"],
      ["g poi a", "Vai ad Attività"],
      ["g poi s", "Vai allo Scadenzario"],
      ["g poi c", "Vai a Clienti"],
      ["g poi i", "Vai a Posta"],
      ["g poi d", "Vai a Documenti"],
      ["g poi m", "Vai alla Chat"],
      ["?", "Mostra questo elenco"],
    ],
  },
  {
    titolo: "Negli elenchi",
    voci: [
      ["j / k", "Riga successiva / precedente"],
      ["o oppure Invio", "Apri la riga"],
      ["x", "Seleziona la riga"],
    ],
  },
  {
    titolo: "Posta",
    voci: [
      ["e", "Archivia"],
      ["s", "Metti o togli la stella"],
      ["Maiusc i", "Segna come letta"],
      ["Maiusc u", "Segna come da leggere"],
      ["t", "Crea un'attività dall'email"],
      ["r", "Rispondi (nell'email aperta)"],
      ["u", "Torna all'elenco (dall'email aperta)"],
    ],
  },
  {
    titolo: "Attività",
    voci: [
      ["e", "Segna come completata la riga"],
      ["f", "Segna fatto il passaggio in corso (nella scheda dell'attività)"],
    ],
  },
  {
    titolo: "Tabella di un adempimento",
    voci: [
      ["x", "Seleziona la pratica"],
      ["f", "Porta avanti le pratiche scelte (o quella della riga)"],
    ],
  },
  {
    titolo: "Documenti",
    voci: [
      ["o oppure Invio", "Apri l'anteprima del file"],
      ["← / →", "File precedente / successivo (nell'anteprima)"],
      ["Esc", "Chiudi l'anteprima"],
      ["v", "Sposta la riga in un'altra cartella"],
    ],
  },
  {
    titolo: "Scadenzario",
    voci: [
      ["t", "Oggi"],
      ["j / k", "Periodo successivo / precedente"],
      ["d", "Giorno"],
      ["w", "Settimana"],
      ["m", "Mese"],
      ["a", "Programma"],
    ],
  },
];

function staScrivendo(el: EventTarget | null) {
  if (!(el instanceof HTMLElement)) return false;
  if (el.isContentEditable) return true;
  if (el instanceof HTMLInputElement) return !["checkbox", "radio", "button", "submit"].includes(el.type);
  return el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement;
}

function visibile(el: HTMLElement) {
  return el.getClientRects().length > 0;
}

function righe() {
  return Array.from(document.querySelectorAll<HTMLElement>("[data-riga]")).filter(visibile);
}

function rigaAttiva() {
  return document.activeElement instanceof HTMLElement ? document.activeElement.closest<HTMLElement>("[data-riga]") : null;
}

/** Il pulsante che una pagina ha associato a un tasto: prima nella riga col fuoco, poi fuori dagli elenchi. */
function pulsanteDelTasto(tasto: string) {
  const selettore = `[data-tasto="${CSS.escape(tasto)}"]`;
  const nellaRiga = rigaAttiva()?.querySelector<HTMLElement>(selettore);
  if (nellaRiga) return nellaRiga;
  return Array.from(document.querySelectorAll<HTMLElement>(selettore)).find((el) => !el.closest("[data-riga]") && visibile(el)) ?? null;
}

function spostaFuoco(passo: 1 | -1) {
  const tutte = righe();
  if (tutte.length === 0) return false;
  const attiva = rigaAttiva();
  const i = attiva ? tutte.indexOf(attiva) : -1;
  const prossima = tutte[i === -1 ? (passo === 1 ? 0 : tutte.length - 1) : Math.min(Math.max(i + passo, 0), tutte.length - 1)];
  if (!prossima) return false;
  const bersaglio = prossima.querySelector<HTMLElement>("[data-riga-fuoco]") ?? prossima.querySelector<HTMLElement>("a[href]") ?? prossima;
  bersaglio.focus({ preventScroll: true });
  prossima.scrollIntoView({ block: "nearest" });
  return true;
}

export function Scorciatoie() {
  const router = useRouter();
  const [elenco, setElenco] = useState(false);
  /** quando è stato premuto `g`: la lettera che segue, entro poco, è una destinazione */
  const prefisso = useRef(0);

  useEffect(() => {
    const apri = () => setElenco(true);
    window.addEventListener(EVENTO_ELENCO, apri);
    return () => window.removeEventListener(EVENTO_ELENCO, apri);
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
      if (staScrivendo(e.target)) return;
      if (document.querySelector("dialog[open], [role='dialog'][aria-modal='true']")) return;
      const tasto = e.key;

      if (prefisso.current && Date.now() - prefisso.current < 1500) {
        prefisso.current = 0;
        const destinazione = VAI_A[tasto.toLowerCase()];
        if (destinazione) {
          e.preventDefault();
          router.push(destinazione);
          return;
        }
      }
      prefisso.current = 0;

      if (tasto === "?") {
        e.preventDefault();
        setElenco(true);
        return;
      }
      if (tasto === "/") {
        e.preventDefault();
        const campo = Array.from(document.querySelectorAll<HTMLInputElement>("[data-cerca]")).find(visibile);
        if (campo) {
          campo.focus();
          campo.select();
        } else window.dispatchEvent(new Event(EVENTO_RICERCA));
        return;
      }

      const pulsante = pulsanteDelTasto(tasto);
      if (pulsante) {
        e.preventDefault();
        if (!(pulsante as HTMLButtonElement).disabled) pulsante.click();
        return;
      }

      if (tasto === "g") {
        prefisso.current = Date.now();
        return;
      }
      if (tasto === "j" || tasto === "k") {
        if (spostaFuoco(tasto === "j" ? 1 : -1)) e.preventDefault();
        return;
      }
      if (tasto === "x") {
        const casella = rigaAttiva()?.querySelector<HTMLInputElement>("[data-riga-seleziona]");
        if (casella) {
          e.preventDefault();
          casella.click();
        }
        return;
      }
      if (tasto === "o") {
        const riga = rigaAttiva();
        const link = riga?.querySelector<HTMLElement>("[data-riga-fuoco]") ?? riga?.querySelector<HTMLElement>("a[href]");
        if (link) {
          e.preventDefault();
          link.click();
        }
        return;
      }
      if (tasto === "c") {
        e.preventDefault();
        router.push("/attivita/nuova");
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);

  return (
    <Modal open={elenco} onClose={() => setElenco(false)} title="Scorciatoie da tastiera" size="xl">
      <p className="mb-4 text-[13px] text-slate-600">Sono le stesse di Gmail, Google Calendar e Drive. Valgono quando non stai scrivendo in un campo.</p>
      <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
        {GUIDA.map((gruppo) => (
          <section key={gruppo.titolo}>
            <h3 className="etichetta mb-1.5 text-slate-500">{gruppo.titolo}</h3>
            <dl className="divide-y divide-slate-100 text-[13px]">
              {gruppo.voci.map(([tasti, cosa]) => (
                <div key={tasti + cosa} className="flex items-baseline justify-between gap-4 py-1.5">
                  <dt className="text-slate-700">{cosa}</dt>
                  <dd className="shrink-0">
                    <kbd className="rounded border border-slate-300 bg-slate-50 px-1.5 py-0.5 text-[11px] font-medium text-slate-700">{tasti}</kbd>
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </Modal>
  );
}

/** Il pulsante nella barra in alto che apre l'elenco (per chi non sa ancora che esiste il tasto `?`). */
export function PulsanteScorciatoie() {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(EVENTO_ELENCO))}
      title="Scorciatoie da tastiera (?)"
      aria-label="Scorciatoie da tastiera"
      className="hidden h-8 w-8 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-900 lg:flex"
    >
      <Keyboard className="h-[18px] w-[18px]" strokeWidth={1.75} />
    </button>
  );
}
