// Limiti di caricamento che dipendono da ciò che sta davanti all'applicazione.
// File senza dipendenze: lo usano sia il server sia il browser.

/**
 * Dimensione massima di una singola richiesta di caricamento. Un proxy davanti all'applicazione può
 * rifiutare le richieste più grandi (Cloudflare, nei piani gratuiti, oltre 100 MB): più file scelti
 * insieme partono quindi in più richieste, ognuna sotto questo limite.
 */
export const MAX_BYTES_PER_REQUEST = 90 * 1024 * 1024;

const MB = 1024 * 1024;

/**
 * Limite per singolo file, in MB: quello configurato in MAX_UPLOAD_MB (25 se assente o non valido).
 * Dietro Cloudflare non supera mai la dimensione di una richiesta: un file non si può spezzare, e uno
 * più grande verrebbe rifiutato da Cloudflare con un errore che l'utente non saprebbe interpretare.
 */
export function limitePerFileMb(configurato: string | undefined, proxyFidato: string | undefined): number {
  const mb = Number(configurato ?? 25);
  const valido = Number.isFinite(mb) && mb > 0 ? mb : 25;
  return proxyFidato === "cloudflare" ? Math.min(valido, MAX_BYTES_PER_REQUEST / MB) : valido;
}
