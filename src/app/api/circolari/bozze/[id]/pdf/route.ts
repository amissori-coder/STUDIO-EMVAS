import { NextResponse, type NextRequest } from "next/server";
import { AuthError, requireStaffAction } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import { readUpload, uploadExists } from "@/lib/storage";

export const runtime = "nodejs";

/** Il PDF di partenza di una bozza, da tenere accanto al testo mentre si controlla. */
export async function GET(_request: NextRequest, ctx: RouteContext<"/api/circolari/bozze/[id]/pdf">) {
  try {
    await requireStaffAction();
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: e instanceof AuthError ? e.status : 401 });
  }
  const b = await prisma.bozzaCircolare.findUnique({ where: { id: (await ctx.params).id }, select: { pdfPercorso: true } });
  if (!b || !(await uploadExists(b.pdfPercorso))) return NextResponse.json({ error: "PDF non trovato" }, { status: 404 });
  return new NextResponse(new Uint8Array(await readUpload(b.pdfPercorso)), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": 'inline; filename="circolare.pdf"', "Cache-Control": "private, max-age=300", "X-Content-Type-Options": "nosniff" },
  });
}
