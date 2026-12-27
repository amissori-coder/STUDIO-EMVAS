import "server-only";
import { createHash } from "node:crypto";
import { prisma } from "@/lib/db";
import { emailValida, type Iscrizione } from "@/lib/contatti-regole";
import { cifra, decifra } from "@/lib/segreti";

/**
 * Gli iscritti alla newsletter del sito stanno in Mailchimp (il modulo «Iscriviti» li manda lì). La piattaforma
 * li legge ogni ora e riporta a Mailchimp una sola cosa: chi ha chiesto di non ricevere più email.
 */

const CHIAVE = "mailchimp.chiave";
const ULTIMA = "mailchimp.ultima"; // ultima lettura riuscita

export class ErroreMailchimp extends Error {
  constructor(readonly stato: number) {
    super(`Mailchimp ha risposto ${stato}`);
  }
}

/** La chiave dice da sola a quale server rivolgersi («…-us21»); l'indirizzo non si prende mai da altro. */
function indirizzo(chiave: string) {
  if (process.env.MAILCHIMP_API) return process.env.MAILCHIMP_API.replace(/\/+$/, ""); // solo per le prove
  const dc = /^[0-9a-f]{20,}-(us\d{1,3})$/i.exec(chiave)?.[1];
  if (!dc) throw new ErroreMailchimp(401);
  return `https://${dc.toLowerCase()}.api.mailchimp.com/3.0`;
}

async function chiama(chiave: string, percorso: string, corpo?: unknown): Promise<unknown> {
  const r = await fetch(`${indirizzo(chiave)}/${percorso}`, {
    method: corpo ? "PATCH" : "GET",
    body: corpo ? JSON.stringify(corpo) : undefined,
    cache: "no-store",
    redirect: "error",
    headers: { Accept: "application/json", "Content-Type": "application/json", Authorization: `Basic ${Buffer.from(`studio:${chiave}`).toString("base64")}` },
    signal: AbortSignal.timeout(30_000),
  });
  if (!r.ok) throw new ErroreMailchimp(r.status);
  return r.json();
}

async function chiaveSalvata() {
  return decifra((await prisma.setting.findUnique({ where: { key: CHIAVE } }))?.value);
}

export async function statoMailchimp(): Promise<{ ultima: Date | null } | null> {
  if (!(await chiaveSalvata())) return null;
  const u = await prisma.setting.findUnique({ where: { key: ULTIMA } });
  return { ultima: u ? new Date(u.value) : null };
}

interface Lista {
  id: string;
  nome: string;
}
async function liste(chiave: string): Promise<Lista[]> {
  const r = (await chiama(chiave, "lists?count=100&fields=lists.id,lists.name")) as { lists?: { id?: unknown; name?: unknown }[] };
  return (r.lists ?? []).filter((l) => typeof l.id === "string" && /^[\w-]+$/.test(l.id)).map((l) => ({ id: String(l.id), nome: String(l.name ?? "") }));
}

export async function collegaMailchimp(chiave: string) {
  const c = chiave.trim();
  const trovate = await liste(c);
  const value = cifra(c);
  await prisma.setting.upsert({ where: { key: CHIAVE }, create: { key: CHIAVE, value }, update: { value } });
  return trovate;
}

/** Gli iscritti già letti restano nei contatti: smettono solo di aggiornarsi. */
export async function scollegaMailchimp() {
  await prisma.setting.deleteMany({ where: { key: { in: [CHIAVE, ULTIMA] } } });
}

const STATI: Record<string, Iscrizione> = { subscribed: "ISCRITTO", pending: "IN_ATTESA", unsubscribed: "DISISCRITTO", cleaned: "ERRATA" };
/** Se lo stesso indirizzo è in più elenchi, vale lo stato più favorevole: in almeno uno ha detto sì. */
const ORDINE: Iscrizione[] = ["ISCRITTO", "IN_ATTESA", "DISISCRITTO", "ERRATA"];

interface Iscritto {
  email: string;
  nome: string | null;
  stato: Iscrizione;
  iscrittoIl: Date | null;
  cambiatoIl: Date | null;
}

