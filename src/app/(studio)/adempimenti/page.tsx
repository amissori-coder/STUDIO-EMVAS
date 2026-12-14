import type { Metadata } from "next";
import Link from "next/link";
import { BellRing, CalendarClock, ClipboardList, Eye, ListChecks, Pencil, Plus, Power } from "lucide-react";
import { prisma } from "@/lib/db";
import { isAdmin, requireStaff } from "@/lib/auth/guards";
import { CATEGORIE_ADEMPIMENTO, RICORRENZE } from "@/lib/constants";
import { cn, conta } from "@/lib/utils";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import { EmptyState } from "@/components/ui/EmptyState";
import { PianificazioneMassivaForm } from "@/modules/adempimenti/PianificazioneMassivaForm";
import { ClientePicker } from "@/modules/adempimenti/ClientePicker";
import { toggleTemplateAttivo } from "@/modules/adempimenti/actions";
import { descriviApplicabilita, descriviScadenze } from "@/modules/adempimenti/descrivi";
import { passaggiDelModello } from "@/lib/adempimenti/passaggi";
import { hrefTabella } from "@/modules/passaggi/indirizzi";
import { adempimentiInScadenza, percorsiSuMisura } from "@/modules/passaggi/service";

export const metadata: Metadata = { title: "Adempimenti" };

