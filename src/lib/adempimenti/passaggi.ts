// Pratiche a passaggi: tipi, lettura e regole. Modulo puro (niente database), provato da
// tests/unit/passaggi.test.ts.
//
// Un adempimento del catalogo (o un percorso su misura) ha un elenco di passaggi: è il MODELLO.
// Ogni attività generata da quell'adempimento è una PRATICA e li segue: finché nessuno la tocca non ha
// righe sue (Task.passaggiCreati = false) e mostra quelli del modello, tutti da fare; alla prima modifica
// li copia in TaskStep e da lì tiene i suoi, anche se il modello cambia.
import { PASSAGGI_PROPOSTI } from "@/lib/adempimenti/passaggi-proposti";

export const TIPI_PASSAGGIO = {
  NORMALE: "Lavoro dello studio",
  DOCUMENTI: "Raccolta documenti dal cliente",
} as const;
export type TipoPassaggio = keyof typeof TIPI_PASSAGGIO;

/** Un passaggio del modello. `id` è stabile: è la colonna della tabella per adempimento. */
export interface PassaggioModello {
  id: string;
  nome: string;
  tipo: TipoPassaggio;
  /** solo per la raccolta documenti: che cosa chiedere al cliente, una richiesta per voce */
  documenti: string[];
}

export const MAX_PASSAGGI = 12;
export const MAX_DOCUMENTI = 12;
/** una singola pratica può averne qualcuno in più di quelli del modello (aggiunti a mano) */
export const MAX_PASSAGGI_PRATICA = 20;
export const NOME_PASSAGGIO_MAX = 80;
export const CHIAVE_PASSAGGIO = /^[a-z0-9][a-z0-9_-]{0,23}$/;
const NOME_MAX = NOME_PASSAGGIO_MAX;
export const DOCUMENTO_MIN = 3;
export const DOCUMENTO_MAX = 160;
const ID_VALIDO = CHIAVE_PASSAGGIO;

function testo(v: unknown) {
  return typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "";
}

/** Un identificativo nuovo che non sia tra quelli già usati (p1, p2, …). */
function idNuovo(usati: Set<string>) {
  let n = usati.size + 1;
  while (usati.has(`p${n}`)) n++;
  return `p${n}`;
}

/** I documenti di un passaggio di raccolta: righe non vuote, senza doppioni, entro i limiti di una richiesta. */
export function leggiDocumenti(v: unknown): string[] {
  const righe = Array.isArray(v) ? v : typeof v === "string" ? v.split("\n") : [];
  const visti = new Set<string>();
  const out: string[] = [];
  for (const r of righe) {
    const t = testo(r).slice(0, DOCUMENTO_MAX);
    if (t.length < DOCUMENTO_MIN || visti.has(t.toLowerCase())) continue;
    visti.add(t.toLowerCase());
    out.push(t);
    if (out.length === MAX_DOCUMENTI) break;
  }
  return out;
}

/**
 * Controlla l'elenco di passaggi scritto nell'editor del catalogo. Restituisce l'elenco ripulito oppure
 * il primo errore, detto con le parole di chi lo deve correggere.
 */
