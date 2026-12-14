import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/guards";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card, CardBody } from "@/components/ui/Card";
import { TemplateForm } from "@/modules/adempimenti/TemplateForm";

export const metadata: Metadata = { title: "Nuovo adempimento" };

export default async function NuovoAdempimentoPage(props: PageProps<"/adempimenti/nuovo">) {
  await requireAdmin();
  // «Nuovo percorso»: un adempimento una tantum, da avviare a mano, che vive dei suoi passaggi
  const percorso = (await props.searchParams).percorso !== undefined;
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title={percorso ? "Nuovo percorso su misura" : "Nuovo adempimento"}
        description={
          percorso
            ? "Una pratica a passaggi da avviare a mano per un cliente (per esempio l'apertura di una società): dai un nome e scrivi i passaggi."
            : "Definisci le scadenze e i criteri di applicabilità: verranno usati per generare le attività dei clienti."
        }
        backHref="/adempimenti"
        backLabel="Catalogo adempimenti"
      />
      <Card>
        <CardBody>
          <TemplateForm
            valori={{
              codice: "",
              nome: "",
              descrizione: "",
              categoria: "ALTRO",
              ricorrenza: percorso ? "UNA_TANTUM" : "ANNUALE",
              scadenze: "[]",
              regimi: [],
              tipiSoggetto: [],
              soloConDipendenti: null,
              soloConIva: null,
              periodicitaIva: null,
              soloSuRichiesta: percorso,
              giorniPreavviso: 7,
              attivo: true,
              ordine: 100,
              passaggi: [],
              passaggiProposti: null,
              seguePassaggiProposti: false,
            }}
          />
        </CardBody>
      </Card>
    </div>
  );
}
