import "server-only";
import { prisma } from "@/lib/db";
import { rubrica } from "@/lib/contatti";
import { contaInvii, dividi, fraseInvio } from "@/lib/comunicazioni";
import { descriviFiltro, leggiFiltro, rientra, type FiltroContatti, type GruppoContatti, type Persona, type StatoComunicazione, type TipoComunicazione } from "@/lib/contatti-regole";
import { nomeCircolare } from "@/lib/circolari-regole";
import { emailVisibile } from "@/modules/email/visibilita";
import { getStaffUsers } from "@/modules/clienti/queries";

export const CONTATTI_PAGE_SIZE = 50;

/** Chi rientra nel filtro e nella ricerca (nome, indirizzo, azienda, telefono, cliente). */
export function cerca(persone: Persona[], filtro: FiltroContatti, q: string) {
  const parole = q.toLowerCase().split(/\s+/).filter(Boolean);
  return persone.filter((p) => {
    if (!rientra(p, filtro)) return false;
    if (!parole.length) return true;
    const testo = [p.nome, p.email, p.azienda, p.telefono, ...p.clienti.map((c) => c.denominazione)].join(" ").toLowerCase();
    return parole.every((w) => testo.includes(w));
  });
}

export async function elencoContatti(filtro: FiltroContatti, q: string, pagina: number) {
  const persone = await rubrica();
  // i numeri accanto ai gruppi tengono conto delle categorie scelte, non delle caratteristiche dei soli clienti
  const base = { categorie: filtro.categorie };
  const conti = Object.fromEntries((["tutti", "clienti", "iscritti", "altri"] as GruppoContatti[]).map((chi) => [chi, cerca(persone, { ...base, chi }, q).length])) as Record<GruppoContatti, number>;
  const trovati = cerca(persone, filtro, q);
  const pagine = Math.max(1, Math.ceil(trovati.length / CONTATTI_PAGE_SIZE));
  const corrente = Math.min(Math.max(1, pagina), pagine);
  return { totale: trovati.length, inRubrica: persone.length, conti, pagine, pagina: corrente, elenco: trovati.slice((corrente - 1) * CONTATTI_PAGE_SIZE, corrente * CONTATTI_PAGE_SIZE) };
}

export function elencoCategorie() {
  return prisma.categoria.findMany({ select: { id: true, nome: true }, orderBy: { nome: "asc" } });
}

/** Le categorie con quante persone ci sono dentro davvero (contando solo chi è ancora in rubrica). */
export async function categorieConNumeri() {
  const [categorie, persone, comunicazioni] = await Promise.all([elencoCategorie(), rubrica(), prisma.comunicazione.findMany({ where: { OR: [{ stato: { in: ["PROGRAMMATA", "IN_INVIO"] } }, { stato: "INVIATA", aggiungiDopo: true }] }, select: { filtro: true } })]);
  const usate = new Set(comunicazioni.flatMap((c) => leggiFiltro(c.filtro).categorie));
  return categorie.map((c) => ({ ...c, persone: persone.filter((p) => p.categorie.some((x) => x.id === c.id)).length, inUso: usate.has(c.id) }));
}

async function nomiPerFiltri() {
  const [categorie, staff] = await Promise.all([elencoCategorie(), prisma.user.findMany({ where: { ruolo: { not: "CLIENTE" } }, select: { id: true, nome: true } })]);
  return { categorie: new Map(categorie.map((c) => [c.id, c.nome])), referenti: new Map(staff.map((u) => [u.id, u.nome])) };
}

/** Quello che serve ai menu del filtro. */
export async function scelteFiltro() {
  const [categorie, staff] = await Promise.all([elencoCategorie(), getStaffUsers()]);
  return { categorie, referenti: staff.map((u) => ({ id: u.id, nome: u.nome })) };
}
export type ScelteFiltro = Awaited<ReturnType<typeof scelteFiltro>>;

export async function descriviFiltri(filtri: FiltroContatti[]) {
  const nomi = await nomiPerFiltri();
  return filtri.map((f) => descriviFiltro(f, nomi));
}

// ---------------------------------------------------------------------------
// Scheda di una persona
// ---------------------------------------------------------------------------
export interface Evento {
  chiave: string;
  quando: Date;
  tipo: "Comunicazione" | "Circolare" | "Email ricevuta" | "Email inviata";
  testo: string;
  href: string;
  errore: boolean;
}

const PER_TIPO = 40;

