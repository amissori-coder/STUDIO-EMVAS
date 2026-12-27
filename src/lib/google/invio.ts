import "server-only";
import MailComposer from "nodemailer/lib/mail-composer";
import { prisma } from "@/lib/db";
import { accountConServizio, GoogleApiError, googleFetch } from "@/lib/google/api";

export interface NuovaEmail {
  a: string[];
  cc?: string[];
  oggetto: string;
  testo: string;
  /** id (della piattaforma) dell'email a cui si risponde: tiene la risposta nella stessa conversazione */
  rispostaA?: string | null;
}

function componi(opts: ConstructorParameters<typeof MailComposer>[0]): Promise<Buffer> {
  const mail = new MailComposer(opts);
  return new Promise((resolve, reject) => mail.compile().build((err, msg) => (err ? reject(err) : resolve(msg))));
}

const mittente = (nome: string, email: string) => `"${nome.replace(/["\\\r\n]/g, "")}" <${email}>`;

/** Un'email della piattaforma (avviso, circolare, comunicazione) dal Gmail scelto per la posta in uscita. Lancia se non parte. */
export async function inviaAutomatica(userId: string, nome: string, m: { to: string; subject: string; text: string; html?: string; headers: Record<string, string> }) {
  const account = await accountConServizio(userId, "invio");
  if (!account) throw new Error("l'invio da Gmail non è più attivo per la casella scelta");
  const corpo = JSON.stringify({ raw: (await componi({ from: mittente(nome, account.googleEmail), ...m })).toString("base64url") });
  const manda = () => googleFetch<{ id: string }>(account, "gmail", "/users/me/messages/send", { method: "POST", body: corpo });
  try {
    await manda();
  } catch (e) {
    // 429: Gmail chiede di rallentare e l'email non è partita, quindi si può riprovare senza rischio di doppioni
    if (!(e instanceof GoogleApiError && e.status === 429)) throw e;
    await new Promise((r) => setTimeout(r, 3000));
    await manda();
  }
}

/**
 * Invia un'email dalla casella Gmail dell'utente. Parte davvero dalla sua casella: resta nella Posta
 * inviata di Gmail e rientra nella piattaforma alla sincronizzazione successiva.
 */
export async function inviaEmail(userId: string, nome: string, email: NuovaEmail): Promise<{ gmailId: string; threadId: string | null; accountId: string }> {
  const account = await accountConServizio(userId, "invio");
  if (!account) throw new Error("L'invio da Gmail non è attivo: attivalo da Impostazioni.");

  let threadId: string | undefined;
  let inReplyTo: string | undefined;
  let references: string | undefined;
  if (email.rispostaA) {
    const originale = await prisma.emailMessage.findUnique({ where: { id: email.rispostaA }, select: { accountId: true, gmailId: true, threadId: true } });
    // la conversazione esiste solo nella casella che ha ricevuto il messaggio
    if (originale && originale.accountId === account.id) {
      threadId = originale.threadId;
      try {
        const m = await googleFetch<{ payload?: { headers?: { name: string; value: string }[] } }>(account, "gmail", `/users/me/messages/${encodeURIComponent(originale.gmailId)}?format=metadata&metadataHeaders=Message-ID&metadataHeaders=References`);
        const h = (n: string) => m.payload?.headers?.find((x) => x.name.toLowerCase() === n)?.value;
        inReplyTo = h("message-id");
        references = [h("references"), inReplyTo].filter(Boolean).join(" ") || undefined;
      } catch {
        // senza intestazioni la risposta parte comunque, nella stessa conversazione grazie a threadId
      }
    }
  }

  const mime = await componi({ from: mittente(nome, account.googleEmail), to: email.a, cc: email.cc?.length ? email.cc : undefined, subject: email.oggetto, text: email.testo, inReplyTo, references });
  const inviata = await googleFetch<{ id: string; threadId?: string }>(account, "gmail", "/users/me/messages/send", {
    method: "POST",
    body: JSON.stringify({ raw: mime.toString("base64url"), ...(threadId ? { threadId } : {}) }),
  });
  return { gmailId: inviata.id, threadId: inviata.threadId ?? null, accountId: account.id };
}
