import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/guards";

/**
 * Porta alla circolare sul sito dello studio e, se chi apre è collegato, segna letto il suo avviso.
 * È pubblico perché la circolare lo è: chi tocca la notifica sul telefono la legge subito, anche se la
 * sessione è scaduta. Il rimando va solo agli indirizzi del sito salvati da circolari.ts.
 */
export async function GET(_request: NextRequest, ctx: RouteContext<"/circolare/[id]">) {
  const { id } = await ctx.params;
  const c = await prisma.circolare.findUnique({ where: { id }, select: { link: true } });
  // indirizzo relativo: dietro il tunnel l'indirizzo della richiesta è quello interno del server
  if (!c) return new NextResponse(null, { status: 307, headers: { Location: "/portale/circolari" } });
  const user = await getCurrentUser();
  if (user) await prisma.notification.updateMany({ where: { userId: user.id, tipo: "CIRCOLARE", link: `/circolare/${id}`, letta: null }, data: { letta: new Date() } });
  return new NextResponse(null, { status: 307, headers: { Location: c.link, "Cache-Control": "no-store" } });
}
