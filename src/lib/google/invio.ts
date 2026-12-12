import "server-only";
import MailComposer from "nodemailer/lib/mail-composer";
import { prisma } from "@/lib/db";
import { accountConServizio, googleFetch } from "@/lib/google/api";

export interface NuovaEmail {
  a: string[];
  cc?: string[];
  oggetto: string;
  testo: string;
  /** id (della piattaforma) dell'email a cui si risponde: tiene la risposta nella stessa conversazione */
  rispostaA?: string | null;
}

function componi(opts: { da: string; a: string[]; cc: string[]; oggetto: string; testo: string; inReplyTo?: string; references?: string }): Promise<Buffer> {
  const mail = new MailComposer({ from: opts.da, to: opts.a, cc: opts.cc.length ? opts.cc : undefined, subject: opts.oggetto, text: opts.testo, inReplyTo: opts.inReplyTo, references: opts.references });
  return new Promise((resolve, reject) => mail.compile().build((err, msg) => (err ? reject(err) : resolve(msg))));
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

  const mime = await componi({ da: `"${nome.replace(/["\\]/g, "")}" <${account.googleEmail}>`, a: email.a, cc: email.cc ?? [], oggetto: email.oggetto, testo: email.testo, inReplyTo, references });
  const inviata = await googleFetch<{ id: string; threadId?: string }>(account, "gmail", "/users/me/messages/send", {
    method: "POST",
    body: JSON.stringify({ raw: mime.toString("base64url"), ...(threadId ? { threadId } : {}) }),
  });
  return { gmailId: inviata.id, threadId: inviata.threadId ?? null, accountId: account.id };
}
