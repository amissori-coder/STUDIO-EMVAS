import { NextResponse, type NextRequest } from "next/server";
import { clientIpFromHeaders } from "@/lib/auth/rate-limit";
import { chiediIscrizione, type EsitoIscrizione } from "@/lib/iscrizioni";

export const runtime = "nodejs";

const vai = (esito: EsitoIscrizione | null) => new NextResponse(null, { status: 303, headers: { Location: `/iscriviti${esito ? `?esito=${esito}` : ""}` } });

/**
 * Riceve il modulo «Iscriviti» del sito (campo «email», facoltativo «nome») e quello di /iscriviti, e risponde con
 * una pagina. Pubblico e senza cookie: chi lo compila non ha un accesso, e il sito sta su un altro indirizzo.
 */
export async function POST(request: NextRequest) {
  if (Number(request.headers.get("content-length") ?? 0) > 10_000) return vai("indirizzo");
  const f = await request.formData().catch(() => null);
  const campo = (k: string) => {
    const v = f?.get(k);
    return typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "";
  };
  // campo nascosto: le persone non lo vedono, i programmi che riempiono i moduli sì
  if (campo("azienda_web")) return vai("inviata");
  return vai(await chiediIscrizione({ email: campo("email"), nome: campo("nome").slice(0, 120) || null, ip: clientIpFromHeaders(request.headers) }));
}

export async function GET() {
  return vai(null);
}
