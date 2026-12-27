import type { ReactNode } from "react";
import Link from "next/link";
import { AlertTriangle, ClipboardList, Mail } from "lucide-react";
import type { CurrentUser } from "@/lib/auth/guards";
import { PERIODICITA_IVA, REGIMI_FISCALI, STATI_TASK, TIPI_SOGGETTO } from "@/lib/constants";
import { describeDeadline, formatDate, formatDateTime } from "@/lib/utils";
import { Badge, PRIORITA_COLOR, STATO_TASK_COLOR } from "@/components/ui/Badge";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Avatar } from "@/components/ui/Avatar";
import { ContactsCard } from "./ContactsCard";
import { canManagePortalAccess } from "./permessi";
import { PortalAccessCard } from "./PortalAccessCard";
import { clientiFuoriGestione } from "./regole-portale";
import { getClientSummary, type ClientWithReferente } from "./queries";

function Row({ label, children, span }: { label: string; children: ReactNode; span?: boolean }) {
  const empty = children === null || children === undefined || children === "";
  return (
    <div className={span ? "sm:col-span-2" : undefined}>
      <dt className="etichetta">{label}</dt>
      <dd className={"mt-0.5 break-words text-sm " + (empty ? "text-slate-400" : "text-slate-900")}>{empty ? "—" : children}</dd>
    </div>
  );
}

