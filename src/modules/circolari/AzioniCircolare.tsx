"use client";
import { useTransition } from "react";
import { avvisa } from "@/components/ui/avvisi";
import { Button } from "@/components/ui/Button";
import type { StatoCircolare } from "@/lib/circolari-regole";
import { avvisaAdessoAction, nonAvvisareAction, riprovaEmailAction, type CircolariState } from "./actions";

export function AzioniCircolare({ id, titolo, stato, emailNonPartite, quanti }: { id: string; titolo: string; stato: StatoCircolare; emailNonPartite: number; quanti: string }) {
  const [pending, avvia] = useTransition();
  const esegui = (azione: (id: string) => Promise<CircolariState>) =>
    avvia(async () => {
      const r = await azione(id);
      avvisa(r.error ?? r.message ?? "");
    });
  const inviabile = stato === "ARCHIVIO" || stato === "DA_CONFERMARE" || stato === "IN_ATTESA";
  if (!inviabile && emailNonPartite === 0) return null;

  return (
    <div className="flex shrink-0 flex-wrap gap-2">
      {inviabile && (
        <Button
          variant="outline"
          size="sm"
          disabled={pending}
          onClick={() => {
            // un avviso partito non si può richiamare: qui la conferma serve davvero
            if (window.confirm(`Avvisare adesso ${quanti} per «${titolo}»?`)) esegui(avvisaAdessoAction);
          }}
        >
          Avvisa adesso
        </Button>
      )}
      {(stato === "DA_CONFERMARE" || stato === "IN_ATTESA") && (
        <Button variant="ghost" size="sm" disabled={pending} onClick={() => esegui(nonAvvisareAction)}>
          Non avvisare
        </Button>
      )}
      {emailNonPartite > 0 && (
        <Button variant="outline" size="sm" disabled={pending} onClick={() => esegui(riprovaEmailAction)}>
          Riprova le email non partite
        </Button>
      )}
    </div>
  );
}
