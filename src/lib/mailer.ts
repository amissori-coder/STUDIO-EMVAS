import "server-only";
import nodemailer, { type Transporter } from "nodemailer";

export function isMailerConfigured() {
  return !!(process.env.SMTP_HOST && process.env.SMTP_FROM);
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
  if (!isMailerConfigured()) return false;
  try {
    await getTransporter().sendMail({
      from: process.env.SMTP_FROM,
      to: opts.to,
      subject: opts.subject,
      text: opts.text,
      html: opts.html,
      headers: opts.disiscrizione ? { "List-Unsubscribe": `<${opts.disiscrizione}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } : undefined,
    });
    return true;
  } catch (e) {
    console.error("[mailer] invio fallito:", e);
    return false;
  }
}
