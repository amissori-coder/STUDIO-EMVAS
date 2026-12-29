import { z } from "zod";
import { PERIODICITA_IVA, REGIMI_FISCALI, TIPI_SOGGETTO } from "@/lib/constants";

/**
 * Regole dei contatti, senza database né rete: come si uniscono clienti, referenti, accessi al portale e
 * iscritti al sito in un'unica rubrica (una persona = un indirizzo email), chi rientra in un filtro, a chi si
 * può scrivere e com'è fatta l'email. Modulo puro, provato da tests/unit/contatti.test.ts.
 */

export const ISCRIZIONI = {
  ISCRITTO: "Iscritto",
  DISISCRITTO: "Non vuole email",
  ERRATA: "Indirizzo che non riceve",
} as const;
export type Iscrizione = keyof typeof ISCRIZIONI;

export const TIPI_COMUNICAZIONE = {
  /** novità, scadenze, inviti: a clienti e iscritti, mai a chi ha chiesto di non riceverne */
  INFORMATIVA: "Informativa",
  /** riguarda il rapporto con lo studio (chiusure, documenti da portare): solo clienti, anche se non vogliono le informative */
  SERVIZIO: "Di servizio",
} as const;
export type TipoComunicazione = keyof typeof TIPI_COMUNICAZIONE;

export const STATI_COMUNICAZIONE = {
  BOZZA: "Bozza",
  PROGRAMMATA: "Programmata",
  IN_INVIO: "Invio in corso",
  INVIATA: "Inviata",
  ANNULLATA: "Interrotta",
} as const;
export type StatoComunicazione = keyof typeof STATI_COMUNICAZIONE;

const EMAIL = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/;
/** L'indirizzo in forma unica, o null se non è un indirizzo a cui si può scrivere. */
export function emailValida(e: string | null | undefined): string | null {
  const t = (e ?? "").trim().toLowerCase();
  return t.length <= 254 && EMAIL.test(t) ? t : null;
}

// ---------------------------------------------------------------------------
// Rubrica
// ---------------------------------------------------------------------------
export interface ClienteBreve {
  id: string;
  denominazione: string;
  attivo: boolean;
  tipoSoggetto: string;
  regimeFiscale: string;
  periodicitaIva: string;
  haDipendenti: boolean;
  referenteId: string | null;
}
export interface CategoriaBreve {
  id: string;
  nome: string;
}
export interface DatiRubrica {
  clienti: (ClienteBreve & { email: string | null; telefono: string | null })[];
  referenti: { clientId: string; nome: string; email: string | null; telefono: string | null }[];
  accessi: { nome: string; email: string; clientIds: string[] }[];
  contatti: {
    id: string;
    email: string;
    nome: string | null;
    azienda: string | null;
    telefono: string | null;
    origine: string;
    iscrizione: string | null;
    iscrittoIl: Date | null;
    disiscrittoIl: Date | null;
    categorie: CategoriaBreve[];
  }[];
}

export interface Persona {
  email: string;
  nome: string;
  /** il nome è di una persona o di un'azienda (non ricavato dall'indirizzo): si può usare in un saluto */
  nomeVero: boolean;
  azienda: string | null;
  telefono: string | null;
  contattoId: string | null;
  iscrizione: Iscrizione | null;
  iscrittoIl: Date | null;
  disiscrittoIl: Date | null;
  clienti: ClienteBreve[];
  clienteAttivo: boolean;
  /** può entrare nell'area clienti */
  accesso: boolean;
  categorie: CategoriaBreve[];
}

