import "server-only";
import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes, timingSafeEqual } from "node:crypto";
import { segretoDelServer } from "@/lib/auth/jwt";

/**
 * Le chiavi di altri servizi (la password del sito) salvate nel database: cifrate con una chiave ricavata da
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

const firma = (uso: string, testo: string) => createHmac("sha256", chiave(uso)).update(testo).digest("base64url").slice(0, 27);

function firmato(uso: string, testo: string) {
  return `${Buffer.from(testo).toString("base64url")}.${firma(uso, testo)}`;
}
function leggiFirmato(uso: string, codice: string): string | null {
  const [a, b] = codice.split(".");
  if (!a || !b || codice.length > 2000) return null;
  const testo = Buffer.from(a, "base64url").toString("utf8");
  const attesa = Buffer.from(firma(uso, testo));
  const data = Buffer.from(b);
  return attesa.length === data.length && timingSafeEqual(attesa, data) ? testo : null;
}

/** Il codice nel collegamento «non voglio più riceverne»: porta l'indirizzo e una firma, così nessuno può cancellare altri. */
export const codiceDisiscrizione = (email: string) => firmato("disiscrizione", email);
export const emailDaCodice = (codice: string) => leggiFirmato("disiscrizione", codice);

const GIORNI_CONFERMA = 7;

/**
 * Il codice nell'email «conferma l'iscrizione»: porta con sé tutto quello che serve, quindi di chi non conferma
 * la piattaforma non conserva niente.
 */
export function codiceIscrizione(email: string, nome: string | null, adesso = new Date()) {
  return firmato("iscrizione", JSON.stringify([email, nome, adesso.getTime() + GIORNI_CONFERMA * 86_400_000]));
}
export function iscrizioneDaCodice(codice: string, adesso = new Date()): { email: string; nome: string | null } | null {
  const testo = leggiFirmato("iscrizione", codice);
  if (!testo) return null;
  const [email, nome, scade] = JSON.parse(testo) as [string, string | null, number];
  return scade > adesso.getTime() ? { email, nome } : null;
}
