import "server-only";

import { indirizzoApi } from "@/lib/google/indirizzi";
import { SCOPE_IDENTITA, scopePerServizi, type ServizioGoogle } from "@/lib/google/servizi";

/** Accesso con Google: solo l'identità. Non deve MAI chiedere la posta né altri servizi. */
export const LOGIN_SCOPES = SCOPE_IDENTITA;

export function isGoogleConfigured() {
  return !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

export function getRedirectUri() {
  const base = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  return `${base}/api/auth/google/callback`;
}

/**
 * Indirizzo della schermata di Google. Con mode "login" chiede soltanto l'identità: premere «Accedi con
 * Google» non deve collegare nessun servizio. I servizi (posta, calendario, contatti, Drive) si attivano
 * solo con mode "connect", da Impostazioni, e si chiedono solo i permessi dei servizi indicati: quelli
 * già attivi più quello che l'utente sta attivando.
 */
export function buildGoogleAuthUrl(state: string, opts: { mode: "login" | "connect"; loginHint?: string; servizi?: readonly ServizioGoogle[] }) {
  const collega = opts.mode === "connect";
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID ?? "",
    redirect_uri: getRedirectUri(),
    response_type: "code",
    scope: (collega ? scopePerServizi(opts.servizi ?? []) : LOGIN_SCOPES).join(" "),
    // il token di rinnovo serve solo per lavorare quando l'utente non c'è
    access_type: collega ? "offline" : "online",
    prompt: collega ? "consent" : "select_account",
    include_granted_scopes: "false",
    state,
  });
  if (opts.loginHint) params.set("login_hint", opts.loginHint);
  if (process.env.GOOGLE_ALLOWED_DOMAIN) params.set("hd", process.env.GOOGLE_ALLOWED_DOMAIN);
  return `${indirizzoApi("auth")}?${params.toString()}`;
}

export interface GoogleTokens {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  scope: string;
  token_type: string;
  id_token?: string;
}

export async function exchangeCodeForTokens(code: string): Promise<GoogleTokens> {
  const res = await fetch(indirizzoApi("token"), {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID ?? "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      redirect_uri: getRedirectUri(),
      grant_type: "authorization_code",
    }),
  });
  if (!res.ok) {
    throw new Error(`Scambio codice Google fallito: ${res.status} ${await res.text()}`);
  }
  return (await res.json()) as GoogleTokens;
}

export async function refreshAccessToken(refreshToken: string): Promise<GoogleTokens> {
  const res = await fetch(indirizzoApi("token"), {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      refresh_token: refreshToken,
      client_id: process.env.GOOGLE_CLIENT_ID ?? "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      grant_type: "refresh_token",
    }),
  });
  if (!res.ok) {
    throw new Error(`Rinnovo token Google fallito: ${res.status} ${await res.text()}`);
  }
  return (await res.json()) as GoogleTokens;
}

export interface GoogleUserInfo {
  sub: string;
  email: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
  hd?: string;
}

export async function fetchGoogleUserInfo(accessToken: string): Promise<GoogleUserInfo> {
  const res = await fetch(indirizzoApi("userinfo"), { headers: { Authorization: `Bearer ${accessToken}` } });
  if (!res.ok) throw new Error(`Lettura profilo Google fallita: ${res.status}`);
  return (await res.json()) as GoogleUserInfo;
}
