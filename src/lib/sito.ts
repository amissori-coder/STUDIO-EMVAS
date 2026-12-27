import "server-only";
import { prisma } from "@/lib/db";
import { CATEGORIA_CIRCOLARI } from "@/lib/circolari-regole";
import { cifra, decifra } from "@/lib/segreti";

/**
 * Il sito dello studio (WordPress) visto dalla piattaforma. Leggere le circolari non richiede nessuna chiave;
 * per scriverne una serve il collegamento: un utente del sito e una sua «password per le applicazioni», che si
 * crea e si revoca da WordPress e non è la password con cui si entra.
 */

const CHIAVI = { utente: "sito.utente", password: "sito.password", nome: "sito.nome" } as const;

/** L'indirizzo del sito: si cambia solo dalla configurazione del server, mai dall'interfaccia. */
export function sitoCircolari() {
  return (process.env.CIRCOLARI_SITO || "https://www.emvas.it").replace(/\/+$/, "");
}

export class RispostaSito extends Error {
  constructor(
    readonly stato: number,
    readonly codice: string | null = null,
  ) {
    super(`il sito ha risposto ${stato}${codice ? ` (${codice})` : ""}`);
  }
}

interface Credenziali {
  utente: string;
  password: string;
}

const INTESTAZIONI = { Accept: "application/json", "User-Agent": "Mozilla/5.0 (compatible; lettore-circolari)" };

async function chiama(percorso: string, opzioni: { credenziali?: Credenziali; metodo?: string; corpo?: BodyInit; intestazioni?: Record<string, string>; attesa?: number } = {}): Promise<unknown> {
  const { credenziali, metodo = "GET", corpo, intestazioni, attesa = 20_000 } = opzioni;
  const r = await fetch(`${sitoCircolari()}/wp-json/wp/v2/${percorso}`, {
    method: metodo,
    body: corpo,
    cache: "no-store",
    // con le credenziali non si seguono rimandi: finirebbero a un altro indirizzo
    redirect: credenziali ? "error" : "follow",
    headers: {
      ...INTESTAZIONI,
      ...intestazioni,
      ...(credenziali ? { Authorization: `Basic ${Buffer.from(`${credenziali.utente}:${credenziali.password}`).toString("base64")}` } : {}),
    },
    signal: AbortSignal.timeout(attesa),
  });
  if (!r.ok) {
    const codice = await r.json().then((j: unknown) => (j as { code?: unknown })?.code, () => null);
    throw new RispostaSito(r.status, typeof codice === "string" ? codice : null);
  }
  return r.json();
}

/** Lettura dall'elenco pubblico, senza credenziali. */
export function chiediAlSito(percorso: string) {
  return chiama(percorso);
}

/** Il numero della categoria non cambia: si chiede una volta sola, così ogni controllo è una sola richiesta al sito. */
const categoria = new Map<string, number>();

export async function idCategoriaCircolari() {
  const sito = sitoCircolari();
  const nota = categoria.get(sito);
  if (nota) return nota;
  const elenco = await chiama(`categories?slug=${CATEGORIA_CIRCOLARI}&_fields=id`);
  const id = Array.isArray(elenco) ? (elenco[0] as { id?: unknown } | undefined)?.id : undefined;
  if (typeof id !== "number") throw new Error("sul sito non c'è la categoria «Circolari di studio»");
  categoria.set(sito, id);
  return id;
}

// ---------------------------------------------------------------------------
// Collegamento
// ---------------------------------------------------------------------------
async function credenziali(): Promise<Credenziali | null> {
  const righe = await prisma.setting.findMany({ where: { key: { in: [CHIAVI.utente, CHIAVI.password] } } });
  const v = new Map(righe.map((r) => [r.key, r.value]));
  const password = decifra(v.get(CHIAVI.password));
  const utente = v.get(CHIAVI.utente);
  return utente && password ? { utente, password } : null;
}

export async function sitoCollegato(): Promise<{ nome: string } | null> {
  if (!(await credenziali())) return null;
  return { nome: (await prisma.setting.findUnique({ where: { key: CHIAVI.nome } }))?.value ?? "" };
}

/** Controlla che l'utente possa davvero pubblicare e caricare file, poi salva il collegamento. */
export async function collegaSito(utente: string, password: string): Promise<{ nome: string }> {
  const c = { utente: utente.trim(), password: password.replace(/\s+/g, "") }; // WordPress la mostra a gruppi di quattro
  const io = (await chiama("users/me?context=edit&_fields=id,name,capabilities", { credenziali: c })) as { name?: unknown; capabilities?: Record<string, unknown> };
  if (!io.capabilities?.publish_posts || !io.capabilities.upload_files) throw new RispostaSito(403, "permessi");
  const nome = typeof io.name === "string" ? io.name.slice(0, 120) : c.utente;
  await prisma.$transaction(
    ([[CHIAVI.utente, c.utente], [CHIAVI.password, cifra(c.password)], [CHIAVI.nome, nome]] as const).map(([key, value]) => prisma.setting.upsert({ where: { key }, create: { key, value }, update: { value } })),
  );
  return { nome };
}

