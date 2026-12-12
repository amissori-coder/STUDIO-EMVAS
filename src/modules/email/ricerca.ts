/**
 * La ricerca della Posta capisce gli stessi operatori di Gmail (`from:`, `has:attachment`, `is:unread`,
 * `after:`…) e i corrispondenti in italiano (`da:`, `ha:allegato`, `dopo:`…), più `cliente:` che in Gmail
 * non esiste. Qui c'è soltanto l'interpretazione del testo: niente database, così si prova da sola.
 */

export interface RicercaEmail {
  /** parole o frasi tra virgolette: devono comparire tutte (oggetto, mittente, testo) */
  parole: string[];
  /** precedute dal meno: non devono comparire */
  escluse: string[];
  da: string[];
  a: string[];
  oggetto: string[];
  cliente: string[];
  /** nome di un file allegato */
  allegato: string[];
  conAllegati?: true;
  /** true: solo da leggere; false: solo già lette */
  daLeggere?: boolean;
  speciali?: true;
  /** dal giorno indicato compreso */
  dal?: Date;
  /** fino al giorno indicato escluso (come `before:` di Gmail) */
  al?: Date;
}

type CampoTesto = "da" | "a" | "oggetto" | "cliente" | "allegato";

const CAMPI: Record<string, CampoTesto> = {
  from: "da",
  da: "da",
  to: "a",
  a: "a",
  subject: "oggetto",
  oggetto: "oggetto",
  cliente: "cliente",
  client: "cliente",
  filename: "allegato",
  file: "allegato",
  allegato: "allegato",
};

const OPERATORI_DATA_DAL = new Set(["after", "newer", "dopo", "dal"]);
const OPERATORI_DATA_AL = new Set(["before", "older", "prima", "al"]);

function giorno(anno: number, mese: number, g: number) {
  const d = new Date(anno, mese - 1, g, 0, 0, 0, 0);
  return d.getFullYear() === anno && d.getMonth() === mese - 1 && d.getDate() === g ? d : null;
}

/** «2026/12/01», «2026-12-01», «01/12/2026», «1/12» (anno corrente), «oggi», «ieri». */
export function interpretaGiorno(valore: string, oggi: Date): Date | null {
  const v = valore.trim().toLowerCase();
  const base = new Date(oggi.getFullYear(), oggi.getMonth(), oggi.getDate());
  if (v === "oggi" || v === "today") return base;
  if (v === "ieri" || v === "yesterday") return new Date(base.getFullYear(), base.getMonth(), base.getDate() - 1);
  let m = /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/.exec(v);
  if (m) return giorno(Number(m[1]), Number(m[2]), Number(m[3]));
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(v);
  if (m) return giorno(m[3]!.length === 2 ? 2000 + Number(m[3]) : Number(m[3]), Number(m[2]), Number(m[1]));
  m = /^(\d{1,2})[/.-](\d{1,2})$/.exec(v);
  if (m) return giorno(base.getFullYear(), Number(m[2]), Number(m[1]));
  return null;
}

/** «7d», «2w», «3m», «1y» (e «7g», «2s», «1a» in italiano): il giorno di tanto tempo fa. */
function tempoFa(valore: string, oggi: Date): Date | null {
  const m = /^(\d{1,4})([dgwsmya])$/.exec(valore.trim().toLowerCase());
  if (!m) return null;
  const n = Number(m[1]);
  const d = new Date(oggi.getFullYear(), oggi.getMonth(), oggi.getDate());
  const unita = m[2]!;
  if (unita === "d" || unita === "g") d.setDate(d.getDate() - n);
  else if (unita === "w" || unita === "s") d.setDate(d.getDate() - n * 7);
  else if (unita === "m") d.setMonth(d.getMonth() - n);
  else d.setFullYear(d.getFullYear() - n);
  return d;
}

/** Divide il testo in pezzi rispettando le virgolette: `da:"mario rossi" -bozza f24`. */
function pezzi(q: string) {
  const out: { meno: boolean; operatore: string | null; valore: string; grezzo: string }[] = [];
  const re = /(-?)(?:([a-zàèéìòù_]+):)?(?:"([^"]*)"?|(\S+))/gi;
  for (const m of q.matchAll(re)) {
    const valore = (m[3] ?? m[4] ?? "").trim();
    out.push({ meno: m[1] === "-", operatore: m[2] ? m[2].toLowerCase() : null, valore, grezzo: m[0] });
  }
  return out;
}

export function nuovaRicerca(): RicercaEmail {
  return { parole: [], escluse: [], da: [], a: [], oggetto: [], cliente: [], allegato: [] };
}