export async function AnagraficaTab({ client, user }: { client: ClientWithReferente; user: CurrentUser }) {
  const s = await getClientSummary(client.id);
  const indirizzo = [client.indirizzo, [client.cap, client.comune].filter(Boolean).join(" "), client.provincia ? `(${client.provincia})` : ""]
    .filter(Boolean)
    .join(", ")
    .replace(", (", " (");
  const haIva = !!client.partitaIva && client.regimeFiscale !== "NON_TITOLARE";
  const canManagePortal = canManagePortalAccess(user, client);

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
      <div className="space-y-5 lg:col-span-2">
        <Card>
          <CardHeader title="Dati anagrafici" />
          <CardBody>
            <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
              <Row label="Denominazione" span>
                {client.denominazione}
              </Row>
              <Row label="Tipo soggetto">{TIPI_SOGGETTO[client.tipoSoggetto as keyof typeof TIPI_SOGGETTO] ?? client.tipoSoggetto}</Row>
              <Row label="Regime fiscale">{REGIMI_FISCALI[client.regimeFiscale as keyof typeof REGIMI_FISCALI] ?? client.regimeFiscale}</Row>
              <Row label="Codice fiscale">{client.codiceFiscale && <span className="font-mono">{client.codiceFiscale}</span>}</Row>
              <Row label="Partita IVA">{client.partitaIva && <span className="font-mono">{client.partitaIva}</span>}</Row>
              <Row label="Codice ATECO">{client.codiceAteco}</Row>
              <Row label="Attività">{client.attivita}</Row>
              <Row label="Email">{client.email && <a href={`mailto:${client.email}`} className="rimando">{client.email}</a>}</Row>
              <Row label="PEC">{client.pec && <a href={`mailto:${client.pec}`} className="rimando">{client.pec}</a>}</Row>
              <Row label="Telefono">{client.telefono && <a href={`tel:${client.telefono.replace(/\s+/g, "")}`} className="rimando">{client.telefono}</a>}</Row>
              <Row label="Sede">{indirizzo}</Row>
              <Row label="Referente dello studio">
                {client.referente && (
                  <span className="inline-flex items-center gap-2">
                    <Avatar nome={client.referente.nome} colore={client.referente.colore} size="xs" />
                    {client.referente.nome}
                  </span>
                )}
              </Row>
              <Row label="Stato">{client.attivo ? <Badge color="green">Attivo</Badge> : <Badge color="orange">Archiviato</Badge>}</Row>
              <Row label="Creato il">{formatDate(client.createdAt)}</Row>
              <Row label="Ultima modifica">{formatDateTime(client.updatedAt)}</Row>
            </dl>
          </CardBody>
        </Card>

        {client.note && (
          <Card>
            <CardHeader title="Note interne" />
            <CardBody>
              <p className="whitespace-pre-wrap text-sm text-slate-700">{client.note}</p>
            </CardBody>
          </Card>
        )}

        <ContactsCard clientId={client.id} contatti={s.contatti} />

        <PortalAccessCard
          clientId={client.id}
          utenti={s.utenti.map((cu) => ({
            id: cu.user.id,
            nome: cu.user.nome,
            email: cu.user.email,
            attivo: cu.user.attivo,
            colore: cu.user.colore,
            ultimoAccesso: cu.user.lastLoginAt ? formatDateTime(cu.user.lastLoginAt) : null,
            altreAziende: cu.user.accessiClienti.filter((c) => c.client.id !== client.id).map((c) => c.client.denominazione),
            soloScollega:
              clientiFuoriGestione(
                user,
                cu.user.accessiClienti.map((c) => ({ clientId: c.client.id, denominazione: c.client.denominazione, referenteId: c.client.referenteId })),
              ).length > 0,
          }))}
          canManage={canManagePortal}
        />
      </div>

      <div className="space-y-5">
        <Card>
          <CardHeader
            title="Riepilogo"
            actions={
              <Link href={`/clienti/${client.id}?tab=attivita`} className="text-[13px] font-medium text-slate-600 hover:text-slate-900 hover:underline">
                Tutte le attività
              </Link>
            }
          />
          <CardBody className="space-y-4">
            <dl className="-mx-4 -mt-3.5 divide-y divide-slate-100 border-b border-slate-100 text-[13px]">
              <Link href={`/clienti/${client.id}?tab=attivita`} className="flex min-h-10 items-center justify-between gap-3 px-4 py-1.5 hover:bg-slate-50 lg:min-h-9">
                <dt className="text-slate-600">Attività aperte</dt>
                <dd className="tabular font-semibold text-slate-900">{s.taskAperte}</dd>
              </Link>
              <Link href={`/clienti/${client.id}?tab=attivita`} className="flex min-h-10 items-center justify-between gap-3 px-4 py-1.5 hover:bg-slate-50 lg:min-h-9">
                <dt className="text-slate-600">Scadute</dt>
                <dd className={"tabular font-semibold " + (s.taskScadute > 0 ? "text-red-700" : "text-slate-300")}>{s.taskScadute}</dd>
              </Link>
            </dl>

            <div>
              <p className="etichetta mb-1.5">Prossime scadenze</p>
              {s.prossime.length === 0 ? (
                <p className="text-[13px] text-slate-400">Nessuna scadenza in programma.</p>
              ) : (
                <ul className="-mx-4 divide-y divide-slate-100 border-y border-slate-100">
                  {s.prossime.map((t) => (
                    <li key={t.id}>
                      <Link href={`/attivita/${t.id}`} className="block px-4 py-2 hover:bg-slate-50">
                        <p className="truncate text-[13px] font-medium text-slate-900">{t.titolo}</p>
                        <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                          <span>
                            {formatDate(t.scadenza)} · {describeDeadline(t.scadenza)}
                          </span>
                          {t.stato !== "DA_FARE" && <Badge color={STATO_TASK_COLOR[t.stato]}>{STATI_TASK[t.stato as keyof typeof STATI_TASK] ?? t.stato}</Badge>}
                          {t.priorita === "ALTA" && <Badge color={PRIORITA_COLOR[t.priorita]}>Alta</Badge>}
                        </p>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="flex items-start gap-2 text-[13px]">
              <Mail className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
              {s.ultimaEmail ? (
                <div className="min-w-0">
                  <p className="text-slate-500">Ultima email: {formatDateTime(s.ultimaEmail.receivedAt)}</p>
                  <Link href={`/email/${s.ultimaEmail.id}`} className="block truncate text-slate-900 underline decoration-slate-300 underline-offset-[3px] hover:decoration-current">
                    {s.ultimaEmail.subject || "(senza oggetto)"}
                  </Link>
                </div>
              ) : (
                <p className="text-slate-400">Nessuna email collegata.</p>
              )}
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Profilo adempimenti" description="Dati usati dal pianificatore delle scadenze." />
          <CardBody>
            <dl className="space-y-3">
              <Row label="Regime fiscale">{REGIMI_FISCALI[client.regimeFiscale as keyof typeof REGIMI_FISCALI] ?? client.regimeFiscale}</Row>
              <Row label="Periodicità IVA">{PERIODICITA_IVA[client.periodicitaIva as keyof typeof PERIODICITA_IVA] ?? client.periodicitaIva}</Row>
              <Row label="Titolare di partita IVA">{haIva ? "Sì" : "No"}</Row>
              <Row label="Dipendenti">{client.haDipendenti ? "Sì" : "No"}</Row>
              <Row label="Avvisi delle circolari">{client.circolari ? "Sì" : "No"}</Row>
            </dl>
            {!haIva && client.regimeFiscale !== "NON_TITOLARE" && (
              <p className="mt-3 flex items-start gap-2 rounded-md bg-yellow-50 px-3 py-2 text-xs text-yellow-800">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                Partita IVA mancante: gli adempimenti IVA non verranno pianificati.
              </p>
            )}
            <Link href="/adempimenti" className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium rimando">
              <ClipboardList className="h-4 w-4" /> Vai agli adempimenti
            </Link>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
