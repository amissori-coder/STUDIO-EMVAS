/**
 * L'aggiunta rapida delle attività capisce una frase scritta di getto, come Google Calendar e Google Tasks:
 * «F24 per Rossi Impianti venerdì», «Chiamare Verdi domani», «Bilancio 2025 entro il 30/04 @marco urgente».
 * Dalla frase ricava scadenza, cliente, assegnatario e priorità, e quello che resta è il titolo.
 * Qui c'è soltanto l'interpretazione: niente database, così si prova da sola e gira anche nel browser
 * mentre si scrive (per mostrare che cosa è stato capito prima di salvare).
 */

export type ParteCapita = "scadenza" | "cliente" | "assegnatario" | "priorita";

export interface AttivitaCapita {
  titolo: string;
  /** a mezzogiorno del giorno capito (come le date dei moduli), o null se nella frase non c'è una data */
  scadenza: Date | null;
  clientId: string | null;
  assigneeId: string | null;
  priorita: "ALTA" | null;
}

interface Cliente {
  id: string;
  denominazione: string;
}
interface Utente {
  id: string;
  nome: string;
}

// ---------------------------------------------------------------------------
// Date
// ---------------------------------------------------------------------------
const MESI: Record<string, number> = {
  gennaio: 1, gen: 1, febbraio: 2, feb: 2, marzo: 3, mar: 3, aprile: 4, apr: 4, maggio: 5, mag: 5, giugno: 6, giu: 6,
  luglio: 7, lug: 7, agosto: 8, ago: 8, settembre: 9, set: 9, sett: 9, ottobre: 10, ott: 10, novembre: 11, nov: 11, dicembre: 12, dic: 12,
};
const GIORNI: Record<string, number> = { domenica: 0, lunedi: 1, martedi: 2, mercoledi: 3, giovedi: 4, venerdi: 5, sabato: 6 };
const NUMERI: Record<string, number> = { un: 1, uno: 1, una: 1, due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9, dieci: 10, quindici: 15, venti: 20, trenta: 30 };

/** Inizio e fine di parola che funzionano anche con le lettere accentate (dove `\b` sbaglia). */
const I = String.raw`(?<![\p{L}\d])`;
const F = String.raw`(?![\p{L}\d])`;
/** Le parole che introducono una data e spariscono dal titolo insieme a lei: «entro», «per il», «il»… */
const ENTRO = String.raw`(?:(?:entro\s+e\s+non\s+oltre|entro|per)\s+)?`;
const ARTICOLO = String.raw`(?:(?:il|l['’]|lo)\s*)?`;

function senzaAccenti(s: string) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

function mezzogiorno(anno: number, mese: number, giorno: number): Date | null {
  const d = new Date(anno, mese - 1, giorno, 12, 0, 0, 0);
  return d.getFullYear() === anno && d.getMonth() === mese - 1 && d.getDate() === giorno ? d : null;
}

function traGiorni(oggi: Date, n: number) {
  return new Date(oggi.getFullYear(), oggi.getMonth(), oggi.getDate() + n, 12, 0, 0, 0);
}

/** Giorno e mese senza anno: la prossima volta che capita (quest'anno, o il prossimo se è già passato). */
function prossimaVolta(oggi: Date, mese: number, giorno: number) {
  const inizioOggi = new Date(oggi.getFullYear(), oggi.getMonth(), oggi.getDate());
  const d = mezzogiorno(oggi.getFullYear(), mese, giorno);
  if (d && d >= inizioOggi) return d;
  return mezzogiorno(oggi.getFullYear() + 1, mese, giorno);
}

interface Trovata {
  inizio: number;
  fine: number;
  data: Date;
}

type Regola = { re: RegExp; data: (m: RegExpExecArray, oggi: Date) => Date | null };

