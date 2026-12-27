import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { iscrizioneDaCodice } from "@/lib/segreti";
import { AuthShell } from "@/components/layout/AuthShell";
import { Button } from "@/components/ui/Button";
import { FormConfermaIscrizione } from "@/modules/contatti/FormConfermaIscrizione";

export const metadata: Metadata = { title: "Conferma l'iscrizione", robots: { index: false } };

/** Dal collegamento nell'email di conferma. Aprirla non iscrive nessuno: antivirus e programmi di posta aprono i collegamenti da soli. */
export default async function ConfermaIscrizionePage(props: PageProps<"/iscriviti/[codice]">) {
  const { codice } = await props.params;
  const i = iscrizioneDaCodice(codice);
  if (!i) {
    return (
      <AuthShell titolo="Collegamento scaduto" pubblica>
        <p className="mb-4 text-sm text-slate-700">Vale sette giorni dalla richiesta. Scrivi di nuovo il tuo indirizzo e te ne mandiamo un altro.</p>
        <Button href="/iscriviti">Iscriviti di nuovo</Button>
      </AuthShell>
    );
  }
  const c = await prisma.contatto.findUnique({ where: { email: i.email }, select: { iscrizione: true } });
  return (
    <AuthShell titolo="Conferma l'iscrizione" pubblica>
      <FormConfermaIscrizione codice={codice} email={i.email} fatto={c?.iscrizione === "ISCRITTO"} />
    </AuthShell>
  );
}
