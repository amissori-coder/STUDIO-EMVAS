import "server-only";
import type { Comunicazione } from "@prisma/client";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { ORA_FINE, ORA_INIZIO } from "@/lib/circolari-regole";
import { emailComunicazione, leggiFiltro, perCuiNo, rientra, type FiltroContatti, type MotivoEsclusione, type Persona, type TipoComunicazione } from "@/lib/contatti-regole";
import { indirizziDisiscrizione, postaDisponibile, rubrica } from "@/lib/contatti";
import { isMailerConfigured, sendEmail } from "@/lib/mailer";
import { notifyAdmins } from "@/lib/notifications";
import { sincronizzaIscritti, statoMailchimp } from "@/lib/mailchimp";
import { conta } from "@/lib/utils";

/**
 * Le email dello studio a gruppi di contatti. Con la comunicazione si salva il filtro, non l'elenco: chi la
 * riceve si decide quando parte, quindi chi è entrato nel gruppo nel frattempo c'è già. Con «aggiungiDopo»
 * resta aperta e raggiunge anche chi ci entra dopo l'invio.
 */

export function dividi(persone: Persona[], filtro: FiltroContatti, tipo: TipoComunicazione) {
  const destinatari: Persona[] = [];
  const esclusi: Partial<Record<MotivoEsclusione, number>> = {};
  for (const p of persone) {
    if (!rientra(p, filtro)) continue;
    const no = perCuiNo(p, tipo);
    if (no) esclusi[no] = (esclusi[no] ?? 0) + 1;
    else destinatari.push(p);
  }
  return { destinatari, esclusi };
}

export function mandaComunicazione(c: { oggetto: string; testo: string; tipo: string }, p: Pick<Persona, "email" | "nome" | "nomeVero" | "clienteAttivo">) {
  const via = c.tipo === "SERVIZIO" ? null : indirizziDisiscrizione(p.email);
  const m = emailComunicazione(c, { nome: p.nomeVero ? p.nome : null, cliente: p.clienteAttivo, disiscrizione: via?.pagina ?? null });
  return sendEmail({ to: p.email, subject: m.oggetto, text: m.testo, html: m.html, disiscrizione: via?.unClic });
}

/** Dopo tanti errori di fila la posta non funziona: ci si ferma e si riprova da soli al giro successivo. */
const ERRORI_DI_FILA = 5;

/** Un giro non può durare quanto il lucchetto che lo protegge (60 minuti): gli elenchi lunghi proseguono al giro dopo. */
const MINUTI_PER_GIRO = 40;

type Esito = "FINITA" | "FERMA" | "INTERROTTA";

async function spedisci(c: Comunicazione, entro: number): Promise<Esito> {
  const filtro = leggiFiltro(c.filtro);
  const { destinatari } = dividi(await rubrica(), filtro, c.tipo as TipoComunicazione);
  // interrotte a metà da uno spegnimento: non si sa se siano partite, quindi non si rimandano da sole
  await prisma.comunicazioneInvio.updateMany({ where: { comunicazioneId: c.id, esito: "IN_CORSO" }, data: { esito: "ERRORE" } });
  const gia = new Set((await prisma.comunicazioneInvio.findMany({ where: { comunicazioneId: c.id }, select: { email: true } })).map((i) => i.email));
  let disponibili = await postaDisponibile();
  let diFila: string[] = [];
  const ferma = async (problema: string): Promise<Esito> => {
    if (c.problema !== problema) {
      await prisma.comunicazione.update({ where: { id: c.id }, data: { problema } });
      await notifyAdmins({ tipo: "SISTEMA", titolo: `Invio fermo: «${c.oggetto}»`, corpo: problema, link: `/contatti/comunicazioni/${c.id}` });
    }
    return "FERMA";
  };

  for (const p of destinatari) {
    if (gia.has(p.email)) continue;
    if (Date.now() > entro) return "FERMA";
    // chi l'ha preparata può fermarla mentre parte
    const ora = await prisma.comunicazione.findUnique({ where: { id: c.id }, select: { stato: true, aggiungiDopo: true } });
    if (!ora || ora.stato === "ANNULLATA" || (c.stato === "INVIATA" && !ora.aggiungiDopo)) return "INTERROTTA";
    if (disponibili <= 0) return ferma("È stato raggiunto il numero massimo di email al giorno: le altre partono da sole appena possibile.");
    let riga;
    try {
      riga = await prisma.comunicazioneInvio.create({ data: { comunicazioneId: c.id, email: p.email, nome: p.nome } });
    } catch (e) {
      if ((e as { code?: string }).code === "P2002") continue; // già scritta
      throw e;
    }
    const partita = await mandaComunicazione(c, p);
    await prisma.comunicazioneInvio.update({ where: { id: riga.id }, data: { esito: partita ? "INVIATA" : "ERRORE" } });
    if (partita) {
      disponibili--;
      diFila = [];
    } else if (diFila.push(riga.id) >= ERRORI_DI_FILA) {
      // il server di posta le ha rifiutate tutte: non sono partite, si possono riprovare senza rischio di doppioni
      await prisma.comunicazioneInvio.deleteMany({ where: { id: { in: diFila } } });
      return ferma("La posta in uscita non funziona: controllane i dati. Si riprova da soli ogni dieci minuti.");
    }
  }
  return "FINITA";
}

const diGiorno = (d: Date) => d.getHours() >= ORA_INIZIO && d.getHours() < ORA_FINE;