const PER_PAGINA = 500;
async function scarica(chiave: string): Promise<Map<string, Iscritto>> {
  const tutti = new Map<string, Iscritto>();
  const data = (v: unknown) => {
    const d = typeof v === "string" && v ? new Date(v) : null;
    return d && !Number.isNaN(d.getTime()) ? d : null;
  };
  for (const l of await liste(chiave)) {
    for (let da = 0; ; da += PER_PAGINA) {
      const campi = ["email_address", "status", "merge_fields", "timestamp_opt", "timestamp_signup", "last_changed"].map((c) => `members.${c}`).join(",");
      const r = (await chiama(chiave, `lists/${l.id}/members?count=${PER_PAGINA}&offset=${da}&sort_field=timestamp_signup&sort_dir=ASC&fields=${campi}`)) as { members?: Record<string, unknown>[] };
      if (!Array.isArray(r.members)) throw new Error("risposta inattesa da Mailchimp");
      for (const m of r.members) {
        const email = emailValida(String(m.email_address ?? ""));
        const stato = STATI[String(m.status)];
        if (!email || !stato) continue;
        const campo = (k: string) => String((m.merge_fields as Record<string, unknown> | null)?.[k] ?? "").trim();
        const nota = tutti.get(email);
        if (nota && ORDINE.indexOf(nota.stato) <= ORDINE.indexOf(stato)) continue;
        tutti.set(email, {
          email,
          nome: [campo("FNAME"), campo("LNAME")].filter(Boolean).join(" ").slice(0, 160) || null,
          stato,
          iscrittoIl: data(m.timestamp_opt) ?? data(m.timestamp_signup),
          cambiatoIl: data(m.last_changed),
        });
      }
      if (r.members.length < PER_PAGINA) break;
    }
  }
  return tutti;
}

/** Riporta a Mailchimp chi si è cancellato dal collegamento nelle nostre email; quello che non riesce si riprova al giro dopo. */
async function riportaCancellazioni(chiave: string) {
  const daDire = await prisma.contatto.findMany({ where: { daComunicare: true }, select: { id: true, email: true } });
  if (!daDire.length) return;
  const elenchi = await liste(chiave);
  for (const c of daDire) {
    const codice = createHash("md5").update(c.email).digest("hex");
    for (const l of elenchi) {
      try {
        await chiama(chiave, `lists/${l.id}/members/${codice}`, { status: "unsubscribed" });
      } catch (e) {
        if (!(e instanceof ErroreMailchimp && [400, 404, 405].includes(e.stato))) throw e; // non è in quell'elenco
      }
    }
    await prisma.contatto.update({ where: { id: c.id }, data: { daComunicare: false } });
  }
}

/** Aggiorna gli iscritti. Restituisce null se Mailchimp non è collegato. */
export async function sincronizzaIscritti(adesso = new Date()): Promise<{ iscritti: number; nuovi: number; cambiati: number } | null> {
  const chiave = await chiaveSalvata();
  if (!chiave) return null;
  await riportaCancellazioni(chiave);
  const trovati = await scarica(chiave);
  const noti = new Map((await prisma.contatto.findMany({ select: { id: true, email: true, nome: true, origine: true, iscrizione: true, iscrittoIl: true, disiscrittoIl: true, daComunicare: true } })).map((c) => [c.email, c]));

  let nuovi = 0;
  let cambiati = 0;
  for (const i of trovati.values()) {
    const n = noti.get(i.email);
    const disiscrittoIl = i.stato === "DISISCRITTO" ? (i.cambiatoIl ?? adesso) : null;
    if (!n) {
      await prisma.contatto.create({ data: { email: i.email, nome: i.nome, origine: "SITO", iscrizione: i.stato, iscrittoIl: i.iscrittoIl, disiscrittoIl } });
      nuovi++;
    } else if (n.iscrizione === "DISISCRITTO" && n.disiscrittoIl && i.stato !== "DISISCRITTO" && (!i.cambiatoIl || i.cambiatoIl <= n.disiscrittoIl)) {
      // si è cancellato dalle nostre email e Mailchimp non lo sa ancora: vale la sua richiesta, e gliela si ridice
      await prisma.contatto.update({ where: { id: n.id }, data: { daComunicare: true } });
    } else if (n.iscrizione === "ISCRITTO" && i.stato === "IN_ATTESA") {
      continue; // il sì l'ha già dato allo studio
    } else if (n.iscrizione !== i.stato || (!n.nome && i.nome) || n.origine === "STUDIO") {
      // chi era solo annotato (un cliente con una categoria) e si iscrive dal sito diventa un iscritto a tutti gli effetti
      await prisma.contatto.update({
        where: { id: n.id },
        data: { nome: n.nome ?? i.nome, iscrizione: i.stato, iscrittoIl: n.iscrittoIl ?? i.iscrittoIl, disiscrittoIl, ...(n.origine === "STUDIO" ? { origine: "SITO" } : {}) },
      });
      cambiati++;
    }
  }
  // tolti dall'elenco di Mailchimp (archiviati o eliminati): non si scrive più nemmeno da qui. Senza data, perché
  // non è una loro richiesta: se tornano nell'elenco tornano iscritti
  const spariti = [...noti.values()].filter((n) => n.origine === "SITO" && (n.iscrizione === "ISCRITTO" || n.iscrizione === "IN_ATTESA") && !trovati.has(n.email));
  for (const s of spariti) await prisma.contatto.update({ where: { id: s.id }, data: { iscrizione: "DISISCRITTO", disiscrittoIl: null } });
  cambiati += spariti.length;

  const value = adesso.toISOString();
  await prisma.setting.upsert({ where: { key: ULTIMA }, create: { key: ULTIMA, value }, update: { value } });
  return { iscritti: [...trovati.values()].filter((i) => i.stato === "ISCRITTO").length, nuovi, cambiati };
}
