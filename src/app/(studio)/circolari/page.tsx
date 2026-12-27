import type { Metadata } from "next";
import Link from "next/link";
import { FileUp, Megaphone } from "lucide-react";
import { isAdmin, requireStaff } from "@/lib/auth/guards";
import { statoMailchimp } from "@/lib/mailchimp";
import { sitoCircolari } from "@/lib/sito";
import { STATI_CIRCOLARE, type StatoCircolare } from "@/lib/circolari-regole";
import { isMailerConfigured } from "@/lib/mailer";
import { isPushConfigured } from "@/lib/notifications";
import { conta, formatDate, formatDateTime } from "@/lib/utils";
import { Badge, type BadgeColor } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { AvvisiCard } from "@/modules/circolari/AvvisiCard";
import { AzioniCircolare } from "@/modules/circolari/AzioniCircolare";
import { bozzeCircolari, elencoCircolari, leggiImpostazioni, riepilogoDestinatari } from "@/modules/circolari/queries";

export const metadata: Metadata = { title: "Circolari" };

const COLORI: Record<StatoCircolare, BadgeColor> = {
  ARCHIVIO: "slate",
  DA_CONFERMARE: "yellow",
  IN_ATTESA: "blue",
  IN_INVIO: "blue",
  INVIATA: "green",
  RITIRATA: "slate",
};

export default async function CircolariPage(props: PageProps<"/circolari">) {
  const user = await requireStaff();
  const admin = isAdmin(user);
  const { pagina: richiesta } = await props.searchParams;
  const [impostazioni, { elenco, totale, pagine, pagina }, destinatari, bozze, mailchimp] = await Promise.all([
    leggiImpostazioni(),
    elencoCircolari(Number(richiesta) || 1),
    riepilogoDestinatari(),
    bozzeCircolari(),
    statoMailchimp(),
  ]);
  const accesi = impostazioni.attiviDal !== null;
  const posta = isMailerConfigured();
  const sito = new URL(sitoCircolari()).host.replace(/^www\./, "");
  const quanti = conta(destinatari.conAccesso + (impostazioni.senzaAccesso && posta ? destinatari.senzaAccesso : 0) + (impostazioni.iscritti && posta ? destinatari.iscritti : 0), "destinatario", "destinatari");

  return (
    <>
      <PageHeader
        title="Circolari"
        description={`Le circolari pubblicate su ${sito} e gli avvisi mandati a clienti e iscritti.`}
        actions={
          <Button href="/circolari/nuova">
            <FileUp className="h-4 w-4" /> Nuova circolare dal PDF
          </Button>
        }
      />

      {bozze.length > 0 && (
        <Card className="mb-5">
          <CardHeader title="Preparate da un PDF" />
          <ul className="divide-y divide-slate-100">
            {bozze.map((b) => (
              <li key={b.id} className="px-4 py-2.5">
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                  <Badge color={b.pubblicataIl ? "green" : b.wpId ? "blue" : "yellow"}>{b.pubblicataIl ? "Pubblicata" : b.wpId ? "In bozza sul sito" : "Da controllare"}</Badge>
                  {b.numero !== null && <span>n. {b.numero}</span>}
                  <span className="tabular">{formatDateTime(b.pubblicataIl ?? b.updatedAt)}</span>
                  {b.creataDa && <span>{b.creataDa.nome}</span>}
                </p>
                <Link href={`/circolari/bozze/${b.id}`} className="block py-0.5 text-sm font-medium text-slate-900 hover:underline">
                  {b.titolo || "Senza titolo"}
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {admin && (
        <div className="mb-5">
          <AvvisiCard
            attiviDal={impostazioni.attiviDal ? formatDateTime(impostazioni.attiviDal) : null}
            conferma={impostazioni.conferma}
            senzaAccesso={impostazioni.senzaAccesso}
            iscritti={impostazioni.iscritti}
            mailchimp={mailchimp !== null}
            destinatari={destinatari}
            posta={posta}
            push={isPushConfigured()}
            sito={sito}
          />
        </div>
      )}

      {totale === 0 ? (
        (accesi || !admin) && (
          <EmptyState
            icon={<Megaphone />}
            title="Nessuna circolare"
            description={accesi ? "Compariranno qui quando le pubblichi sul sito." : "Gli avvisi ai clienti non sono accesi: può accenderli un amministratore."}
          />
        )
      ) : (
        <Card>
          <ul className="divide-y divide-slate-100">
            {elenco.map((c) => (
              <li key={c.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                    <span className="tabular">{formatDate(c.pubblicataIl)}</span>
                    {c.numero !== null && <span>n. {c.numero}</span>}
                    <Badge color={COLORI[c.stato]}>{STATI_CIRCOLARE[c.stato]}</Badge>
                  </p>
                  {c.stato === "RITIRATA" ? (
                    <p className="mt-0.5 text-sm text-slate-500">{c.titolo}</p>
                  ) : (
                    <a href={c.link} target="_blank" rel="noopener noreferrer" className="mt-0.5 inline-block text-sm font-medium text-slate-900 hover:underline">
                      {c.titolo}
                    </a>
                  )}
                  {c.esito && <p className={c.emailNonPartite > 0 ? "mt-0.5 text-xs text-red-700" : "mt-0.5 text-xs text-slate-500"}>{c.esito}</p>}
                </div>
                {admin && accesi && <AzioniCircolare id={c.id} titolo={c.titolo} stato={c.stato} emailNonPartite={c.emailNonPartite} quanti={quanti} />}
              </li>
            ))}
          </ul>
        </Card>
      )}

      {pagine > 1 && (
        <div className="mt-3 flex items-center justify-between text-[13px] text-slate-500">
          <span>
            Pagina {pagina} di {pagine}
          </span>
          <span className="flex gap-2">
            {pagina > 1 && (
              <Button variant="outline" size="sm" href={`/circolari?pagina=${pagina - 1}`}>
                Più recenti
              </Button>
            )}
            {pagina < pagine && (
              <Button variant="outline" size="sm" href={`/circolari?pagina=${pagina + 1}`}>
                Meno recenti
              </Button>
            )}
          </span>
        </div>
      )}
    </>
  );
}
