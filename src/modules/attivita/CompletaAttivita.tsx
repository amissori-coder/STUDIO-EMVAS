"use client";
import { useTransition } from "react";
import { Check, RotateCcw } from "lucide-react";
import { buttonClasses } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Spinner";
import { avvisa } from "@/components/ui/avvisi";
import { cambiaStatoRapido } from "./actions";

/**
 * «Completa» e «Riapri» sulla riga di un'attività. Dopo il clic compare l'avviso con «Annulla», che rimette
 * l'attività nello stato di prima (anche «In corso», non solo «Da fare»). Tasto `e` sulla riga col fuoco.
 */
export function CompletaAttivita({ id, titolo, aperta }: { id: string; titolo: string; aperta: boolean }) {
  const [inCorso, avvia] = useTransition();
  const fai = () =>
    avvia(async () => {
      const r = await cambiaStatoRapido(id, aperta ? "COMPLETATA" : "DA_FARE");
      if (r.error) {
        avvisa(r.error);
        return;
      }
      const precedente = r.precedente;
      avvisa(aperta ? `Completata: «${titolo}»` : `Riaperta: «${titolo}»`, {
        annulla: precedente
          ? async () => {
              const indietro = await cambiaStatoRapido(id, precedente);
              if (indietro.error) throw new Error(indietro.error);
            }
          : undefined,
      });
    });
  return (
    <button
      type="button"
      onClick={fai}
      disabled={inCorso}
      data-tasto={aperta ? "e" : undefined}
      className={buttonClasses({ variant: aperta ? "outline" : "ghost", size: "sm", className: "h-10 sm:h-8" })}
      title={aperta ? "Segna come completata (e)" : "Riapri"}
    >
      {inCorso ? <Spinner className="h-4 w-4" /> : aperta ? <Check className="h-4 w-4" /> : <RotateCcw className="h-4 w-4" />}
      {aperta ? "Completa" : "Riapri"}
    </button>
  );
}
