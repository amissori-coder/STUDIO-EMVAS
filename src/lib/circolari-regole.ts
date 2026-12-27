import PAROLE from "@/lib/circolari-parole.json";

/**
 * Regole delle circolari pubblicate sul sito dello studio, senza database né rete: come si legge una
 * circolare dal sito, quando si avvisano i clienti e con che parole.
 * Modulo puro, provato da tests/unit/circolari.test.ts.
 */

export const STATI_CIRCOLARE = {
  /** c'era già quando gli avvisi sono stati accesi, o lo studio ha scelto di non avvisare: si vede nell'area clienti e basta */
  ARCHIVIO: "Senza avviso",
  DA_CONFERMARE: "Da confermare",
  IN_ATTESA: "In partenza",
  /** gli avvisi stanno partendo: se il server si ferma a metà, riprende da chi manca */
  IN_INVIO: "Invio in corso",
  INVIATA: "Inviata",
  /** tolta dal sito o rimessa in bozza */
  RITIRATA: "Non più sul sito",
} as const;
export type StatoCircolare = keyof typeof STATI_CIRCOLARE;

/** La categoria del sito che fa partire gli avvisi. */
export const CATEGORIA_CIRCOLARI = "circolari-di-studio";
/** Tempo lasciato allo studio per correggere o ritirare una circolare appena pubblicata. */
export const MINUTI_DI_ATTESA = 15;
/** Gli avvisi partono solo di giorno: diverse circolari vengono pubblicate a tarda sera. */
export const ORA_INIZIO = 8;
export const ORA_FINE = 20;
/** Scoperta dopo tanti giorni (piattaforma spenta a lungo): non è più una novità, si chiede allo studio. */
export const GIORNI_NOVITA = 7;

const ENTITA: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", shy: "", hellip: "…", ndash: "–", mdash: "—",
  lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", laquo: "«", raquo: "»", euro: "€", deg: "°", sect: "§",
  agrave: "à", egrave: "è", eacute: "é", igrave: "ì", ograve: "ò", ugrave: "ù",
  Agrave: "À", Egrave: "È", Eacute: "É", Igrave: "Ì", Ograve: "Ò", Ugrave: "Ù",
};

function decodifica(t: string) {
  return t.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (tutto, e: string) => {
    if (e[0] !== "#") return ENTITA[e] ?? tutto;
    const n = e[1]?.toLowerCase() === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1));
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "";
  });
}

/** Testo semplice da un pezzo di HTML: niente etichette, script o entità, spazi normali. */
export function testoPulito(html: string) {
  const senza = html.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " ").replace(/<!--[\s\S]*?-->/g, " ").replace(/<[^>]*>/g, " ");
  return decodifica(senza)
    .replace(/\u00AD/g, "")
    .replace(/\s+/g, " ")
    .replace(/\s+([.,;:!?)])/g, "$1")
    .trim();
}

const parole = PAROLE as Record<string, string>;
const PAROLE_CON_APOSTROFO = new Set(["po", "mo", "va", "fa", "da", "di", "be"]);
const ACCENTI: Record<string, string> = { a: "à", e: "é", i: "ì", o: "ò", u: "ù" };

/**
 * «TASSO DI INTERESSE LEGALE» diventa «Tasso di interesse legale»; le sigle restano maiuscole. Un titolo
 * già scritto normalmente non si tocca. Serve solo per il sito di prima: in quello nuovo i titoli sono già a posto.
 */
