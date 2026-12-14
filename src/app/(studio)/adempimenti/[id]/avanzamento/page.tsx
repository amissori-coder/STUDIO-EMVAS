import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, ChevronRight, ListChecks } from "lucide-react";
import { isAdmin, requireStaff } from "@/lib/auth/guards";
import { conta } from "@/lib/utils";
import { PageHeader } from "@/components/ui/PageHeader";
import { Alert } from "@/components/ui/Alert";
import { Button, buttonClasses } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Pillole, type Pillola } from "@/components/ui/Pillole";
import { hrefTabella } from "@/modules/passaggi/indirizzi";
import { tabellaAvanzamento } from "@/modules/passaggi/service";
import { SceltaPeriodo, TabellaAvanzamento } from "@/modules/passaggi/TabellaAvanzamento";

export const metadata: Metadata = { title: "Avanzamento dell'adempimento" };

function uno(v: string | string[] | undefined) {
  return (Array.isArray(v) ? v[0] : v) ?? "";
}

/**
 * La tabella di un adempimento: i clienti in riga, i passaggi in colonna. Risponde a «a che punto siamo
 * con il 770?» e permette di portare avanti più pratiche insieme.
 */
export default async function AvanzamentoPage(props: PageProps<"/adempimenti/[id]/avanzamento">) {
  const user = await requireStaff();
  const { id } = await props.params;
  const sp = await props.searchParams;
  const soloMie = uno(sp.chi) === "me";
  const tabella = await tabellaAvanzamento(id, { periodo: uno(sp.p), assigneeId: soloMie ? user.id : undefined });
  if (!tabella) notFound();

  const { template, colonne, periodi, periodo, righe, finite, altrove } = tabella;
  const percorso = template.ricorrenza === "UNA_TANTUM";
  const p = periodo?.chiave ?? null;
  const faseChiesta = uno(sp.fase);
  const fase = faseChiesta === "finite" || faseChiesta === "altro" || colonne.some((c) => c.id === faseChiesta) ? faseChiesta : "";
  const mostrate = righe.filter((r) => (fase === "" ? true : fase === "finite" ? r.finita : fase === "altro" ? !r.finita && r.fase === "" : !r.finita && r.fase === fase));

  const indice = periodo ? periodi.findIndex((x) => x.chiave === periodo.chiave) : -1;
  const prima = indice > 0 ? periodi[indice - 1] : null;
  const dopo = indice >= 0 && indice < periodi.length - 1 ? periodi[indice + 1] : null;

  const pillole: Pillola[] = [
    { href: hrefTabella(id, { p, chi: soloMie }), label: "Tutte", n: righe.length, attiva: fase === "" },
    ...colonne.map((c) => ({ href: hrefTabella(id, { p, fase: c.id, chi: soloMie }), label: c.nome, n: c.inCorso, attiva: fase === c.id })),
    ...(altrove > 0 ? [{ href: hrefTabella(id, { p, fase: "altro", chi: soloMie }), label: "Altro passaggio", n: altrove, attiva: fase === "altro" }] : []),
    { href: hrefTabella(id, { p, fase: "finite", chi: soloMie }), label: "Finite", n: finite, attiva: fase === "finite" },
  ];

  return (
    <>
      <PageHeader
        title={template.nome}
        backHref="/adempimenti"
        backLabel="Adempimenti"
        description={
          percorso
            ? `Percorso su misura · ${conta(righe.length - finite, "pratica aperta", "pratiche aperte")}${finite > 0 ? `, ${conta(finite, "finita", "finite")} negli ultimi 90 giorni` : ""}`
            : periodo
              ? `${periodo.etichetta} · ${conta(righe.length, "pratica", "pratiche")}, ${conta(finite, "finita", "finite")}`
              : "Nessuna pratica ancora"
        }
        actions={
          <>
            {isAdmin(user) && (
              <Button href={`/adempimenti/${id}#passaggi`} variant="ghost" size="sm">
                Modifica i passaggi
              </Button>
            )}
            {percorso && (
              <Button href={`/attivita/nuova?template=${id}&titolo=${encodeURIComponent(template.nome)}`} variant="outline" size="sm">
                Avvia per un cliente
              </Button>
            )}
          </>
        }
      />

      <div className="mb-3 flex flex-wrap items-center gap-2">
        {!percorso && periodo && periodi.length > 1 && (
          <div className="flex items-center gap-1">
            {prima ? (
              <Link href={hrefTabella(id, { p: prima.chiave, chi: soloMie })} className={buttonClasses({ variant: "ghost", size: "icon" })} title={`Periodo precedente: ${prima.etichetta}`} aria-label={`Periodo precedente: ${prima.etichetta}`}>
                <ChevronLeft className="h-4 w-4" />
              </Link>
            ) : (
              <span className={buttonClasses({ variant: "ghost", size: "icon", className: "pointer-events-none opacity-30" })} aria-hidden>
                <ChevronLeft className="h-4 w-4" />
              </span>
            )}
            <SceltaPeriodo templateId={id} periodi={periodi.map((x) => ({ chiave: x.chiave, etichetta: x.etichetta, aperte: x.aperte }))} scelto={periodo.chiave} chi={soloMie} />
            {dopo ? (
              <Link href={hrefTabella(id, { p: dopo.chiave, chi: soloMie })} className={buttonClasses({ variant: "ghost", size: "icon" })} title={`Periodo successivo: ${dopo.etichetta}`} aria-label={`Periodo successivo: ${dopo.etichetta}`}>
                <ChevronRight className="h-4 w-4" />
              </Link>
            ) : (
              <span className={buttonClasses({ variant: "ghost", size: "icon", className: "pointer-events-none opacity-30" })} aria-hidden>
                <ChevronRight className="h-4 w-4" />
              </span>
            )}
          </div>
        )}
        <Pillole
          etichetta="Chi le segue"
          voci={[
            { href: hrefTabella(id, { p, fase }), label: "Di tutti", attiva: !soloMie },
            { href: hrefTabella(id, { p, fase, chi: true }), label: "Solo le mie", attiva: soloMie },
          ]}
        />
      </div>

      {colonne.length === 0 && (
        <Alert className="mb-3">
          Questo adempimento non ha passaggi: qui sotto ci sono solo le sue attività.{" "}
          {isAdmin(user) ? (
            <Link href={`/adempimenti/${id}#passaggi`} className="rimando">
              Aggiungi i passaggi
            </Link>
          ) : (
            "Un amministratore può aggiungerli dal catalogo."
          )}
        </Alert>
      )}

      {righe.length === 0 ? (
        <EmptyState
          icon={<ListChecks />}
          title={soloMie ? "Nessuna pratica tua qui" : "Nessuna pratica"}
          description={
            percorso
              ? "Un percorso su misura si avvia a mano per un cliente: nasce un'attività che segue questi passaggi."
              : "Le pratiche nascono quando si pianificano gli adempimenti dell'anno per i clienti a cui questo si applica."
          }
          action={
            percorso ? (
              <Button href={`/attivita/nuova?template=${id}&titolo=${encodeURIComponent(template.nome)}`} variant="outline">
                Avvia per un cliente
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          {colonne.length > 0 && <Pillole etichetta="A che passaggio sono" voci={pillole} className="mb-3" />}
          {mostrate.length === 0 ? (
            <EmptyState title="Nessuna pratica a questo punto" description="Cambia filtro per vedere le altre." />
          ) : (
            <TabellaAvanzamento colonne={colonne} righe={mostrate} />
          )}
          {tabella.troncata && <p className="mt-2 text-xs text-slate-500">Sono mostrate le prime {righe.length} pratiche: restringi con «Solo le mie».</p>}
        </>
      )}
    </>
  );
}
