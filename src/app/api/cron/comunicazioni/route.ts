import { NextResponse, type NextRequest } from "next/server";
import { comunicazioniRegistrate } from "@/lib/cron/jobs";
import { authorizeCron } from "@/lib/cron/auth";

/**
 * Legge gli iscritti al sito e manda le email programmate ai contatti.
 * Autorizzazione: header "Authorization: Bearer CRON_SECRET" (GET o POST) oppure sessione amministratore (solo POST).
 */
async function handler(request: NextRequest) {
  if (!(await authorizeCron(request, "comunicazioni"))) return NextResponse.json({ error: "Non autorizzato" }, { status: 401 });
  const r = await comunicazioniRegistrate("HTTP");
  if (!r.eseguito) return NextResponse.json({ error: r.motivo }, { status: 409 });
  return NextResponse.json({ esito: r.esito, ...r.risultato });
}

export const GET = handler;
export const POST = handler;
