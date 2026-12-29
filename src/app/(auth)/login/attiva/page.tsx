import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/guards";
import { richiedeCodice } from "@/lib/auth/accesso";
import { deveAttivareDuePassaggi } from "@/lib/auth/protezioni";
import { leggiSecondoPasso } from "@/lib/auth/secondo-passo";
import { indirizzoOtpauth, segretoLeggibile } from "@/lib/auth/totp";
import { qrSvg } from "@/modules/sicurezza/qr";
import { AuthShell } from "@/components/layout/AuthShell";
import { AttivaForm } from "./AttivaForm";

export const metadata: Metadata = { title: "Proteggi il tuo accesso" };

/**
 * Password giusta, ma per lo studio la verifica in due passaggi è obbligatoria e questa persona non l'ha ancora:
 * collega qui l'app di autenticazione. La sessione si apre solo dopo il primo codice giusto (api/auth/attiva).
 */
export default async function AttivaPage() {
  const utente = await getCurrentUser();
  if (utente) redirect(utente.ruolo === "CLIENTE" ? "/portale" : "/dashboard");
  const passo = await leggiSecondoPasso();
  if (!passo) redirect("/login?errore=codice-scaduto");
  const user = await prisma.user.findUnique({ where: { id: passo.sub }, select: { nome: true, email: true, attivo: true, ruolo: true, sessionVersion: true, totpAttivo: true, totpSecret: true } });
  if (!user?.attivo || user.sessionVersion !== passo.sv) redirect("/login?errore=codice-scaduto");
  if (richiedeCodice(user)) redirect("/login/codice");
  if (!user.totpSecret || !deveAttivareDuePassaggi(user)) redirect("/login?errore=codice-scaduto");

  return (
    <AuthShell titolo="Proteggi il tuo accesso" sottotitolo="Verifica in due passaggi: si configura una volta sola">
      <AttivaForm nome={user.nome.split(" ")[0] ?? user.nome} segreto={segretoLeggibile(user.totpSecret)} qr={await qrSvg(indirizzoOtpauth(user.totpSecret, user.email))} />
    </AuthShell>
  );
}
