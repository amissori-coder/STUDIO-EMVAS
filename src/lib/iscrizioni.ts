import "server-only";
import { checkRateLimit, recordAttempt } from "@/lib/auth/rate-limit";
import { emailIscrizione, emailValida } from "@/lib/contatti-regole";
import { postaConfigurata, sendEmail } from "@/lib/mailer";
import { appUrl } from "@/lib/notifications";
import { prisma } from "@/lib/db";
import { codiceIscrizione } from "@/lib/segreti";

/**
 * L'iscrizione alle comunicazioni dal sito o dalla pagina /iscriviti. Chi scrive un indirizzo riceve un'email e
 * diventa un iscritto solo quando conferma da lì: così nessuno può iscrivere altri, e resta la prova del consenso.
 */
export const ESITI_ISCRIZIONE = ["inviata", "indirizzo", "troppe", "ferma"] as const;
export type EsitoIscrizione = (typeof ESITI_ISCRIZIONE)[number];

const ORA = 3600_000;
/** Il modulo è pubblico e fa partire email dalla casella dello studio: senza limiti chiunque potrebbe usarlo per disturbare altri. */
const LIMITI = { persona: { max: 3, ms: 24 * ORA }, provenienza: { max: 10, ms: ORA }, tutti: { max: 100, ms: 24 * ORA } };

export async function chiediIscrizione({ email: scritta, nome, ip }: { email: string; nome: string | null; ip: string }): Promise<EsitoIscrizione> {
  const email = emailValida(scritta);
  if (!email) return "indirizzo";
  const chiavi = [
    [`iscrizione:ip:${ip}`, LIMITI.provenienza],
    ["iscrizione:tutti", LIMITI.tutti],
  ] as const;
  if (chiavi.some(([k, l]) => !checkRateLimit(k, l.max, l.ms).ok)) return "troppe";
  if (!(await postaConfigurata())) return "ferma";
  recordAttempt(chiavi[0][0], LIMITI.provenienza.ms);

  // a chi è già iscritto, o ha già chiesto più volte, non si riscrive; la risposta è la stessa, per non dire a chi prova chi c'è in rubrica
  const persona = `iscrizione:email:${email}`;
  const gia = await prisma.contatto.findUnique({ where: { email }, select: { iscrizione: true } });
  if (gia?.iscrizione === "ISCRITTO" || !checkRateLimit(persona, LIMITI.persona.max, LIMITI.persona.ms).ok) return "inviata";

  recordAttempt(persona, LIMITI.persona.ms);
  recordAttempt("iscrizione:tutti", LIMITI.tutti.ms);
  const m = emailIscrizione(appUrl(`/iscriviti/${codiceIscrizione(email, nome)}`));
  return (await sendEmail({ to: email, subject: m.oggetto, text: m.testo, html: m.html })) ? "inviata" : "ferma";
}
