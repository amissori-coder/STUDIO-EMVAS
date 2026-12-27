import { titoloLeggibile } from "@/lib/circolari-regole";

/**
 * Dal PDF di una circolare al testo dell'articolo: titoli, paragrafi, elenchi e tabelle, senza le
 * intestazioni ripetute su ogni pagina. Qui ci sono solo le regole, su parole e righe già lette:
 * il file lo apre leggi-pdf.ts. Modulo puro, provato da tests/unit/trascrizione.test.ts.
 *
 * Le regole guardano come è scritto il documento (corpo, grassetto, rientri, distanze, bordi delle
 * tabelle), non che cosa dice: quello che non si riconosce resta un paragrafo, e chi pubblica rilegge.
 */

/** Un pezzo di testo con la sua posizione; y cresce verso l'alto, come nei PDF. */
export interface Pezzo {
  testo: string;
  x: number;
  y: number;
  larghezza: number;
  corpo: number;
  grassetto: boolean;
  corsivo: boolean;
}
/** Una linea disegnata: orizzontale (y0 = y1) o verticale (x0 = x1). */
export interface Linea {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
export interface Pagina {
  larghezza: number;
  altezza: number;
  pezzi: Pezzo[];
  linee: Linea[];
}

export interface Trascrizione {
  titolo: string;
  numero: number | null;
  html: string;
  /** parole del PDF che non si ritrovano nel testo: se ce ne sono, chi pubblica va avvisato */
  mancanti: string[];
}

interface Riga {
  y: number;
  x0: number;
  x1: number;
  corpo: number;
  pezzi: Pezzo[];
}
interface Cella {
  html: string;
  colonne: number;
  righe: number;
  titolo: boolean;
}
type Blocco =
  | { tipo: "h2" | "h3" | "h4" | "p"; html: string }
  | { tipo: "li"; html: string; livello: number }
  | { tipo: "table"; colonne: number[]; righe: Cella[][]; inCima: boolean; inFondo: boolean };

const PALLINI = /^[•▪■●○◦‣·➔➢➤►✓✔❖\uF0B7\uF0A7\uF0D8–—-]\s*$/;
/** Un pallino scritto nello stesso pezzo della voce («• le rate»). I trattini no: potrebbero essere un inciso. */
const PALLINO_ATTACCATO = /^\s*([•▪■●○◦‣➔➢➤►✓✔❖\uF0B7\uF0A7\uF0D8])[\s\u00A0]+(?=\S)/;
const escape = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const vicino = (a: number, b: number, scarto: number) => Math.abs(a - b) <= scarto;

/** Alcuni PDF scambiano le lettere accentate con altri segni (le leggono con l'alfabeto dei vecchi Mac): «attivit‡», «Ë stato». */
const ACCENTI_SCAMBIATI: Record<string, string> = { "‡": "à", Ë: "è", "˘": "ù", Ú: "ò", Ï: "ì", "¿": "À", ß: "§" };
function conAccenti(pagine: Pagina[]): Pagina[] {
  const tutti = pagine.flatMap((p) => p.pezzi.map((z) => z.testo));
  if (!tutti.some((t) => /\p{L}‡/u.test(t))) return pagine; // in italiano quel segno attaccato a una parola non esiste
  const virgolette = tutti.some((t) => t.includes("«"));
  const giusto = (t: string) => {
    const u = t.replace(/[‡Ë˘ÚÏ¿ß]/g, (c) => ACCENTI_SCAMBIATI[c]!).replace(/(?<=\p{Ll})È/gu, "é");
    return virgolette ? u : u.replace(/(^|\s)»(?=\s|$)/g, "$1È");
  };
  return pagine.map((p) => ({ ...p, pezzi: p.pezzi.map((z) => ({ ...z, testo: giusto(z.testo) })) }));
}

// ---------------------------------------------------------------------------
// Righe di testo
// ---------------------------------------------------------------------------
/** I pezzi alla stessa altezza formano una riga; un esponente (più piccolo e rialzato) resta nella sua. */
function righeDi(pezzi: Pezzo[]): Riga[] {
  const pieni = pezzi.filter((p) => p.testo.trim());
  const righe: Riga[] = [];
  for (const p of [...pieni].sort((a, b) => b.corpo - a.corpo || b.y - a.y || a.x - b.x)) {
    const r = righe.find((q) => (vicino(q.y, p.y, 2) || (p.corpo < q.corpo * 0.8 && p.y > q.y && p.y - q.y < q.corpo * 0.7)) && p.x + p.larghezza > q.x0 - 400);
    if (r) {
      r.pezzi.push(p);
      r.x0 = Math.min(r.x0, p.x);
      r.x1 = Math.max(r.x1, p.x + p.larghezza);
    } else righe.push({ y: p.y, x0: p.x, x1: p.x + p.larghezza, corpo: p.corpo, pezzi: [p] });
  }
  for (const r of righe) {
    r.pezzi.sort((a, b) => a.x - b.x);
    const primo = r.pezzi[0]!;
    const m = PALLINO_ATTACCATO.exec(primo.testo);
    if (m) {
      const largo = (primo.larghezza * m[0].length) / primo.testo.length;
      r.pezzi.splice(0, 1, { ...primo, testo: m[1]!, larghezza: largo / 2 }, { ...primo, testo: primo.testo.slice(m[0].length), x: primo.x + largo, larghezza: primo.larghezza - largo });
    }
  }
  return righe.sort((a, b) => b.y - a.y);
}

interface Tratto {
  testo: string;
  grassetto: boolean;
  corsivo: boolean;
  /** il numerino di una nota, più piccolo e rialzato */
  nota?: boolean;
}

/** I pezzi di una riga uniti con gli spazi che si vedono: molti PDF non scrivono lo spazio, lo lasciano vuoto. */
function trattiDi(r: Pick<Riga, "pezzi">): Tratto[] {
  const tratti: Tratto[] = [];
  let fine: number | null = null;
  const base = r.pezzi.reduce((a, b) => (b.corpo > a.corpo ? b : a), r.pezzi[0]!);
  for (const p of r.pezzi) {
    if (p.corpo < base.corpo * 0.8 && p.y > base.y + 1 && /^\s*\d{1,2}\s*$/.test(p.testo)) {
      tratti.push({ testo: p.testo.trim(), grassetto: false, corsivo: false, nota: true });
      fine = p.x + p.larghezza;
      continue;
    }
    const stacco = fine !== null && p.x - fine > p.corpo * 0.14 ? " " : "";
    const testo = (stacco + p.testo).replace(/\u00AD/g, "").replace(/[\s\u00A0]+/g, " ");
    const ultimo = tratti.at(-1);
    if (ultimo && !ultimo.nota && ultimo.grassetto === p.grassetto && ultimo.corsivo === p.corsivo) ultimo.testo += testo;
    else tratti.push({ testo, grassetto: p.grassetto, corsivo: p.corsivo });
    fine = p.x + p.larghezza;
  }
  return tratti;
}

const testoDi = (r: Pick<Riga, "pezzi">) => trattiDi(r).filter((t) => !t.nota).map((t) => t.testo).join("").normalize("NFC").replace(/\s+/g, " ").trim();
const tuttoGrassetto = (r: Riga) => r.pezzi.every((p) => p.grassetto || !/[\p{L}\d]/u.test(p.testo));

/** Unisce le righe di un paragrafo: «ravvedi-» + «mento» torna una parola sola, «7-» + «quinquies» tiene il trattino. */
function unisci(righe: Riga[], grassettoOvvio = false): string {
  const tratti: Tratto[] = [];
  for (const r of righe) {
    const nuovi = trattiDi(r);
    const prima = tratti.at(-1);
    if (prima && nuovi[0]) {
      const inizio = nuovi[0].testo.trimStart();
      if (/\p{L}-$/u.test(prima.testo.trimEnd()) && /^\p{Ll}/u.test(inizio)) {
        prima.testo = prima.testo.trimEnd().slice(0, -1);
        nuovi[0].testo = inizio;
      } else if (/\d-$/.test(prima.testo.trimEnd())) {
        prima.testo = prima.testo.trimEnd();
        nuovi[0].testo = inizio;
      } else if (!/[\s/]$/.test(prima.testo)) prima.testo += " ";
    }
    tratti.push(...nuovi);
  }
  const uniti: Tratto[] = [];
  for (const t of tratti) {
    const u = uniti.at(-1);
    // gli spazi e la punteggiatura non cambiano stile: niente <em> aperti e chiusi per una virgola
    if (u && !u.nota && !t.nota && ((u.grassetto === t.grassetto && u.corsivo === t.corsivo) || !/[\p{L}\d]/u.test(t.testo))) u.testo += t.testo;
    else uniti.push({ ...t });
  }
  return uniti
    .map((t) => {
      const [, a, m, b] = /^(\s*)([\s\S]*?)(\s*)$/.exec(t.testo)!;
      if (!m) return t.testo;
      if (t.nota) return `<sup>${m}</sup>${b}`;
      let h = escape(m);
      if (t.corsivo) h = `<em>${h}</em>`;
      if (t.grassetto && !grassettoOvvio) h = `<strong>${h}</strong>`;
      return a + h + b;
    })
    .join("")
    .replace(/\s+/g, " ")
    .replace(/\s+([,;.:)])/g, "$1")
    .trim();
}

