"use server";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { AuthError, requireAdminAction, requireStaffAction } from "@/lib/auth/guards";
import { disiscrivi, personaDaEmail, rigaContatto, rubrica } from "@/lib/contatti";
import { emailValida, filtroSchema, TIPI_COMUNICAZIONE, type FiltroContatti, type TipoComunicazione } from "@/lib/contatti-regole";
import { mandaComunicazione, riprovaComunicazione } from "@/lib/comunicazioni";
import { comunicazioniRegistrate } from "@/lib/cron/jobs";
import { conLucchetto } from "@/lib/cron/registro";
import { isMailerConfigured } from "@/lib/mailer";
import { collegaMailchimp, ErroreMailchimp, scollegaMailchimp } from "@/lib/mailchimp";
import { collegaSito, scollegaSito, spiegaErroreSito } from "@/lib/sito";
import { conta, formatDateTime } from "@/lib/utils";
import { cerca, contaDestinatari, type ContoDestinatari } from "./queries";

export interface EsitoAzione {
  ok?: boolean;
  error?: string;
  message?: string;
  nonce?: number;
  id?: string;
}

const id = z.string().min(1).max(64);

/** Un errore previsto, con il messaggio da mostrare a chi ha premuto il pulsante. */
class Avviso extends Error {}

async function prova(lavoro: () => Promise<string | Omit<EsitoAzione, "ok" | "nonce">>): Promise<EsitoAzione> {
  try {
    const r = await lavoro();
    revalidatePath("/contatti", "layout");
    return { ok: true, nonce: Date.now(), ...(typeof r === "string" ? { message: r } : r) };
  } catch (e) {
    if (e instanceof AuthError || e instanceof Avviso) return { error: e.message, nonce: Date.now() };
    if (e instanceof z.ZodError) return { error: e.issues[0]?.message ?? "Dati non validi.", nonce: Date.now() };
    console.error("[contatti]", e);
    return { error: "Non è stato possibile completare l'operazione. Riprova.", nonce: Date.now() };
  }
}

const testo = (max: number, cosa: string) => z.string().trim().max(max, `${cosa}: massimo ${max} caratteri.`).transform((t) => t || null);

// ---------------------------------------------------------------------------
// Contatti
// ---------------------------------------------------------------------------
const contattoSchema = z.object({
  nome: testo(160, "Nome"),
  azienda: testo(160, "Azienda"),
  telefono: testo(40, "Telefono"),
  note: testo(4000, "Note"),
});
const datiContatto = (f: FormData) => contattoSchema.parse(Object.fromEntries(["nome", "azienda", "telefono", "note"].map((k) => [k, String(f.get(k) ?? "")])));

export async function nuovoContattoAction(_prev: EsitoAzione, f: FormData): Promise<EsitoAzione> {
  const r = await prova(async () => {
    const user = await requireStaffAction();
    const email = emailValida(String(f.get("email") ?? ""));
    if (!email) throw new Avviso("Scrivi un indirizzo email valido.");
    const presente = await personaDaEmail(email);
    if (presente) throw new Avviso(`${email} è già in rubrica${presente.nomeVero ? `: ${presente.nome}` : ""}.`);
    const consenso = f.get("consenso") === "on";
    const dati = { ...datiContatto(f), origine: "MANUALE", ...(consenso ? { iscrizione: "ISCRITTO", iscrittoIl: new Date() } : {}) };
    // può esserci già una vecchia annotazione su un cliente eliminato: si riusa
    const scelte = await prisma.categoria.findMany({ where: { id: { in: f.getAll("categoria").map(String).slice(0, 100) } }, select: { id: true } });
    const c = await prisma.contatto.upsert({ where: { email }, create: { email, ...dati, categorie: { connect: scelte } }, update: { ...dati, categorie: { set: scelte } } });
    await audit({ userId: user.id, azione: "RUBRICA_AGGIUNTO", entita: "Contatto", entitaId: c.id, dettagli: { email, consenso } });
    return email;
  });
  if (r.ok) redirect(`/contatti/scheda?email=${encodeURIComponent(r.message!)}`);
  return r;
}