export function validaPassaggi(raw: unknown): { passaggi: PassaggioModello[] } | { error: string } {
  if (!Array.isArray(raw)) return { error: "Formato dei passaggi non valido." };
  if (raw.length > MAX_PASSAGGI) return { error: `Troppi passaggi: al massimo ${MAX_PASSAGGI}.` };
  // gli identificativi già assegnati non cambiano mai (sono scritti sulle pratiche avviate): un passaggio
  // nuovo, anche messo in cima, prende un identificativo che nessun altro sta usando
  const riservati = new Set<string>();
  for (const voce of raw) {
    const id = testo((voce as Record<string, unknown> | null)?.id).toLowerCase();
    if (ID_VALIDO.test(id)) riservati.add(id);
  }
  const usati = new Set<string>();
  const nomi = new Set<string>();
  const passaggi: PassaggioModello[] = [];
  for (const [i, voce] of raw.entries()) {
    const v = (voce ?? {}) as Record<string, unknown>;
    const nome = testo(v.nome);
    if (nome.length < 2) return { error: `Passaggio ${i + 1}: scrivi il nome (almeno due lettere).` };
    if (nome.length > NOME_MAX) return { error: `Passaggio ${i + 1}: nome troppo lungo (massimo ${NOME_MAX} caratteri).` };
    if (nomi.has(nome.toLowerCase())) return { error: `Due passaggi si chiamano «${nome}»: cambia uno dei due nomi.` };
    nomi.add(nome.toLowerCase());
    const tipo: TipoPassaggio = v.tipo === "DOCUMENTI" ? "DOCUMENTI" : "NORMALE";
    const proposto = testo(v.id).toLowerCase();
    const id = ID_VALIDO.test(proposto) && !usati.has(proposto) ? proposto : idNuovo(new Set([...usati, ...riservati]));
    usati.add(id);
    passaggi.push({ id, nome, tipo, documenti: tipo === "DOCUMENTI" ? leggiDocumenti(v.documenti) : [] });
  }
  return { passaggi };
}

/** Legge i passaggi salvati (JSON). Tollerante: ciò che non si capisce viene saltato, non fa cadere la pagina. */
export function leggiPassaggi(json: string | null | undefined): PassaggioModello[] {
  if (!json) return [];
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return [];
  }
  if (!Array.isArray(raw)) return [];
  const esito = validaPassaggi(raw.filter((v) => v && typeof v === "object" && testo((v as Record<string, unknown>).nome).length >= 2).slice(0, MAX_PASSAGGI));
  return "passaggi" in esito ? esito.passaggi : [];
}

/**
 * I passaggi di un adempimento: quelli salvati dallo studio; se non sono mai stati toccati (null),
 * quelli proposti per il suo codice. Un elenco vuoto salvato ("[]") vuol dire «nessun passaggio».
 */
export function passaggiDelModello(t: { codice: string; passaggi: string | null }): PassaggioModello[] {
  if (t.passaggi === null) return PASSAGGI_PROPOSTI[t.codice] ?? [];
  return leggiPassaggi(t.passaggi);
}

// ---------------------------------------------------------------------------
// I passaggi di una pratica
// ---------------------------------------------------------------------------

/** Una riga di TaskStep, per quel che serve qui. */
export interface RigaPassaggio {
  id: string;
  ordine: number;
  nome: string;
  tipo: string;
  documenti: string;
  chiave: string | null;
  fattoAt: Date | null;
  automatico: boolean;
}

/** Un passaggio di una pratica come lo mostra l'interfaccia. */
export interface PassaggioPratica {
  /** come lo si indica alle azioni: l'id della riga, oppure `modello:<id>` se la pratica segue ancora il modello */
  rif: string;
  /** id della riga TaskStep (null finché la pratica segue il modello) */
  id: string | null;
  /** id del passaggio nel modello (null se aggiunto a mano sulla pratica) */
  chiave: string | null;
  nome: string;
  tipo: TipoPassaggio;
  documenti: string[];
  fatto: boolean;
  fattoAt: Date | null;
  /** chiuso dalla piattaforma quando sono arrivati i documenti */
  automatico: boolean;
}

export const RIF_MODELLO = "modello:";

/**
 * I passaggi effettivi di una pratica: le sue righe, in ordine; se non ne ha ancora di sue, quelli del
 * modello, tutti da fare.
 */
export function passaggiEffettivi(passaggiCreati: boolean, righe: RigaPassaggio[], modello: PassaggioModello[]): PassaggioPratica[] {
  if (!passaggiCreati) {
    return modello.map((p) => ({ rif: `${RIF_MODELLO}${p.id}`, id: null, chiave: p.id, nome: p.nome, tipo: p.tipo, documenti: p.documenti, fatto: false, fattoAt: null, automatico: false }));
  }
  return [...righe]
    .sort((a, b) => a.ordine - b.ordine || a.id.localeCompare(b.id))
    .map((r) => ({
      rif: r.id,
      id: r.id,
      chiave: r.chiave,
      nome: r.nome,
      tipo: r.tipo === "DOCUMENTI" ? "DOCUMENTI" : "NORMALE",
      documenti: leggiDocumenti(safeArray(r.documenti)),
      fatto: r.fattoAt !== null,
      fattoAt: r.fattoAt,
      automatico: r.automatico,
    }));
}

