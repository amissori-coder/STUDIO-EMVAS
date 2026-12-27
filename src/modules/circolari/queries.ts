import "server-only";
import { prisma } from "@/lib/db";
import { destinatariCircolari, esitiInvio, fraseEsito, leggiImpostazioni } from "@/lib/circolari";
import { quandoParte, type StatoCircolare } from "@/lib/circolari-regole";

export const CIRCOLARI_PAGE_SIZE = 20;

/** Chi verrebbe avvisato oggi e per quale via: serve a decidere prima di accendere gli avvisi. */
export async function riepilogoDestinatari() {
  const { conAccesso, senzaAccesso, iscritti } = await destinatariCircolari();
  const conTelefono = await prisma.pushSubscription.groupBy({ by: ["userId"], where: { userId: { in: conAccesso.filter((d) => d.push).map((d) => d.userId!) } } });
  return {
    conAccesso: conAccesso.length,
    conEmail: conAccesso.filter((d) => d.email).length,
    conTelefono: conTelefono.length,
    senzaAccesso: senzaAccesso.length,
    iscritti: iscritti.length,
  };
}
export type RiepilogoDestinatari = Awaited<ReturnType<typeof riepilogoDestinatari>>;

export interface CircolareVista {
  id: string;
  titolo: string;
  numero: number | null;
  sommario: string | null;
  link: string;
  pdf: string | null;
  pubblicataIl: Date;
  stato: StatoCircolare;
  /** com'è andata, o quando parte */
  esito: string | null;
  emailNonPartite: number;
}

export async function elencoCircolari(pagina: number, adesso = new Date()) {
  const totale = await prisma.circolare.count();
  const pagine = Math.max(1, Math.ceil(totale / CIRCOLARI_PAGE_SIZE));
  const corrente = Math.min(Math.max(1, pagina), pagine);
  const righe = await prisma.circolare.findMany({
    orderBy: [{ pubblicataIl: "desc" }, { id: "desc" }],
    skip: (corrente - 1) * CIRCOLARI_PAGE_SIZE,
    take: CIRCOLARI_PAGE_SIZE,
  });
  const esiti = await esitiInvio(righe.filter((r) => r.inviataIl).map((r) => r.id));
  const elenco = righe.map((r): CircolareVista => {
    const e = esiti.get(r.id);
    const stato = r.stato as StatoCircolare;
    return {
      ...r,
      stato,
      esito: e ? fraseEsito(e) : stato === "IN_ATTESA" ? (r.subito ? "Gli avvisi partono fra poco" : `Gli avvisi partono ${quandoParte(r.vistaIl, adesso)}`) : null,
      emailNonPartite: e?.errori ?? 0,
    };
  });
  return { elenco, totale, pagine, pagina: corrente };
}

/** Le circolari preparate qui e non ancora pubblicate, più quelle appena pubblicate (per correggerle al volo). */
export function bozzeCircolari() {
  const recenti = new Date(Date.now() - 30 * 86_400_000);
  return prisma.bozzaCircolare.findMany({
    where: { OR: [{ pubblicataIl: null }, { pubblicataIl: { gt: recenti } }] },
    select: { id: true, titolo: true, numero: true, wpId: true, pubblicataIl: true, updatedAt: true, creataDa: { select: { nome: true } } },
    orderBy: { updatedAt: "desc" },
    take: 30,
  });
}

export { leggiImpostazioni };