export function interpretaRicerca(q: string, oggi = new Date()): RicercaEmail {
  const r = nuovaRicerca();
  for (const p of pezzi(q)) {
    const op = p.operatore;
    const v = p.valore;
    const vMin = v.toLowerCase();
    // senza operatore, o con un operatore che non conosciamo (un orario «12:30», un indirizzo «http://…»), è testo
    const comeTesto = () => {
      const testo = (op ? p.grezzo.replace(/^-/, "") : v).replace(/^"|"$/g, "").trim();
      if (testo) (p.meno ? r.escluse : r.parole).push(testo);
    };
    if (!op) {
      comeTesto();
      continue;
    }
    if (!v) continue;
    const campo = CAMPI[op];
    if (campo) {
      r[campo].push(v);
    } else if (op === "has" || op === "ha" || op === "con") {
      if (/^(attachment|allegat[oi])$/.test(vMin)) r.conAllegati = true;
      else comeTesto();
    } else if (op === "is" || op === "stato") {
      if (/^(unread|da-leggere|daleggere|nonletta|non-letta|nuova|nuove)$/.test(vMin)) r.daLeggere = true;
      else if (/^(read|lett[ae])$/.test(vMin)) r.daLeggere = false;
      else if (/^(starred|special[ei]|stella)$/.test(vMin)) r.speciali = true;
      else comeTesto();
    } else if (OPERATORI_DATA_DAL.has(op)) {
      const d = interpretaGiorno(v, oggi);
      if (d) r.dal = d;
      else comeTesto();
    } else if (OPERATORI_DATA_AL.has(op)) {
      const d = interpretaGiorno(v, oggi);
      if (d) r.al = d;
      else comeTesto();
    } else if (op === "newer_than" || op === "ultimi") {
      const d = tempoFa(v, oggi);
      if (d) r.dal = d;
      else comeTesto();
    } else if (op === "older_than") {
      const d = tempoFa(v, oggi);
      if (d) r.al = d;
      else comeTesto();
    } else comeTesto();
  }
  return r;
}

export function ricercaVuota(r: RicercaEmail) {
  return (
    r.parole.length + r.escluse.length + r.da.length + r.a.length + r.oggetto.length + r.cliente.length + r.allegato.length === 0 &&
    !r.conAllegati &&
    r.daLeggere === undefined &&
    !r.speciali &&
    !r.dal &&
    !r.al
  );
}

function gg(d: Date) {
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
}

/** Come è stata capita la ricerca, in parole: «da rossi · con allegati · dal 01/12/2026». */
export function descriviRicerca(r: RicercaEmail): string[] {
  const out: string[] = [];
  const cita = (v: string[]) => v.map((x) => `«${x}»`).join(" e ");
  if (r.parole.length) out.push(`contiene ${cita(r.parole)}`);
  if (r.escluse.length) out.push(`senza ${cita(r.escluse)}`);
  if (r.da.length) out.push(`da ${cita(r.da)}`);
  if (r.a.length) out.push(`a ${cita(r.a)}`);
  if (r.oggetto.length) out.push(`oggetto ${cita(r.oggetto)}`);
  if (r.cliente.length) out.push(`cliente ${cita(r.cliente)}`);
  if (r.allegato.length) out.push(`allegato ${cita(r.allegato)}`);
  if (r.conAllegati) out.push("con allegati");
  if (r.daLeggere === true) out.push("da leggere");
  if (r.daLeggere === false) out.push("già lette");
  if (r.speciali) out.push("speciali");
  if (r.dal) out.push(`dal ${gg(r.dal)}`);
  if (r.al) out.push(`prima del ${gg(r.al)}`);
  return out;
}

function tra(v: string) {
  return /\s/.test(v) ? `"${v.replace(/"/g, "")}"` : v;
}

function giornoGmail(d: Date) {
  return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * Il contrario di `interpretaRicerca`: riscrive una ricerca nel testo, con gli operatori di Gmail.
 * La finestra «Opzioni di ricerca» e i filtri rapidi modificano la ricerca e la riscrivono così nel campo:
 * chi li usa vede (e impara) la stessa scrittura che conosce da Gmail.
 */
export function scriviRicerca(r: RicercaEmail): string {
  const out: string[] = [];
  for (const v of r.da) out.push(`from:${tra(v)}`);
  for (const v of r.a) out.push(`to:${tra(v)}`);
  for (const v of r.oggetto) out.push(`subject:${tra(v)}`);
  for (const v of r.cliente) out.push(`cliente:${tra(v)}`);
  for (const v of r.allegato) out.push(`filename:${tra(v)}`);
  if (r.conAllegati) out.push("has:attachment");
  if (r.daLeggere === true) out.push("is:unread");
  if (r.daLeggere === false) out.push("is:read");
  if (r.speciali) out.push("is:starred");
  if (r.dal) out.push(`after:${giornoGmail(r.dal)}`);
  if (r.al) out.push(`before:${giornoGmail(r.al)}`);
  for (const v of r.parole) out.push(tra(v));
  for (const v of r.escluse) out.push(`-${tra(v)}`);
  return out.join(" ");
}
