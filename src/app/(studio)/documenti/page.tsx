import type { Metadata } from "next";
import Link from "next/link";
import { Clock, FileQuestion, Files, Folder, Inbox, MailOpen, Upload, type LucideIcon } from "lucide-react";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth/guards";
import { getMaxUploadBytes } from "@/lib/storage";
import { cn, conta } from "@/lib/utils";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Pillole, type Pillola } from "@/components/ui/Pillole";
import { CaricaDocumenti } from "@/modules/documenti/CaricaDocumenti";
import { ElencoDocumenti } from "@/modules/documenti/ElencoDocumenti";
import { RicercaDocumenti } from "@/modules/documenti/RicercaDocumenti";
import { contaRichieste } from "@/modules/richieste/service";
import {
  DOCUMENTI_PER_PAGINA,
  PERIODI_DOCUMENTO,
  TIPI_DOCUMENTO,
  VISTA_DOCUMENTI_PREDEFINITA,
  VISTE_DOCUMENTI,
  clientiConDocumenti,
  documentiDaiClientiRecenti,
  documentiDaSmistare,
  documentoPerAnteprima,
  elencoDocumenti,
  leggiFiltriDocumenti,
  type PeriodoDocumento,
  type TipoDocumento,
  type VistaDocumenti,
} from "@/modules/documenti/elenco";

export const metadata: Metadata = { title: "Documenti" };

const ICONE: Record<VistaDocumenti, LucideIcon> = { recenti: Clock, "da-smistare": MailOpen, "dai-clienti": Inbox, miei: Upload, clienti: Folder };

const VUOTE: Record<Exclude<VistaDocumenti, "clienti">, { titolo: string; testo: string }> = {
  recenti: { titolo: "Ancora nessun documento", testo: "I documenti caricati dallo studio e dai clienti compaiono qui, i più recenti in alto." },
  "da-smistare": { titolo: "Niente da smistare", testo: "Gli allegati delle email dei clienti arrivano qui da soli: da qui li sposti nella cartella giusta." },
  "dai-clienti": { titolo: "Nessun documento dai clienti", testo: "Quando un cliente carica un file dal portale lo trovi qui." },
  miei: { titolo: "Non hai ancora caricato documenti", testo: "Con «Carica» scegli il cliente e trascini i file." },
};

