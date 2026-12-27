import { NextResponse, type NextRequest } from "next/server";
import { circolariRegistrate } from "@/lib/cron/jobs";
import { authorizeCron } from "@/lib/cron/auth";

/**
 * Cerca nuove circolari sul sito dello studio e avvisa i clienti.
 * Autorizzazione: header "Authorization: Bearer CRON_SECRET" (GET o POST) oppure sessione amministratore (solo POST).
 */
async function handler(request: NextRequest) {
  if (!(await authorizeCron(request, "circolari"))) return NextResponse.json({ error: "Non autorizzato" }, { status: 401 });
  const r = await circolariRegistrate("HTTP");
  if (!r.eseguito) return NextResponse.json({ error: r.motivo }, { status: 409 });
  return NextResponse.json({ esito: r.esito, ...r.risultato });
}

export const GET = handler;
export const POST = handler;
