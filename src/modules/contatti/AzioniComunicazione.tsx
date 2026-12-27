"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import type { StatoComunicazione } from "@/lib/contatti-regole";
import { avvisa } from "@/components/ui/avvisi";
import { Button } from "@/components/ui/Button";
import { cambiaComunicazioneAction, copiaComunicazioneAction, riprovaComunicazioneAction, type EsitoAzione } from "./actions";

export function AzioniComunicazione({ id, stato, aperta, errori, admin }: { id: string; stato: StatoComunicazione; aperta: boolean; errori: number; admin: boolean }) {
  const router = useRouter();
  const [pending, avvia] = useTransition();
  const esegui = (lavoro: () => Promise<EsitoAzione>, dopo?: (r: EsitoAzione) => void) =>
    avvia(async () => {
      const r = await lavoro();
      avvisa(r.error ?? r.message ?? "");
      if (r.ok) dopo?.(r);
    });
  return (
    <>
      {admin && stato === "IN_INVIO" && (
        <Button variant="danger" disabled={pending} onClick={() => esegui(() => cambiaComunicazioneAction(id, "interrompi"))}>
          Interrompi l&apos;invio
        </Button>
      )}
      {admin && stato === "ANNULLATA" && (
        <Button variant="outline" disabled={pending} onClick={() => esegui(() => cambiaComunicazioneAction(id, "riprendi"))}>
          Riprendi l&apos;invio
        </Button>
      )}
      {admin && stato === "INVIATA" && aperta && (
        <Button variant="outline" disabled={pending} onClick={() => esegui(() => cambiaComunicazioneAction(id, "chiudi"))}>
          Chiudi: non mandarla a chi si aggiunge
        </Button>
      )}
      {admin && errori > 0 && stato !== "IN_INVIO" && (
        <Button variant="outline" disabled={pending} onClick={() => esegui(() => riprovaComunicazioneAction(id))}>
          Riprova le non partite
        </Button>
      )}
      <Button variant="outline" disabled={pending} onClick={() => esegui(() => copiaComunicazioneAction(id), (r) => router.push(`/contatti/comunicazioni/${r.id}`))}>
        Usa come modello
      </Button>
    </>
  );
}