// ---------------------------------------------------------------------------
// Tabelle: si riconoscono dai bordi disegnati
// ---------------------------------------------------------------------------
const TOCCA = 3;

/** Raggruppa le linee che si toccano: ogni gruppo con almeno una linea in mezzo è una tabella. */
function gruppiDiLinee(linee: Linea[]): Linea[][] {
  const gruppi: Linea[][] = [];
  const tocca = (a: Linea, b: Linea) => a.x0 <= b.x1 + TOCCA && b.x0 <= a.x1 + TOCCA && a.y0 <= b.y1 + TOCCA && b.y0 <= a.y1 + TOCCA;
  for (const l of linee) {
    const vicini = gruppi.filter((g) => g.some((q) => tocca(q, l)));
    const unito = [l, ...vicini.flat()];
    for (const v of vicini) gruppi.splice(gruppi.indexOf(v), 1);
    gruppi.push(unito);
  }
  return gruppi;
}

function posizioni(valori: number[]): number[] {
  const p: number[] = [];
  for (const v of [...valori].sort((a, b) => a - b)) if (!p.length || v - p.at(-1)! > 4) p.push(v);
  return p;
}

interface Tabella {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  colonne: number[];
  righe: Cella[][];
}

function tabellaDa(gruppo: Linea[], pezzi: Pezzo[]): Tabella | null {
  const orizzontali = gruppo.filter((l) => l.y0 === l.y1);
  const verticali = gruppo.filter((l) => l.x0 === l.x1);
  if (!orizzontali.length || !verticali.length) return null;
  // anche gli estremi delle altre linee: il bordo esterno può mancare, o essere troppo spesso per sembrare una linea
  const xs = posizioni([...verticali.map((l) => l.x0), ...orizzontali.flatMap((l) => [l.x0, l.x1])]);
  const ys = posizioni([...orizzontali.map((l) => l.y0), ...verticali.flatMap((l) => [l.y0, l.y1])]).reverse(); // dall'alto
  const nc = xs.length - 1;
  const nr = ys.length - 1;
  if (nc < 1 || nr < 1 || nc * nr < 2) return null; // un riquadro intorno a un testo non è una tabella

  /** c'è un bordo che separa due caselle vicine? (basta che copra il loro punto di mezzo) */
  const bordoV = (x: number, alto: number, basso: number) => verticali.some((l) => vicino(l.x0, x, 4) && l.y0 <= (alto + basso) / 2 && l.y1 >= (alto + basso) / 2);
  const bordoO = (y: number, sx: number, dx: number) => orizzontali.some((l) => vicino(l.y0, y, 4) && l.x0 <= (sx + dx) / 2 && l.x1 >= (sx + dx) / 2);

  const presa = Array.from({ length: nr }, () => Array<boolean>(nc).fill(false));
  const righe: Cella[][] = [];
  for (let r = 0; r < nr; r++) {
    const celle: Cella[] = [];
    for (let c = 0; c < nc; c++) {
      if (presa[r]![c]) continue;
      let cc = 1;
      while (c + cc < nc && !presa[r]![c + cc] && !bordoV(xs[c + cc]!, ys[r]!, ys[r + 1]!)) cc++;
      let rr = 1;
      while (r + rr < nr && !bordoO(ys[r + rr]!, xs[c]!, xs[c + 1]!)) rr++;
      for (let i = r; i < r + rr; i++) for (let j = c; j < c + cc; j++) presa[i]![j] = true;
      const [sx, dx, alto, basso] = [xs[c]!, xs[c + cc]!, ys[r]!, ys[r + rr]!];
      const dentro = pezzi.filter((p) => {
        const mx = p.x + p.larghezza / 2;
        const my = p.y + p.corpo * 0.3;
        return mx > sx && mx < dx && my < alto && my > basso;
      });
      const testo = righeDi(dentro);
      const titolo = testo.length > 0 && testo.every(tuttoGrassetto);
      celle.push({ html: contenutoCella(testo, titolo), colonne: cc, righe: rr, titolo });
    }
    if (celle.length) righe.push(celle);
  }
  if (!righe.some((r) => r.some((c) => c.html))) return null;
  return { x0: xs[0]!, x1: xs.at(-1)!, y0: ys.at(-1)!, y1: ys[0]!, colonne: xs, righe };
}

