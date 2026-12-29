import { NextResponse, type NextRequest } from "next/server";
import { checkRateLimit, clientIpFromHeaders, recordAttempt } from "@/lib/auth/rate-limit";
import { nuovaSfida } from "@/lib/segreti";

export const runtime = "nodejs";

const APERTA = { "Access-Control-Allow-Origin": "*", "Cache-Control": "no-store" };
const LIMITE = { max: 30, ms: 10 * 60_000 };

/** La prova «Non sono un robot» per il modulo del sito: il browser la chiede quando si spunta la casella. */
export async function GET(request: NextRequest) {
  const chiave = `sfida:ip:${clientIpFromHeaders(request.headers)}`;
  if (!checkRateLimit(chiave, LIMITE.max, LIMITE.ms).ok) return NextResponse.json({ ok: false, messaggio: "Troppe verifiche da qui. Riprovate fra qualche minuto." }, { status: 429, headers: APERTA });
  recordAttempt(chiave, LIMITE.ms);
  return NextResponse.json({ ok: true, ...nuovaSfida() }, { headers: APERTA });
}
