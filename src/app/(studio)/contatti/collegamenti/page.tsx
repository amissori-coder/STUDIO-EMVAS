import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/guards";
import { statoMailchimp } from "@/lib/mailchimp";
import { sitoCircolari, sitoCollegato } from "@/lib/sito";
import { formatDateTime } from "@/lib/utils";
import { PageHeader } from "@/components/ui/PageHeader";
import { CollegaMailchimp, CollegaSito } from "@/modules/contatti/Collegamenti";
import { Schede } from "@/modules/contatti/Schede";

export const metadata: Metadata = { title: "Collegamenti" };

export default async function CollegamentiPage() {
  await requireAdmin();
  const [mailchimp, sito] = await Promise.all([statoMailchimp(), sitoCollegato()]);
  return (
    <>
      <PageHeader title="Collegamenti" description="Da dove arrivano gli iscritti e dove si pubblicano le circolari." />
      <Schede attiva="collegamenti" admin />
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <CollegaMailchimp stato={mailchimp ? { ultima: mailchimp.ultima ? formatDateTime(mailchimp.ultima) : null } : null} />
        <CollegaSito collegato={sito?.nome ?? null} sito={sitoCircolari()} />
      </div>
    </>
  );
}
