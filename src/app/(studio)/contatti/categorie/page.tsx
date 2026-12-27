import type { Metadata } from "next";
import { Tags } from "lucide-react";
import { isAdmin, requireStaff } from "@/lib/auth/guards";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { NuovaCategoria, RigaCategoria } from "@/modules/contatti/GestisciCategorie";
import { categorieConNumeri } from "@/modules/contatti/queries";
import { Schede } from "@/modules/contatti/Schede";

export const metadata: Metadata = { title: "Categorie" };

export default async function CategoriePage() {
  const admin = isAdmin(await requireStaff());
  const categorie = await categorieConNumeri();
  return (
    <>
      <PageHeader title="Categorie" description="Gruppi tuoi, per filtrare la rubrica e scegliere a chi scrivere: Ristoratori, Medici, Condomìni…" />
      <Schede attiva="categorie" admin={admin} />
      <NuovaCategoria />
      {categorie.length === 0 ? (
        <EmptyState icon={<Tags />} title="Nessuna categoria" description="Creane una qui sopra, poi mettici le persone dalla rubrica: anche tante insieme." />
      ) : (
        <Card>
          <ul className="divide-y divide-slate-100">
            {categorie.map((c) => (
              <RigaCategoria key={c.id} {...c} admin={admin} />
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
