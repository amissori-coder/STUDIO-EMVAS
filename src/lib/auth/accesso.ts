import "server-only";
import { prisma } from "@/lib/db";
import { createSession } from "@/lib/auth/session";
import { chiudiSecondoPasso } from "@/lib/auth/secondo-passo";
import { generaSegreto } from "@/lib/auth/totp";
import { haDuePassaggi } from "@/lib/auth/protezioni";
import type { Ruolo } from "@/lib/constants";

/**
 * Ultimo atto di ogni accesso riuscito (password, Google, codice, invito): l'ora dell'ultimo accesso si
 * scrive solo qui, cioè dopo TUTTI i passaggi richiesti, e la sessione porta la versione corrente.
 */
export async function apriSessione(user: { id: string; email: string; nome: string; ruolo: string }) {
  const aggiornato = await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() }, select: { sessionVersion: true } });
  await chiudiSecondoPasso();
  await createSession({ sub: user.id, email: user.email, nome: user.nome, ruolo: user.ruolo as Ruolo, sv: aggiornato.sessionVersion });
}

/** La verifica in due passaggi è attiva e completa (un segreto in configurazione non conta). */
export function richiedeCodice(user: { totpAttivo: boolean; totpSecret: string | null }) {
  return haDuePassaggi(user);
}

/**
 * Prima di mandare a /login/attiva chi deve ancora configurare la verifica in due passaggi: una chiave nuova da
 * collegare all'app. Sempre nuova: quella di un tentativo lasciato a metà potrebbe averla vista qualcun altro.
 */
export async function preparaAttivazione(userId: string) {
  await prisma.user.updateMany({ where: { id: userId, totpAttivo: false }, data: { totpSecret: generaSegreto(), totpUltimoPasso: null } });
}
