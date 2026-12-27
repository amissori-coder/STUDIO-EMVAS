import "server-only";
import { prisma } from "@/lib/db";
import { leggiCircolareDelSito, CATEGORIA_CIRCOLARI, type Pubblicazione } from "@/lib/circolari-regole";
import { cifra, decifra } from "@/lib/segreti";

/**
 * Il sito dello studio visto dalla piattaforma. Il sito è fatto di pagine già pronte, generate dai file di un
 * archivio su GitHub (vedi sito/README.md): le circolari si leggono da «circolari.json», che è pubblico; per
 * pubblicarne una si scrive il suo file nell'archivio, e il sito si rigenera da solo in un paio di minuti.
 */

const CHIAVI = { chiave: "sito.chiave", newsletter: "sito.newsletter" } as const;

/** L'indirizzo del sito: si cambia solo dalla configurazione del server, mai dall'interfaccia. */
export function sitoCircolari() {
  return (process.env.CIRCOLARI_SITO || "https://www.emvas.tax").replace(/\/+$/, "");
}

/** L'archivio del sito, «proprietario/nome». */
export function archivioSito() {
  return process.env.SITO_ARCHIVIO || "amissori-coder/emvas-sito";
}

export class RispostaSito extends Error {
  constructor(
    readonly stato: number,
    readonly dove: "sito" | "archivio" = "sito",
  ) {
    super(`${dove === "sito" ? "il sito" : "l'archivio del sito"} ha risposto ${stato}`);
  }
}

// ---------------------------------------------------------------------------
// Lettura: nessuna chiave
// ---------------------------------------------------------------------------
const INTESTAZIONI = { Accept: "application/json", "User-Agent": "Mozilla/5.0 (compatible; lettore-circolari)" };

