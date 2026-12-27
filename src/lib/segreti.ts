import "server-only";
import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes, timingSafeEqual } from "node:crypto";
import { segretoDelServer } from "@/lib/auth/jwt";

/**
 * Chiavi di altri servizi (Mailchimp, il sito) salvate nel database: cifrate con una chiave ricavata da
 * SESSION_SECRET, così una copia del database da sola non basta a usarle. Se SESSION_SECRET cambia non si
 * leggono più, e il servizio va collegato di nuovo.
 */
const chiave = (uso: string) => Buffer.from(hkdfSync("sha256", segretoDelServer(), "studio-emvas", uso, 32));

export function cifra(testo: string) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", chiave("impostazioni"), iv);
  const dati = Buffer.concat([c.update(testo, "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), dati]).toString("base64url");
}

export function decifra(cifrato: string | null | undefined): string | null {
  if (!cifrato) return null;
  try {
    const b = Buffer.from(cifrato, "base64url");
    const d = createDecipheriv("aes-256-gcm", chiave("impostazioni"), b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28));
    return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8");
  } catch {
    return null;
  }
}

const firma = (email: string) => createHmac("sha256", chiave("disiscrizione")).update(email).digest("base64url").slice(0, 27);

/** Il codice nel collegamento «non voglio più riceverne»: porta l'indirizzo e una firma, così nessuno può cancellare altri. */
export function codiceDisiscrizione(email: string) {
  return `${Buffer.from(email).toString("base64url")}.${firma(email)}`;
}
export function emailDaCodice(codice: string): string | null {
  const [a, b] = codice.split(".");
  if (!a || !b || codice.length > 500) return null;
  const email = Buffer.from(a, "base64url").toString("utf8");
  const attesa = Buffer.from(firma(email));
  const data = Buffer.from(b);
  return attesa.length === data.length && timingSafeEqual(attesa, data) ? email : null;
}
