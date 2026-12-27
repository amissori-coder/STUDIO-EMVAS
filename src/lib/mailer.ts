import "server-only";
import nodemailer, { type Transporter } from "nodemailer";
import { prisma } from "@/lib/db";
import { TESTATA_AUTOMATICA } from "@/lib/gmail-regole";
import { accountConServizio } from "@/lib/google/api";
import { inviaAutomatica } from "@/lib/google/invio";

/**
 * La posta in uscita della piattaforma: avvisi, circolari, email ai gruppi. Parte dal Gmail che un amministratore
 * ha scelto (Contatti → Collegamenti); se nessuno l'ha scelto, dal server SMTP indicato nel file .env. Se il Gmail
 * scelto smette di funzionare non si ripiega sull'altro: i clienti vedrebbero un mittente diverso senza che
 * nessuno l'abbia deciso.
 */
const CASELLA = "posta.gmail"; // { userId, nome }

export type PostaInUscita =
  | { via: "GMAIL"; funziona: boolean; userId: string; nome: string; email: string | null }
  | { via: "SMTP"; funziona: true; da: string };

function casellaScelta(valore: string | undefined): { userId: string; nome: string } | null {
  if (!valore) return null;
  try {
    const v = JSON.parse(valore) as { userId?: unknown; nome?: unknown };
    return typeof v.userId === "string" ? { userId: v.userId, nome: typeof v.nome === "string" ? v.nome : "Studio EMVAS" } : null;
  } catch {
    return null;
  }
}

/** Da dove parte la posta; null se non è mai stata configurata. */
export async function postaInUscita(): Promise<PostaInUscita | null> {
  const scelta = casellaScelta((await prisma.setting.findUnique({ where: { key: CASELLA } }))?.value);
  if (scelta) {
    const [utente, account] = await Promise.all([prisma.user.findUnique({ where: { id: scelta.userId }, select: { attivo: true } }), accountConServizio(scelta.userId, "invio")]);
    return { via: "GMAIL", funziona: !!utente?.attivo && !!account, ...scelta, email: account?.googleEmail ?? null };
  }
  return process.env.SMTP_HOST && process.env.SMTP_FROM ? { via: "SMTP", funziona: true, da: process.env.SMTP_FROM } : null;
}

/** Si possono mandare email? */
export async function postaConfigurata() {
  return (await postaInUscita())?.funziona ?? false;
}

export async function scegliGmail(userId: string, nome: string) {
  const value = JSON.stringify({ userId, nome });
  await prisma.setting.upsert({ where: { key: CASELLA }, create: { key: CASELLA, value }, update: { value } });
}

export async function lasciaGmail() {
  await prisma.setting.deleteMany({ where: { key: CASELLA } });
}

let transporter: Transporter | null = null;

function getTransporter() {
  if (transporter) return transporter;
  const port = Number(process.env.SMTP_PORT ?? 587);
  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    // una connessione riusata: una circolare a molti clienti non deve rifare l'accesso per ogni email (i server di posta lo limitano)
    pool: true,
    maxConnections: 1,
    connectionTimeout: 15_000,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
  });
  return transporter;
}

/** `disiscrizione`: indirizzo che cancella chi riceve, per il pulsante che Gmail e gli altri mostrano accanto al mittente. */
export async function sendEmail(opts: { to: string; subject: string; text: string; html?: string; disiscrizione?: string | null }) {
  try {
    const posta = await postaInUscita();
    if (!posta?.funziona) return false;
    const headers = {
      [TESTATA_AUTOMATICA]: "automatica",
      ...(opts.disiscrizione ? { "List-Unsubscribe": `<${opts.disiscrizione}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } : {}),
    };
    const { to, subject, text, html } = opts;
    if (posta.via === "GMAIL") await inviaAutomatica(posta.userId, posta.nome, { to, subject, text, html, headers });
    else await getTransporter().sendMail({ from: posta.da, to, subject, text, html, headers });
    return true;
  } catch (e) {
    console.error("[mailer] invio fallito:", e);
    return false;
  }
}
