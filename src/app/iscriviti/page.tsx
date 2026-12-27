import type { Metadata } from "next";
import { sitoCircolari } from "@/lib/sito";
import { AuthShell } from "@/components/layout/AuthShell";
import { Alert } from "@/components/ui/Alert";
import { Field, Input } from "@/components/ui/Input";
import { SubmitButton } from "@/components/ui/SubmitButton";

export const metadata: Metadata = { title: "Ricevi le circolari dello studio", description: "Le circolari e le novità di Studio EMVAS nella tua casella di posta." };

const ERRORI: Record<string, string> = {
  indirizzo: "L'indirizzo email non è scritto bene: controllalo e riprova.",
  troppe: "Sono arrivate troppe richieste di seguito. Riprova fra un'ora.",
  ferma: "In questo momento non riusciamo a mandarti l'email di conferma. Riprova più tardi.",
};

/** Pagina pubblica: ci arriva chi compila il modulo del sito, e si può usare anche da sola come collegamento. */
export default async function IscrivitiPage(props: PageProps<"/iscriviti">) {
  const { esito } = await props.searchParams;
  const sito = sitoCircolari();
  if (esito === "inviata") {
    return (
      <AuthShell titolo="Controlla la posta" pubblica>
        <p className="text-sm text-slate-700">Se non sei già iscritto, fra poco ricevi un&apos;email: apri il collegamento che contiene per confermare. Se non la vedi, guarda anche nella posta indesiderata.</p>
        <p className="mt-4 text-sm">
          <a href={sito} className="font-medium text-brand-700 underline">
            Torna al sito
          </a>
        </p>
      </AuthShell>
    );
  }
  const errore = typeof esito === "string" ? ERRORI[esito] : undefined;
  return (
    <AuthShell titolo="Ricevi le circolari" sottotitolo="Circolari e novità dello studio nella tua casella di posta." pubblica>
      {errore && (
        <Alert kind="error" className="mb-4">
          {errore}
        </Alert>
      )}
      <form action="/api/iscrizione" method="post" className="space-y-4">
        <Field label="Email" htmlFor="is-email">
          <Input id="is-email" name="email" type="email" required maxLength={254} autoComplete="email" />
        </Field>
        <Field label="Nome (facoltativo)" htmlFor="is-nome">
          <Input id="is-nome" name="nome" maxLength={120} autoComplete="name" />
        </Field>
        <input name="azienda_web" tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute -left-[9999px]" />
        <SubmitButton className="w-full">Iscriviti</SubmitButton>
        <p className="text-xs text-slate-500">
          Usiamo il tuo indirizzo solo per queste comunicazioni, e in ogni email trovi come non riceverne più.{" "}
          <a href={`${sito}/termini-duso-emvas-stp-s-r-l/`} target="_blank" rel="noopener noreferrer" className="underline">
            Informativa sulla privacy
          </a>
        </p>
      </form>
    </AuthShell>
  );
}
