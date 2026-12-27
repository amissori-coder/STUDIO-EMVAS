import "server-only";
import { prisma } from "@/lib/db";
import { postaInUscita } from "@/lib/mailer";
import { appUrl } from "@/lib/notifications";
import { emailValida, unisciRubrica, type Persona } from "@/lib/contatti-regole";
import { codiceDisiscrizione } from "@/lib/segreti";

/**
 * La rubrica unica: clienti, referenti, accessi al portale e contatti (iscritti al sito, aggiunti a mano),
 * uniti per indirizzo email. Si calcola ogni volta dai dati veri, quindi un cliente appena inserito o un
 * iscritto appena arrivato c'è già, e non ci sono copie da tenere allineate.
 */
export async function rubrica(): Promise<Persona[]> {
  const cliente = { id: true, denominazione: true, attivo: true, tipoSoggetto: true, regimeFiscale: true, periodicitaIva: true, haDipendenti: true, referenteId: true, email: true, telefono: true } as const;
  const [clienti, referenti, utenti, contatti] = await Promise.all([
    prisma.client.findMany({ select: cliente, orderBy: [{ attivo: "desc" }, { denominazione: "asc" }] }),
    prisma.clientContact.findMany({ where: { email: { not: null } }, select: { clientId: true, nome: true, email: true, telefono: true } }),
    prisma.user.findMany({ where: { ruolo: "CLIENTE", attivo: true }, select: { nome: true, email: true, accessiClienti: { select: { clientId: true } } } }),
    prisma.contatto.findMany({ include: { categorie: { select: { id: true, nome: true } } } }),
  ]);
  return unisciRubrica({ clienti, referenti, accessi: utenti.map((u) => ({ nome: u.nome, email: u.email, clientIds: u.accessiClienti.map((a) => a.clientId) })), contatti });
}

export async function personaDaEmail(email: string) {
  const e = emailValida(email);
  return e ? ((await rubrica()).find((p) => p.email === e) ?? null) : null;
}

/** La riga dove annotare categorie, note o la cancellazione di una persona, creandola se è già in anagrafica ma non fra i contatti. */
export async function rigaContatto(email: string) {
  return prisma.contatto.upsert({ where: { email }, create: { email, origine: "STUDIO" }, update: {}, select: { id: true } });
}

/** Il collegamento da mettere in fondo alle email: la pagina di conferma, e l'indirizzo per il pulsante dei programmi di posta. */
export function indirizziDisiscrizione(email: string) {
  const codice = codiceDisiscrizione(email);
  return { pagina: appUrl(`/disiscrizione/${codice}`), unClic: appUrl(`/api/disiscrizione/${codice}`) };
}

/**
 * Non vuole più email informative. Vale anche per le circolari: a chi ha un accesso si toglie l'avviso, e può
 * riattivarlo dalla sua area. Restano le comunicazioni di servizio ai clienti.
 */
export async function disiscrivi(email: string) {
  const dati = { iscrizione: "DISISCRITTO", disiscrittoIl: new Date() };
  await prisma.$transaction([
    prisma.contatto.upsert({ where: { email }, create: { email, origine: "STUDIO", ...dati }, update: dati }),
    prisma.user.updateMany({ where: { email, ruolo: "CLIENTE" }, data: { avvisoCircolari: false } }),
  ]);
}

/**
 * Ha confermato dall'email di voler ricevere le comunicazioni. Vale anche per chi si era cancellato: è la sua scelta
 * più recente, e se ha un accesso all'area clienti riaccende anche l'avviso delle circolari.
 */
export async function iscrivi(email: string, nome: string | null) {
  const dati = { iscrizione: "ISCRITTO", iscrittoIl: new Date(), disiscrittoIl: null };
  const c = await prisma.contatto.findUnique({ where: { email }, select: { nome: true, iscrizione: true } });
  if (c?.iscrizione === "ISCRITTO") return false; // aveva già confermato: resta la data della prima volta
  await prisma.$transaction([
    prisma.contatto.upsert({ where: { email }, create: { email, nome, origine: "SITO", ...dati }, update: { ...dati, nome: c?.nome ?? nome } }),
    prisma.user.updateMany({ where: { email, ruolo: "CLIENTE" }, data: { avvisoCircolari: true } }),
  ]);
  return true;
}

/**
 * Quante email possono ancora partire oggi: Google blocca la casella di chi supera il suo limite (2000 al giorno con
 * Workspace, 500 con @gmail.com). Si resta sotto, perché dalla stessa casella lo studio scrive anche a mano.
 */
export async function postaDisponibile(adesso = new Date()) {
  const posta = await postaInUscita();
  const gratuita = /@(gmail|googlemail)\.com>?$/i.test((posta?.via === "GMAIL" ? posta.email : posta?.da) ?? "");
  const massimo = Math.max(1, Number(process.env.EMAIL_AL_GIORNO) || (gratuita ? 400 : 1500));
  const da = new Date(adesso.getTime() - 24 * 3600_000);
  const [a, b] = await Promise.all([
    prisma.comunicazioneInvio.count({ where: { esito: "INVIATA", createdAt: { gt: da } } }),
    prisma.circolareInvio.count({ where: { email: "INVIATA", createdAt: { gt: da } } }),
  ]);
  return Math.max(0, massimo - a - b);
}
