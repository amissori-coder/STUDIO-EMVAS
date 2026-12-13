import type { Metadata } from "next";
import { FileQuestion } from "lucide-react";
import { requireStaff } from "@/lib/auth/guards";
import { conta } from "@/lib/utils";
import { Card, CardHeader } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { ElencoRichieste } from "@/modules/richieste/ElencoRichieste";
import { richiesteVive } from "@/modules/richieste/service";

export const metadata: Metadata = { title: "Richieste ai clienti" };

/** Tutti i documenti che lo studio aspetta dai clienti: prima le consegne da controllare, poi quelle in attesa. */
export default async function RichiestePage() {
  await requireStaff();
  const richieste = await richiesteVive();
  const consegnate = richieste.filter((r) => r.stato === "CONSEGNATA");
  const aperte = richieste.filter((r) => r.stato === "APERTA");
  const scadute = aperte.filter((r) => r.giorni !== null && r.giorni < 0).length;

  return (
    <>
      <PageHeader
        title="Richieste ai clienti"
        description={
          richieste.length === 0
            ? "I documenti che aspetti dai clienti"
            : [
                consegnate.length > 0 ? `${conta(consegnate.length, "consegna", "consegne")} da controllare` : null,
                aperte.length > 0 ? `${aperte.length} in attesa del cliente` : null,
                scadute > 0 ? conta(scadute, "scaduta", "scadute") : null,
              ]
                .filter(Boolean)
                .join(" · ")
        }
        backHref="/documenti"
        backLabel="Documenti"
        backTasto="u"
      />
      {richieste.length === 0 ? (
        <EmptyState
          icon={<FileQuestion />}
          title="Nessuna richiesta aperta"
          description="Per chiedere un documento a un cliente apri la sua scheda, sezione Documenti, e usa «Chiedi un documento»: lui lo trova in cima al portale."
        />
      ) : (
        <div className="space-y-4">
          {consegnate.length > 0 && (
            <Card>
              <CardHeader title="Consegnate: da controllare" description="Il cliente ha caricato i file: guardali e chiudi, oppure scrivi che cosa manca." />
              <ElencoRichieste richieste={consegnate} mostraCliente />
            </Card>
          )}
          {aperte.length > 0 && (
            <Card>
              <CardHeader title="In attesa del cliente" description="Le scadute sono in alto. Dopo la scadenza il cliente riceve da solo fino a due solleciti." />
              <ElencoRichieste richieste={aperte} mostraCliente />
            </Card>
          )}
        </div>
      )}
    </>
  );
}