export async function salvaContattoAction(_prev: EsitoAzione, f: FormData): Promise<EsitoAzione> {
  return prova(async () => {
    const user = await requireStaffAction();
    const p = await personaDaEmail(String(f.get("email") ?? ""));
    if (!p) throw new Avviso("Contatto non trovato.");
    const d = datiContatto(f);
    const inAnagrafica = p.clienti.length > 0 || p.accesso;
    const riga = await rigaContatto(p.email);
    // di chi è in anagrafica nome e telefono si cambiano là: qui restano solo le note
    await prisma.contatto.update({ where: { id: riga.id }, data: inAnagrafica ? { note: d.note } : d });
    await audit({ userId: user.id, azione: "RUBRICA_MODIFICATO", entita: "Contatto", entitaId: riga.id, dettagli: { email: p.email } });
    return "Salvato.";
  });
}

export async function eliminaContattoAction(email: string): Promise<EsitoAzione> {
  const r = await prova(async () => {
    const user = await requireAdminAction();
    const p = await personaDaEmail(email);
    if (!p?.contattoId) throw new Avviso("Contatto non trovato.");
    if (p.clienti.length || p.accesso) throw new Avviso("È in anagrafica o ha un accesso: si elimina da lì.");
    const c = await prisma.contatto.findUniqueOrThrow({ where: { id: p.contattoId } });
    if (c.origine === "SITO" && (c.iscrizione === "ISCRITTO" || c.iscrizione === "IN_ATTESA")) throw new Avviso("È iscritto dal sito: toglilo da Mailchimp, altrimenti torna al prossimo aggiornamento.");
    await prisma.contatto.delete({ where: { id: c.id } });
    await audit({ userId: user.id, azione: "RUBRICA_ELIMINATO", entita: "Contatto", entitaId: c.id, dettagli: { email: p.email } });
    return "";
  });
  if (r.ok) redirect("/contatti");
  return r;
}

/** `vuole` = false: ha detto allo studio di non volere più email. `vuole` = true: ha chiesto di riceverle. */
export async function iscrizioneContattoAction(email: string, vuole: boolean): Promise<EsitoAzione> {
  return prova(async () => {
    const user = await requireStaffAction();
    const p = await personaDaEmail(email);
    if (!p) throw new Avviso("Contatto non trovato.");
    if (vuole) {
      const riga = await rigaContatto(p.email);
      await prisma.contatto.update({ where: { id: riga.id }, data: { iscrizione: "ISCRITTO", iscrittoIl: new Date(), disiscrittoIl: null, daComunicare: false } });
      await prisma.user.updateMany({ where: { email: p.email, ruolo: "CLIENTE" }, data: { avvisoCircolari: true } });
    } else await disiscrivi(p.email);
    await audit({ userId: user.id, azione: vuole ? "CONTATTO_ISCRITTO" : "CONTATTO_DISISCRITTO", entita: "Contatto", entitaId: p.contattoId, dettagli: { email: p.email } });
    return vuole ? "Riceverà le comunicazioni e, se lo hai scelto, le circolari." : "Non riceverà più comunicazioni né circolari.";
  });
}

// ---------------------------------------------------------------------------
// Categorie
// ---------------------------------------------------------------------------
const nomeCategoria = z.string().trim().min(1, "Scrivi il nome della categoria.").max(60, "Nome troppo lungo: massimo 60 caratteri.").transform((t) => t.replace(/\s+/g, " "));

async function trovaOCrea(nome: string, user: { id: string }) {
  const tutte = await prisma.categoria.findMany({ select: { id: true, nome: true } });
  const uguale = tutte.find((c) => c.nome.localeCompare(nome, "it", { sensitivity: "base" }) === 0);
  if (uguale) return uguale;
  const c = await prisma.categoria.create({ data: { nome } });
  await audit({ userId: user.id, azione: "CATEGORIA_CREATA", entita: "Categoria", entitaId: c.id, dettagli: { nome } });
  return c;
}

export async function nuovaCategoriaAction(_prev: EsitoAzione, f: FormData): Promise<EsitoAzione> {
  return prova(async () => {
    const user = await requireStaffAction();
    const c = await trovaOCrea(nomeCategoria.parse(f.get("nome") ?? ""), user);
    return `Categoria «${c.nome}» pronta.`;
  });
}

