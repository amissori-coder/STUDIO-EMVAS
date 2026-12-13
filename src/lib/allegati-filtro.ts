/**
 * Quali allegati di un'email vale la pena salvare da soli tra i documenti del cliente. Modulo puro,
 * provato da tests/unit/allegati-filtro.test.ts.
 *
 * Un'email porta con sé anche file che non sono documenti: il logo della firma, le icone dei social,
 * la firma digitale del messaggio, l'invito del calendario. Salvarli riempirebbe «Da smistare» di
 * rumore. Nel dubbio però si salva: una foto di uno scontrino fatta col telefono è un documento, anche
 * se il programma di posta la incorpora nel testo. Quel che non si salva da solo resta comunque
 * nell'email, con il pulsante «Salva tra i documenti».
 */

/** Valore di DocumentFolder.sistema per la cartella «Da smistare» (al più una per cliente). */
export const DA_SMISTARE = "DA_SMISTARE";
export const NOME_DA_SMISTARE = "Da smistare";
/** Stati di EmailMessage.allegatiStato (null = salvataggio automatico non previsto per quell'email). */
export const ALLEGATI = { DA_SALVARE: "DA_SALVARE", SALVATI: "SALVATI", ERRORE: "ERRORE" } as const;

export interface AllegatoDaValutare {
  filename: string;
  mimeType: string;
  size: number;
  inline?: boolean;
}

export type MotivoEsclusione = "tipo" | "grande" | "tecnico" | "firma";

export const TESTO_ESCLUSIONE: Record<MotivoEsclusione, string> = {
  tipo: "tipo di file non consentito",
  grande: "troppo grande",
  tecnico: "file tecnico della posta",
  firma: "immagine della firma dell'email",
};

/** File di servizio dei programmi di posta: firma del messaggio, ricevuta tecnica della PEC, formati di Outlook. */
const NOMI_TECNICI = new Set(["smime.p7s", "smime.p7m", "daticert.xml", "winmail.dat"]);
/** Inviti del calendario e biglietti da visita. */
const ESTENSIONI_TECNICHE = [".ics", ".vcf"];
/** Il testo dell'email che Outlook allega di nuovo come file. */
const TESTO_RIALLEGATO = /^att\d+\.(htm|html|txt)$/;
const IMMAGINE = /\.(png|jpe?g|gif|bmp|webp|svg)$/;
/** I nomi che i programmi di posta danno alle immagini incorporate nella firma. */
const NOME_DA_FIRMA = /^(image\d{3,}|outlook-[\w-]+)\.(png|jpe?g|gif|bmp)$/;

/** Sotto questa dimensione un'immagine è un'icona, non la scansione di un documento. */
export const IMMAGINE_MINUSCOLA = 20_000;
/** Un'immagine incorporata nel testo sotto questa dimensione è un logo; sopra, può essere una foto. */
export const LOGO_MASSIMO = 100_000;

/**
 * Perché un allegato non viene salvato da solo, oppure null se va salvato.
 * `tipoConsentito` è la regola dei caricamenti (estensioni bloccate), `maxBytes` il limite per file.
 */
export function motivoEsclusione(a: AllegatoDaValutare, regole: { maxBytes: number; tipoConsentito: (nome: string) => boolean }): MotivoEsclusione | null {
  const nome = a.filename.trim().toLowerCase();
  if (!regole.tipoConsentito(a.filename)) return "tipo";
  if (a.size > regole.maxBytes) return "grande";
  if (NOMI_TECNICI.has(nome) || ESTENSIONI_TECNICHE.some((e) => nome.endsWith(e)) || TESTO_RIALLEGATO.test(nome)) return "tecnico";
  const immagine = a.mimeType.toLowerCase().startsWith("image/") || IMMAGINE.test(nome);
  // la dimensione sconosciuta (0) non decide nulla: nel dubbio si salva
  if (immagine && a.size > 0) {
    if (a.size < IMMAGINE_MINUSCOLA) return "firma";
    if (a.size < LOGO_MASSIMO && (a.inline === true || NOME_DA_FIRMA.test(nome))) return "firma";
  }
  return null;
}

/**
 * Quanti allegati con questo nome restano da salvare, sapendo quanti documenti con lo stesso nome
 * esistono già per l'email (salvati a mano o da un tentativo precedente interrotto a metà).
 * Serve a non salvare due volte lo stesso file senza perdere due allegati diversi con lo stesso nome.
 */
export function daSalvareAncora<T extends { filename: string }>(allegati: T[], giaSalvati: string[]): T[] {
  const presenti = new Map<string, number>();
  for (const n of giaSalvati) presenti.set(n, (presenti.get(n) ?? 0) + 1);
  return allegati.filter((a) => {
    const quanti = presenti.get(a.filename) ?? 0;
    if (quanti === 0) return true;
    presenti.set(a.filename, quanti - 1);
    return false;
  });
}
