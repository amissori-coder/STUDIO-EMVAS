import { NextResponse, type NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { AuthError, requireStaffAction } from "@/lib/auth/guards";
import { nuovaBozza } from "@/lib/bozze-circolari";
import { PdfNonLeggibile } from "@/lib/leggi-pdf";
import { getMaxUploadBytes } from "@/lib/storage";
import { formatBytes } from "@/lib/utils";

export const runtime = "nodejs";

/** Riceve il PDF di una circolare (campo «file»), lo trascrive e ne fa una bozza. Risposta: { id } oppure { error }. */
export async function POST(request: NextRequest) {
  const errore = (error: string, status: number) => NextResponse.json({ error }, { status });
  let user;
  try {
    user = await requireStaffAction();
  } catch (e) {
    return errore((e as Error).message, e instanceof AuthError ? e.status : 401);
  }
  const max = getMaxUploadBytes();
  const troppo = `Il PDF supera il limite di ${formatBytes(max)}.`;
  // si rifiuta prima di leggere tutto il corpo in memoria
  if (Number(request.headers.get("content-length") ?? 0) > max + 1024 * 1024) return errore(troppo, 413);
  const file = await request.formData().then((f) => f.get("file"), () => null);
  if (!(file instanceof File) || file.size === 0) return errore("Scegli il PDF della circolare.", 400);
  if (file.size > max) return errore(troppo, 413);
  const dati = new Uint8Array(await file.arrayBuffer());
  if (!Buffer.from(dati.subarray(0, 1024)).includes("%PDF-")) return errore("Questo file non è un PDF.", 400);
  try {
    const b = await nuovaBozza({ nome: file.name || "circolare.pdf", dati }, user);
    revalidatePath("/circolari");
    return NextResponse.json({ id: b.id });
  } catch (e) {
    if (e instanceof PdfNonLeggibile) return errore(e.message, 422);
    console.error("[circolari] lettura del PDF:", e);
    return errore("Non è stato possibile leggere il PDF. Riprova, oppure pubblicala dal sito come al solito.", 500);
  }
}