export default async function DocumentiPage(props: PageProps<"/documenti">) {
  const user = await requireStaff();
  const sp = await props.searchParams;
  const f = leggiFiltriDocumenti(sp);
  const oggi = new Date();
  const perCliente = f.vista === "clienti";
  const daAprire = (Array.isArray(sp.apri) ? sp.apri[0] : sp.apri) ?? "";

  const [clienti, elenco, cartelle, daiClienti, daSmistare, aperto, richieste] = await Promise.all([
    prisma.client.findMany({
      where: { OR: [{ attivo: true }, ...(f.cliente ? [{ id: f.cliente }] : [])] },
      select: { id: true, denominazione: true },
      orderBy: [{ denominazione: "asc" }, { id: "asc" }],
    }),
    perCliente ? null : elencoDocumenti(f, user.id, oggi),
    perCliente ? clientiConDocumenti(f.q, oggi) : null,
    documentiDaiClientiRecenti(oggi),
    documentiDaSmistare(),
    documentoPerAnteprima(daAprire, user.id, oggi),
    contaRichieste(oggi),
  ]);
  // accanto a «Richieste ai clienti»: quello che tocca allo studio (consegne da controllare) e le scadute
  const richiesteDaGuardare = richieste.consegnate + richieste.scadute;

  // Collegamenti: ogni cambio parte dai filtri attuali (cambiare vista o filtro riporta alla prima pagina)
  const parametri: Record<string, string> = {};
  if (f.vista !== VISTA_DOCUMENTI_PREDEFINITA) parametri.vista = f.vista;
  if (f.q) parametri.q = f.q;
  if (!perCliente) {
    if (f.tipo) parametri.tipo = f.tipo;
    if (f.periodo) parametri.periodo = f.periodo;
    if (f.cliente) parametri.cliente = f.cliente;
  }
  const href = (cambia: Record<string, string | null>) => {
    const p = new URLSearchParams(parametri);
    for (const [k, v] of Object.entries(cambia)) {
      if (v) p.set(k, v);
      else p.delete(k);
    }
    if (p.get("vista") === VISTA_DOCUMENTI_PREDEFINITA) p.delete("vista");
    const s = p.toString();
    return s ? `/documenti?${s}` : "/documenti";
  };

  const viste = (Object.keys(VISTE_DOCUMENTI) as VistaDocumenti[]).map((k) => ({
    chiave: k,
    label: VISTE_DOCUMENTI[k],
    // «Per cliente» è un'altra cosa (cartelle, non file): si porta dietro solo le parole cercate
    href: k === "clienti" ? `/documenti?vista=clienti${f.q ? `&q=${encodeURIComponent(f.q)}` : ""}` : href({ vista: k }),
    n: k === "dai-clienti" ? daiClienti : k === "da-smistare" ? daSmistare : undefined,
    suggerimento: k === "dai-clienti" ? "Caricati dai clienti negli ultimi sette giorni" : "Allegati della posta da spostare nella cartella giusta",
    attiva: k === f.vista,
    icon: ICONE[k],
  }));
  const pillole: Pillola[] = viste.map((v) => ({ href: v.href, label: v.label, n: v.n || undefined, attiva: v.attiva }));
  const tipi: Pillola[] = (Object.keys(TIPI_DOCUMENTO) as TipoDocumento[]).map((k) => ({ label: TIPI_DOCUMENTO[k], href: href({ tipo: f.tipo === k ? null : k }), attiva: f.tipo === k }));
  const periodi: Pillola[] = (Object.keys(PERIODI_DOCUMENTO) as PeriodoDocumento[]).map((k) => ({ label: PERIODI_DOCUMENTO[k], href: href({ periodo: f.periodo === k ? null : k }), attiva: f.periodo === k }));

  const filtrata = !!(f.q || f.tipo || f.periodo || f.cliente);
  const clienteScelto = f.cliente ? clienti.find((c) => c.id === f.cliente) : null;
  const primo = (f.pagina - 1) * DOCUMENTI_PER_PAGINA + 1;
  const ultimo = elenco ? Math.min(elenco.totale, f.pagina * DOCUMENTI_PER_PAGINA) : 0;
  const chiave = `${f.vista}|${f.q}|${f.tipo ?? ""}|${f.periodo ?? ""}|${f.cliente}|${f.pagina}|${aperto?.id ?? ""}`;

  const descrizione = perCliente
    ? `${conta(cartelle?.length ?? 0, "cliente", "clienti")}: ogni cliente ha la sua cartella`
    : filtrata
      ? `${conta(elenco?.totale ?? 0, "documento trovato", "documenti trovati")}`
      : f.vista === "da-smistare"
        ? `${conta(elenco?.totale ?? 0, "documento", "documenti")} · allegati arrivati per email, da spostare nella cartella giusta`
        : `${conta(elenco?.totale ?? 0, "documento", "documenti")} · tutti i file dello studio, i più recenti in alto`;

  return (
    <>
      <PageHeader title="Documenti" description={descrizione} actions={<CaricaDocumenti clienti={clienti} clientePredefinito={f.cliente || undefined} maxBytes={getMaxUploadBytes()} tasto="c" />} />

      <div className="lg:grid lg:grid-cols-[200px_minmax(0,1fr)] lg:items-start lg:gap-5">
        <Pillole voci={[...pillole, { href: "/documenti/richieste", label: "Richieste ai clienti", n: richiesteDaGuardare || undefined, attiva: false }]} etichetta="Viste dei documenti" className="mb-3 lg:hidden" />
        <nav aria-label="Viste dei documenti" className="hidden lg:block">
          <ul className="space-y-0.5">
            {viste.map((v) => (
              <li key={v.chiave}>
                <Link
                  href={v.href}
                  aria-current={v.attiva ? "true" : undefined}
                  className={cn("flex h-8 items-center gap-2.5 rounded-full px-3 text-[13px] transition-colors", v.attiva ? "bg-slate-900 font-medium text-white" : "text-slate-700 hover:bg-slate-200/70")}
                >
                  <v.icon className={cn("h-4 w-4 shrink-0", v.attiva ? "text-white" : "text-slate-500")} strokeWidth={1.75} />
                  <span className="min-w-0 flex-1 truncate">{v.label}</span>
                  {!!v.n && (
                    <span className={cn("tabular text-xs", v.attiva ? "text-white/80" : "font-semibold text-brand-600")} title={v.suggerimento}>
                      {v.n}
                    </span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-2 border-t border-slate-200 pt-2">
            <Link href="/documenti/richieste" className="flex h-8 items-center gap-2.5 rounded-full px-3 text-[13px] text-slate-700 transition-colors hover:bg-slate-200/70">
              <FileQuestion className="h-4 w-4 shrink-0 text-slate-500" strokeWidth={1.75} />
              <span className="min-w-0 flex-1 truncate">Richieste ai clienti</span>
              {richiesteDaGuardare > 0 && (
                <span className="tabular text-xs font-semibold text-brand-600" title="Consegne da controllare e richieste scadute">
                  {richiesteDaGuardare}
                </span>
              )}
            </Link>
          </div>
        </nav>

        <div className="min-w-0 space-y-3">
          <RicercaDocumenti
            key={`${f.vista}|${f.q}|${f.cliente}`}
            parametri={parametri}
            q={f.q}
            cliente={f.cliente}
            clienti={perCliente ? null : clienti}
            segnaposto={perCliente ? "Cerca un cliente" : "Cerca nei documenti: nome del file, cliente, cartella, nota"}
          />

          {perCliente ? (
            cartelle && cartelle.length > 0 ? (
              <ul className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                {cartelle.map((c) => (
                  <li key={c.id} data-riga className="border-b border-slate-100 last:border-b-0 hover:bg-slate-100 focus-within:bg-slate-100">
                    <Link href={`/clienti/${c.id}?tab=documenti`} data-riga-fuoco className="flex min-h-11 items-center gap-3 px-3 py-1.5 text-[13px] focus:outline-none sm:px-4">
                      <Folder className={cn("h-5 w-5 shrink-0", c.documenti > 0 ? "text-slate-700" : "text-slate-300")} strokeWidth={1.75} />
                      <span className="min-w-0 flex-1 truncate font-medium text-slate-900">{c.nome}</span>
                      {!c.attivo && <span className="shrink-0 text-xs text-slate-500">archiviato</span>}
                      <span className="tabular w-28 shrink-0 text-right text-xs text-slate-600">{c.documenti > 0 ? conta(c.documenti, "documento", "documenti") : "vuota"}</span>
                      <span className="tabular hidden w-20 shrink-0 text-right text-xs text-slate-500 sm:block" title="Ultimo documento caricato">
                        {c.ultimo ?? "—"}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState icon={<Folder />} title={f.q ? "Nessun cliente con questo nome" : "Nessun cliente"} description={f.q ? "Prova con meno lettere." : undefined} />
            )
          ) : (
            <>
              <div className="flex flex-wrap gap-x-5 gap-y-2">
                <Pillole voci={tipi} etichetta="Tipo di file" />
                <Pillole voci={periodi} etichetta="Periodo" />
              </div>

              {clienteScelto && (
                <p className="text-[13px] text-slate-600">
                  Documenti di{" "}
                  <Link href={`/clienti/${clienteScelto.id}?tab=documenti`} className="font-medium rimando">
                    {clienteScelto.denominazione}
                  </Link>
                  : nella scheda del cliente li trovi divisi per cartella.
                </p>
              )}

              {elenco && elenco.righe.length === 0 && (
                <EmptyState
                  icon={<Files />}
                  title={filtrata ? "Nessun documento corrisponde alla ricerca" : VUOTE[f.vista as Exclude<VistaDocumenti, "clienti">].titolo}
                  description={filtrata ? "Prova con meno parole o togli un filtro." : VUOTE[f.vista as Exclude<VistaDocumenti, "clienti">].testo}
                />
              )}
              {elenco && (elenco.righe.length > 0 || aperto) && (
                <ElencoDocumenti
                  key={chiave}
                  righe={elenco.righe}
                  aperto={aperto}
                  chiudiHref={aperto ? href({ pagina: f.pagina > 1 ? String(f.pagina) : null }) : null}
                  intervallo={`${primo}–${ultimo} di ${elenco.totale}`}
                  precedente={f.pagina > 1 ? href({ pagina: f.pagina > 2 ? String(f.pagina - 1) : null }) : null}
                  successiva={f.pagina < elenco.pagine ? href({ pagina: String(f.pagina + 1) }) : null}
                />
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
}