const REGOLE_DATA: Regola[] = [
  // 16/12, 16/12/2026, 16/12/26
  {
    re: new RegExp(String.raw`${I}${ENTRO}${ARTICOLO}(\d{1,2})/(\d{1,2})(?:/(\d{4}|\d{2}))?(?![\p{L}\d/])`, "iu"),
    data: (m, oggi) => {
      const g = Number(m[1]);
      const mese = Number(m[2]);
      if (m[3]) return mezzogiorno(m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]), mese, g);
      return prossimaVolta(oggi, mese, g);
    },
  },
  // 16 dicembre, 16 dic, 1° marzo 2027
  {
    re: new RegExp(String.raw`${I}${ENTRO}${ARTICOLO}(\d{1,2})°?\s+(${Object.keys(MESI).join("|")})\.?(?:\s+(\d{4}))?${F}`, "iu"),
    data: (m, oggi) => {
      const g = Number(m[1]);
      const mese = MESI[m[2]!.toLowerCase()]!;
      return m[3] ? mezzogiorno(Number(m[3]), mese, g) : prossimaVolta(oggi, mese, g);
    },
  },
  // oggi, domani, dopodomani
  {
    re: new RegExp(String.raw`${I}${ENTRO}(oggi|stamattina|stasera|domani|dopodomani|dopo\s+domani)${F}`, "iu"),
    data: (m, oggi) => {
      const p = m[1]!.toLowerCase().replace(/\s+/g, "");
      return traGiorni(oggi, p === "domani" ? 1 : p === "dopodomani" ? 2 : 0);
    },
  },
  // tra 3 giorni, fra due settimane, tra un mese
  {
    re: new RegExp(String.raw`${I}${ENTRO}(?:tra|fra)\s+(\d{1,3}|${Object.keys(NUMERI).join("|")})\s+(giorn[oi]|settiman[ae]|mes[ei])${F}`, "iu"),
    data: (m, oggi) => {
      const n = /^\d+$/.test(m[1]!) ? Number(m[1]) : NUMERI[m[1]!.toLowerCase()]!;
      const unita = m[2]!.toLowerCase();
      if (unita.startsWith("giorn")) return traGiorni(oggi, n);
      if (unita.startsWith("settiman")) return traGiorni(oggi, n * 7);
      const d = new Date(oggi.getFullYear(), oggi.getMonth() + n, oggi.getDate(), 12);
      // «tra un mese» dal 31 gennaio: l'ultimo giorno di febbraio, non il 3 marzo
      return d.getDate() === oggi.getDate() ? d : new Date(d.getFullYear(), d.getMonth(), 0, 12);
    },
  },
  // fine mese, fine anno, fine mese prossimo
  {
    re: new RegExp(String.raw`${I}${ENTRO}(?:la\s+)?fine\s+(?:del\s+|dell['’]\s*)?(mese|anno)(\s+prossimo)?${F}`, "iu"),
    data: (m, oggi) => {
      const prossimo = m[2] ? 1 : 0;
      if (m[1]!.toLowerCase() === "anno") return mezzogiorno(oggi.getFullYear() + prossimo, 12, 31);
      return new Date(oggi.getFullYear(), oggi.getMonth() + 1 + prossimo, 0, 12);
    },
  },
  // venerdì, lunedì prossimo: il prossimo che arriva (mai oggi)
  {
    re: new RegExp(String.raw`${I}${ENTRO}(?:prossim[oa]\s+)?(luned[iì]|marted[iì]|mercoled[iì]|gioved[iì]|venerd[iì]|sabato|domenica)(?:\s+prossim[oa])?${F}`, "iu"),
    data: (m, oggi) => {
      const voluto = GIORNI[senzaAccenti(m[1]!)]!;
      const salto = (voluto - oggi.getDay() + 7) % 7 || 7;
      return traGiorni(oggi, salto);
    },
  },
  // la settimana prossima: il lunedì
  {
    re: new RegExp(String.raw`${I}${ENTRO}(?:la\s+)?(?:settimana\s+prossima|prossima\s+settimana)${F}`, "iu"),
    data: (_m, oggi) => traGiorni(oggi, (1 - oggi.getDay() + 7) % 7 || 7),
  },
  // entro il 20, per il 5 (il giorno del mese: questo, o il prossimo se è già passato)
  {
    re: new RegExp(String.raw`${I}(?:entro\s+e\s+non\s+oltre|entro|per)\s+il\s+(\d{1,2})${F}(?!\s*[%/])`, "iu"),
    data: (m, oggi) => giornoDelMese(oggi, Number(m[1])),
  },
  // … il 20 (solo in fondo alla frase, per non scambiare «il 5 per mille»)
  {
    re: new RegExp(String.raw`${I}il\s+(\d{1,2})\s*$`, "iu"),
    data: (m, oggi) => giornoDelMese(oggi, Number(m[1])),
  },
];