export function unisciRubrica(d: DatiRubrica): Persona[] {
  const persone = new Map<string, Persona>();
  const forze = new Map<string, number>(); // quanto è buono il nome che si ha già
  const clientePerId = new Map(d.clienti.map((c) => [c.id, c]));
  const breve = ({ id, denominazione, attivo, tipoSoggetto, regimeFiscale, periodicitaIva, haDipendenti, referenteId }: ClienteBreve): ClienteBreve => ({ id, denominazione, attivo, tipoSoggetto, regimeFiscale, periodicitaIva, haDipendenti, referenteId });

  /** `forza`: fra più nomi per lo stesso indirizzo vince quello della persona su quello dell'azienda */
  const metti = (grezza: string | null, nome: string | null, forza: number, telefono: string | null): Persona | null => {
    const email = emailValida(grezza);
    if (!email) return null;
    let p = persone.get(email);
    if (!p) {
      p = { email, nome: email, nomeVero: false, azienda: null, telefono: null, contattoId: null, iscrizione: null, iscrittoIl: null, disiscrittoIl: null, clienti: [], clienteAttivo: false, accesso: false, categorie: [] };
      persone.set(email, p);
    }
    if (nome?.trim() && forza > (forze.get(email) ?? 0)) {
      p.nome = nome.trim();
      p.nomeVero = true;
      forze.set(email, forza);
    }
    p.telefono ??= telefono;
    return p;
  };
  const collega = (p: Persona | null, clientId: string) => {
    const c = clientePerId.get(clientId);
    if (!p || !c || p.clienti.some((x) => x.id === clientId)) return;
    p.clienti.push(breve(c));
    p.clienteAttivo ||= c.attivo;
  };

  for (const c of d.clienti) collega(metti(c.email, c.denominazione, 1, c.telefono), c.id);
  for (const r of d.referenti) collega(metti(r.email, r.nome, 3, r.telefono), r.clientId);
  for (const a of d.accessi) {
    const p = metti(a.email, a.nome, 4, null);
    if (p) p.accesso = true;
    for (const id of a.clientIds) collega(p, id);
  }
  for (const c of d.contatti) {
    const email = emailValida(c.email);
    // le annotazioni su qualcuno che nel frattempo non è più in anagrafica non fanno un contatto
    if (!email || (c.origine === "STUDIO" && !c.iscrizione && !persone.has(email))) continue;
    const p = metti(email, c.nome, 2, c.telefono)!;
    p.contattoId = c.id;
    p.azienda = c.azienda;
    p.iscrizione = c.iscrizione && c.iscrizione in ISCRIZIONI ? (c.iscrizione as Iscrizione) : null;
    p.iscrittoIl = c.iscrittoIl;
    p.disiscrittoIl = c.disiscrittoIl;
    p.categorie = [...c.categorie].sort((a, b) => a.nome.localeCompare(b.nome, "it"));
  }
  return [...persone.values()].sort((a, b) => Number(b.nomeVero) - Number(a.nomeVero) || a.nome.localeCompare(b.nome, "it") || a.email.localeCompare(b.email));
}

// ---------------------------------------------------------------------------
// Filtro
// ---------------------------------------------------------------------------
export const GRUPPI_CONTATTI = {
  tutti: "Tutti",
  clienti: "Clienti",
  iscritti: "Iscritti",
  altri: "Altri",
} as const;
export type GruppoContatti = keyof typeof GRUPPI_CONTATTI;

const chiave = <T extends object>(o: T) => z.string().refine((v): v is Extract<keyof T, string> => Object.hasOwn(o, v)).optional().catch(undefined);

/** Il filtro si salva con la comunicazione e si applica di nuovo al momento dell'invio. */
export const filtroSchema = z.object({
  chi: z.enum(["tutti", "clienti", "iscritti", "altri"]).catch("tutti"),
  /** basta averne una */
  categorie: z.array(z.string().min(1).max(64)).max(50).catch([]),
  // caratteristiche del cliente: valgono solo per chi è cliente
  tipo: chiave(TIPI_SOGGETTO),
  regime: chiave(REGIMI_FISCALI),
  iva: chiave(PERIODICITA_IVA),
  dipendenti: z.boolean().optional().catch(undefined),
  referente: z.string().max(64).optional().catch(undefined),
});
export type FiltroContatti = z.infer<typeof filtroSchema>;
export const FILTRO_TUTTI: FiltroContatti = { chi: "tutti", categorie: [] };