export async function rinominaCategoriaAction(categoria: string, nuovo: string): Promise<EsitoAzione> {
  return prova(async () => {
    const user = await requireStaffAction();
    const nome = nomeCategoria.parse(nuovo);
    const c = await prisma.categoria.findUnique({ where: { id: id.parse(categoria) } });
    if (!c) throw new Avviso("Categoria non trovata.");
    const doppia = (await prisma.categoria.findMany({ where: { id: { not: c.id } } })).some((x) => x.nome.localeCompare(nome, "it", { sensitivity: "base" }) === 0);
    if (doppia) throw new Avviso(`C'è già una categoria «${nome}».`);
    await prisma.categoria.update({ where: { id: c.id }, data: { nome } });
    await audit({ userId: user.id, azione: "CATEGORIA_RINOMINATA", entita: "Categoria", entitaId: c.id, dettagli: { da: c.nome, a: nome } });
    return "Nome cambiato.";
  });
}

export async function eliminaCategoriaAction(categoria: string): Promise<EsitoAzione> {
  return prova(async () => {
    const user = await requireAdminAction();
    const c = await prisma.categoria.delete({ where: { id: id.parse(categoria) } });
    await audit({ userId: user.id, azione: "CATEGORIA_ELIMINATA", entita: "Categoria", entitaId: c.id, dettagli: { nome: c.nome } });
    return `Categoria «${c.nome}» eliminata. I contatti restano in rubrica.`;
  });
}

const chiSchema = z.union([z.object({ email: z.array(z.string()).min(1).max(5000) }), z.object({ filtro: filtroSchema, q: z.string().max(200) })]);

/** Mette (o toglie) in una categoria le persone scelte, oppure tutte quelle del filtro. */
export async function categorizzaAction(chi: { email: string[] } | { filtro: FiltroContatti; q: string }, categoria: { id: string } | { nome: string }, togli = false): Promise<EsitoAzione> {
  return prova(async () => {
    const user = await requireStaffAction();
    const scelta = chiSchema.parse(chi);
    const c = "id" in categoria ? await prisma.categoria.findUnique({ where: { id: id.parse(categoria.id) } }) : await trovaOCrea(nomeCategoria.parse(categoria.nome), user);
    if (!c) throw new Avviso("Categoria non trovata.");
    const persone = await rubrica();
    const scelte = "email" in scelta ? persone.filter((p) => new Set(scelta.email).has(p.email)) : cerca(persone, scelta.filtro, scelta.q);
    const daCambiare = scelte.filter((p) => p.categorie.some((x) => x.id === c.id) === togli);
    for (const p of daCambiare) {
      const riga = await rigaContatto(p.email);
      await prisma.contatto.update({ where: { id: riga.id }, data: { categorie: togli ? { disconnect: { id: c.id } } : { connect: { id: c.id } } } });
    }
    if (daCambiare.length) await audit({ userId: user.id, azione: togli ? "CATEGORIA_TOLTA" : "CATEGORIA_ASSEGNATA", entita: "Categoria", entitaId: c.id, dettagli: { nome: c.nome, quanti: daCambiare.length, ...(daCambiare.length <= 20 ? { contatti: daCambiare.map((p) => p.email) } : {}) } });
    if (!daCambiare.length) return togli ? `Nessuno di loro era in «${c.nome}».` : `Erano già in «${c.nome}».`;
    return togli ? `${conta(daCambiare.length, "contatto tolto", "contatti tolti")} da «${c.nome}».` : `${conta(daCambiare.length, "contatto aggiunto", "contatti aggiunti")} a «${c.nome}».`;
  });
}

// ---------------------------------------------------------------------------
// Comunicazioni
// ---------------------------------------------------------------------------
const messaggioSchema = z.object({
  oggetto: z.string().trim().min(1, "Scrivi l'oggetto.").max(200, "Oggetto troppo lungo: massimo 200 caratteri."),
  testo: z.string().trim().min(1, "Scrivi il testo dell'email.").max(20_000, "Testo troppo lungo."),
  tipo: z.enum(Object.keys(TIPI_COMUNICAZIONE) as [TipoComunicazione, ...TipoComunicazione[]]),
  filtro: filtroSchema,
  aggiungiDopo: z.boolean(),
});
export type DatiComunicazione = z.input<typeof messaggioSchema>;

