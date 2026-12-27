import { NextResponse, type NextRequest } from "next/server";
import { audit } from "@/lib/audit";
import { disiscrivi } from "@/lib/contatti";
import { emailDaCodice } from "@/lib/segreti";

/**
 * Il pulsante «Annulla iscrizione» che Gmail e gli altri mostrano accanto al mittente (RFC 8058): il programma
 * di posta manda una POST senza cookie, e la firma nel codice vale come permesso. Con GET si va alla pagina.
 */
export async function POST(_request: NextRequest, ctx: RouteContext<"/api/disiscrizione/[codice]">) {
  const email = emailDaCodice((await ctx.params).codice);
  if (!email) return NextResponse.json({ error: "Collegamento non valido" }, { status: 404 });
  await disiscrivi(email);
  await audit({ userId: null, azione: "DISISCRIZIONE", entita: "Contatto", dettagli: { email } });
  return NextResponse.json({ ok: true });
}

export async function GET(_request: NextRequest, ctx: RouteContext<"/api/disiscrizione/[codice]">) {
  return new NextResponse(null, { status: 307, headers: { Location: `/disiscrizione/${encodeURIComponent((await ctx.params).codice)}` } });
}