async function leggi(percorso: string): Promise<unknown> {
  const r = await fetch(`${sitoCircolari()}/${percorso}`, { cache: "no-store", headers: INTESTAZIONI, signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw new RispostaSito(r.status);
  // una pagina al posto dei dati: per chi legge è come se non ci fossero (il sito di prima rimanda gli indirizzi che non conosce)
  if (!r.headers.get("content-type")?.includes("json")) throw new RispostaSito(404);
  return r.json();
}

/**
 * Le circolari pubblicate, dalla più recente; null se in linea c'è ancora il sito di prima, che non ha
 * «circolari.json» (allora si leggono con chiediAlSito).
 */
export async function circolariDelSito(): Promise<Pubblicazione[] | null> {
  let elenco: unknown;
  try {
    elenco = await leggi(`circolari.json?v=${Math.floor(Date.now() / 60_000)}`); // una copia vecchia di minuti può contenere una circolare appena ritirata
  } catch (e) {
    if (e instanceof RispostaSito && e.stato === 404) return null;
    throw e;
  }
  if (!Array.isArray(elenco)) throw new Error("il sito ha dato una risposta inattesa");
  return elenco.map((c) => leggiCircolareDelSito(c, sitoCircolari())).filter((p): p is Pubblicazione => p !== null);
}

/** Il sito di prima (WordPress): si può togliere quando www.emvas.it mostra quello nuovo. */
export function chiediAlSito(percorso: string) {
  return leggi(`wp-json/wp/v2/${percorso}`);
}

const categoria = new Map<string, number>();

/** Il numero della categoria sul sito di prima: non cambia, quindi si chiede una volta sola. */
export async function idCategoriaCircolari() {
  const sito = sitoCircolari();
  const nota = categoria.get(sito);
  if (nota) return nota;
  const elenco = await chiediAlSito(`categories?slug=${CATEGORIA_CIRCOLARI}&_fields=id`);
  const id = Array.isArray(elenco) ? (elenco[0] as { id?: unknown } | undefined)?.id : undefined;
  if (typeof id !== "number") throw new Error("sul sito non c'è la categoria «Circolari di studio»");
  categoria.set(sito, id);
  return id;
}

// ---------------------------------------------------------------------------
// Scrittura: serve una chiave di GitHub che vale solo per l'archivio del sito
// ---------------------------------------------------------------------------
async function archivio(metodo: "GET" | "POST" | "PUT", percorso: string, corpo?: object, chiave?: string): Promise<unknown> {
  const c = chiave ?? (await chiaveSalvata());
  if (!c) throw new RispostaSito(401, "archivio");
  const r = await fetch(`${process.env.GITHUB_API_BASE || "https://api.github.com"}/repos/${archivioSito()}/${percorso}`, {
    method: metodo,
    body: corpo && JSON.stringify(corpo),
    cache: "no-store",
    redirect: "error", // la chiave non deve finire a un altro indirizzo
    headers: { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "gestionale-studio", Authorization: `Bearer ${c}`, ...(corpo && { "Content-Type": "application/json" }) },
    signal: AbortSignal.timeout(corpo ? 90_000 : 20_000),
  });
  if (!r.ok) throw new RispostaSito(r.status, "archivio");
  return r.json();
}

async function chiaveSalvata() {
  return decifra((await prisma.setting.findUnique({ where: { key: CHIAVI.chiave } }))?.value);
}

export async function sitoCollegato() {
  return (await chiaveSalvata()) !== null;
}

/** Controlla che la chiave possa davvero scrivere nell'archivio, poi la salva cifrata. */
export async function collegaSito(chiave: string) {
  // un pezzo di testo che nessun file usa: non compare da nessuna parte, ma riesce solo a chi può scrivere
  await archivio("POST", "git/blobs", { content: "prova di collegamento", encoding: "utf-8" }, chiave);
  const value = cifra(chiave);
  await prisma.setting.upsert({ where: { key: CHIAVI.chiave }, create: { key: CHIAVI.chiave, value }, update: { value } });
}

export async function scollegaSito() {
  await prisma.setting.deleteMany({ where: { key: CHIAVI.chiave } });
}

const indirizzoFile = (percorso: string) => `contents/${percorso.split("/").map(encodeURIComponent).join("/")}`;

/** Un file dell'archivio, con la sua versione; null se non c'è. */
export async function fileDelSito(percorso: string): Promise<{ versione: string; testo: string } | null> {
  try {
    const f = (await archivio("GET", indirizzoFile(percorso))) as { sha?: unknown; content?: unknown };
    if (typeof f.sha !== "string") throw new Error("l'archivio del sito ha dato una risposta inattesa");
    return { versione: f.sha, testo: Buffer.from(String(f.content ?? ""), "base64").toString("utf8") };
  } catch (e) {
    if (e instanceof RispostaSito && e.stato === 404) return null;
    throw e;
  }
}

/**
 * Scrive un file e restituisce la sua nuova versione. Per cambiarne uno che c'è già serve la versione letta prima:
 * se nel frattempo è cambiato, GitHub rifiuta. Con `rigenera: false` il sito non si ripubblica (segue un altro file).
 */
export async function scriviNelSito(percorso: string, dati: string | Uint8Array, messaggio: string, { versione, rigenera = true }: { versione?: string; rigenera?: boolean } = {}): Promise<string> {
  const r = (await archivio("PUT", indirizzoFile(percorso), {
    message: rigenera ? messaggio : `${messaggio} [skip ci]`,
    content: Buffer.from(dati).toString("base64"),
    ...(versione && { sha: versione }),
  })) as { content?: { sha?: unknown } };
  if (typeof r.content?.sha !== "string") throw new Error("l'archivio del sito ha dato una risposta inattesa");
  return r.content.sha;
}

/** I percorsi di tutti i file: servono per non riusare l'indirizzo di un altro articolo. */
export async function percorsiDelSito(): Promise<string[]> {
  const r = (await archivio("GET", "git/trees/main?recursive=1")) as { tree?: { path?: unknown }[]; truncated?: unknown };
  if (!Array.isArray(r.tree) || r.truncated === true) throw new Error("l'elenco dei file del sito non è completo");
  return r.tree.map((f) => String(f.path ?? ""));
}

/** Che cosa dire quando il sito rifiuta, in parole utili a chi deve rimediare. */
export function spiegaErroreSito(e: unknown): string {
  if (e instanceof RispostaSito && e.dove === "archivio") {
    if (e.stato === 401) return "GitHub non riconosce la chiave: può essere scaduta o revocata. Creane una nuova e collega di nuovo il sito.";
    if (e.stato === 403 || e.stato === 404) return `La chiave non può scrivere in ${archivioSito()}: quando la crei scegli quell'archivio e il permesso «Contents: Read and write».`;
    if (e.stato === 409 || e.stato === 422) return "Nel frattempo il sito è cambiato. Riprova.";
    return `GitHub ha dato un errore (${e.stato}). Riprova fra qualche minuto.`;
  }
  if (e instanceof RispostaSito) return `Il sito ha dato un errore (${e.stato}). Riprova fra qualche minuto.`;
  return "Il sito non risponde. Riprova fra qualche minuto.";
}

// ---------------------------------------------------------------------------
// Il modulo «Newsletter» in fondo alle pagine
// ---------------------------------------------------------------------------
export async function newsletterSulSito() {
  return (await prisma.setting.findUnique({ where: { key: CHIAVI.newsletter } })) !== null;
}

/** Mostra il modulo (che manda le iscrizioni a `indirizzo`) o lo nasconde: è una riga dei dati dello studio nel sito. */
export async function mostraNewsletter(indirizzo: string | null) {
  const FILE = "contenuti/studio.json";
  const f = await fileDelSito(FILE);
  if (!f) throw new RispostaSito(404, "archivio");
  const studio = JSON.parse(f.testo) as Record<string, unknown>;
  if (studio.moduloIscrizione !== (indirizzo ?? "")) {
    studio.moduloIscrizione = indirizzo ?? "";
    await scriviNelSito(FILE, `${JSON.stringify(studio, null, "\t")}\n`, indirizzo ? "Mostra il modulo della newsletter" : "Nasconde il modulo della newsletter", { versione: f.versione });
  }
  if (indirizzo) await prisma.setting.upsert({ where: { key: CHIAVI.newsletter }, create: { key: CHIAVI.newsletter, value: "1" }, update: {} });
  else await prisma.setting.deleteMany({ where: { key: CHIAVI.newsletter } });
}
