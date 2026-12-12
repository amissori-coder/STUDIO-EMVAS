/**
 * Servizi di Google Workspace che un utente dello studio può attivare, ognuno con i propri permessi.
 * File senza dipendenze dal server: lo usano anche l'interfaccia e i test.
 *
 * Regola: si chiede a Google solo quello che l'utente ha scelto di attivare. L'accesso con Google
 * (identità) non attiva mai nessun servizio.
 */
export const SERVIZI_GOOGLE = ["gmail", "invio", "calendario", "contatti", "drive"] as const;
export type ServizioGoogle = (typeof SERVIZI_GOOGLE)[number];

export const SCOPE_IDENTITA = ["openid", "email", "profile"];

export const SCOPE_SERVIZIO: Record<ServizioGoogle, string> = {
  gmail: "https://www.googleapis.com/auth/gmail.readonly",
  invio: "https://www.googleapis.com/auth/gmail.send",
  calendario: "https://www.googleapis.com/auth/calendar",
  contatti: "https://www.googleapis.com/auth/contacts",
  drive: "https://www.googleapis.com/auth/drive.file",
};

export interface InfoServizio {
  chiave: ServizioGoogle;
  nome: string;
  /** che cosa fa la piattaforma con questo permesso, in parole semplici */
  descrizione: string;
  /** che cosa vede Google nella schermata di consenso */
  permesso: string;
  soloAdmin?: boolean;
}

export const INFO_SERVIZI: InfoServizio[] = [
  {
    chiave: "gmail",
    nome: "Gmail · lettura",
    descrizione: "Importa le email della tua casella nella sezione Email e le associa ai clienti.",
    permesso: "Lettura della posta",
  },
  {
    chiave: "invio",
    nome: "Gmail · invio",
    descrizione: "Scrivi e rispondi ai clienti dalla piattaforma: l'email parte dalla tua casella e resta nella Posta inviata.",
    permesso: "Invio di email a tuo nome",
  },
  {
    chiave: "calendario",
    nome: "Calendar e Meet",
    descrizione:
      "Le tue scadenze in un calendario dedicato «Studio EMVAS · Scadenze», l'agenda del giorno in dashboard e gli appuntamenti con i clienti con collegamento Meet.",
    permesso: "Gestione dei calendari",
  },
  {
    chiave: "contatti",
    nome: "Contatti",
    descrizione: "I clienti e i loro referenti nella tua rubrica Google (etichetta «Clienti Studio EMVAS»), così il telefono mostra chi chiama.",
    permesso: "Gestione dei contatti",
  },
  {
    chiave: "drive",
    nome: "Drive · archivio dello studio",
    descrizione: "Una copia ordinata dei documenti dei clienti in Google Drive: una cartella per cliente, con le stesse sottocartelle.",
    permesso: "Solo i file creati dalla piattaforma",
    soloAdmin: true,
  },
];

function elenco(scope: string | null | undefined): string[] {
  return (scope ?? "").split(/[\s,]+/).filter(Boolean);
}

/** Servizi attivi secondo i permessi registrati sull'account. */
export function serviziDaScope(scope: string | null | undefined): ServizioGoogle[] {
  const concessi = new Set(elenco(scope));
  return SERVIZI_GOOGLE.filter((s) => concessi.has(SCOPE_SERVIZIO[s]));
}

export function haServizio(scope: string | null | undefined, servizio: ServizioGoogle): boolean {
  return elenco(scope).includes(SCOPE_SERVIZIO[servizio]);
}

/** Permessi da chiedere a Google per un insieme di servizi (identità sempre inclusa, senza doppioni). */
export function scopePerServizi(servizi: readonly ServizioGoogle[]): string[] {
  const unici = SERVIZI_GOOGLE.filter((s) => servizi.includes(s));
  return [...SCOPE_IDENTITA, ...unici.map((s) => SCOPE_SERVIZIO[s])];
}

/** Legge l'elenco dei servizi da un parametro di indirizzo (es. "calendario,contatti"), scartando il resto. */
export function leggiServizi(raw: string | null | undefined): ServizioGoogle[] {
  const richiesti = new Set(elenco(raw));
  return SERVIZI_GOOGLE.filter((s) => richiesti.has(s));
}

/** Toglie i permessi di un servizio dall'elenco registrato (la piattaforma smette di usarlo). */
export function scopeSenzaServizi(scope: string | null | undefined, servizi: readonly ServizioGoogle[]): string {
  const via = new Set(servizi.map((s) => SCOPE_SERVIZIO[s]));
  return elenco(scope)
    .filter((s) => !via.has(s))
    .join(" ");
}

/** L'invio dipende dalla lettura: per rispondere serve conoscere la conversazione. */
export function serviziConDipendenze(servizi: readonly ServizioGoogle[]): ServizioGoogle[] {
  const set = new Set(servizi);
  if (set.has("invio")) set.add("gmail");
  return SERVIZI_GOOGLE.filter((s) => set.has(s));
}
