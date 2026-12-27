import { decodeHtmlEntities } from "@/lib/html-sanitize";

/**
 * Il testo di una circolare preparata nella piattaforma: quali elementi può contenere (gli stessi che produce
 * la trascrizione e che i pulsanti dell'editor sanno fare) e come diventa un articolo del sito. Modulo puro,
 * provato da tests/unit/circolari-testo.test.ts.
 */

const h = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** Le entità si riscrivono una sola volta, così il testo che entra e quello che esce sono sempre nella stessa forma. */
const normale = (t: string) => h(decodeHtmlEntities(t.replace(/&(shy|#173);/g, ""))).replace(/&quot;/g, '"').replace(/\u00AD/g, "");

const BLOCCHI = new Set(["h2", "h3", "h4", "p", "ul", "ol", "li", "table", "tbody", "tr", "th", "td"]);
const IN_RIGA = new Set(["strong", "em", "a", "sup"]);
const EQUIVALENTI: Record<string, string> = { b: "strong", i: "em", h1: "h2", h5: "h4", h6: "h4", div: "p", section: "p", article: "p", blockquote: "p", pre: "p" };
const CON_CONTENUTO_DA_BUTTARE = /<(script|style|template|noscript|iframe|object|svg|math|head|title|textarea|select)\b[\s\S]*?(?:<\/\1\s*>|$)/gi;
/** In quali elementi può stare: fuori posto si scioglie, tenendo il testo. */
const DENTRO: Record<string, string[]> = { li: ["ul", "ol"], tbody: ["table"], tr: ["tbody", "table"], th: ["tr"], td: ["tr"] };

function attributi(nome: string, grezzi: string) {
  const v = (n: string) => new RegExp(`(?:^|\\s)${n}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, "i").exec(grezzi)?.slice(1).find((x) => x !== undefined);
  if (nome === "td" || nome === "th") {
    return ["colspan", "rowspan"].map((a) => [a, Number(v(a))] as const).filter(([, n]) => Number.isInteger(n) && n > 1 && n <= 50).map(([a, n]) => ` ${a}="${n}"`).join("");
  }
  if (nome === "a") {
    const href = decodeHtmlEntities(v("href") ?? "").trim();
    return /^(https?:\/\/|mailto:)[^\s<>"]+$/i.test(href) ? ` href="${h(href)}"` : null;
  }
  return "";
}

/**
 * Tiene solo titoli, paragrafi, elenchi, tabelle, grassetto, corsivo e collegamenti; tutto il resto si scioglie
 * nel suo testo. Quello che esce è sempre ben formato, perché si ricostruisce da capo invece di togliere pezzi.
 */
export function pulisciTesto(html: string): string {
  const out: string[] = [];
  const aperti: string[] = [];
  const dentro = (nomi: string[]) => aperti.some((a) => nomi.includes(a));
  const chiudiFino = (nome: string) => {
    while (aperti.length) {
      const a = aperti.pop()!;
      out.push(`</${a}>`);
      if (a === nome) return;
    }
  };
  const TESTO = ["h2", "h3", "h4", "p", "li", "td", "th"];
  const scrivi = (t: string) => {
    if (!t) return;
    if (!dentro(TESTO)) {
      if (!t.trim() || dentro(["ul", "ol", "table"])) return; // spazi fra un blocco e l'altro
      aperti.push("p");
      out.push("<p>");
    }
    out.push(t);
  };

  const pulito = html.replace(/<!--[\s\S]*?(?:-->|$)/g, "").replace(CON_CONTENUTO_DA_BUTTARE, "");
  for (const [, chiude, grezzo, attr, testo] of pulito.matchAll(/<(\/?)([a-z][a-z0-9]*)\b((?:"[^"]*"|'[^']*'|[^'">])*)>|([^<]+|<)/gi)) {
    if (testo !== undefined) {
      scrivi(normale(testo).replace(/[\s\u00A0]+/g, " "));
      continue;
    }
    const nome = EQUIVALENTI[grezzo.toLowerCase()] ?? grezzo.toLowerCase();
    if (nome === "br") {
      if (!chiude) scrivi("<br>");
      continue;
    }
    if (!BLOCCHI.has(nome) && !IN_RIGA.has(nome)) continue;
    if (chiude) {
      // una chiusura non può uscire dalla cella, dalla voce o dal paragrafo in cui si trova
      const posto = aperti.lastIndexOf(nome);
      const barriera = Math.max(...["td", "th", "li", "table"].filter((b) => b !== nome).map((b) => aperti.lastIndexOf(b)));
      if (posto >= 0 && (posto > barriera || nome !== "p")) chiudiFino(nome);
      continue;
    }
    const a = attributi(nome, attr);
    if (a === null) continue;
    if (IN_RIGA.has(nome)) {
      if (dentro([nome])) continue;
      if (!dentro(TESTO)) scrivi("\u200B"); // apre il paragrafo; il segnaposto si toglie alla fine
      if (!dentro(TESTO)) continue;
    } else {
      if (DENTRO[nome] && !DENTRO[nome].includes(aperti.filter((x) => !IN_RIGA.has(x)).at(-1) ?? "")) {
        // «<li>» dopo una voce non chiusa, «<td>» dopo una cella non chiusa: la precedente finisce qui
        const genitore = [...aperti].reverse().find((x) => DENTRO[nome].includes(x));
        if (!genitore) {
          if (nome === "li" || nome === "td" || nome === "th") scrivi(" ");
          continue;
        }
        while (aperti.at(-1) !== genitore) out.push(`</${aperti.pop()}>`);
      }
      if (["h2", "h3", "h4", "p"].includes(nome)) {
        if (dentro(["li", "td", "th"])) {
          // in una voce o in una cella i paragrafi diventano a capo
          if (!/(<(li|td|th)[^>]*>|<br>)$/.test(out.join("").slice(-40))) scrivi("<br>");
          continue;
        }
        while (aperti.length) out.push(`</${aperti.pop()}>`);
      } else if ((nome === "ul" || nome === "ol") && aperti.at(-1) !== undefined && ["ul", "ol"].includes(aperti.at(-1)!)) {
        continue; // un elenco dentro un altro sta in una voce
      } else if (["ul", "ol", "table"].includes(nome)) {
        while (aperti.length && (["h2", "h3", "h4", "p"].includes(aperti.at(-1)!) || IN_RIGA.has(aperti.at(-1)!))) out.push(`</${aperti.pop()}>`);
        if (nome === "table" && aperti.length) continue; // niente tabelle dentro voci o altre tabelle
      }
    }
    aperti.push(nome);
    out.push(`<${nome}${a}>`);
  }
  while (aperti.length) out.push(`</${aperti.pop()}>`);

  let r = out.join("").replace(/\u200B/g, "");
  for (let prima = ""; prima !== r; ) {
    prima = r;
    r = r
      .replace(/<(strong|em|a|sup|p|h2|h3|h4|li|ul|ol|tr|tbody|table)(?: [^>]*)?>\s*<\/\1>/g, "")
      .replace(/<(p|h2|h3|h4|li|td|th)((?: [^>]*)?)>(?:\s|<br>)+/g, "<$1$2>")
      .replace(/(?:\s|<br>)+<\/(p|h2|h3|h4|li|td|th)>/g, "</$1>");
  }
  // un paragrafo o un elenco per riga: chi apre il file dell'articolo trova un testo leggibile
  return r.replace(/(<\/(?:h2|h3|h4|p|table)>|<\/(?:ul|ol)>(?=<(?:h2|h3|h4|p|ul|ol|table)>))/g, "$1\n").trim();
}

/** Il primo paragrafo di testo, da proporre come introduzione se la circolare è breve; altrimenti la lascia scrivere allo studio. */
export function introduzioneProposta(html: string): string {
  const p = [...html.matchAll(/<p>([\s\S]*?)<\/p>/g)].map((m) => decodeHtmlEntities(m[1].replace(/<[^>]+>/g, "")).trim()).find((t) => t.length >= 60);
  if (!p) return "";
  if (p.length <= 300) return p.replace(/[:;,]$/, ".");
  const fine = p.slice(0, 300).lastIndexOf(". ");
  return fine > 80 ? p.slice(0, fine + 1) : `${p.slice(0, 280).replace(/[\s,;:(–-]+\S*$/, "")}…`;
}

/** La parte finale dell'indirizzo della pagina: poche parole, quelle che si cercano. */
export function indirizzoArticolo(titolo: string) {
  const VUOTE = new Set("il lo la i gli le l un uno una di a da in con su per tra fra del dello della dei degli delle dell al allo alla ai agli alle all dal dalla dallo dai dagli dalle dall nel nella nello nei negli nelle nell sul sulla sullo sui sulle sugli sull e ed o od che c d s".split(" "));
  const parole = titolo.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/(\d)[.,](?=\d)/g, "$1-").split(/[^a-z0-9]+/).filter((p) => p && !VUOTE.has(p));
  let s = "";
  for (const p of parole) {
    if (s.length + p.length > 70) break;
    s += (s ? "-" : "") + p;
  }
  return s || "circolare";
}

export function nomeFilePdf(numero: number | null, titolo: string) {
  return `${numero ? `${numero}_` : ""}${indirizzoArticolo(titolo).replace(/-/g, "_")}.pdf`;
}

/**
 * Il file di un articolo nell'archivio del sito (il formato è spiegato in sito/README.md): qualche riga di dati,
 * l'introduzione e il testo. Il PDF è uno dei dati: il riquadro per scaricarlo lo mette il sito.
 */
export function fileArticolo(b: { titolo: string; numero: number | null; introduzione: string; html: string }, a: { id: number; data: Date; modificato: Date | null; pdf: string; riassunto: string }) {
  const riga = (t: string) => t.replace(/\s+/g, " ").trim();
  const dati = [
    ["titolo", riga(b.titolo)],
    ["data", oraDiRoma(a.data)],
    ["modificato", a.modificato ? oraDiRoma(a.modificato) : ""],
    ["numero", b.numero?.toString() ?? ""],
    ["categorie", "circolari-di-studio"],
    ["pdf", `${a.pdf} | ${b.numero ? `Circolare n. ${b.numero}` : "La circolare in PDF"}`],
    ["riassunto", riga(a.riassunto)],
    ["id", String(a.id)],
  ].filter(([, v]) => v);
  return `---\n${dati.map(([k, v]) => `${k}: ${v}`).join("\n")}\n---\n<!-- sommario -->\n<p>${h(riga(b.introduzione))}</p>\n<!-- testo -->\n${pulisciTesto(b.html)}\n`;
}

/** «2026-12-27 18:04», come le date degli articoli del sito. */
export function oraDiRoma(d: Date) {
  return d.toLocaleString("sv-SE", { timeZone: "Europe/Rome" }).slice(0, 16);
}