/** Tutto quello che lo studio e questa persona si sono scritti, dal più recente: comunicazioni, circolari e posta. */
export async function storiaContatto(p: Persona, userId: string): Promise<Evento[]> {
  const utente = p.accesso ? await prisma.user.findUnique({ where: { email: p.email }, select: { id: true } }) : null;
  const chiavi = [...p.clienti.map((c) => `cliente:${c.id}`), ...(p.contattoId ? [`contatto:${p.contattoId}`] : []), ...(utente ? [`utente:${utente.id}`] : [])];
  const [comunicazioni, circolari, email] = await Promise.all([
    prisma.comunicazioneInvio.findMany({ where: { email: p.email }, include: { comunicazione: { select: { oggetto: true } } }, orderBy: { createdAt: "desc" }, take: PER_TIPO }),
    prisma.circolareInvio.findMany({ where: { destinatario: { in: chiavi } }, include: { circolare: { select: { titolo: true, numero: true, link: true } } }, orderBy: { createdAt: "desc" }, take: PER_TIPO }),
    prisma.emailMessage.findMany({
      where: { AND: [emailVisibile(userId), { OR: [{ fromAddr: p.email }, { toAddrs: { contains: p.email } }, { ccAddrs: { contains: p.email } }] }] },
      select: { id: true, subject: true, receivedAt: true, fromAddr: true },
      orderBy: { receivedAt: "desc" },
      take: PER_TIPO,
    }),
  ]);
  const eventi: Evento[] = [
    ...comunicazioni.map((i): Evento => ({ chiave: i.id, quando: i.createdAt, tipo: "Comunicazione", testo: i.comunicazione.oggetto, href: `/contatti/comunicazioni/${i.comunicazioneId}`, errore: i.esito === "ERRORE" })),
    ...circolari.map((i): Evento => ({ chiave: i.id, quando: i.createdAt, tipo: "Circolare", testo: `${nomeCircolare(i.circolare)}: ${i.circolare.titolo}`, href: i.circolare.link, errore: i.email === "ERRORE" })),
    ...email.map((e): Evento => ({ chiave: e.id, quando: e.receivedAt, tipo: e.fromAddr === p.email ? "Email ricevuta" : "Email inviata", testo: e.subject || "(senza oggetto)", href: `/email/${e.id}`, errore: false })),
  ];
  return eventi.sort((a, b) => b.quando.getTime() - a.quando.getTime());
}

// ---------------------------------------------------------------------------
// Comunicazioni
// ---------------------------------------------------------------------------
export async function elencoComunicazioni() {
  const righe = await prisma.comunicazione.findMany({ orderBy: [{ updatedAt: "desc" }], take: 200, include: { creataDa: { select: { nome: true } } } });
  const [descrizioni, esiti] = await Promise.all([descriviFiltri(righe.map((r) => leggiFiltro(r.filtro))), Promise.all(righe.map((r) => (r.stato === "BOZZA" || r.stato === "PROGRAMMATA" ? null : contaInvii(r.id))))]);
  return righe
    .map((r, i) => ({ ...r, stato: r.stato as StatoComunicazione, aChi: descrizioni[i], esito: esiti[i] ? fraseInvio(esiti[i]) : null, errori: esiti[i]?.errori ?? 0 }))
    .sort((a, b) => data(b) - data(a));
  // prima quelle ancora da mandare, poi le altre dalla più recente
  function data(r: { stato: string; inviataIl: Date | null; quando: Date | null; updatedAt: Date }) {
    const davanti = r.stato === "PROGRAMMATA" || r.stato === "IN_INVIO" ? 1e15 : r.stato === "BOZZA" ? 5e14 : 0;
    return davanti + (r.inviataIl ?? r.updatedAt).getTime();
  }
}

export async function contaDestinatari(filtro: FiltroContatti, tipo: TipoComunicazione) {
  const { destinatari, esclusi } = dividi(await rubrica(), filtro, tipo);
  return { quanti: destinatari.length, esempi: destinatari.slice(0, 5).map((p) => p.nome), esclusi };
}
export type ContoDestinatari = Awaited<ReturnType<typeof contaDestinatari>>;

export async function leggiComunicazione(id: string) {
  return prisma.comunicazione.findUnique({ where: { id }, include: { creataDa: { select: { nome: true } } } });
}

export async function inviiDi(id: string) {
  return prisma.comunicazioneInvio.findMany({ where: { comunicazioneId: id }, orderBy: [{ esito: "asc" }, { nome: "asc" }], select: { id: true, email: true, nome: true, esito: true, createdAt: true } });
}
