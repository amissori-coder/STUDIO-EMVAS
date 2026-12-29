import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { exchangeCodeForTokens, fetchGoogleUserInfo, isGoogleConfigured } from "@/lib/auth/google";
import { apriSessione, preparaAttivazione, richiedeCodice } from "@/lib/auth/accesso";
import { deveAttivareDuePassaggi } from "@/lib/auth/protezioni";
import { avviaSecondoPasso } from "@/lib/auth/secondo-passo";
import { getCurrentUser, isStaff } from "@/lib/auth/guards";
import { isSafeInternalPath } from "@/lib/auth/redirect";
import { normalizeEmail } from "@/lib/utils";
import { audit } from "@/lib/audit";
import type { Ruolo } from "@/lib/constants";
import { SERVIZI_GOOGLE, haServizio, serviziDaScope } from "@/lib/google/servizi";

const STATE_COOKIE = "emvas_google_state";

const stateSchema = z.object({
  n: z.string().min(1),
  mode: z.enum(["login", "connect"]),
  next: z.string().optional(),
  /** servizi che l'utente ha chiesto di attivare (solo mode=connect) */
  s: z.array(z.enum(SERVIZI_GOOGLE)).optional(),
});

function parseState(raw: string | null): z.infer<typeof stateSchema> | null {
  if (!raw) return null;
  try {
    const parsed = stateSchema.safeParse(JSON.parse(Buffer.from(raw, "base64url").toString("utf8")));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const fail = (code: string, mode: "login" | "connect" = "login") => {
    const res = NextResponse.redirect(new URL(mode === "connect" ? `/impostazioni?errore=${code}` : `/login?errore=${code}`, request.url));
    res.cookies.delete(STATE_COOKIE);
    return res;
  };

  if (!isGoogleConfigured()) return fail("google-non-configurato");
  if (url.searchParams.get("error")) return fail("google-negato");

  const state = parseState(url.searchParams.get("state"));
  if (!state) return fail("google-stato");
  const nonce = request.cookies.get(STATE_COOKIE)?.value;
  if (!nonce || nonce !== state.n) return fail("google-stato", state.mode);

  const code = url.searchParams.get("code");
  if (!code) return fail("google-errore", state.mode);

  try {
    const tokens = await exchangeCodeForTokens(code);
    const info = await fetchGoogleUserInfo(tokens.access_token);
    const googleEmail = normalizeEmail(info.email);
    const allowedDomain = process.env.GOOGLE_ALLOWED_DOMAIN?.toLowerCase();
    if (allowedDomain && !googleEmail.endsWith(`@${allowedDomain}`)) return fail("google-dominio", state.mode);

    let user;
    let sessionVersion = 0;
    let serveCodice = false;
    let deveAttivare = false;
    if (state.mode === "connect") {
      user = await getCurrentUser();
      if (!user || !isStaff(user)) return fail("google-utente", "connect");
    } else {
      const found = await prisma.user.findUnique({ where: { email: googleEmail } });
      if (!found || !found.attivo || !["ADMIN", "COLLABORATORE"].includes(found.ruolo)) return fail("google-utente");
      user = { id: found.id, email: found.email, nome: found.nome, ruolo: found.ruolo as Ruolo };
      sessionVersion = found.sessionVersion;
      // Google sostituisce la password, non il codice: con la verifica in due passaggi attiva si passa
      // comunque dalla pagina del codice
      serveCodice = richiedeCodice(found);
      // e chi non l'ha ancora, se per lo studio è obbligatoria, la configura prima di entrare
      deveAttivare = deveAttivareDuePassaggi(found);
    }

    // I permessi possono essere deselezionati nella schermata di consenso: un servizio richiesto ma non
    // concesso non va attivato (ogni chiamata fallirebbe con 403).
    const richiesti = state.s ?? [];
    const concessi = richiesti.length > 0 && richiesti.every((servizio) => haServizio(tokens.scope, servizio));
    // Lo stesso account Google non può essere collegato da due utenti diversi (email duplicate e notifiche doppie).
    const altroUtente = await prisma.googleAccount.findFirst({
      where: { googleEmail, userId: { not: user.id } },
      select: { id: true },
    });
    if (state.mode === "connect") {
      if (!concessi) return fail("google-scope", "connect");
      if (richiesti.includes("drive") && user.ruolo !== "ADMIN") return fail("google-servizio", "connect");
      if (altroUtente) return fail("google-casella-usata", "connect");
      // Un altro account al posto di quello collegato: le email importate dal primo resterebbero
      // intestate al secondo (collegamenti a Gmail e allegati non funzionerebbero più), e così eventi e
      // contatti. Si chiede di scollegare prima, operazione che dice chiaramente che cosa viene rimosso.
      const collegata = await prisma.googleAccount.findUnique({ where: { userId: user.id }, select: { googleEmail: true } });
      if (collegata && normalizeEmail(collegata.googleEmail) !== googleEmail) return fail("google-casella-diversa", "connect");
    }

    // I servizi si attivano SOLO da Impostazioni (mode=connect). Un accesso con Google non scrive mai i
    // token: prima lo faceva, e la casella veniva importata e mostrata allo studio senza che l'utente lo
    // avesse chiesto.
    if (state.mode === "connect" && concessi && !altroUtente) {
      // Salva/aggiorna i token (il refresh token arriva solo con prompt=consent)
      const existing = await prisma.googleAccount.findUnique({ where: { userId: user.id } });
      await prisma.googleAccount.upsert({
        where: { userId: user.id },
        create: {
          userId: user.id,
          googleEmail,
          accessToken: tokens.access_token,
          refreshToken: tokens.refresh_token ?? null,
          expiresAt: new Date(Date.now() + tokens.expires_in * 1000),
          scope: tokens.scope,
        },
        update: {
          googleEmail,
          accessToken: tokens.access_token,
          refreshToken: tokens.refresh_token ?? existing?.refreshToken ?? null,
          expiresAt: new Date(Date.now() + tokens.expires_in * 1000),
          scope: tokens.scope,
          syncError: null,
        },
      });
    }

    if (state.mode === "login" && serveCodice) {
      await avviaSecondoPasso({ sub: user.id, sv: sessionVersion, metodo: "google", next: state.next ?? "" });
      await audit({ userId: user.id, azione: "LOGIN_ATTESA_CODICE", entita: "User", entitaId: user.id, dettagli: { metodo: "google" } });
      const res = NextResponse.redirect(new URL("/login/codice", request.url));
      res.cookies.delete(STATE_COOKIE);
      return res;
    }
    if (state.mode === "login" && deveAttivare) {
      await preparaAttivazione(user.id);
      await avviaSecondoPasso({ sub: user.id, sv: sessionVersion, metodo: "google", next: state.next ?? "" });
      await audit({ userId: user.id, azione: "LOGIN_ATTESA_ATTIVAZIONE", entita: "User", entitaId: user.id, dettagli: { metodo: "google" } });
      const res = NextResponse.redirect(new URL("/login/attiva", request.url));
      res.cookies.delete(STATE_COOKIE);
      return res;
    }
    if (state.mode === "login") {
      await apriSessione(user);
      await audit({ userId: user.id, azione: "LOGIN_GOOGLE", entita: "User", entitaId: user.id });
    } else {
      const soloPosta = (state.s ?? []).every((servizio) => servizio === "gmail");
      await audit({
        userId: user.id,
        azione: soloPosta ? "GMAIL_COLLEGATO" : "GOOGLE_SERVIZIO_ATTIVATO",
        entita: "GoogleAccount",
        entitaId: user.id,
        dettagli: { googleEmail, servizi: state.s ?? [], attivi: serviziDaScope(tokens.scope) },
      });
    }

    const next = isSafeInternalPath(state.next) && !state.next.startsWith("/portale") ? state.next : null;
    const soloGmail = (state.s ?? []).length === 1 && state.s?.[0] === "gmail";
    const dest =
      state.mode === "connect"
        ? (next ?? (soloGmail ? "/impostazioni?messaggio=gmail-collegato" : `/impostazioni?messaggio=google-attivato&servizi=${(state.s ?? []).join(",")}#google`))
        : (next ?? "/dashboard");
    const res = NextResponse.redirect(new URL(dest, request.url));
    res.cookies.delete(STATE_COOKIE);
    return res;
  } catch (e) {
    console.error("[google callback]", e);
    return fail("google-errore", state.mode);
  }
}