function safeArray(json: string): unknown {
  try {
    return JSON.parse(json);
  } catch {
    return [];
  }
}

export interface Avanzamento {
  fatti: number;
  totale: number;
  /** il primo passaggio ancora da fare (null: nessun passaggio, oppure tutti fatti) */
  prossimo: { rif: string; chiave: string | null; nome: string; tipo: TipoPassaggio } | null;
}

/** A che punto è una pratica: quanti passaggi fatti e qual è il prossimo. */
export function avanzamento(passaggi: Pick<PassaggioPratica, "rif" | "chiave" | "nome" | "tipo" | "fatto">[]): Avanzamento {
  const prossimo = passaggi.find((p) => !p.fatto) ?? null;
  return {
    fatti: passaggi.filter((p) => p.fatto).length,
    totale: passaggi.length,
    prossimo: prossimo ? { rif: prossimo.rif, chiave: prossimo.chiave, nome: prossimo.nome, tipo: prossimo.tipo } : null,
  };
}

// ---------------------------------------------------------------------------
// Raccolta documenti: il passaggio segue le richieste fatte al cliente
// ---------------------------------------------------------------------------

/** Le richieste di documenti di un passaggio di raccolta, contate per stato (le annullate non contano). */
export interface ContoRichieste {
  /** in attesa del cliente */
  aperte: number;
  /** caricate dal cliente, da controllare */
  consegnate: number;
  /** controllate e chiuse */
  chiuse: number;
}

export const NESSUNA_RICHIESTA: ContoRichieste = { aperte: 0, consegnate: 0, chiuse: 0 };

/** Dal raggruppamento per stato delle richieste al conto (ANNULLATA e stati sconosciuti si ignorano). */
export function contaRichieste(gruppi: { stato: string; n: number }[]): ContoRichieste {
  const conto = { ...NESSUNA_RICHIESTA };
  for (const g of gruppi) {
    if (g.stato === "APERTA") conto.aperte += g.n;
    else if (g.stato === "CONSEGNATA") conto.consegnate += g.n;
    else if (g.stato === "CHIUSA") conto.chiuse += g.n;
  }
  return conto;
}

/** «2 di 4»: quante richieste hanno già avuto una risposta, sul totale. */
export function documentiArrivati(c: ContoRichieste): { arrivati: number; totale: number } {
  return { arrivati: c.consegnate + c.chiuse, totale: c.aperte + c.consegnate + c.chiuse };
}

/**
 * La raccolta è completa quando è stato chiesto almeno un documento e nessuna richiesta aspetta più il
 * cliente. Senza richieste non c'è nulla da cui dedurlo: il passaggio lo chiude una persona.
 */
export function raccoltaCompleta(c: ContoRichieste): boolean {
  return c.aperte === 0 && c.consegnate + c.chiuse > 0;
}

/**
 * Che cosa fare del passaggio di raccolta dopo che una sua richiesta ha cambiato stato:
 *  - "chiudi": è da fare e la raccolta è completa;
 *  - "riapri": era stato chiuso DA SOLO e una richiesta è tornata in attesa del cliente («manca ancora…»);
 *    un passaggio spuntato da una persona non si riapre da solo: l'ha deciso lei.
 */
export function esitoRaccolta(passaggio: { fatto: boolean; automatico: boolean }, c: ContoRichieste): "chiudi" | "riapri" | null {
  if (!passaggio.fatto) return raccoltaCompleta(c) ? "chiudi" : null;
  return passaggio.automatico && c.aperte > 0 ? "riapri" : null;
}
