import { NextResponse, type NextRequest } from "next/server";
import { randomBytes } from "node:crypto";
import { buildGoogleAuthUrl, isGoogleConfigured } from "@/lib/auth/google";
import { getCurrentUser, isStaff } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import { leggiServizi, serviziConDipendenze, serviziDaScope, type ServizioGoogle } from "@/lib/google/servizi";

const GOOGLE_STATE_COOKIE = "emvas_google_state";

/**
 * Avvia il flusso OAuth Google. mode=login (accesso staff, solo identità) oppure mode=connect: attiva per
 * l'utente corrente i servizi indicati in `servizi` (es. servizi=calendario,contatti; senza parametro: gmail).
 * A Google si chiedono i permessi dei servizi già attivi più quelli nuovi, e nient'altro.
 */
export async function GET(request: NextRequest) {
  if (!isGoogleConfigured()) {
    return NextResponse.redirect(new URL("/login?errore=google-non-configurato", request.url));
  }
  const mode = request.nextUrl.searchParams.get("mode") === "connect" ? "connect" : "login";
  const next = request.nextUrl.searchParams.get("next") ?? "";
  let loginHint: string | undefined;
  let richiesti: ServizioGoogle[] = [];
  let servizi: ServizioGoogle[] = [];

  if (mode === "connect") {
    const user = await getCurrentUser();
    if (!user || !isStaff(user)) return NextResponse.redirect(new URL("/login", request.url));
    const param = request.nextUrl.searchParams.get("servizi");
    richiesti = serviziConDipendenze(param === null ? ["gmail"] : leggiServizi(param));
    // l'archivio su Drive è dello studio: lo attiva solo un amministratore
    if (user.ruolo !== "ADMIN") richiesti = richiesti.filter((s) => s !== "drive");
    if (richiesti.length === 0) return NextResponse.redirect(new URL("/impostazioni?errore=google-servizio", request.url));
    const account = await prisma.googleAccount.findUnique({ where: { userId: user.id }, select: { googleEmail: true, scope: true } });
    servizi = [...new Set([...serviziDaScope(account?.scope), ...richiesti])];
    loginHint = account?.googleEmail ?? user.email;
  }

  const nonce = randomBytes(16).toString("hex");
  const state = Buffer.from(JSON.stringify({ n: nonce, mode, next, s: richiesti })).toString("base64url");
  const res = NextResponse.redirect(buildGoogleAuthUrl(state, { mode, loginHint, servizi }));
  res.cookies.set(GOOGLE_STATE_COOKIE, nonce, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 600 });
  return res;
}
