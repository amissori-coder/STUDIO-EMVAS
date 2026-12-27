import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Megaphone } from "lucide-react";
import { requireClientUser } from "@/lib/auth/guards";
import { circolariDaLeggere, circolariPerPortale } from "@/lib/circolari";
import { sitoCircolari } from "@/lib/sito";
import { CATEGORIA_CIRCOLARI } from "@/lib/circolari-regole";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { PortalCircolari } from "@/modules/portale/PortalCircolari";

export const metadata: Metadata = { title: "Circolari" };

export default async function PortaleCircolariPage() {
  const user = await requireClientUser();
  if ((await circolariDaLeggere(user.id)) === null) redirect("/portale");
  const circolari = await circolariPerPortale(user.id, 50);
  return (
    <div className="space-y-4">
      <div>
        <h1 className="titolo-pagina">Circolari dello studio</h1>
        <p className="mt-1 text-sm text-slate-600">Novità e scadenze spiegate dallo studio. Per un dubbio sul tuo caso scrivici.</p>
      </div>
      {circolari.length === 0 ? (
        <EmptyState icon={<Megaphone />} title="Nessuna circolare" description="Quando lo studio ne pubblica una la trovi qui." />
      ) : (
        <Card>
          <PortalCircolari circolari={circolari} />
        </Card>
      )}
      <a href={`${sitoCircolari()}/category/${CATEGORIA_CIRCOLARI}/`} target="_blank" rel="noopener noreferrer" className="rimando inline-flex min-h-10 items-center text-sm">
        Tutte le circolari sul sito dello studio
      </a>
    </div>
  );
}