/**
 * In una casella si va a capo solo dove comincia un'altra voce, dove c'è uno stacco vero, o prima e dopo un
 * titoletto (una riga tutta in grassetto). Le voci con il pallino diventano un elenco.
 */
function contenutoCella(righe: Riga[], titolo: boolean): string {
  const parti: { righe: Riga[]; voce: number | null; titoletto: boolean }[] = [];
  righe.forEach((r, i) => {
    const prima = righe[i - 1];
    const ora = parti.at(-1);
    const pallino = PALLINI.test(r.pezzi[0]!.testo.trim()) && r.pezzi.length > 1;
    const grassetto = !titolo && tuttoGrassetto(r);
    if (pallino) parti.push({ righe: [{ ...r, pezzi: r.pezzi.slice(1) }], voce: r.x0, titoletto: false });
    else if (
      !prima ||
      !ora ||
      prima.y - r.y > r.corpo * 1.75 ||
      (ora.voce !== null && r.x0 < ora.righe[0]!.pezzi[0]!.x - 4) || // torna al margine: l'elenco è finito
      (ora.titoletto && !grassetto) ||
      (grassetto && !ora.titoletto && /[.;:]$/.test(testoDi(prima)))
    )
      parti.push({ righe: [r], voce: null, titoletto: grassetto });
    else ora.righe.push(r);
  });
  const fatte = parti.map((p) => ({ voce: p.voce, html: unisci(p.righe, titolo) })).filter((p) => p.html);
  let out = "";
  for (let i = 0; i < fatte.length; i++) {
    if (fatte[i]!.voce === null) {
      out += (i && fatte[i - 1]!.voce === null ? "<br>" : "") + fatte[i]!.html;
      continue;
    }
    const da = i;
    while (fatte[i + 1] && fatte[i + 1]!.voce !== null) i++;
    out += componi(fatte.slice(da, i + 1).map((v) => ({ tipo: "li", html: v.html, livello: v.voce! }))).replace(/\n/g, "");
  }
  return out;
}