export function leggiFiltro(json: string): FiltroContatti {
  try {
    return filtroSchema.parse(JSON.parse(json));
  } catch {
    // un filtro illeggibile non deve mai diventare «tutti»
    return { chi: "altri", categorie: ["-"] };
  }
}

type Parametri = Record<string, string | string[] | undefined>;
/** Dalla barra degli indirizzi al filtro, e ritorno: l'elenco dei contatti e la pagina di scrittura usano lo stesso. */
export function filtroDaParametri(sp: Parametri): FiltroContatti {
  const uno = (k: string) => (typeof sp[k] === "string" && sp[k] ? (sp[k] as string) : undefined);
  const categorie = ([] as string[]).concat(sp.categoria ?? []).filter(Boolean);
  const f = filtroSchema.parse({ chi: uno("chi") ?? "tutti", categorie, tipo: uno("tipo"), regime: uno("regime"), iva: uno("iva"), dipendenti: uno("dipendenti") === "1" ? true : undefined, referente: uno("referente") });
  return f.chi === "clienti" ? f : { chi: f.chi, categorie: f.categorie };
}
export function parametriDaFiltro(f: FiltroContatti): URLSearchParams {
  const p = new URLSearchParams();
  if (f.chi !== "tutti") p.set("chi", f.chi);
  for (const c of f.categorie) p.append("categoria", c);
  for (const k of ["tipo", "regime", "iva", "referente"] as const) if (f[k]) p.set(k, f[k]);
  if (f.dipendenti) p.set("dipendenti", "1");
  return p;
}

export function rientra(p: Persona, f: FiltroContatti): boolean {
  if (f.chi === "clienti" && !p.clienteAttivo) return false;
  if (f.chi === "iscritti" && p.iscrizione !== "ISCRITTO") return false;
  if (f.chi === "altri" && (p.clienteAttivo || p.iscrizione === "ISCRITTO")) return false;
  if (f.categorie.length && !p.categorie.some((c) => f.categorie.includes(c.id))) return false;
  if (!f.tipo && !f.regime && !f.iva && !f.dipendenti && !f.referente) return true;
  // le caratteristiche devono valere insieme per uno stesso cliente: chi segue due aziende non le somma
  return p.clienti.some(
    (c) =>
      c.attivo &&
      (!f.tipo || c.tipoSoggetto === f.tipo) &&
      (!f.regime || c.regimeFiscale === f.regime) &&
      (!f.iva || c.periodicitaIva === f.iva) &&
      (!f.dipendenti || c.haDipendenti) &&
      (!f.referente || c.referenteId === f.referente),
  );
}

/** «Clienti · Contabilità ordinaria · categoria Ristoratori»: il filtro in parole. */
export function descriviFiltro(f: FiltroContatti, nomi: { categorie: Map<string, string>; referenti: Map<string, string> }): string {
  const parti: string[] = [f.chi === "tutti" ? "Clienti e iscritti" : f.chi === "altri" ? "Altri contatti" : GRUPPI_CONTATTI[f.chi]];
  if (f.tipo) parti.push(TIPI_SOGGETTO[f.tipo]);
  if (f.regime) parti.push(REGIMI_FISCALI[f.regime]);
  if (f.iva) parti.push(`IVA ${PERIODICITA_IVA[f.iva].toLowerCase()}`);
  if (f.dipendenti) parti.push("con dipendenti");
  if (f.referente) parti.push(`seguiti da ${nomi.referenti.get(f.referente) ?? "un collaboratore che non c'è più"}`);
  if (f.categorie.length) parti.push(`${f.categorie.length === 1 ? "categoria" : "categorie"} ${f.categorie.map((c) => nomi.categorie.get(c) ?? "eliminata").join(" o ")}`);
  return parti.join(" · ");
}

