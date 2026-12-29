import { NextResponse, type NextRequest } from "next/server";
import { checkRateLimit, clientIpFromHeaders, recordAttempt } from "@/lib/auth/rate-limit";
import { nuovaSfida } from "@/lib/segreti";

export const runtime = "nodejs";

const APERTA = { "Access-Control-Allow-Origin": "*", "Cache-Control": "no-store" };
const LIMITE = { max: 30, ms: 10 * 60_000 };

/**
 * La prova «Non sono un robot»: il browser la chiede quando si spunta la casella, nel modulo del sito e nella pagina
 * di accesso della piattaforma (?per=accesso). I due usi hanno un limite ciascuno: tante richieste dal sito non
 * tolgono a nessuno la possibilità di entrare, e viceversa.
 */
export async function GET(request: NextRequest) {
  const uso = request.nextUrl.searchParams.get("per") === "accesso" ? "accesso" : "ip";
  const chiave = `sfida:${uso}:${clientIpFromHeaders(request.headers)}`;
  if (!checkRateLimit(chiave, LIMITE.max, LIMITE.ms).ok) return NextResponse.json({ ok: false, messaggio: "Troppe verifiche da qui. Riprovate fra qualche minuto." }, { status: 429, headers: APERTA });
  recordAttempt(chiave, LIMITE.ms);
  return NextResponse.json({ ok: true, ...nuovaSfida() }, { headers: APERTA });
}
