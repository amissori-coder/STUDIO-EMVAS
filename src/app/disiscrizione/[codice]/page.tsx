import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { emailDaCodice } from "@/lib/segreti";
import { AuthShell } from "@/components/layout/AuthShell";
import { FormDisiscrizione } from "@/modules/contatti/FormDisiscrizione";

export const metadata: Metadata = { title: "Non ricevere più email", robots: { index: false } };

/**
 * Pagina pubblica raggiunta dal collegamento in fondo alle email. Aprirla non cancella nessuno (i programmi di
 * posta e gli antivirus aprono i collegamenti da soli): serve il pulsante.
 */
export default async function DisiscrizionePage(props: PageProps<"/disiscrizione/[codice]">) {
  const { codice } = await props.params;
  const email = emailDaCodice(codice);
  if (!email) {
    return (
      <AuthShell titolo="Collegamento non valido" pubblica>
        <p className="text-sm text-slate-700">Può essere stato copiato a metà. Riapri l&apos;email e premi di nuovo «Non voglio più riceverne», oppure rispondi a quel messaggio e ti togliamo noi.</p>
      </AuthShell>
    );
  }
  const c = await prisma.contatto.findUnique({ where: { email }, select: { iscrizione: true } });
  return (
    <AuthShell titolo="Non ricevere più email" pubblica>
      <FormDisiscrizione codice={codice} email={email} fatto={c?.iscrizione === "DISISCRITTO"} />
    </AuthShell>
  );
}
