import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { requireClientUser } from "@/lib/auth/guards";
import { leggiImpostazioni } from "@/lib/circolari";
import { isPushConfigured } from "@/lib/notifications";
import { PushManager } from "@/components/push/PushManager";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { PortalAvvisiForm } from "@/modules/portale/PortalAvvisiForm";

export const metadata: Metadata = { title: "Avvisi" };

export default async function PortaleAvvisiPage() {
  const user = await requireClientUser();
  const [preferenze, { attiviDal }] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { email: true, notificaEmail: true, notificaPush: true, avvisoCircolari: true } }),
    leggiImpostazioni(),
  ]);
  return (
    <div className="space-y-4">
      <div>
        <h1 className="titolo-pagina">Avvisi</h1>
        <p className="mt-1 text-sm text-slate-600">Scegli che cosa ricevere dallo studio e dove.</p>
      </div>
      {isPushConfigured() && (
        <Card>
          <CardHeader title="Questo dispositivo" description="Le notifiche si attivano una volta su ogni telefono o computer." />
          <CardBody>
            <PushManager />
          </CardBody>
        </Card>
      )}
      <Card>
        <CardHeader title="Che cosa ricevere" />
        <PortalAvvisiForm {...preferenze} conCircolari={attiviDal !== null} />
      </Card>
    </div>
  );
}