/**
 * L'elaborazione periodica: legge gli iscritti (una volta l'ora, e sempre prima di un invio) e manda le
 * comunicazioni arrivate alla loro ora. Passa da comunicazioniRegistrate (cron/jobs.ts), che impedisce due giri insieme.
 */
export async function lavoraComunicazioni({ iscrittiAdesso = false, adesso = new Date() } = {}) {
  const daMandare = isMailerConfigured()
    ? await prisma.comunicazione.findMany({
        where: {
          OR: [
            { stato: "PROGRAMMATA", OR: [{ quando: null }, { quando: { lte: adesso } }] },
            { stato: "IN_INVIO" },
            // chi si aggiunge dopo riceve l'email di giorno, non nel momento in cui si iscrive di notte
            ...(diGiorno(adesso) ? [{ stato: "INVIATA", aggiungiDopo: true }] : []),
          ],
        },
        orderBy: [{ quando: "asc" }, { id: "asc" }],
      })
    : [];

  const mailchimp = await statoMailchimp();
  const vecchia = !mailchimp?.ultima || adesso.getTime() - mailchimp.ultima.getTime() > 55 * 60_000;
  let iscritti: Awaited<ReturnType<typeof sincronizzaIscritti>> = null;
  let erroreIscritti: string | null = null;
  if (mailchimp && (iscrittiAdesso || vecchia || daMandare.some((c) => c.stato === "PROGRAMMATA"))) {
    try {
      iscritti = await sincronizzaIscritti(adesso);
    } catch (e) {
      // un elenco di qualche ora fa va bene lo stesso: non si blocca un invio programmato
      console.error("[contatti] Mailchimp:", e);
      erroreIscritti = String(e).slice(0, 300);
    }
  }

  let inviate = 0;
  const entro = Date.now() + MINUTI_PER_GIRO * 60_000;
  for (const trovata of daMandare) {
    if (trovata.stato === "PROGRAMMATA") {
      const presa = await prisma.comunicazione.updateMany({ where: { id: trovata.id, stato: "PROGRAMMATA", OR: [{ quando: null }, { quando: { lte: adesso } }] }, data: { stato: "IN_INVIO" } });
      if (presa.count === 0) continue; // tornata in bozza o spostata un attimo prima
    }
    // si rilegge adesso: mentre si aggiornavano gli iscritti il testo può essere stato corretto
    const c = await prisma.comunicazione.findUnique({ where: { id: trovata.id } });
    if (!c || (await spedisci(c, entro)) !== "FINITA") continue;
    const chiusa = await prisma.comunicazione.updateMany({
      where: { id: c.id, stato: "IN_INVIO" },
      data: { stato: "INVIATA", problema: null, inviataIl: new Date() },
    });
    if (chiusa.count === 0) {
      if (c.problema) await prisma.comunicazione.update({ where: { id: c.id }, data: { problema: null } });
      continue; // era già inviata: si sono aggiunti solo i nuovi
    }
    inviate++;
    const esito = fraseInvio(await contaInvii(c.id));
    await audit({ userId: null, azione: "COMUNICAZIONE_INVIATA", entita: "Comunicazione", entitaId: c.id, dettagli: { oggetto: c.oggetto, esito } });
    await notifyAdmins({ tipo: "SISTEMA", titolo: `Email inviata: «${c.oggetto}»`, corpo: `${esito}.`, link: `/contatti/comunicazioni/${c.id}`, push: false });
  }
  return { iscritti, erroreIscritti, inviate };
}

export interface ContoInvii {
  inviate: number;
  errori: number;
}
export async function contaInvii(id: string): Promise<ContoInvii> {
  const righe = await prisma.comunicazioneInvio.groupBy({ by: ["esito"], where: { comunicazioneId: id }, _count: true });
  const n = (e: string) => righe.find((r) => r.esito === e)?._count ?? 0;
  return { inviate: n("INVIATA"), errori: n("ERRORE") };
}
export function fraseInvio({ inviate, errori }: ContoInvii) {
  if (!inviate && !errori) return "Nessun destinatario";
  const base = inviate ? conta(inviate, "email inviata", "email inviate") : "Nessuna email inviata";
  return errori ? `${base}, ${conta(errori, "non è partita", "non sono partite")}` : base;
}

/** Riprova soltanto quelle non partite, a chi può ancora riceverla. */
export async function riprovaComunicazione(id: string) {
  const c = await prisma.comunicazione.findUniqueOrThrow({ where: { id } });
  const persone = new Map((await rubrica()).map((p) => [p.email, p]));
  const righe = await prisma.comunicazioneInvio.findMany({ where: { comunicazioneId: id, esito: "ERRORE" }, orderBy: { id: "asc" } });
  let falliti = 0;
  for (const r of righe) {
    if (falliti >= ERRORI_DI_FILA) break;
    const p = persone.get(r.email);
    if (!p || perCuiNo(p, c.tipo as TipoComunicazione)) continue;
    const presa = await prisma.comunicazioneInvio.updateMany({ where: { id: r.id, esito: "ERRORE" }, data: { esito: "IN_CORSO" } });
    if (presa.count === 0) continue;
    const partita = await mandaComunicazione(c, p);
    falliti = partita ? 0 : falliti + 1;
    await prisma.comunicazioneInvio.update({ where: { id: r.id }, data: { esito: partita ? "INVIATA" : "ERRORE" } });
  }
}