function giornoDelMese(oggi: Date, giorno: number) {
  if (giorno < 1 || giorno > 31) return null;
  const mesePiu = giorno < oggi.getDate() ? 1 : 0;
  const primo = new Date(oggi.getFullYear(), oggi.getMonth() + mesePiu, 1);
  return mezzogiorno(primo.getFullYear(), primo.getMonth() + 1, giorno);
}

function trovaData(testo: string, oggi: Date): Trovata | null {
  for (const regola of REGOLE_DATA) {
    const m = regola.re.exec(testo);
    if (!m) continue;
    const data = regola.data(m, oggi);
    if (data) return { inizio: m.index, fine: m.index + m[0].length, data };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Cliente
// ---------------------------------------------------------------------------
const FORME_GIURIDICHE = new Set(["srl", "srls", "spa", "sas", "snc", "ss", "sapa", "scarl", "scrl", "scpa", "sc", "soc", "societa", "coop", "onlus", "aps", "asd", "ets", "odv"]);
const PAROLE_VUOTE = new Set(["di", "de", "del", "della", "dei", "degli", "delle", "da", "e", "ed", "il", "lo", "la", "le", "per", "con", "c", "in", "a", "al", "studio", "ditta"]);
const INTRODUCE_CLIENTE = new Set(["per", "cliente", "x"]);

interface Parola {
  testo: string;
  /** minuscola, senza accenti e senza punti («S.r.l.» → «srl») */
  chiave: string;
  inizio: number;
  fine: number;
}

function parole(s: string): Parola[] {
  const out: Parola[] = [];
  // le sigle puntate («S.r.l.», «s.a.s.») sono una parola sola
  for (const m of s.matchAll(/(?:\p{L}\.){2,}|[\p{L}\d]+/gu)) {
    out.push({ testo: m[0], chiave: senzaAccenti(m[0]).replace(/\./g, ""), inizio: m.index, fine: m.index + m[0].length });
  }
  return out;
}

interface ClienteTrovato {
  id: string;
  inizio: number;
  fine: number;
  /** quante parole coincidono: tra più candidati vince il nome più lungo */
  peso: number;
}

function trovaCliente(testo: string, clienti: Cliente[]): ClienteTrovato | null {
  const nelTesto = parole(testo);
  if (nelTesto.length === 0 || clienti.length === 0) return null;
  const trovati: ClienteTrovato[] = [];

  const nomi = clienti.map((c) => {
    const chiavi = parole(c.denominazione).map((p) => p.chiave);
    const primaForma = chiavi.findIndex((k) => FORME_GIURIDICHE.has(k));
    const senzaForma = primaForma > 0 ? chiavi.slice(0, primaForma) : chiavi;
    return { id: c.id, chiavi, senzaForma };
  });
  // quante volte una parola compare nei nomi dei clienti: una parola che è di un cliente solo lo identifica
  const frequenza = new Map<string, number>();
  for (const n of nomi) for (const k of new Set(n.senzaForma)) frequenza.set(k, (frequenza.get(k) ?? 0) + 1);

  const coincide = (da: number, chiavi: string[]) => chiavi.every((k, i) => nelTesto[da + i]?.chiave === k);

  for (const n of nomi) {
    // 1. il nome scritto per esteso, con o senza la forma giuridica («Rossi Impianti S.r.l.», «rossi impianti»),
    //    e per le persone anche al contrario («Verdi Laura»)
    const frasi: string[][] = [n.chiavi];
    if (n.senzaForma.length < n.chiavi.length) frasi.push(n.senzaForma);
    if (n.senzaForma.length === 2 && n.chiavi.length === 2) frasi.push([n.chiavi[1]!, n.chiavi[0]!]);
    for (const frase of frasi) {
      if (frase.length === 0 || (frase.length === 1 && frase[0]!.length < 3)) continue;
      for (let i = 0; i + frase.length <= nelTesto.length; i++) {
        if (!coincide(i, frase)) continue;
        // una sola parola vale come nome solo se è scritta da nome (maiuscola, o introdotta da «per»)
        if (frase.length === 1 && !daNome(nelTesto, i)) continue;
        trovati.push({ id: n.id, inizio: nelTesto[i]!.inizio, fine: nelTesto[i + frase.length - 1]!.fine, peso: frase.length * 10 + (frase === n.chiavi ? 1 : 0) });
      }
    }
    // 2. una parola che compare nel nome di quel cliente soltanto («Rossi» per «Rossi Impianti S.r.l.»)
    for (let i = 0; i < nelTesto.length; i++) {
      const k = nelTesto[i]!.chiave;
      if (k.length < 3 || PAROLE_VUOTE.has(k) || /^\d+$/.test(k) || frequenza.get(k) !== 1 || !n.senzaForma.includes(k)) continue;
      if (!daNome(nelTesto, i)) continue;
      trovati.push({ id: n.id, inizio: nelTesto[i]!.inizio, fine: nelTesto[i]!.fine, peso: 5 });
    }
  }
  if (trovati.length === 0) return null;
  const migliore = Math.max(...trovati.map((t) => t.peso));
  const primi = trovati.filter((t) => t.peso === migliore);
  // due clienti diversi con lo stesso peso: non si sceglie a caso
  if (new Set(primi.map((t) => t.id)).size > 1) return null;
  return primi[0]!;
}

/** La parola è scritta «da nome»: introdotta da «per», «cliente», «x», oppure con la maiuscola e non a inizio frase. */
function daNome(nelTesto: Parola[], i: number) {
  const precedente = nelTesto[i - 1];
  if (precedente && INTRODUCE_CLIENTE.has(precedente.chiave)) return true;
  const p = nelTesto[i]!.testo;
  return i > 0 && p[0] !== p[0]!.toLowerCase();
}

// ---------------------------------------------------------------------------
// Tutto insieme
// ---------------------------------------------------------------------------
function togli(testo: string, inizio: number, fine: number) {
  return `${testo.slice(0, inizio)} ${testo.slice(fine)}`;
}

function pulisci(titolo: string) {
  const t = titolo
    .replace(/\s+/g, " ")
    .replace(/\s+([,;:.])/g, "$1")
    .replace(/^[\s,;:.\-–—]+|[\s,;:\-–—]+$/g, "")
    .trim();
  return t ? t[0]!.toUpperCase() + t.slice(1) : t;
}

export function interpretaAttivita(testo: string, oggi: Date, clienti: Cliente[], utenti: Utente[], ignora: ReadonlySet<ParteCapita> = new Set()): AttivitaCapita {
  let resto = testo;
  const capita: AttivitaCapita = { titolo: "", scadenza: null, clientId: null, assigneeId: null, priorita: null };

  if (!ignora.has("priorita")) {
    const re = new RegExp(String.raw`${I}(?:urgentissim[oa]|urgente)${F}\s*[:!]*|!{2,}|(?<=\s)!(?=\s|$)`, "iu");
    const m = re.exec(resto);
    if (m) {
      capita.priorita = "ALTA";
      resto = togli(resto, m.index, m.index + m[0].length);
    }
  }

  if (!ignora.has("assegnatario")) {
    const m = /(?<![\p{L}\d@.])@([\p{L}][\p{L}'’-]*)/u.exec(resto);
    if (m) {
      const cercato = senzaAccenti(m[1]!);
      const trovati = utenti.filter((u) => {
        const pezzi = senzaAccenti(u.nome).split(/\s+/);
        return pezzi.includes(cercato) || pezzi.some((p) => cercato.length >= 3 && p.startsWith(cercato));
      });
      if (trovati.length === 1) {
        capita.assigneeId = trovati[0]!.id;
        resto = togli(resto, m.index, m.index + m[0].length);
      }
    }
  }

  if (!ignora.has("scadenza")) {
    const d = trovaData(resto, oggi);
    if (d) {
      capita.scadenza = d.data;
      resto = togli(resto, d.inizio, d.fine);
    }
  }

  if (!ignora.has("cliente")) {
    const c = trovaCliente(resto, clienti);
    if (c) {
      capita.clientId = c.id;
      // «… per Rossi»: il nome serviva a dire di chi è l'attività, e sparisce dal titolo; altrimenti resta
      const prima = resto.slice(0, c.inizio);
      const introdotto = /(?<![\p{L}\d])(per(?:\s+(?:il|la|lo|l['’]))?|cliente|x)\s+$/iu.exec(prima);
      if (introdotto) resto = togli(resto, introdotto.index, c.fine);
    }
  }

  capita.titolo = pulisci(resto) || pulisci(testo);
  return capita;
}