export type MotivoEsclusione = "DISISCRITTO" | "ERRATA" | "SENZA_CONSENSO" | "NON_CLIENTE";
/**
 * Si può scrivere a questa persona? null = sì. Le informative vanno ai clienti attivi e a chi si è iscritto;
 * chi ha chiesto di non riceverne resta fuori sempre. Quelle di servizio solo ai clienti, comunque.
 */
export function perCuiNo(p: Pick<Persona, "clienteAttivo" | "iscrizione">, tipo: TipoComunicazione): MotivoEsclusione | null {
  if (p.iscrizione === "ERRATA") return "ERRATA";
  if (tipo === "SERVIZIO") return p.clienteAttivo ? null : "NON_CLIENTE";
  if (p.iscrizione === "DISISCRITTO") return "DISISCRITTO";
  return p.clienteAttivo || p.iscrizione === "ISCRITTO" ? null : "SENZA_CONSENSO";
}

// ---------------------------------------------------------------------------
// Email
// ---------------------------------------------------------------------------
const h = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** {nome} diventa il nome; se non lo si conosce, «Gentile {nome},» diventa «Buongiorno,». */
export function conNome(testo: string, nome: string | null) {
  if (nome) return testo.replaceAll("{nome}", nome);
  return testo.replace(/\b(?:Gentile|Gentilissim[oa]|Egregio|Car[oa]|Ciao|Buongiorno|Salve)\s+\{nome\}/gi, "Buongiorno").replace(/\s*\{nome\}/g, "");
}

function rigaHtml(t: string) {
  // prima i collegamenti, sul testo com'è scritto; poi il grassetto fra **asterischi**
  return t
    .split(/(https?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]])/g)
    .map((p, i) => (i % 2 ? `<a href="${h(p)}" style="color:#0355a3">${h(p)}</a>` : h(p).replace(/\*\*(\S(?:[^*]*\S)?)\*\*/g, "<strong>$1</strong>")))
    .join("");
}

/** Il testo scritto dallo studio in HTML: righe vuote = paragrafi, «- » = elenco, **grassetto**, indirizzi cliccabili. */
export function testoInHtml(testo: string) {
  const out: string[] = [];
  for (const blocco of testo.replace(/\r\n?/g, "\n").trim().split(/\n\s*\n/)) {
    let righe: string[] = [];
    let voci: string[] = [];
    const scarica = () => {
      if (righe.length) out.push(`<p>${righe.map(rigaHtml).join("<br>")}</p>`);
      if (voci.length) out.push(`<ul>${voci.map((v) => `<li>${rigaHtml(v)}</li>`).join("")}</ul>`);
      righe = [];
      voci = [];
    };
    for (const r of blocco.split("\n")) {
      const voce = /^\s*[-•*]\s+(.*)$/.exec(r)?.[1];
      if ((voce !== undefined && righe.length) || (voce === undefined && voci.length)) scarica();
      if (voce !== undefined) voci.push(voce);
      else if (r.trim()) righe.push(r.trim());
    }
    scarica();
  }
  return out.join("\n");
}

export function emailComunicazione(c: { oggetto: string; testo: string }, d: { nome: string | null; cliente: boolean; disiscrizione: string | null }) {
  const testo = conNome(c.testo, d.nome).trim();
  const perche = d.disiscrizione
    ? d.cliente
      ? "Ricevi questa email perché sei cliente dello studio."
      : "Ricevi questa email perché ti sei iscritto alle comunicazioni dello studio."
    : "È una comunicazione di servizio che riguarda il tuo rapporto con lo studio.";
  return {
    oggetto: conNome(c.oggetto, d.nome).replace(/\s+/g, " ").trim(),
    testo: `${testo.replace(/\*\*(\S(?:[^*]*\S)?)\*\*/g, "$1")}\n\n--\n${perche}${d.disiscrizione ? ` Per non riceverne più: ${d.disiscrizione}` : ""}`,
    html: `<div style="max-width:600px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.55;color:#222222">\n${testoInHtml(testo)}\n<p style="margin-top:28px;border-top:1px solid #dddddd;padding-top:12px;font-size:12px;color:#666666">${perche}${
      d.disiscrizione ? ` <a href="${h(d.disiscrizione)}" style="color:#666666">Non voglio più riceverne</a>.` : ""
    }</p>\n</div>`,
  };
}

