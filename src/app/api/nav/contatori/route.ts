import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser, isStaff } from "@/lib/auth/guards";
import { countUnreadNotifications } from "@/lib/notifications";
import { STATI_TASK_APERTI } from "@/lib/constants";
import { endOfDayLocal, startOfDayLocal } from "@/lib/utils";
import { emailVisibile } from "@/modules/email/visibilita";
import { chatNonLette } from "@/modules/team/dashboard";
import { CONTATORI_VUOTI, type Contatori } from "@/components/layout/nav";

/** Contatori del menu: attività dell'utente scadute o in scadenza oggi, email da associare, chat e notifiche non lette. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user || !isStaff(user)) return NextResponse.json(CONTATORI_VUOTI, { status: 401 });
  const oggi = startOfDayLocal(new Date());
  const aperte = { stato: { in: STATI_TASK_APERTI }, assigneeId: user.id } as const;
  const [scadute, oggiN, email, chat, notifiche] = await Promise.all([
    prisma.task.count({ where: { ...aperte, scadenza: { lt: oggi } } }),
    prisma.task.count({ where: { ...aperte, scadenza: { gte: oggi, lte: endOfDayLocal(oggi) } } }),
    prisma.emailMessage.count({ where: { AND: [{ clientId: null, archiviata: false }, emailVisibile(user.id)] } }),
    chatNonLette(user.id),
    countUnreadNotifications(user.id),
  ]);
  const body: Contatori = { attivita: scadute + oggiN, attivitaScadute: scadute, email, chat, notifiche };
  return NextResponse.json(body);
}
