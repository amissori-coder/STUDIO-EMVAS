import type { Metadata } from "next";
import Link from "next/link";
import { ContactRound } from "lucide-react";
import { isAdmin, requireStaff } from "@/lib/auth/guards";
import { filtroDaParametri, GRUPPI_CONTATTI, parametriDaFiltro, type GruppoContatti } from "@/lib/contatti-regole";
import { postaConfigurata } from "@/lib/mailer";
import { conta } from "@/lib/utils";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Pillole } from "@/components/ui/Pillole";
import { ElencoContatti } from "@/modules/contatti/ElencoContatti";
import { FiltriContatti } from "@/modules/contatti/FiltriContatti";
import { ImportaContatti } from "@/modules/contatti/ImportaContatti";
import { NuovoContatto } from "@/modules/contatti/NuovoContatto";
import { elencoContatti, scelteFiltro } from "@/modules/contatti/queries";
import { Schede } from "@/modules/contatti/Schede";

export const metadata: Metadata = { title: "Contatti" };

export default async function ContattiPage(props: PageProps<"/contatti">) {
  const admin = isAdmin(await requireStaff());
  const sp = await props.searchParams;
  const filtro = filtroDaParametri(sp);
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 200) : "";
  const [r, scelte, posta] = await Promise.all([elencoContatti(filtro, q, Number(sp.pagina) || 1), scelteFiltro(), postaConfigurata()]);
  const indirizzo = (altro: { chi?: GruppoContatti; pagina?: number }) => {
    const p = parametriDaFiltro(altro.chi ? { chi: altro.chi, categorie: filtro.categorie } : filtro);
    if (q) p.set("q", q);
    if (altro.pagina && altro.pagina > 1) p.set("pagina", String(altro.pagina));
    return `/contatti${p.size ? `?${p}` : ""}`;
  };
  const filtrato = q !== "" || parametriDaFiltro(filtro).size > 0;

  return (
    <>
      <PageHeader
        title="Contatti"
        description="Clienti, iscritti al sito e altre persone, una volta sola per ogni indirizzo email."
        actions={
          <>
            {admin && <ImportaContatti categorie={scelte.categorie} />}
            <NuovoContatto categorie={scelte.categorie} />
            {/* la ricerca per parole non diventa un gruppo di destinatari: si scrive a chi rientra nel filtro */}
            {!q && r.totale > 0 && <Button href={`/contatti/comunicazioni/nuova?${parametriDaFiltro(filtro)}`}>Scrivi a questi contatti</Button>}
          </>
        }
      />
      <Schede attiva="rubrica" admin={admin} />

      {!posta && admin && (
        <Alert kind="warning" className="mb-3">
          Le email non possono partire:{" "}
          <Link href="/contatti/collegamenti" className="font-medium underline">
            scegli il Gmail da cui mandarle
          </Link>
          .
        </Alert>
      )}

      <Pillole etichetta="Gruppi" className="mb-2.5" voci={(Object.keys(GRUPPI_CONTATTI) as GruppoContatti[]).map((chi) => ({ href: indirizzo({ chi }), label: GRUPPI_CONTATTI[chi], n: r.conti[chi], attiva: filtro.chi === chi }))} />
      <FiltriContatti key={`${parametriDaFiltro(filtro)}|${q}`} filtro={filtro} q={q} scelte={scelte} />

      <p className="etichetta mb-1.5" aria-live="polite">
        {r.totale === 0 ? "Nessun contatto" : conta(r.totale, "contatto", "contatti")}
        {q ? ` per “${q}”` : ""}
      </p>
      {r.totale === 0 ? (
        <EmptyState
          icon={<ContactRound />}
          title={r.inRubrica === 0 ? "La rubrica è vuota" : "Nessuno corrisponde a questi filtri"}
          description={r.inRubrica === 0 ? "Compariranno qui i clienti con un indirizzo email e gli iscritti al sito." : "Prova a togliere una condizione o a cambiare la ricerca."}
          action={
            filtrato ? (
              <Button variant="outline" href="/contatti">
                Togli i filtri
              </Button>
            ) : undefined
          }
        />
      ) : (
        // key: cambiando pagina o filtro la scelta riparte da zero
        <ElencoContatti key={`${parametriDaFiltro(filtro)}|${q}|${r.pagina}`} elenco={r.elenco} totale={r.totale} filtro={filtro} q={q} categorie={scelte.categorie} />
      )}

      {r.pagine > 1 && (
        <div className="mt-3 flex items-center justify-between text-[13px] text-slate-500">
          <span>
            Pagina {r.pagina} di {r.pagine}
          </span>
          <span className="flex gap-2">
            {r.pagina > 1 && (
              <Button variant="outline" size="sm" href={indirizzo({ pagina: r.pagina - 1 })}>
                Precedente
              </Button>
            )}
            {r.pagina < r.pagine && (
              <Button variant="outline" size="sm" href={indirizzo({ pagina: r.pagina + 1 })}>
                Successiva
              </Button>
            )}
          </span>
        </div>
      )}
    </>
  );
}
