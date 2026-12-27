import type { Metadata } from "next";
import { isAdmin, requireStaff } from "@/lib/auth/guards";
import { filtroDaParametri } from "@/lib/contatti-regole";
import { postaConfigurata } from "@/lib/mailer";
import { PageHeader } from "@/components/ui/PageHeader";
import { EditorComunicazione } from "@/modules/contatti/EditorComunicazione";
import { contaDestinatari, scelteFiltro } from "@/modules/contatti/queries";

export const metadata: Metadata = { title: "Nuova email" };

export default async function NuovaComunicazionePage(props: PageProps<"/contatti/comunicazioni/nuova">) {
  const admin = isAdmin(await requireStaff());
  const sp = await props.searchParams;
  const f = filtroDaParametri(sp);
  // agli «altri» (né clienti né iscritti) non si può scrivere: si riparte da tutti, con le stesse categorie
  const filtro = f.chi === "altri" ? { ...f, chi: "tutti" as const } : f;
  const [scelte, conto] = await Promise.all([scelteFiltro(), contaDestinatari(filtro, "INFORMATIVA")]);
  return (
    <>
      <PageHeader title="Nuova email" backHref="/contatti/comunicazioni" backLabel="Comunicazioni" />
      <EditorComunicazione
        iniziale={{ id: null, oggetto: "", testo: "Gentile {nome},\n\n\n\nCordiali saluti,\nStudio EMVAS", tipo: "INFORMATIVA", filtro, aggiungiDopo: false, programmata: false, quando: null }}
        conto={conto}
        scelte={scelte}
        admin={admin}
        posta={await postaConfigurata()}
        puoEliminare={false}
      />
    </>
  );
}
