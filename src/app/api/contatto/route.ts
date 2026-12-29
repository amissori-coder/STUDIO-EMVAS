import { NextResponse, type NextRequest } from "next/server";
import { clientIpFromHeaders } from "@/lib/auth/rate-limit";
import { riceviRichiesta } from "@/lib/richieste-sito";

export const runtime = "nodejs";

// il sito sta su un altro indirizzo; non ci sono cookie né dati da leggere, quindi può rispondere a chiunque
const APERTA = { "Access-Control-Allow-Origin": "*", "Cache-Control": "no-store" };

/** Riceve «Richiedi un appuntamento» dal sito e risponde in JSON; a un browser senza JavaScript, con due righe da leggere. */
export async function POST(request: NextRequest) {
  const rispondi = (ok: boolean, messaggio: string, stato = 200) =>
    request.headers.get("accept")?.includes("application/json")
      ? NextResponse.json({ ok, messaggio }, { status: stato, headers: APERTA })
      : new NextResponse(`${messaggio}\n\nPer tornare al sito usate il pulsante Indietro del browser.`, { status: stato, headers: { ...APERTA, "Content-Type": "text/plain; charset=utf-8" } });

  if (Number(request.headers.get("content-length") ?? 0) > 10_000) return rispondi(false, "La richiesta è troppo lunga.", 413);
  const f = await request.formData().catch(() => null);
  const campo = (k: string, max: number) => {
    const v = f?.get(k);
    return typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "";
  };
  const fatto = "Richiesta inviata. Vi ricontatteremo al più presto.";
  // campo nascosto: le persone non lo vedono, i programmi che riempiono i moduli sì
  if (campo("azienda_web", 10)) return rispondi(true, fatto);
  const e = await riceviRichiesta({ nome: campo("nome", 120), telefono: campo("telefono", 40), email: campo("email", 254), argomento: campo("argomento", 40), riferimento: campo("riferimento", 160), sfida: { codice: campo("sfida", 400), numero: campo("sfida_numero", 8) }, ip: clientIpFromHeaders(request.headers) });
  if (!e.ok) return rispondi(false, e.messaggio, e.stato);
  return rispondi(true, e.copia ? "Richiesta inviata: ne trovate una copia nella vostra email. Vi ricontatteremo al più presto." : fatto);
}