/** Le due metà di una casella divisa tra due pagine. */
function ricuci(a: string, b: string): string {
  if (!a || !b) return a + b;
  if (a.endsWith("</li></ul>") && b.startsWith("<ul><li>")) return a.slice(0, -5) + b.slice(4);
  if (a.endsWith("</ul>") || b.startsWith("<ul>")) return a + b;
  const continua = !/[.:;!?]$/.test(testoFinale(a)) || ABBREVIATA.test(testoFinale(a));
  return /\p{L}-$/u.test(a) && continua ? a.slice(0, -1) + b : `${a}${continua ? " " : "<br>"}${b}`;
}

const SEGUE = /^\(?segue\)?:?$/i;
/**
 * Le tabelle «argomento | testo» divise tra due pagine ripartono con «segue» o con la prima casella vuota: su
 * carta serve, sullo schermo no. La riga torna una sola; dove non si può (più colonne, un'altra tabella) al posto
 * di «segue» va l'argomento che continua. Restituisce quello che ha tolto.
 */
function senzaSegue(blocchi: Blocco[]): string[] {
  const tolti: string[] = [];
  const semplice = (r: Cella[]) => r.length === 2 && r.every((c) => c.colonne === 1 && c.righe === 1);
  let argomento = "";
  for (const b of blocchi) {
    if (b.tipo !== "table") {
      argomento = "";
      continue;
    }
    const nuove: Cella[][] = [];
    let occupate = 0; // righe in cui la prima colonna è di una casella cominciata più su
    for (const r of b.righe) {
      const c = r[0];
      if (occupate > 0 || !c) {
        occupate--;
        nuove.push(r);
        continue;
      }
      const testo = testoFinale(c.html);
      const segue = SEGUE.test(testo);
      const sopra = nuove.at(-1);
      const a = sopra?.[1]?.html ?? "";
      const spezzata = !testo && a !== "" && !/(?:[.:;!?]|<\/li><\/ul>)$/.test(a.replace(/<\/(?:em|strong)>/g, "")) && /^(?:<ul><li>)?(?:<\w+>)*[\p{Ll}\d(]/u.test(r[1]?.html ?? "");
      if (sopra && semplice(r) && semplice(sopra) && !sopra.every((x) => x.titolo) && (segue || spezzata)) {
        if (segue) tolti.push(c.html);
        nuove[nuove.length - 1] = [sopra[0]!, { ...sopra[1]!, html: ricuci(a, r[1]!.html) }];
        continue;
      }
      if (segue && argomento) c.html = `${argomento} (segue)`;
      else if (testo && !segue) argomento = c.html;
      occupate = c.righe - 1;
      nuove.push(r);
    }
    b.righe = nuove;
  }
  return tolti;
}

// ---------------------------------------------------------------------------
// Documento
// ---------------------------------------------------------------------------
/** Il corpo più usato, contando le lettere: è quello del testo normale. */
function corpoNormale(righe: Riga[]) {
  const conto = new Map<number, number>();
  for (const r of righe) for (const p of r.pezzi) if (!p.grassetto) conto.set(Math.round(p.corpo * 2) / 2, (conto.get(Math.round(p.corpo * 2) / 2) ?? 0) + p.testo.length);
  return [...conto].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 10;
}

/**
 * Fino a che distanza due righe sono dello stesso paragrafo, in proporzione al corpo. Di solito l'interlinea è
 * semplice; in un documento scritto a interlinea larga vale quella che si ripete di più.
 */
function interlinea(pagine: Riga[][], corpo: number) {
  const conto = new Map<number, number>();
  for (const righe of pagine) {
    righe.slice(1).forEach((r, i) => {
      const salto = Math.round(((righe[i]!.y - r.y) / corpo) * 20) / 20;
      if (vicino(r.corpo, corpo, 0.6) && salto > 0.9 && salto < 2.2) conto.set(salto, (conto.get(salto) ?? 0) + 1);
    });
  }
  const solita = [...conto].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 1.2;
  return Math.max(1.52, solita + 0.12);
}

/**
 * I titoli scritti tutti maiuscoli diventano minuscoli, ma sigle e nomi propri no: come si scrivono lo dice il resto del
 * documento («gli ITS», «l'Agenzia delle Entrate»).
 */
function comeNelTesto(righe: string[]) {
  const usi = new Map<string, { minuscola: number; sigla: number; nome: number }>();
  for (const riga of righe) {
    if (riga === riga.toUpperCase()) continue;
    for (const m of riga.matchAll(/\p{L}{2,}/gu)) {
      const p = m[0];
      const u = usi.get(p.toLowerCase()) ?? { minuscola: 0, sigla: 0, nome: 0 };
      if (p === p.toLowerCase()) u.minuscola++;
      else if (p === p.toUpperCase()) u.sigla++;
      else if (/[\p{Ll},]\s$/u.test(riga.slice(0, m.index)) && /^\p{Lu}\p{Ll}+$/u.test(p)) u.nome++; // dentro una frase: non è l'iniziale
      usi.set(p.toLowerCase(), u);
    }
  }
  const testo = righe.join(" ");
  const iniziale = (p: string) => p[0]!.toUpperCase() + p.slice(1);
  return (titolo: string, originale: string) => {
    if (originale !== originale.toUpperCase()) return titolo;
    return titolo
      .replace(/\p{L}{2,}/gu, (p) => {
        const u = usi.get(p.toLowerCase());
        if (p !== p.toLowerCase() || !u || u.minuscola) return p;
        return u.sigla ? p.toUpperCase() : u.nome > 1 ? iniziale(p) : p;
      })
      .replace(/(\p{Ll}{3,}) (\p{Lu}\p{Ll}+)/gu, (t, prima: string, dopo: string) => (testo.includes(`${iniziale(prima)} ${dopo}`) ? `${iniziale(prima)} ${dopo}` : t)); // «Certificazione Unica»
  };
}

const nelMargine = (r: Riga, h: number) => r.y < h * 0.08 || r.y > h * 0.93;

/** Le righe nei margini che si ripetono di pagina in pagina (a parte i numeri): intestazioni e piè di pagina. */
function ripetute(pagine: Riga[][], altezze: number[]) {
  const chiave = (r: Riga) => testoDi(r).replace(/\d+/g, "#").toLowerCase();
  const conto = new Map<string, number>();
  pagine.forEach((righe, i) => {
    for (const k of new Set(righe.filter((r) => nelMargine(r, altezze[i]!)).map(chiave))) conto.set(k, (conto.get(k) ?? 0) + 1);
  });
  return (r: Riga, h: number) => nelMargine(r, h) && ((conto.get(chiave(r)) ?? 0) > 1 || /^(pag\.?\s*)?\d{1,3}(\s*(di|\/)\s*\d{1,3})?$/i.test(testoDi(r)));
}

const NUMERAZIONE = /^(\d{1,2}(?:\.\d{1,2}){0,3})\.?\s+(?=\S)/;

function livelloTitolo(r: Riga, testo: string, corpo: number): "h2" | "h3" | "h4" | null {
  if (!tuttoGrassetto(r) || !/\p{L}{2}/u.test(testo) || /[;,]$/.test(testo)) return null;
  const numero = NUMERAZIONE.exec(testo)?.[1];
  if (numero) return numero.includes(".") ? (numero.split(".").length > 2 ? "h4" : "h3") : "h2";
  if (r.corpo > corpo * 1.15) return "h2";
  return "h4";
}

export function trascrivi(lette: Pagina[]): Trascrizione {
  const pagine = conAccenti(lette);
  const grezze = pagine.map((p) => righeDi(p.pezzi));
  const daTogliere = ripetute(grezze, pagine.map((p) => p.altezza));
  const corpo = corpoNormale(grezze.flat());
  const tuttoIlTesto = grezze.flat().map(testoDi);
  const maiuscole = comeNelTesto(tuttoIlTesto);
  const leggibile = (t: string) =>
    maiuscole(titoloLeggibile(t), t)
      .replace(/\s-\s/g, " – ")
      // categorie catastali, codici e modelli: «A/1», «F24», «N2.1», «B2C»
      .replace(/(?<![\p{L}\d/.])(?:[a-f]\/\d{1,2}|[a-z]{1,2}\d{1,3}(?:\.\d)?|b2[bcg])(?![\p{L}\d])/gu, (c) => c.toUpperCase())
      .replace(/(?<=“)(?:ristori|rilancio|milleproroghe|sostegni|aiuti|omnibus)(?=[ ”])/g, (c) => c[0]!.toUpperCase() + c.slice(1))
      .replace(/(?<= )camer(?=[ae] di commercio)/g, "Camer");
  const vicine = interlinea(grezze, corpo);
  const numero = tuttoIlTesto.map((t) => /\b(?:numero|circolare\s+n\.?)\s*(\d{1,3})\b/i.exec(t)?.[1]).find(Boolean);

  // il titolo: le righe più grandi della prima pagina, se sono davvero più grandi del testo
  const prima = (grezze[0] ?? []).filter((r) => !daTogliere(r, pagine[0]!.altezza));
  const massimo = Math.max(0, ...prima.map((r) => r.corpo));
  const delTitolo = massimo >= corpo * 1.4 ? new Set(prima.filter((r) => r.corpo >= massimo * 0.9)) : new Set<Riga>();
  const titolo = [...delTitolo].map(testoDi).join(" ").replace(/\s+/g, " ").trim();

  const blocchi: Blocco[] = [];
  const attese: string[] = []; // tutto quello che deve ritrovarsi nel risultato
  const ripetizioni: string[] = []; // e quello che si è tolto apposta
  pagine.forEach((pagina, n) => {
    const tabelle = gruppiDiLinee(pagina.linee)
      .map((g) => tabellaDa(g, pagina.pezzi))
      .filter((t): t is Tabella => t !== null);
    const inTabella = (p: Pezzo) => tabelle.some((t) => p.x + p.larghezza / 2 > t.x0 && p.x + p.larghezza / 2 < t.x1 && p.y + p.corpo * 0.3 > t.y0 && p.y + p.corpo * 0.3 < t.y1);
    // in copertina (una prima pagina col solo titolo) i margini non hanno testo della circolare
    const copertina = n === 0 && delTitolo.size > 0;
    const fuori = (r: Riga) => daTogliere(r, pagina.altezza) || (copertina && (nelMargine(r, pagina.altezza) || [...delTitolo].some((t) => vicino(t.y, r.y, 1))));
    const righe = righeDi(pagina.pezzi.filter((p) => !inTabella(p))).filter((r) => !fuori(r));
    attese.push(...righe.map((r) => (tuttoGrassetto(r) ? testoDi(r).replace(NUMERAZIONE, "") : testoDi(r))), ...pagina.pezzi.filter(inTabella).map((p) => p.testo));
    const cose = [...righe.map((r) => ({ y: r.y, r, t: null })), ...tabelle.map((t) => ({ y: t.y1, r: null, t }))].sort((a, b) => b.y - a.y);
    const primaTabella = cose[0]?.t;
    const ultimaTabella = cose.at(-1)?.t;

    let aperto: { tipo: "h2" | "h3" | "h4" | "p" | "li"; righe: Riga[]; livello: number } | null = null;
    const chiudi = () => {
      if (!aperto) return;
      const a = aperto;
      aperto = null;
      if (a.tipo === "p" || a.tipo === "li") {
        const html = unisci(a.righe);
        if (!html) return;
        // la frase continua: dalla pagina prima, oppure dopo uno stacco che non era una fine
        const u = blocchi.at(-1);
        const dallaPaginaPrima = a.righe[0] === righe[0] && n > 0;
        const fin = u && "html" in u ? testoFinale(u.html) : "";
        const sospesa = ABBREVIATA.test(fin); // «…di cui all'art.» non è la fine della frase
        if (a.tipo === "p" && u && (u.tipo === "p" || u.tipo === "li") && (sospesa || !/[.:;!?”»)]$/.test(fin)) && (dallaPaginaPrima || sospesa ? /^[^A-Z•]/ : /^\p{Ll}[\p{L}’']/u).test(testoFinale(html))) {
          u.html = /\p{L}-$/u.test(u.html) ? u.html.slice(0, -1) + html : /\d-$/.test(u.html) ? u.html + html : `${u.html} ${html}`;
          return;
        }
        blocchi.push(a.tipo === "p" ? { tipo: "p", html } : { tipo: "li", html, livello: a.livello });
        return;
      }
      const t = a.righe.map(testoDi).reduce((s, x) => (/\p{L}-$/u.test(s) ? s.slice(0, -1) + x : `${s} ${x}`));
      const senza = leggibile(t.replace(NUMERAZIONE, ""));
      if (senza) blocchi.push({ tipo: a.tipo, html: escape(senza) });
    };

    let precedente: Riga | null = null;
    for (const { r, t } of cose) {
      if (t) {
        chiudi();
        precedente = null;
        const u = blocchi.at(-1);
        const continua = t === primaTabella && u?.tipo === "table" && u.inFondo && u.colonne.length === t.colonne.length && u.colonne.every((x, i) => vicino(x, t.colonne[i]!, 4));
        if (continua) {
          // le righe di titoli ripetute in cima alla nuova pagina non servono due volte
          let stesse = 0;
          while (stesse < t.righe.length && JSON.stringify(u.righe[stesse]) === JSON.stringify(t.righe[stesse])) stesse++;
          ripetizioni.push(...t.righe.slice(0, stesse).flatMap((riga) => riga.map((c) => c.html)));
          u.righe.push(...t.righe.slice(stesse));
          u.inFondo = t === ultimaTabella;
        } else blocchi.push({ tipo: "table", colonne: t.colonne, righe: t.righe, inCima: t === primaTabella, inFondo: t === ultimaTabella });
        continue;
      }
      const testo = testoDi(r);
      const salto: number = precedente ? precedente.y - r.y : Infinity;
      const pallino = PALLINI.test(r.pezzi[0]!.testo.trim()) && r.pezzi.length > 1;
      const titoloQui = pallino ? null : livelloTitolo(r, testo, corpo);
      const attaccata = salto < r.corpo * vicine;
      const ora = aperto as { tipo: string; righe: Riga[]; livello: number } | null;
      if (pallino) {
        chiudi();
        aperto = { tipo: "li", righe: [{ ...r, pezzi: r.pezzi.slice(1) }], livello: r.x0 };
      } else if (titoloQui) {
        // un titolo su due righe: stesso corpo, attaccate, e la seconda non ricomincia con un numero
        if (ora && /^h/.test(ora.tipo) && attaccata && vicino(ora.righe.at(-1)!.corpo, r.corpo, 0.3) && !NUMERAZIONE.test(testo)) ora.righe.push(r);
        else {
          chiudi();
          aperto = { tipo: titoloQui, righe: [r], livello: 0 };
        }
      } else if (ora && !/^h/.test(ora.tipo) && attaccata) ora.righe.push(r);
      else {
        chiudi();
        aperto = { tipo: "p", righe: [r], livello: 0 };
      }
      precedente = r;
    }
    chiudi();
  });

  ripetizioni.push(...senzaSegue(blocchi));
  const html = conFrazioni(componi(blocchi)).normalize("NFC"); // «e» e accento separati tornano una lettera sola
  return { titolo: leggibile(titolo), numero: numero ? Number(numero) : null, html, mancanti: paroleMancanti(attese, [html, ...ripetizioni].join(" ")) };
}

/**
 * Il controllo di fine lavoro: ogni parola e ogni cifra del PDF deve esserci anche nel testo prodotto,
 * tante volte quante nel PDF. Le parole spezzate a fine riga si confrontano senza trattino, a pezzi.
 */
function paroleMancanti(attese: string[], html: string): string[] {
  const parole = (t: string) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f\u00AD]/g, "").match(/[\p{L}\d]{2,}/gu) ?? [];
  const testo = html.replace(/<\/?(em|strong)>/g, "").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&");
  const conto = new Map<string, number>();
  for (const p of parole(testo)) conto.set(p, (conto.get(p) ?? 0) + 1);
  const tutto = parole(testo).join(" ");
  const mancanti: string[] = [];
  for (const p of attese.flatMap(parole)) {
    const n = conto.get(p) ?? 0;
    if (n > 0) conto.set(p, n - 1);
    else if (!tutto.includes(p)) mancanti.push(p); // compresa in una parola ricomposta («mento» in «ravvedimento») va bene
    else if (/\d/.test(p)) mancanti.push(p); // ma le cifre devono tornare tutte
  }
  return mancanti;
}

