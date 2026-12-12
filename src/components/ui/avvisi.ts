"use client";
import { useSyncExternalStore } from "react";

/**
 * Avvisi brevi in basso a sinistra, come in Gmail: confermano un'operazione appena fatta e,
 * quando ha senso, offrono «Annulla». Uno alla volta: il nuovo sostituisce il precedente.
 *
 * Si usano da qualunque componente client: `avvisa("Email archiviata", { annulla: () => … })`.
 */
export interface Avviso {
  id: number;
  testo: string;
  /** se presente compare «Annulla»: rimette le cose com'erano */
  annulla?: () => void | Promise<unknown>;
  /** collegamento facoltativo accanto al testo (es. «Apri») */
  collegamento?: { href: string; etichetta: string };
}

let corrente: Avviso | null = null;
let progressivo = 0;
const ascoltatori = new Set<() => void>();

function notifica() {
  for (const a of ascoltatori) a();
}

export function avvisa(testo: string, opzioni: Omit<Avviso, "id" | "testo"> = {}) {
  progressivo += 1;
  corrente = { id: progressivo, testo, ...opzioni };
  notifica();
}

/** Chiude l'avviso mostrato; con `id` soltanto se è ancora quello (un avviso più recente non si tocca). */
export function chiudiAvviso(id?: number) {
  if (!corrente || (id !== undefined && corrente.id !== id)) return;
  corrente = null;
  notifica();
}

function iscrivi(ascoltatore: () => void) {
  ascoltatori.add(ascoltatore);
  return () => {
    ascoltatori.delete(ascoltatore);
  };
}

export function useAvviso(): Avviso | null {
  return useSyncExternalStore(
    iscrivi,
    () => corrente,
    () => null,
  );
}
