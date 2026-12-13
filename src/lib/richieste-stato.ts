/**
 * Richieste di documenti al cliente: stati e regole dei solleciti. Modulo puro (lo usano anche le elaborazioni giornaliere), provato da
 * tests/unit/richieste.test.ts.
 *
 *   APERTA      il cliente deve caricare: la vede in cima all'area clienti
 *   CONSEGNATA  ha caricato qualcosa: lo studio controlla e chiude, oppure la riapre («manca ancora…»)
 *   CHIUSA      a posto
 *   ANNULLATA   non serve più
 */
export const STATI_RICHIESTA = {
  APERTA: "In attesa del cliente",
  CONSEGNATA: "Consegnata: da controllare",
  CHIUSA: "Chiusa",
  ANNULLATA: "Annullata",
} as const;
export type StatoRichiesta = keyof typeof STATI_RICHIESTA;

/** Gli stati in cui la richiesta è ancora viva (il cliente la vede nel portale). */
export const STATI_RICHIESTA_VIVI: StatoRichiesta[] = ["APERTA", "CONSEGNATA"];

const GIORNO = 86_400_000;

/** Quanti solleciti partono da soli, al massimo, per una richiesta. */
export const SOLLECITI_AUTOMATICI = 2;
/** Tra un sollecito e il successivo (automatico o a mano) passa almeno questo tempo. */
export const GIORNI_TRA_SOLLECITI = 3;

export interface RichiestaPerSollecito {
  stato: string;
  scadenza: Date | null;
  solleciti: number;
  sollecitoAt: Date | null;
}

/**
 * Il sollecito automatico parte solo per le richieste con una scadenza, dal giorno dopo la scadenza
 * (la scadenza è salvata alla fine del suo giorno), al massimo SOLLECITI_AUTOMATICI volte e mai a meno
 * di GIORNI_TRA_SOLLECITI giorni dal precedente (anche se il precedente l'ha mandato una persona).
 * Senza scadenza decide lo studio, a mano.
 */
export function daSollecitareDaSola(r: RichiestaPerSollecito, adesso: Date): boolean {
  if (r.stato !== "APERTA" || !r.scadenza) return false;
  if (adesso.getTime() <= r.scadenza.getTime()) return false;
  if (r.solleciti >= SOLLECITI_AUTOMATICI) return false;
  if (r.sollecitoAt && adesso.getTime() - r.sollecitoAt.getTime() < GIORNI_TRA_SOLLECITI * GIORNO) return false;
  return true;
}

/** A mano si può sollecitare una richiesta aperta, ma non due volte nello stesso giorno. */
export function sollecitabileAMano(r: RichiestaPerSollecito, adesso: Date): boolean {
  if (r.stato !== "APERTA") return false;
  return !r.sollecitoAt || adesso.getTime() - r.sollecitoAt.getTime() >= GIORNO;
}

/** «scade oggi», «scaduta da 3 giorni», «entro 5 giorni»: i giorni di calendario li calcola chi chiama. */
export function fraseScadenza(giorni: number): string {
  if (giorni === 0) return "scade oggi";
  if (giorni === 1) return "scade domani";
  if (giorni > 1) return `entro ${giorni} giorni`;
  return giorni === -1 ? "scaduta da ieri" : `scaduta da ${-giorni} giorni`;
}