export async function scollegaSito() {
  await prisma.setting.deleteMany({ where: { key: { in: Object.values(CHIAVI) } } });
}

/** Che cosa dire quando il sito rifiuta, in parole utili a chi deve rimediare. */
export function spiegaErroreSito(e: unknown): string {
  if (e instanceof RispostaSito) {
    if (e.codice === "permessi") return "L'accesso funziona, ma questo utente del sito non può pubblicare articoli e caricare file: serve un utente con ruolo Autore, Editore o Amministratore.";
    if (e.stato === 401) return "Il sito non riconosce l'utente o la password per le applicazioni. Controlla di non aver usato la password normale, poi collegalo di nuovo.";
    if (e.stato === 403) return "Il sito ha rifiutato l'operazione: può essere un permesso dell'utente, oppure un plugin di sicurezza che blocca le scritture da fuori.";
    if (e.stato === 413) return "Il sito rifiuta il PDF perché è troppo grande.";
    if (e.stato === 404) return "L'articolo non c'è più sul sito.";
    return `Il sito ha dato un errore (${e.stato}). Riprova fra qualche minuto.`;
  }
  return "Il sito non risponde. Riprova fra qualche minuto.";
}

async function servonoCredenziali() {
  const c = await credenziali();
  if (!c) throw new RispostaSito(401);
  return c;
}

// ---------------------------------------------------------------------------
// Scrittura
// ---------------------------------------------------------------------------
/** Carica un PDF nella libreria del sito e restituisce il suo indirizzo. */
export async function caricaPdfSulSito(nome: string, dati: Uint8Array, titolo: string): Promise<string> {
  const c = await servonoCredenziali();
  const modulo = new FormData();
  modulo.set("file", new Blob([new Uint8Array(dati)], { type: "application/pdf" }), nome);
  modulo.set("title", titolo);
  const r = (await chiama("media?_fields=id,source_url", { credenziali: c, metodo: "POST", corpo: modulo, attesa: 90_000 })) as { source_url?: unknown };
  if (typeof r.source_url !== "string" || !/^https?:\/\//.test(r.source_url)) throw new Error("il sito non ha detto dov'è finito il PDF");
  return r.source_url;
}

export interface ArticoloSalvato {
  wpId: number;
  link: string;
  modificata: string;
  stato: string;
}

/** Lo stato attuale dell'articolo sul sito, anche se è ancora in bozza; null se è stato eliminato. */
export async function articoloSulSito(wpId: number): Promise<ArticoloSalvato | null> {
  try {
    const a = leggiSalvato(await chiama(`posts/${wpId}?context=edit&_fields=id,link,modified_gmt,status`, { credenziali: await servonoCredenziali() }));
    return a.stato === "trash" ? null : a;
  } catch (e) {
    if (e instanceof RispostaSito && [404, 410].includes(e.stato)) return null;
    throw e;
  }
}

export async function salvaArticolo(
  wpId: number | null,
  a: { titolo: string; slug: string; sommario: string; contenuto: string; pubblica: boolean },
): Promise<ArticoloSalvato> {
  const c = await servonoCredenziali();
  const corpo = {
    title: a.titolo,
    content: a.contenuto,
    excerpt: a.sommario,
    status: a.pubblica ? "publish" : "draft",
    // indirizzo e categoria si decidono una volta sola: poi li può aver cambiati qualcuno sul sito
    ...(wpId ? {} : { slug: a.slug, categories: [await idCategoriaCircolari()], comment_status: "closed", ping_status: "closed" }),
  };
  return leggiSalvato(
    await chiama(`posts${wpId ? `/${wpId}` : ""}?_fields=id,link,modified_gmt,status`, { credenziali: c, metodo: "POST", corpo: JSON.stringify(corpo), intestazioni: { "Content-Type": "application/json" }, attesa: 45_000 }),
  );
}

function leggiSalvato(r: unknown): ArticoloSalvato {
  const a = r as { id?: unknown; link?: unknown; modified_gmt?: unknown; status?: unknown };
  if (typeof a?.id !== "number" || typeof a.link !== "string" || !/^https?:\/\//.test(a.link)) throw new Error("il sito ha dato una risposta inattesa");
  return { wpId: a.id, link: a.link, modificata: String(a.modified_gmt ?? ""), stato: String(a.status ?? "") };
}
