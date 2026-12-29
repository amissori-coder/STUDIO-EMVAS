// Le due protezioni dell'accesso che si possono spegnere dal file di configurazione (.env), e la regola su chi deve
// avere la verifica in due passaggi. Niente database e niente «server-only»: lo usano anche le prove.
import { RUOLI_STAFF, type Ruolo } from "@/lib/constants";

type Ambiente = Record<string, string | undefined>;

/**
 * Per lo studio (amministratori e collaboratori) la verifica in due passaggi è obbligatoria: chi non l'ha ancora la
 * configura al primo accesso, prima di entrare. DUE_PASSAGGI_STAFF=facoltativi la rende di nuovo una scelta di ognuno.
 * I clienti entrano sempre con email e password.
 */
export function duePassaggiObbligatori(env: Ambiente = process.env) {
  return (env.DUE_PASSAGGI_STAFF ?? "").trim().toLowerCase() !== "facoltativi";
}

/** La casella «Non sono un robot» nella pagina di accesso. ACCESSO_ANTIROBOT=spento la toglie. */
export function antirobotAttivo(env: Ambiente = process.env) {
  return (env.ACCESSO_ANTIROBOT ?? "").trim().toLowerCase() !== "spento";
}

/** La verifica in due passaggi è attiva e completa (una chiave ancora in configurazione non conta). */
export function haDuePassaggi(user: { totpAttivo: boolean; totpSecret: string | null }) {
  return user.totpAttivo && !!user.totpSecret;
}

/** Password giusta, ma prima di entrare questa persona deve collegare l'app di autenticazione. */
export function deveAttivareDuePassaggi(user: { ruolo: string; totpAttivo: boolean; totpSecret: string | null }, env: Ambiente = process.env) {
  return duePassaggiObbligatori(env) && RUOLI_STAFF.includes(user.ruolo as Ruolo) && !haDuePassaggi(user);
}
