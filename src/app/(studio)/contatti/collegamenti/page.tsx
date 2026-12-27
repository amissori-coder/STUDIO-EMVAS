import type { Metadata } from "next";
import { isGoogleConfigured } from "@/lib/auth/google";
import { requireAdmin } from "@/lib/auth/guards";
import { accountConServizio } from "@/lib/google/api";
import { postaInUscita } from "@/lib/mailer";
import { archivioSito, newsletterSulSito, sitoCircolari, sitoCollegato } from "@/lib/sito";
import { PageHeader } from "@/components/ui/PageHeader";
import { CollegaSito, ModuloSito, PostaCard } from "@/modules/contatti/Collegamenti";
import { Schede } from "@/modules/contatti/Schede";

export const metadata: Metadata = { title: "Collegamenti" };

export default async function CollegamentiPage() {
  const user = await requireAdmin();
  const [posta, mia, collegato, mostrato] = await Promise.all([postaInUscita(), accountConServizio(user.id, "invio"), sitoCollegato(), newsletterSulSito()]);
  const sito = new URL(sitoCircolari()).host.replace(/^www\./, "");
  return (
    <>
      <PageHeader title="Collegamenti" description="Da quale casella partono le email, da dove arrivano gli iscritti e dove si pubblicano le circolari." />
      <Schede attiva="collegamenti" admin />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[repeat(2,minmax(0,1fr))] lg:items-start">
        <div className="space-y-4">
          <PostaCard posta={posta} mia={mia?.googleEmail ?? null} mio={posta?.via === "GMAIL" && posta.userId === user.id} googleAttivo={isGoogleConfigured()} />
          <CollegaSito collegato={collegato} sito={sito} archivio={archivioSito()} />
        </div>
        <ModuloSito mostrato={mostrato} collegato={collegato} posta={posta?.funziona ?? false} sito={sito} />
      </div>
    </>
  );
}
