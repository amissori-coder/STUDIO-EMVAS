import { NextResponse, type NextRequest } from "next/server";
import { verifySessionToken } from "@/lib/auth/jwt";
import { SESSION_COOKIE } from "@/lib/constants";

// Percorsi pubblici (nessuna sessione richiesta)
const PUBLIC_PREFIXES = [
  "/login",
  "/invito",
  "/circolare", // rimando a una circolare del sito, che è pubblica: chi tocca l'avviso non deve rientrare per leggerla
  "/disiscrizione", // dal collegamento in fondo alle email: chi si cancella può non avere un accesso
  "/api/disiscrizione",
  "/iscriviti", // il modulo del sito e la conferma dall'email
  "/api/iscrizione",
  "/api/contatto", // «Richiedi un appuntamento» del sito
  "/api/auth",
  "/api/cron",
  "/api/health",
  "/manifest.webmanifest",
  "/sw.js",
  "/icons",
  "/favicon.ico",
];

// Percorsi consentiti agli utenti CLIENTE (portale)
const CLIENT_PREFIXES = ["/portale", "/api/portale", "/api/documenti", "/api/notifiche", "/api/push"];

function startsWithAny(pathname: string, prefixes: string[]) {
  return prefixes.some((p) => pathname === p || pathname.startsWith(p + "/") || pathname.startsWith(p + "?"));
}

/**
 * Intestazioni di sicurezza. Con Caddy le aggiunge il Caddyfile; con Cloudflare Tunnel
 * (PROXY_FIDATO=cloudflare) davanti all'applicazione non c'è nessun altro che lo faccia.
 */
function conSicurezza(risposta: NextResponse) {
  if (process.env.PROXY_FIDATO !== "cloudflare") return risposta;
  risposta.headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  risposta.headers.set("X-Content-Type-Options", "nosniff");
  risposta.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  risposta.headers.set("X-Frame-Options", "SAMEORIGIN");
  return risposta;
}

export async function proxy(request: NextRequest) {
  return conSicurezza(await instrada(request));
}

async function instrada(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (startsWithAny(pathname, PUBLIC_PREFIXES)) {
    return NextResponse.next();
  }

  const session = await verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value);
  const isApi = pathname.startsWith("/api/");

  if (!session) {
    // Le Server Action (header Next-Action) non possono seguire un redirect: le lasciamo passare,
    // i guard (requireXAction) rispondono con "Sessione scaduta" mostrato nel form.
    if (request.method === "POST" && request.headers.get("next-action")) {
      return NextResponse.next();
    }
    if (isApi) {
      return NextResponse.json({ error: "Non autenticato" }, { status: 401 });
    }
    const login = new URL("/login", request.url);
    if (pathname !== "/") login.searchParams.set("next", pathname + search);
    return NextResponse.redirect(login);
  }

  if (pathname === "/") {
    return NextResponse.redirect(new URL(session.ruolo === "CLIENTE" ? "/portale" : "/dashboard", request.url));
  }

  if (session.ruolo === "CLIENTE") {
    if (!startsWithAny(pathname, CLIENT_PREFIXES)) {
      if (isApi) return NextResponse.json({ error: "Accesso non consentito" }, { status: 403 });
      return NextResponse.redirect(new URL("/portale", request.url));
    }
    return NextResponse.next();
  }

  // Staff: il portale è riservato ai clienti
  if (pathname === "/portale" || pathname.startsWith("/portale/")) {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|.*\\.(?:png|jpg|jpeg|svg|gif|ico|webp|woff2?)$).*)"],
};
