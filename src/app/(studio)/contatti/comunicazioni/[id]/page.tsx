import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { isAdmin, requireStaff } from "@/lib/auth/guards";
import { contaInvii, fraseInvio } from "@/lib/comunicazioni";
import { emailComunicazione, leggiFiltro, STATI_COMUNICAZIONE, TIPI_COMUNICAZIONE, type StatoComunicazione, type TipoComunicazione } from "@/lib/contatti-regole";
import { postaConfigurata } from "@/lib/mailer";
import { formatDateTime } from "@/lib/utils";
import { Alert } from "@/components/ui/Alert";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/PageHeader";
import { AzioniComunicazione } from "@/modules/contatti/AzioniComunicazione";
import { EditorComunicazione } from "@/modules/contatti/EditorComunicazione";
import { contaDestinatari, descriviFiltri, inviiDi, leggiComunicazione, scelteFiltro } from "@/modules/contatti/queries";

export const metadata: Metadata = { title: "Comunicazione" };

export default async function ComunicazionePage(props: PageProps<"/contatti/comunicazioni/[id]">) {
  const user = await requireStaff();
  const admin = isAdmin(user);
  const { id } = await props.params;
  const c = await leggiComunicazione(id);
  if (!c) notFound();
  const stato = c.stato as StatoComunicazione;
  const tipo = c.tipo as TipoComunicazione;
  const filtro = leggiFiltro(c.filtro);
  const invii = await inviiDi(c.id);

  if (stato === "BOZZA" || stato === "PROGRAMMATA") {
    const [scelte, conto] = await Promise.all([scelteFiltro(), contaDestinatari(filtro, tipo)]);
    return (
      <>
        <PageHeader
          title={stato === "PROGRAMMATA" ? "Email programmata" : "Bozza"}
          description={stato === "PROGRAMMATA" ? (c.quando ? `Parte ${formatDateTime(c.quando)}. Fino ad allora si può cambiare.` : "Parte fra pochi minuti.") : `Preparata da ${c.creataDa?.nome ?? "un collaboratore che non c'è più"}.`}
          backHref="/contatti/comunicazioni"
          backLabel="Comunicazioni"
        />
        <EditorComunicazione
          key={c.updatedAt.toISOString()}
          iniziale={{ id: c.id, oggetto: c.oggetto, testo: c.testo, tipo, filtro, aggiungiDopo: c.aggiungiDopo, programmata: stato === "PROGRAMMATA", quando: c.quando?.toISOString() ?? null }}
          conto={conto}
          scelte={scelte}
          admin={admin}
          posta={await postaConfigurata()}
          puoEliminare={invii.length === 0 && (admin || c.creataDaId === user.id)}
        />
      </>
    );
  }

  const [[aChi], esito] = await Promise.all([descriviFiltri([filtro]), contaInvii(c.id)]);
  const m = emailComunicazione(c, { nome: "Mario Rossi", cliente: filtro.chi !== "iscritti", disiscrizione: tipo === "SERVIZIO" ? null : "#" });
  return (
    <>
      <PageHeader
        title={c.oggetto}
        description={`${STATI_COMUNICAZIONE[stato]}${c.inviataIl ? ` ${formatDateTime(c.inviataIl)}` : ""} · ${TIPI_COMUNICAZIONE[tipo]} · ${aChi}`}
        backHref="/contatti/comunicazioni"
        backLabel="Comunicazioni"
        actions={<AzioniComunicazione id={c.id} stato={stato} aperta={c.aggiungiDopo} errori={esito.errori} admin={admin} />}
      />
      {c.problema && (
        <Alert kind="warning" className="mb-4">
          {c.problema}
        </Alert>
      )}
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <Card>
          <CardHeader title={c.stato === "IN_INVIO" && !esito.inviate && !esito.errori ? "Nessuna email partita finora" : fraseInvio(esito)} description={c.aggiungiDopo && stato === "INVIATA" ? "Continua ad arrivare a chi entra nel gruppo" : undefined} />
          <ul className="max-h-[70vh] divide-y divide-slate-100 overflow-y-auto" tabIndex={0} aria-label="Destinatari">
            {invii.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-x-3 px-4 py-1.5 text-[13px]">
                <Link href={`/contatti/scheda?email=${encodeURIComponent(i.email)}`} className="min-w-0 truncate py-1 text-slate-900 hover:underline">
                  {i.nome}
                  {i.nome !== i.email && <span className="text-slate-500"> · {i.email}</span>}
                </Link>
                <span className={i.esito === "ERRORE" ? "text-xs font-medium text-red-700" : "tabular text-xs text-slate-500"}>{i.esito === "ERRORE" ? "Non partita" : i.esito === "IN_CORSO" ? "In corso" : formatDateTime(i.createdAt)}</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <CardHeader title="Il testo" description={c.creataDa ? `Preparata da ${c.creataDa.nome}` : undefined} />
          <CardBody className="overflow-x-auto [&_a]:pointer-events-none [&_p]:my-3 [&_ul]:my-3 [&_ul]:list-disc [&_ul]:pl-6">
            <div dangerouslySetInnerHTML={{ __html: m.html }} />
          </CardBody>
        </Card>
      </div>
    </>
  );
}
