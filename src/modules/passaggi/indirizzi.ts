// Indirizzi della tabella per adempimento (modulo puro: lo usano pagine, servizio e componenti client).

/**
 * Il periodo di un adempimento come sta nell'indirizzo (parametro `p`): anno e periodo dell'attività
 * ridotti a lettere minuscole, cifre, punto e trattino («2026.novembre-2026», «2026.3-trimestre-2026»).
 * Niente spazi né altri caratteri da codificare: con un indirizzo codificato il precaricamento che Next fa
 * del collegamento alla pagina stessa resta appeso. La chiave serve solo a riconoscere il periodo
 * nell'elenco di quelli dell'adempimento: non si rilegge all'indietro.
 */
export function chiavePeriodo(anno: number | null, periodo: string | null) {
  const nome = (periodo ?? "")
    .normalize("NFD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `${anno ?? "0"}.${nome || "tutto"}`;
}

/** Indirizzo della tabella di un adempimento; senza periodo si apre quello con la scadenza più vicina. */
export function hrefTabella(templateId: string, filtri: { p?: string | null; fase?: string | null; chi?: boolean } = {}) {
  const q = new URLSearchParams();
  if (filtri.p) q.set("p", filtri.p);
  if (filtri.fase) q.set("fase", filtri.fase);
  if (filtri.chi) q.set("chi", "me");
  const s = q.toString();
  return `/adempimenti/${templateId}/avanzamento${s ? `?${s}` : ""}`;
}