/**
 * Le frazioni scritte su due piani perdono il posto quando il PDF diventa testo: «105 VC = RC × × M 100».
 * Il doppio × (che da solo non esiste) dice dov'era la frazione: «VC = RC × 105/100 × M».
 */
export const conFrazioni = (html: string) =>
  html
    .replace(/(\d+) (\p{L}{1,4} = [^<=]{1,40}? ×) × ([\p{L}\d.,]+) (\d+)(?=<|\s|$)/gu, "$2 $1/$4 × $3")
    .replace(/(\p{L}{1,4} = \p{L}{1,4} × )(\d+)( × \p{L}{1,3}) (\d+)(?=(?:<\/em>)? dove:)/gu, "$1$2/$4$3");

const testoFinale = (html: string) => html.replace(/<sup>.*?<\/sup>|<[^>]+>/g, "").trim();
const ABBREVIATA = /(?:^|[\s(’'])(?:artt?|co|nn?|lett|ss|pag|L|DL|DLgs|D\.Lgs|DPR|DM|es|cfr|circ|ris)\.$/;

function componi(blocchi: Blocco[]): string {
  const out: string[] = [];
  let aperti: number[] = []; // rientri degli elenchi aperti
  const chiudiFino = (x: number | null) => {
    while (aperti.length && (x === null || aperti.at(-1)! > x + 6)) {
      out.push("</li></ul>");
      aperti = aperti.slice(0, -1);
    }
  };
  for (const b of blocchi) {
    if (b.tipo === "li") {
      chiudiFino(b.livello);
      if (!aperti.length || b.livello > aperti.at(-1)! + 6) {
        out.push("<ul>");
        aperti = [...aperti, b.livello];
      } else out.push("</li>");
      out.push(`<li>${b.html}`);
      continue;
    }
    chiudiFino(null);
    if (b.tipo !== "table") {
      out.push(`<${b.tipo}>${b.html}</${b.tipo}>`);
      continue;
    }
    const righe = b.righe.map(
      (r) =>
        `<tr>${r
          .map((c) => {
            const t = c.titolo ? "th" : "td";
            return `<${t}${c.colonne > 1 ? ` colspan="${c.colonne}"` : ""}${c.righe > 1 ? ` rowspan="${c.righe}"` : ""}>${c.html}</${t}>`;
          })
          .join("")}</tr>`,
    );
    out.push(`<table><tbody>${righe.join("")}</tbody></table>`);
  }
  chiudiFino(null);
  return out.join("\n").replace(/\n<\/li>/g, "</li>").replace(/<\/li>\n<\/li><\/ul>/g, "</li></ul></li></ul>");
}