export function titoloLeggibile(grezzo: string) {
  const t = testoPulito(grezzo);
  const lettere = t.replace(/\P{L}/gu, "");
  if (lettere.length < 5 || lettere.replace(/\P{Lu}/gu, "").length < 0.7 * lettere.length) return t;
  return t
    .replace(/\p{L}+/gu, (p) => parole[p.toLowerCase()] ?? p.toLowerCase())
    .replace(/(\p{L}+)([aeiou])[’'](?=$|[\s),.;:])/gu, (tutto, a: string, v: string) => (PAROLE_CON_APOSTROFO.has((a + v).toLowerCase()) ? tutto : a + ACCENTI[v]))
    .replace(/(?<![\p{L}])l\.\s*(?=\d)/gu, "L. ")
    .replace(/(?<![\p{L}])d\.\s?l\./gu, "D.L.")
    .replace(/(^[^\p{L}\d]*|[–—?!]\s+["“«]?)(\p{Ll})/gu, (_t, a: string, b: string) => a + b.toUpperCase());
}

export interface Pubblicazione {
  wpId: number;
  titolo: string;
  numero: number | null;
  sommario: string | null;
  link: string;
  pdf: string | null;
  pubblicataIl: Date;
}

/** Un indirizzo https (o http) dello stesso sito, altrimenti null: dal sito non si accettano rimandi altrove. */
export function indirizzoDelSito(url: unknown, sito: string): string | null {
  if (typeof url !== "string") return null;
  try {
    const u = new URL(url, sito);
    const casa = new URL(sito);
    const nudo = (h: string) => h.replace(/^www\./, "");
    if (!/^https?:$/.test(u.protocol) || nudo(u.host) !== nudo(casa.host)) return null;
    u.protocol = casa.protocol;
    u.host = casa.host;
    return u.toString();
  } catch {
    return null;
  }
}

/** Il primo PDF dell'articolo: quello del visualizzatore 3D FlipBook, altrimenti un collegamento nel testo. */
export function pdfDi(html: string, sito: string): string | null {
  const nelVisualizzatore = /window\.option_df_\d+\s*=\s*\{[\s\S]*?"source"\s*:\s*"([^"]+?\.pdf)"/i.exec(html)?.[1]?.replace(/\\\//g, "/");
  const nelTesto = /<a\b[^>]*href=["']([^"']+?\.pdf)["']/i.exec(html)?.[1];
  return indirizzoDelSito(nelVisualizzatore, sito) ?? (nelTesto ? indirizzoDelSito(decodifica(nelTesto), sito) : null);
}

/** Il numero sta nel nome del PDF («55_tasso_di_interesse.pdf») o nel riquadro del visualizzatore; mai dal testo, che cita circolari altrui. */
function numeroDi(html: string, pdf: string | null) {
  const riquadro = /id="df_\d+"[^>]*>([\s\S]*?)<\/div>/i.exec(html)?.[1] ?? "";
  const n = /\/(\d{1,3})_[^/]*\.pdf$/i.exec(pdf ?? "")?.[1] ?? /circolare\s*n?[.°\s]*(\d{1,3})\b/i.exec(testoPulito(riquadro))?.[1];
  return n ? Number(n) : null;
}

/** «La presente Circolare analizza gli effetti…» diventa «Gli effetti…»: due righe che dicono di che cosa parla. */
export function sommarioDi(html: string): string | null {
  const citazione = /<blockquote[^>]*>([\s\S]*?)<\/blockquote>/i.exec(html)?.[1];
  const primo = citazione ?? /<p\b[^>]*>([\s\S]*?)<\/p>/i.exec(html)?.[1] ?? "";
  const t = testoPulito(primo)
    .replace(/#[^\s#]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(?:con\s+)?la\s+presente\s+circolare,?\s+(?:si\s+)?(?:analizza|esamina|illustra|riepiloga|riassume|commenta|approfondisce|descrive|tratta|presenta)\b[\s,:]*/i, "");
  if (t.length < 20) return null;
  let breve = t;
  if (t.length > 260) {
    // si taglia alla fine di una voce o di una frase, se ce n'è una abbastanza avanti; altrimenti a una parola
    const inizio = t.slice(0, 260);
    const voce = Math.max(inizio.lastIndexOf("; "), inizio.lastIndexOf(". "));
    breve = voce > 120 ? `${inizio.slice(0, voce)}…` : `${inizio.replace(/[\s,;:(–-]+\S*$/, "")}…`;
  }
  return breve.charAt(0).toUpperCase() + breve.slice(1);
}

interface ArticoloWp {
  id?: unknown;
  date_gmt?: unknown;
  link?: unknown;
  title?: { rendered?: unknown };
  content?: { rendered?: unknown };
}

/** Una voce di «circolari.json», il file che il sito genera per la piattaforma; null se non è utilizzabile. */
export function leggiCircolareDelSito(grezza: unknown, sito: string): Pubblicazione | null {
  if (!grezza || typeof grezza !== "object") return null;
  const c = grezza as Record<string, unknown>;
  const link = indirizzoDelSito(c.indirizzo, sito);
  const titolo = typeof c.titolo === "string" ? c.titolo.replace(/\s+/g, " ").trim().slice(0, 300) : "";
  const data = typeof c.data === "string" ? new Date(c.data) : null;
  if (typeof c.id !== "number" || !Number.isInteger(c.id) || !link || !titolo || !data || Number.isNaN(data.getTime())) return null;
  const numero = typeof c.numero === "number" && Number.isInteger(c.numero) && c.numero > 0 && c.numero < 1000 ? c.numero : null;
  return { wpId: c.id, titolo, numero, sommario: typeof c.testo === "string" ? sommarioDi(`<p>${html(c.testo)}</p>`) : null, link, pdf: indirizzoDelSito(c.pdf, sito), pubblicataIl: data };
}

/** Un articolo come lo descrive il sito di prima, WordPress (/wp-json/wp/v2/posts), o null se non è utilizzabile. */
export function leggiArticolo(grezzo: unknown, sito: string): Pubblicazione | null {
  if (!grezzo || typeof grezzo !== "object") return null;
  const a = grezzo as ArticoloWp;
  const link = indirizzoDelSito(a.link, sito);
  const titolo = typeof a.title?.rendered === "string" ? titoloLeggibile(a.title.rendered).slice(0, 300) : "";
  const data = typeof a.date_gmt === "string" ? new Date(`${a.date_gmt}Z`) : null;
  if (typeof a.id !== "number" || !Number.isInteger(a.id) || !link || !titolo || !data || Number.isNaN(data.getTime())) return null;
  const testo = typeof a.content?.rendered === "string" ? a.content.rendered : "";
  const pdf = pdfDi(testo, sito);
  return { wpId: a.id, titolo, numero: numeroDi(testo, pdf), sommario: sommarioDi(testo), link, pdf, pubblicataIl: data };
}

/** Come entra una circolare appena trovata sul sito. `attiviDal`: quando lo studio ha acceso gli avvisi. */
export function statoIniziale(pubblicataIl: Date, attiviDal: Date, chiediConferma: boolean, adesso: Date): StatoCircolare {
  if (pubblicataIl < attiviDal) return "ARCHIVIO";
  if (chiediConferma || adesso.getTime() - pubblicataIl.getTime() > GIORNI_NOVITA * 86_400_000) return "DA_CONFERMARE";
  return "IN_ATTESA";
}

/** Quando può partire l'avviso: dopo l'attesa e solo di giorno (ora del server, che è quella italiana). */
export function partenza(vistaIl: Date): Date {
  const d = new Date(vistaIl.getTime() + MINUTI_DI_ATTESA * 60_000);
  if (d.getHours() >= ORA_FINE) d.setDate(d.getDate() + 1);
  if (d.getHours() >= ORA_FINE || d.getHours() < ORA_INIZIO) d.setHours(ORA_INIZIO, 0, 0, 0);
  return d;
}

/** È il momento di avvisare? Se l'ora buona è passata mentre la piattaforma era spenta, si aspetta comunque il giorno. */
export function oraDiAvvisare(c: { vistaIl: Date; subito: boolean }, adesso: Date) {
  if (c.subito) return true;
  const ora = adesso.getHours();
  return adesso >= partenza(c.vistaIl) && ora >= ORA_INIZIO && ora < ORA_FINE;
}

/** «oggi dalle 15:40», «domani dalle 8:00»: quando parte l'avviso di una circolare in attesa. */
export function quandoParte(vistaIl: Date, adesso: Date) {
  let d = partenza(vistaIl);
  if (d < adesso) d = partenza(new Date(adesso.getTime() - MINUTI_DI_ATTESA * 60_000)); // la sua ora è già passata: al prossimo momento buono
  const giorno = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const fra = Math.round((giorno(d) - giorno(adesso)) / 86_400_000);
  const ora = `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
  return `${fra <= 0 ? "oggi" : fra === 1 ? "domani" : `il ${d.getDate()}/${d.getMonth() + 1}`} dalle ${ora}`;
}

export function nomeCircolare(c: { numero: number | null }) {
  return c.numero ? `Circolare n. ${c.numero}` : "Nuova circolare";
}

function html(t: string) {
  return t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/**
 * L'email al cliente. Porta all'articolo sul sito, che è pubblico: per leggere la circolare non serve
 * entrare nell'area clienti. In fondo c'è sempre come non riceverne più.
 */
export function emailCircolare(
  c: Pick<Pubblicazione, "titolo" | "numero" | "sommario" | "link" | "pdf">,
  destinatario: { nome: string | null; cliente: boolean; preferenze: string | null; disiscrizione: string },
) {
  const saluto = destinatario.nome ? `Gentile ${destinatario.nome},` : "Buongiorno,";
  const perche = destinatario.cliente ? "Ricevi questa email perché sei cliente dello studio." : "Ricevi questa email perché ti sei iscritto alle comunicazioni dello studio.";
  const [comeSmettere, dove] = destinatario.preferenze ? ["Scegli quali avvisi ricevere", destinatario.preferenze] : ["Non voglio più riceverne", destinatario.disiscrizione];
  const testo = [
    saluto,
    `lo studio ha pubblicato una nuova circolare: ${c.titolo}.`,
    c.sommario,
    `Leggi la circolare: ${c.link}`,
    c.pdf && `Scarica il PDF: ${c.pdf}`,
    "Per dubbi sul tuo caso scrivici o chiamaci.",
    "Studio EMVAS",
    `--\n${perche} ${comeSmettere}: ${dove}`,
  ].filter(Boolean).join("\n\n");
  const righe = [
    `<p>${html(saluto)}</p>`,
    `<p>lo studio ha pubblicato una nuova circolare.</p>`,
    `<p style="margin:24px 0 6px;font-size:13px;color:#666666">${html(nomeCircolare(c))}</p>`,
    `<p style="margin:0 0 10px;font-size:20px;line-height:1.3;font-weight:bold;color:#05203d">${html(c.titolo)}</p>`,
    c.sommario && `<p>${html(c.sommario)}</p>`,
    `<p style="margin:22px 0"><a href="${html(c.link)}" style="display:inline-block;background:#0355a3;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 22px">Leggi la circolare</a>${c.pdf ? ` &nbsp; <a href="${html(c.pdf)}" style="color:#0355a3">Scarica il PDF</a>` : ""}</p>`,
    `<p>Per dubbi sul tuo caso scrivici o chiamaci.<br>Studio EMVAS</p>`,
    `<p style="margin-top:28px;border-top:1px solid #dddddd;padding-top:12px;font-size:12px;color:#666666">${perche} <a href="${html(dove)}" style="color:#666666">${comeSmettere}</a>.</p>`,
  ].filter(Boolean).join("\n");
  return {
    oggetto: `${nomeCircolare(c)}: ${c.titolo}`,
    testo,
    html: `<div style="max-width:560px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.55;color:#222222">\n${righe}\n</div>`,
  };
}