export async function contaDestinatariAction(filtro: FiltroContatti, tipo: TipoComunicazione): Promise<ContoDestinatari | null> {
  try {
    await requireStaffAction();
    return await contaDestinatari(filtroSchema.parse(filtro), tipo);
  } catch {
    return null;
  }
}

/** Un invio lungo parte dopo la risposta: chi ha premuto il pulsante non aspetta. */
function inSottofondo() {
  after(() => comunicazioniRegistrate("MANUALE").then(() => undefined, (e) => console.error("[comunicazioni] invio chiesto a mano:", e)));
}

/**
 * Salva la comunicazione. `invio`: null = resta in bozza (chiunque dello studio), "adesso" o una data = parte
 * (solo amministratori). Si può correggere finché non è partita.
 */
export async function salvaComunicazioneAction(comunicazione: string | null, dati: DatiComunicazione, invio: null | "adesso" | string): Promise<EsitoAzione> {
  return prova(async () => {
    const user = invio ? await requireAdminAction() : await requireStaffAction();
    const d = messaggioSchema.parse(dati);
    const quando = invio && invio !== "adesso" ? new Date(invio) : null;
    if (quando && Number.isNaN(quando.getTime())) throw new Avviso("Data non valida.");
    if (quando && quando.getTime() < Date.now() - 60_000) throw new Avviso("La data scelta è già passata.");
    if (invio && !isMailerConfigured()) throw new Avviso("La posta in uscita non è configurata: puoi salvare la bozza e mandarla quando lo sarà.");
    const riga = { ...d, filtro: JSON.stringify(d.filtro), stato: invio ? "PROGRAMMATA" : "BOZZA", quando, problema: null };
    let salvata = comunicazione;
    if (salvata) {
      const attuale = await prisma.comunicazione.findUnique({ where: { id: id.parse(salvata) }, select: { stato: true } });
      if (attuale?.stato === "PROGRAMMATA") await requireAdminAction(); // fermare o cambiare un invio già deciso non è una bozza
      const r = await prisma.comunicazione.updateMany({ where: { id: salvata, stato: { in: ["BOZZA", "PROGRAMMATA"] } }, data: riga });
      if (r.count === 0) throw new Avviso("Questa email è già partita: non si può più cambiare.");
    } else salvata = (await prisma.comunicazione.create({ data: { ...riga, creataDaId: user.id } })).id;
    if (invio) await audit({ userId: user.id, azione: "COMUNICAZIONE_PROGRAMMATA", entita: "Comunicazione", entitaId: salvata, dettagli: { oggetto: d.oggetto, quando: quando ? formatDateTime(quando) : "subito" } });
    else if (!comunicazione) await audit({ userId: user.id, azione: "COMUNICAZIONE_BOZZA", entita: "Comunicazione", entitaId: salvata, dettagli: { oggetto: d.oggetto } });
    if (invio === "adesso") inSottofondo();
    return { id: salvata, message: invio === "adesso" ? "Le email stanno partendo." : quando ? `Programmata per ${formatDateTime(quando)}.` : "Bozza salvata." };
  });
}

export async function provaComunicazioneAction(dati: Pick<DatiComunicazione, "oggetto" | "testo" | "tipo">): Promise<EsitoAzione> {
  return prova(async () => {
    const user = await requireStaffAction();
    if (!isMailerConfigured()) throw new Avviso("La posta in uscita non è configurata.");
    const d = messaggioSchema.pick({ oggetto: true, testo: true, tipo: true }).parse(dati);
    const partita = await mandaComunicazione({ ...d, oggetto: `[Prova] ${d.oggetto}` }, { email: user.email, nome: user.nome, nomeVero: true, clienteAttivo: true });
    if (!partita) throw new Avviso("La prova non è partita: controlla i dati della posta in uscita.");
    return `Prova mandata solo a te, a ${user.email}.`;
  });
}

