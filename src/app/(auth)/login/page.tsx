import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/guards";
import { isGoogleConfigured } from "@/lib/auth/google";
import { antirobotAttivo } from "@/lib/auth/protezioni";
import { AuthShell } from "@/components/layout/AuthShell";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Accedi" };

export default async function LoginPage(props: PageProps<"/login">) {
  // Verifica sul database (non solo sul cookie): un cookie di un utente disattivato o con sessione
  // invalidata deve mostrare il form, altrimenti si creerebbe un ciclo di redirect con le pagine protette.
  const utente = await getCurrentUser();
  if (utente) redirect(utente.ruolo === "CLIENTE" ? "/portale" : "/dashboard");
  const sp = await props.searchParams;
  const next = typeof sp.next === "string" ? sp.next : "";
  const errore = typeof sp.errore === "string" ? sp.errore : "";
  const messaggio = typeof sp.messaggio === "string" ? sp.messaggio : "";

  return (
    <AuthShell titolo="Accedi a Studio EMVAS" sottotitolo="Area riservata allo studio e ai clienti" nota="Se sei un cliente e non hai le credenziali, contatta lo studio.">
      <LoginForm next={next} googleEnabled={isGoogleConfigured()} errore={errore} messaggio={messaggio} antirobot={antirobotAttivo()} />
    </AuthShell>
  );
}
