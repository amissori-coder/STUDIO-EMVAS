import "server-only";
import type { GoogleAccount } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getValidAccessToken } from "@/lib/gmail";
import { haServizio, type ServizioGoogle } from "@/lib/google/servizi";
import { indirizzoApi, type ApiGoogle } from "@/lib/google/indirizzi";

export class GoogleApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
    this.name = "GoogleApiError";
  }
}

/** Account Google dell'utente, solo se ha attivato il servizio richiesto. */
export async function accountConServizio(userId: string, servizio: ServizioGoogle): Promise<GoogleAccount | null> {
  const account = await prisma.googleAccount.findUnique({ where: { userId } });
  return account && haServizio(account.scope, servizio) ? account : null;
}

function messaggioErrore(status: number, corpo: string): string {
  try {
    const j = JSON.parse(corpo) as { error?: { message?: string } | string; error_description?: string };
    const m = typeof j.error === "string" ? (j.error_description ?? j.error) : j.error?.message;
    if (m) return `Google ha risposto ${status}: ${m}`;
  } catch {
    // corpo non JSON
  }
  return `Google ha risposto ${status}`;
}

/**
 * Chiamata autenticata a un'API Google per conto dell'account. Rinnova il token se serve.
 * Restituisce il JSON (oppure null per le risposte senza corpo). Lancia GoogleApiError sugli errori.
 */
export async function googleFetch<T>(account: GoogleAccount, api: ApiGoogle, path: string, init?: RequestInit & { raw?: false }): Promise<T> {
  const res = await googleRichiesta(account, indirizzoApi(api) + path, init);
  if (res.status === 204) return null as T;
  const testo = await res.text();
  return (testo ? JSON.parse(testo) : null) as T;
}

/** Come googleFetch ma restituisce la risposta grezza (serve per leggere le intestazioni). */
export async function googleRichiesta(account: GoogleAccount, url: string, init?: RequestInit): Promise<Response> {
  const token = await getValidAccessToken(account);
  const res = await fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, ...(init?.body && !(init.headers as Record<string, string> | undefined)?.["Content-Type"] ? { "Content-Type": "application/json" } : {}), ...init?.headers },
    signal: init?.signal ?? AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new GoogleApiError(messaggioErrore(res.status, await res.text()), res.status);
  return res;
}

/** Vero se l'oggetto non esiste più su Google (cancellato a mano dall'utente). */
export function nonTrovato(e: unknown): boolean {
  return e instanceof GoogleApiError && (e.status === 404 || e.status === 410);
}