const TRANSIZIONI = {
  /** riportarla in bozza: possibile solo se non è ancora partita */
  sospendi: { da: ["PROGRAMMATA"], a: { stato: "BOZZA", quando: null }, fatto: "È tornata in bozza: non parte." },
  interrompi: { da: ["IN_INVIO"], a: { stato: "ANNULLATA", problema: null }, fatto: "Invio interrotto: chi non l'ha ancora ricevuta non la riceve." },
  riprendi: { da: ["ANNULLATA"], a: { stato: "PROGRAMMATA", quando: null }, fatto: "L'invio riprende da chi manca." },
  chiudi: { da: ["INVIATA"], a: { aggiungiDopo: false, problema: null }, fatto: "Chi si aggiunge da adesso non la riceve più." },
} as const;

export async function cambiaComunicazioneAction(comunicazione: string, passo: keyof typeof TRANSIZIONI): Promise<EsitoAzione> {
  return prova(async () => {
    const user = await requireAdminAction();
    const t = TRANSIZIONI[z.enum(Object.keys(TRANSIZIONI) as [keyof typeof TRANSIZIONI]).parse(passo)];
    const r = await prisma.comunicazione.updateMany({ where: { id: id.parse(comunicazione), stato: { in: [...t.da] } }, data: { ...t.a } });
    if (r.count === 0) throw new Avviso("Nel frattempo è cambiata: ricarica la pagina.");
    await audit({ userId: user.id, azione: passo === "sospendi" ? "COMUNICAZIONE_SOSPESA" : passo === "interrompi" ? "COMUNICAZIONE_INTERROTTA" : passo === "riprendi" ? "COMUNICAZIONE_RIPRESA" : "COMUNICAZIONE_CHIUSA", entita: "Comunicazione", entitaId: comunicazione });
    if (passo === "riprendi") inSottofondo();
    return t.fatto;
  });
}

export async function riprovaComunicazioneAction(comunicazione: string): Promise<EsitoAzione> {
  return prova(async () => {
    const user = await requireAdminAction();
    if (!isMailerConfigured()) throw new Avviso("La posta in uscita non è configurata.");
    const c = await prisma.comunicazione.findUnique({ where: { id: id.parse(comunicazione) }, select: { id: true, oggetto: true } });
    if (!c) throw new Avviso("Comunicazione non trovata.");
    await audit({ userId: user.id, azione: "COMUNICAZIONE_RIPROVATA", entita: "Comunicazione", entitaId: c.id, dettagli: { oggetto: c.oggetto } });
    // stesso lucchetto dell'invio periodico: le due cose non si pestano i piedi
    after(() => conLucchetto("comunicazioni", "MANUALE", () => riprovaComunicazione(c.id)).then(() => undefined, (e) => console.error("[comunicazioni] riprova:", e)));
    return "Riprovo quelle non partite: ricarica la pagina fra un minuto per vedere l'esito.";
  });
}

/** Una copia in bozza, con lo stesso testo e gli stessi destinatari, da usare come modello. */
export async function copiaComunicazioneAction(comunicazione: string): Promise<EsitoAzione> {
  return prova(async () => {
    const user = await requireStaffAction();
    const c = await prisma.comunicazione.findUnique({ where: { id: id.parse(comunicazione) } });
    if (!c) throw new Avviso("Comunicazione non trovata.");
    const n = await prisma.comunicazione.create({ data: { oggetto: c.oggetto, testo: c.testo, tipo: c.tipo, filtro: c.filtro, stato: "BOZZA", creataDaId: user.id } });
    await audit({ userId: user.id, azione: "COMUNICAZIONE_BOZZA", entita: "Comunicazione", entitaId: n.id, dettagli: { oggetto: c.oggetto } });
    return { id: n.id, message: "Copia pronta: controlla testo e destinatari." };
  });
}

/** Solo le bozze: quello che è stato inviato resta nella storia dei contatti. */
export async function eliminaComunicazioneAction(comunicazione: string): Promise<EsitoAzione> {
  const r = await prova(async () => {
    const user = await requireStaffAction();
    const c = await prisma.comunicazione.findUnique({ where: { id: id.parse(comunicazione) }, select: { oggetto: true, creataDaId: true } });
    if (c && c.creataDaId !== user.id) await requireAdminAction();
    const tolta = await prisma.comunicazione.deleteMany({ where: { id: comunicazione, stato: "BOZZA", invii: { none: {} } } });
    if (!c || tolta.count === 0) throw new Avviso("Si possono eliminare solo le bozze.");
    await audit({ userId: user.id, azione: "COMUNICAZIONE_ELIMINATA", entita: "Comunicazione", entitaId: comunicazione, dettagli: { oggetto: c.oggetto } });
    return "";
  });
  if (r.ok) redirect("/contatti/comunicazioni");
  return r;
}