/**
 * La copia che riceve chi compila «Richiedi un appuntamento» sul sito e lascia la sua email. Nome e riferimento li scrive
 * chi compila, e l'indirizzo potrebbe essere di un altro: se dentro c'è un collegamento o un indirizzo non si riportano,
 * così il modulo non può servire a far arrivare a terzi un messaggio a nome dello studio.
 */
export function emailRichiestaRicevuta(r: { nome: string; argomento: string; riferimento?: string; telefono: string }) {
  const pulito = (t: string | undefined) => {
    const v = (t ?? "").replace(/\s+/g, " ").trim();
    return v && v.length <= 160 && !/https?:|:\/\/|www\.|@|\.[a-z]{2,}\//i.test(v) ? v : "";
  };
  const nome = pulito(r.nome), riferimento = pulito(r.riferimento), telefono = r.telefono.replace(/[^\d+ ./()-]/g, "").trim();
  const saluto = nome ? `Gentile ${nome},` : "Buongiorno,";
  const righe = [`Argomento: ${r.argomento}`, riferimento, `Telefono: ${telefono}`].filter(Boolean);
  const fine = "Se non avete fatto voi questa richiesta potete ignorare questa email: non ne riceverete altre.";
  return {
    oggetto: "Abbiamo ricevuto la vostra richiesta di appuntamento",
    testo: `${saluto}\n\nabbiamo ricevuto la vostra richiesta di appuntamento: vi richiameremo al più presto al numero che ci avete lasciato.\n\nLa vostra richiesta\n${righe.join("\n")}\n\n${fine}\n\nStudio EMVAS`,
    html: `<div style="max-width:600px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.55;color:#222222">
<p>${h(saluto)}</p>
<p>abbiamo ricevuto la vostra richiesta di appuntamento: vi richiameremo al più presto al numero che ci avete lasciato.</p>
<p style="margin:22px 0;padding:14px 18px;border-left:3px solid #0355a3;background:#f3f5f7"><strong>La vostra richiesta</strong><br>${righe.map(h).join("<br>")}</p>
<p style="font-size:12px;color:#666666">${fine}</p>
<p>Studio EMVAS</p>
</div>`,
  };
}

/** A chi compila «Iscriviti»: finché non apre il collegamento e conferma, non è iscritto. */
export function emailIscrizione(collegamento: string) {
  return {
    oggetto: "Conferma l'iscrizione alle circolari di Studio EMVAS",
    testo: `Hai chiesto di ricevere le circolari e le comunicazioni dello studio a questo indirizzo.\n\nPer confermare apri questo collegamento, che vale sette giorni:\n${collegamento}\n\nSe non sei stato tu, ignora questa email: non te ne manderemo altre.`,
    html: `<div style="max-width:600px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.55;color:#222222">
<p>Hai chiesto di ricevere le circolari e le comunicazioni dello studio a questo indirizzo.</p>
<p style="margin:22px 0"><a href="${h(collegamento)}" style="display:inline-block;padding:12px 22px;background:#0355a3;color:#ffffff;text-decoration:none">Conferma l'iscrizione</a></p>
<p style="font-size:12px;color:#666666">Il collegamento vale sette giorni. Se non sei stato tu, ignora questa email: non te ne manderemo altre.</p>
</div>`,
  };
}