export default async function AdempimentiPage(props: PageProps<"/adempimenti">) {
  const user = await requireStaff();
  const admin = isAdmin(user);
  const sp = await props.searchParams;
  const salvato = typeof sp.salvato === "string" ? sp.salvato : "";
  const anno = new Date().getFullYear();

  const [templates, conteggi, clienti, inScadenza, percorsi] = await Promise.all([
    prisma.adempimentoTemplate.findMany({ orderBy: [{ ordine: "asc" }, { nome: "asc" }] }),
    prisma.task.groupBy({ by: ["templateId"], where: { anno, templateId: { not: null } }, _count: { _all: true } }),
    prisma.client.findMany({ where: { attivo: true }, select: { id: true, denominazione: true }, orderBy: { denominazione: "asc" } }),
    adempimentiInScadenza(),
    percorsiSuMisura(),
  ]);
  const perTemplate = new Map(conteggi.map((c) => [c.templateId, c._count._all]));
  const categorie = Object.keys(CATEGORIE_ADEMPIMENTO) as (keyof typeof CATEGORIE_ADEMPIMENTO)[];
  const gruppi = categorie.map((cat) => ({ cat, items: templates.filter((t) => t.categoria === cat) })).filter((g) => g.items.length > 0);
  const altri = templates.filter((t) => !(t.categoria in CATEGORIE_ADEMPIMENTO));
  const attivi = templates.filter((t) => t.attivo).length;

  return (
    <>
      <PageHeader
        title="Adempimenti"
        description={`Catalogo di ${conta(templates.length, "adempimento", "adempimenti")} (${conta(attivi, "attivo", "attivi")}): regole di scadenza e applicabilità usate per generare le attività dei clienti.`}
        actions={
          admin && (
            <Button href="/adempimenti/nuovo">
              <Plus className="h-4 w-4" /> Nuovo adempimento
            </Button>
          )
        }
      />

      {salvato && (
        <Alert kind="success" className="mb-4">
          Adempimento <strong>{salvato}</strong> salvato.
        </Alert>
      )}

      {inScadenza.length > 0 && (
        <Card className="mb-4">
          <CardHeader title="In scadenza" description="Gli adempimenti con pratiche aperte nei prossimi 30 giorni: apri la tabella per vedere a che punto è ogni cliente." />
          <ul className="divide-y divide-slate-100">
            {inScadenza.map((a) => (
              <li key={`${a.templateId}:${a.periodo}`}>
                <Link href={hrefTabella(a.templateId, { p: a.periodo })} className="flex flex-wrap items-center gap-x-4 gap-y-0.5 px-4 py-2.5 hover:bg-slate-50">
                  <span className="min-w-0 flex-1 text-[13px] font-medium text-slate-900">
                    {a.nome}
                    {a.etichetta && <span className="font-normal text-slate-500"> · {a.etichetta}</span>}
                  </span>
                  <span className="tabular text-[13px] text-slate-600">{conta(a.aperte, "pratica aperta", "pratiche aperte")}</span>
                  <span className={cn("w-40 text-right text-[13px] tabular", a.giorni < 0 ? "font-medium text-red-600" : "text-slate-600")}>
                    {a.giorni < 0 ? `scaduto il ${a.scadenza}` : a.giorni === 0 ? "scade oggi" : `scade il ${a.scadenza}`}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <section id="percorsi" className="mb-6 scroll-mt-20">
        <Card>
          <CardHeader
            title="Percorsi su misura"
            description="Pratiche a passaggi che non hanno una scadenza di legge: si avviano a mano per un cliente."
            actions={
              admin && (
                <Button href="/adempimenti/nuovo?percorso" variant="outline" size="sm">
                  <Plus className="h-4 w-4" /> Nuovo percorso
                </Button>
              )
            }
          />
          {percorsi.length === 0 ? (
            <CardBody>
              <p className="text-sm text-slate-500">Nessun percorso: {admin ? "creane uno con «Nuovo percorso», dandogli un nome e i suoi passaggi." : "un amministratore può crearne uno dal catalogo."}</p>
            </CardBody>
          ) : (
            <ul className="divide-y divide-slate-100">
              {percorsi.map((p) => (
                <li key={p.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-semibold text-slate-900">{p.nome}</p>
                    {p.descrizione && <p className="mt-0.5 text-[13px] text-slate-600">{p.descrizione}</p>}
                    <details className="mt-1 text-[13px]">
                      <summary className="cursor-pointer text-slate-500 hover:text-slate-900">{conta(p.passaggi.length, "passaggio", "passaggi")}</summary>
                      <ol className="mt-1 list-decimal pl-5 text-slate-700">
                        {p.passaggi.map((x) => (
                          <li key={x.id} className="py-0.5">
                            {x.nome}
                            {x.tipo === "DOCUMENTI" && <span className="text-slate-500"> · documenti dal cliente</span>}
                          </li>
                        ))}
                      </ol>
                    </details>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <Link href={hrefTabella(p.id)} className="text-[13px] rimando">
                      {p.aperte > 0 ? conta(p.aperte, "pratica aperta", "pratiche aperte") : "Pratiche avviate"}
                    </Link>
                    {admin && (
                      <Button href={`/adempimenti/${p.id}#passaggi`} variant="ghost" size="sm">
                        Modifica
                      </Button>
                    )}
                    <Button href={`/attivita/nuova?template=${p.id}`} variant="outline" size="sm">
                      Avvia per un cliente
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </section>

      <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Pianificazione massiva" description="Genera in un colpo solo le attività dell'anno per tutti i clienti attivi." />
          <CardBody>
            {admin ? (
              <PianificazioneMassivaForm annoCorrente={anno} nClienti={clienti.length} />
            ) : (
              <p className="text-sm text-slate-500">La pianificazione massiva è riservata agli amministratori. Puoi pianificare i singoli clienti dalla loro scheda, tab Attività.</p>
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Anteprima per un cliente" description="Verifica quali adempimenti si applicano a un cliente e genera le sue attività." />
          <CardBody className="space-y-3">
            {clienti.length ? <ClientePicker clienti={clienti} /> : <p className="text-sm text-slate-500">Nessun cliente attivo.</p>}
            <p className="text-xs text-slate-500">
              Nella scheda cliente puoi attivare o disattivare singoli adempimenti (anche quelli &ldquo;solo su richiesta&rdquo;) e vedere l&apos;anteprima delle scadenze.
            </p>
          </CardBody>
        </Card>
      </div>

      {templates.length === 0 ? (
        <EmptyState icon={<ClipboardList />} title="Catalogo vuoto" description="Non ci sono adempimenti: creane uno o esegui il seed del catalogo predefinito." />
      ) : (
        <div className="space-y-6">
          <nav className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1" aria-label="Categorie">
            {gruppi.map((g) => (
              <a key={g.cat} href={`#${g.cat}`} className="inline-flex h-10 shrink-0 items-center gap-1 rounded-full border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 hover:border-slate-400 hover:text-slate-950 hover:underline lg:h-8">
                {CATEGORIE_ADEMPIMENTO[g.cat]} <span className="text-slate-400">{g.items.length}</span>
              </a>
            ))}
          </nav>

          {[...gruppi, ...(altri.length ? [{ cat: "ALTRO" as const, items: altri }] : [])].map((g) => (
            <section key={g.cat} id={g.cat} className="scroll-mt-20">
              <h2 className="mb-2 text-base font-semibold text-slate-900">{CATEGORIE_ADEMPIMENTO[g.cat]}</h2>
              <ul className="space-y-3">
                {g.items.map((t) => {
                  const scadenze = descriviScadenze(t, anno);
                  const applicabilita = descriviApplicabilita(t);
                  const n = perTemplate.get(t.id) ?? 0;
                  const passaggi = passaggiDelModello(t);
                  return (
                    <li key={t.id}>
                      <Card className={cn(!t.attivo && "opacity-70")}>
                        <CardBody className="space-y-3">
                          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="text-sm font-semibold text-slate-900">{t.nome}</h3>
                                <Badge color={t.attivo ? "green" : "slate"}>{t.attivo ? "Attivo" : "Disattivato"}</Badge>
                                <Badge color="blue">{RICORRENZE[t.ricorrenza as keyof typeof RICORRENZE] ?? t.ricorrenza}</Badge>
                                <span className="text-xs text-slate-400">{t.codice}</span>
                              </div>
                              {t.descrizione && <p className="mt-1 text-sm text-slate-600">{t.descrizione}</p>}
                            </div>
                            {admin && (
                              <div className="flex shrink-0 items-center gap-2">
                                <form action={toggleTemplateAttivo}>
                                  <input type="hidden" name="id" value={t.id} />
                                  <input type="hidden" name="attivo" value={t.attivo ? "0" : "1"} />
                                  <button type="submit" className={buttonClasses({ variant: "ghost", size: "sm" })} title={t.attivo ? "Disattiva" : "Attiva"}>
                                    <Power className={cn("h-4 w-4", t.attivo ? "text-green-600" : "text-slate-400")} />
                                    {t.attivo ? "Disattiva" : "Attiva"}
                                  </button>
                                </form>
                                <Button href={`/adempimenti/${t.id}`} variant="outline" size="sm">
                                  <Pencil className="h-4 w-4" /> Modifica
                                </Button>
                              </div>
                            )}
                          </div>

                          <div className="grid grid-cols-1 gap-3 text-sm md:grid-cols-2">
                            <div className="rounded-lg bg-slate-50 px-3 py-2">
                              <p className="mb-1 flex items-center gap-1.5 etichetta">
                                <CalendarClock className="h-3.5 w-3.5" /> Scadenze {t.ricorrenza !== "MENSILE" && t.ricorrenza !== "UNA_TANTUM" ? `(esempio ${anno})` : ""}
                              </p>
                              <ul className="space-y-0.5 text-slate-700">
                                {scadenze.map((s, i) => (
                                  <li key={i}>{s}</li>
                                ))}
                              </ul>
                            </div>
                            <div className="rounded-lg bg-slate-50 px-3 py-2">
                              <p className="mb-1 flex items-center gap-1.5 etichetta">
                                <Eye className="h-3.5 w-3.5" /> Si applica a
                              </p>
                              <div className="flex flex-wrap gap-1">
                                {applicabilita.map((a) => (
                                  <Badge key={a.label} color={a.tono} className="max-w-full whitespace-normal">
                                    {a.label}
                                  </Badge>
                                ))}
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                            <span className="inline-flex items-center gap-1">
                              <BellRing className="h-3.5 w-3.5" /> Preavviso {t.giorniPreavviso} giorni
                            </span>
                            <Link href={`/attivita?template=${t.id}&anno=${anno}&stato=tutte`} className="hover:text-slate-950 hover:underline">
                              {n} attività generate nel {anno}
                            </Link>
                            {passaggi.length > 0 && (
                              <Link href={hrefTabella(t.id)} className="inline-flex items-center gap-1 hover:text-slate-950 hover:underline" title={passaggi.map((x) => x.nome).join(" → ")}>
                                <ListChecks className="h-3.5 w-3.5" /> {conta(passaggi.length, "passaggio", "passaggi")}: tabella dei clienti
                              </Link>
                            )}
                          </div>
                        </CardBody>
                      </Card>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
