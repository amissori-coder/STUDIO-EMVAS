import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { isAdmin, requireStaff } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import { personaDaEmail } from "@/lib/contatti";
import { perCuiNo } from "@/lib/contatti-regole";
import { formatDate, formatDateTime } from "@/lib/utils";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatoContatto } from "@/modules/contatti/Etichette";
import { elencoCategorie, storiaContatto } from "@/modules/contatti/queries";
import { CategorieContatto, DatiContatto, IscrizioneContatto } from "@/modules/contatti/SchedaContatto";

export const metadata: Metadata = { title: "Contatto" };

export default async function SchedaContattoPage(props: PageProps<"/contatti/scheda">) {
  const user = await requireStaff();
  const { email } = await props.searchParams;
  const p = typeof email === "string" ? await personaDaEmail(email) : null;
  if (!p) notFound();
  const [riga, categorie, storia] = await Promise.all([p.contattoId ? prisma.contatto.findUnique({ where: { id: p.contattoId } }) : null, elencoCategorie(), storiaContatto(p, user.id)]);
  const inAnagrafica = p.clienti.length > 0 || p.accesso;
  const no = perCuiNo(p, "INFORMATIVA");
  const daMailchimp = riga?.origine === "SITO";
  const iscrizione =
    no === "DISISCRITTO"
      ? p.disiscrittoIl
        ? `Dal ${formatDate(p.disiscrittoIl)} non vuole più email informative.${p.clienteAttivo ? " Le comunicazioni di servizio gli arrivano comunque." : ""}`
        : "Non è più nell'elenco degli iscritti di Mailchimp: non riceve email informative."
      : no === "ERRATA"
        ? "Le email a questo indirizzo tornano indietro: non riceve nulla."
        : p.iscrizione === "ISCRITTO"
          ? `Iscritto alle comunicazioni${p.iscrittoIl ? ` dal ${formatDate(p.iscrittoIl)}` : ""}${daMailchimp ? ", dal sito" : ""}.`
          : p.clienteAttivo
            ? "Riceve le comunicazioni perché è cliente dello studio."
            : p.iscrizione === "IN_ATTESA"
              ? "Si è iscritto dal sito ma non ha ancora confermato dall'email ricevuta: non riceve nulla."
              : "Non ha chiesto di ricevere le comunicazioni: le email a gruppi non gli arrivano.";

  return (
    <>
      <PageHeader
        backHref="/contatti"
        backLabel="Contatti"
        title={p.nome}
        description={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {p.nomeVero && <a href={`mailto:${p.email}`}>{p.email}</a>}
            {p.telefono && <a href={`tel:${p.telefono.replace(/[^\d+]/g, "")}`}>{p.telefono}</a>}
            <StatoContatto p={p} />
          </span>
        }
      />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-start">
        <Card>
          <CardHeader title="Che cosa vi siete scritti" description="Comunicazioni, circolari e posta collegata allo studio, dalla più recente" />
          {storia.length === 0 ? (
            <CardBody className="text-[13px] text-slate-500">Ancora niente.</CardBody>
          ) : (
            <ul className="divide-y divide-slate-100">
              {storia.map((e) => {
                const fuori = e.href.startsWith("http");
                return (
                  <li key={e.chiave} className="px-4 py-2">
                    <p className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                      <span className="tabular">{formatDateTime(e.quando)}</span>
                      <span>{e.tipo}</span>
                      {e.errore && <span className="font-medium text-red-700">non partita</span>}
                    </p>
                    {fuori ? (
                      <a href={e.href} target="_blank" rel="noopener noreferrer" className="block py-0.5 text-[13.5px] text-slate-900 hover:underline">
                        {e.testo}
                      </a>
                    ) : (
                      <Link href={e.href} className="block py-0.5 text-[13.5px] text-slate-900 hover:underline">
                        {e.testo}
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
        <div className="space-y-4">
          <Card>
            <CardHeader title="Categorie" />
            <CardBody>
              <CategorieContatto email={p.email} sue={p.categorie} tutte={categorie} />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Email dallo studio" />
            <CardBody className="space-y-3 text-[13px] text-slate-700">
              <p>{iscrizione}</p>
              <IscrizioneContatto email={p.email} vuole={!no} eliminabile={isAdmin(user) && !inAnagrafica && !(daMailchimp && (p.iscrizione === "ISCRITTO" || p.iscrizione === "IN_ATTESA"))} />
            </CardBody>
          </Card>
          {p.clienti.length > 0 && (
            <Card>
              <CardHeader title={p.clienti.length === 1 ? "Cliente" : "Clienti"} />
              <CardBody className="py-2">
                <ul>
                  {p.clienti.map((c) => (
                    <li key={c.id}>
                      <Link href={`/clienti/${c.id}`} className="flex min-h-10 items-center text-[13.5px] font-medium text-slate-900 hover:underline lg:min-h-8">
                        {c.denominazione}
                        {!c.attivo && <span className="ml-2 font-normal text-slate-500">archiviato</span>}
                      </Link>
                    </li>
                  ))}
                </ul>
              </CardBody>
            </Card>
          )}
          <DatiContatto email={p.email} inAnagrafica={inAnagrafica} dati={{ nome: riga?.nome ?? null, azienda: riga?.azienda ?? null, telefono: riga?.telefono ?? null, note: riga?.note ?? null }} />
        </div>
      </div>
    </>
  );
}