// ---------------------------------------------------------------------------
// Collegamenti
// ---------------------------------------------------------------------------
export async function collegaMailchimpAction(_prev: EsitoAzione, f: FormData): Promise<EsitoAzione> {
  return prova(async () => {
    const user = await requireAdminAction();
    let elenchi;
    try {
      elenchi = await collegaMailchimp(z.string().trim().min(10, "Incolla la chiave API di Mailchimp.").max(200).parse(f.get("chiave") ?? ""));
    } catch (e) {
      if (e instanceof ErroreMailchimp) throw new Avviso(e.stato === 401 || e.stato === 403 ? "Mailchimp non riconosce questa chiave. Copiala tutta, compresa la parte finale dopo il trattino (per esempio «-us21»)." : `Mailchimp ha dato un errore (${e.stato}). Riprova fra qualche minuto.`);
      if (e instanceof z.ZodError) throw e;
      console.error("[mailchimp]", e);
      throw new Avviso("Mailchimp non risponde. Riprova fra qualche minuto.");
    }
    await audit({ userId: user.id, azione: "MAILCHIMP_COLLEGATO", entita: "Setting" });
    const r = await comunicazioniRegistrate("MANUALE", true);
    const esito = r.eseguito && r.risultato.iscritti ? ` ${conta(r.risultato.iscritti.iscritti, "iscritto è", "iscritti sono")} in rubrica.` : " Gli iscritti compariranno fra qualche minuto.";
    return `Collegato: ${elenchi.map((l) => `«${l.nome}»`).join(", ") || "nessun elenco trovato"}.${esito}`;
  });
}

export async function scollegaMailchimpAction(): Promise<EsitoAzione> {
  return prova(async () => {
    const user = await requireAdminAction();
    await scollegaMailchimp();
    await audit({ userId: user.id, azione: "MAILCHIMP_SCOLLEGATO", entita: "Setting" });
    return "Scollegato. Gli iscritti già letti restano in rubrica, ma non si aggiornano più.";
  });
}

export async function aggiornaIscrittiAction(): Promise<EsitoAzione> {
  return prova(async () => {
    await requireAdminAction();
    const r = await comunicazioniRegistrate("MANUALE", true);
    if (!r.eseguito) throw new Avviso(r.motivo);
    if (r.risultato.erroreIscritti || !r.risultato.iscritti) throw new Avviso("Mailchimp non ha risposto: controlla che la chiave sia ancora valida.");
    const { iscritti, nuovi, cambiati } = r.risultato.iscritti;
    return `${conta(iscritti, "iscritto", "iscritti")}: ${conta(nuovi, "nuovo", "nuovi")}, ${conta(cambiati, "cambiato", "cambiati")}.`;
  });
}

export async function collegaSitoAction(_prev: EsitoAzione, f: FormData): Promise<EsitoAzione> {
  return prova(async () => {
    const user = await requireAdminAction();
    const utente = z.string().trim().min(1, "Scrivi il nome utente di WordPress.").max(200).parse(f.get("utente") ?? "");
    const password = z.string().trim().min(10, "Incolla la password per le applicazioni.").max(200).parse(f.get("password") ?? "");
    let nome;
    try {
      ({ nome } = await collegaSito(utente, password));
    } catch (e) {
      console.error("[sito]", e);
      throw new Avviso(spiegaErroreSito(e));
    }
    await audit({ userId: user.id, azione: "SITO_COLLEGATO", entita: "Setting", dettagli: { utente } });
    return `Collegato al sito come ${nome}.`;
  });
}

export async function scollegaSitoAction(): Promise<EsitoAzione> {
  return prova(async () => {
    const user = await requireAdminAction();
    await scollegaSito();
    await audit({ userId: user.id, azione: "SITO_SCOLLEGATO", entita: "Setting" });
    return "Scollegato. Per sicurezza revoca anche la password per le applicazioni da WordPress, nella pagina del tuo profilo.";
  });
}
