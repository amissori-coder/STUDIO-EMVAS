import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Briefcase, ExternalLink, ListChecks, Paperclip } from "lucide-react";
import { getCurrentUser, requireStaff } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import { emailVisibile } from "@/modules/email/visibilita";
import { clientiPerIndirizzi, gmailWebUrl, loadStudioAddresses, sanitizeEmailHtml } from "@/lib/gmail";
import { cartellaProposta, ordinaCartelle } from "@/modules/email/cartella-allegati";
import { ALLEGATI, DA_SMISTARE, TESTO_ESCLUSIONE, motivoEsclusione, type AllegatoDaValutare } from "@/lib/allegati-filtro";
import { getMaxUploadBytes, isAllowedFilename } from "@/lib/storage";
import { STATI_TASK, STATI_TASK_APERTI } from "@/lib/constants";
import { cn, formatDataBreve, formatDate, formatDateTime, formatRelative, truncate } from "@/lib/utils";
import { Badge, STATO_TASK_COLOR } from "@/components/ui/Badge";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/PageHeader";
import { AzioniEmail, SegnaLetta } from "@/modules/email/AzioniEmail";
import { AssociationForm } from "@/modules/email/AssociationForm";
import { AttachmentSaveForm, type NotaAllegato } from "@/modules/email/AttachmentSaveForm";
import { EmailBody } from "@/modules/email/EmailBody";
import { EmailSender } from "@/modules/email/EmailRow";
import { isGoogleConfigured } from "@/lib/auth/google";
import { haServizio } from "@/lib/google/servizi";
import { ScriviEmailButton } from "@/modules/google/ScriviEmailButton";
import { getEmailDetail, listActiveClientsForSelect, parseAttachments, splitAddresses } from "@/modules/email/queries";

export async function generateMetadata(props: PageProps<"/email/[id]">): Promise<Metadata> {
  const { id } = await props.params;
  // anche il titolo della scheda del browser rispetta la visibilità: l'oggetto è già un dato riservato
  const user = await getCurrentUser();
  const email = user ? await prisma.emailMessage.findFirst({ where: { AND: [{ id }, emailVisibile(user.id)] }, select: { subject: true } }) : null;
  return { title: email ? truncate(email.subject, 60) : "Email" };
}

export default async function EmailDetailPage(props: PageProps<"/email/[id]">) {
  const user = await requireStaff();
  const { id } = await props.params;
  const email = await getEmailDetail(id, user.id);
  if (!email) notFound();

  const toAddrs = splitAddresses(email.toAddrs);
  const ccAddrs = splitAddresses(email.ccAddrs);
  const attachments = parseAttachments(email.attachments);

  const [thread, clienti, candidati, folders] = await Promise.all([
    prisma.emailMessage.findMany({
      where: { AND: [{ threadId: email.threadId, accountId: email.accountId, id: { not: email.id } }, emailVisibile(user.id)] },
      select: { id: true, subject: true, snippet: true, fromAddr: true, fromName: true, receivedAt: true, isUnread: true, hasAttachments: true },
      orderBy: [{ receivedAt: "asc" }, { id: "asc" }],
    }),
    listActiveClientsForSelect(),
    // come la sincronizzazione: prima il mittente, poi i destinatari, ignorando gli indirizzi dello studio
    email.clientId
      ? Promise.resolve([] as string[])
      : loadStudioAddresses().then(async (studio) => {
          const esterni = (indirizzi: string[]) => indirizzi.filter((a) => a && !studio.has(a.toLowerCase()));
          const delMittente = await clientiPerIndirizzi(esterni([email.fromAddr]));
          return delMittente.length ? delMittente : clientiPerIndirizzi(esterni([...toAddrs, ...ccAddrs]));
        }),
    email.clientId
      ? prisma.documentFolder.findMany({ where: { clientId: email.clientId }, select: { id: true, nome: true, ordine: true, visibileCliente: true } })
      : Promise.resolve([]),
  ]);
  // un solo cliente: proposto; più clienti con lo stesso indirizzo: si elencano e sceglie la persona
  const suggested = candidati.length === 1 ? (clienti.find((c) => c.id === candidati[0]) ?? null) : null;
  const ambigui = candidati.length > 1 ? clienti.filter((c) => candidati.includes(c.id)) : [];
  // mai una cartella visibile al cliente per scelta automatica (vedi cartellaProposta)
  const defaultFolderId = cartellaProposta(folders);
  const cartelleOrdinate = ordinaCartelle(folders);
  // i documenti che contano sono quelli del cliente attuale dell'email (se ha cambiato cliente, quelli vecchi no)
  const salvati = email.documenti.filter((d) => d.clientId === email.clientId);
  const savedNames = new Set(salvati.map((d) => d.nome));
  const limiteFile = getMaxUploadBytes();
  /** Che ne è stato di un allegato: salvato (e dove), escluso dal salvataggio automatico (e perché), in arrivo. */
  const notaAllegato = (a: AllegatoDaValutare): NotaAllegato | null => {
    const doc = salvati.find((d) => d.nome === a.filename);
    if (doc) {
      const dove = doc.folder?.sistema === DA_SMISTARE ? "salvato da solo in «Da smistare»" : `nei documenti${doc.folder ? ` · ${doc.folder.nome}` : ""}`;
      return { testo: dove, href: `/documenti?cliente=${doc.clientId}&apri=${doc.id}`, tono: "ok" };
    }
    if (!email.allegatiStato) return null;
    const motivo = motivoEsclusione(a, { maxBytes: limiteFile, tipoConsentito: isAllowedFilename });
    if (motivo) return { testo: `non salvato da solo: ${TESTO_ESCLUSIONE[motivo]}`, tono: "info" };
    if (email.allegatiStato === ALLEGATI.ERRORE) return { testo: "non è stato possibile salvarlo da solo: usa «Salva tra i documenti»", tono: "errore" };
    if (email.allegatiStato === ALLEGATI.DA_SALVARE) return { testo: email.clientId ? "in arrivo in «Da smistare»" : "si salva da solo appena associ l'email a un cliente", tono: "info" };
    return null;
  };
  const bodyHtml = email.bodyHtml ? sanitizeEmailHtml(email.bodyHtml) : null;

  // «Rispondi»: dalla casella Gmail di chi guarda. Se il messaggio è partito dallo studio si risponde ai destinatari.
  const mioAccount = isGoogleConfigured() ? await prisma.googleAccount.findUnique({ where: { userId: user.id }, select: { googleEmail: true, scope: true } }) : null;
  const dalloStudio = !!mioAccount && email.fromAddr.toLowerCase() === mioAccount.googleEmail.toLowerCase();
  const rispondiA = dalloStudio ? toAddrs.join(", ") : email.fromAddr;
  const oggettoRisposta = /^re:/i.test(email.subject) ? email.subject : `Re: ${email.subject}`;
  const citazione = email.bodyText
    ? `Il ${formatDateTime(email.receivedAt)} ${email.fromName ?? email.fromAddr} ha scritto:\n${truncate(email.bodyText, 3000)
        .split("\n")
        .map((riga) => `> ${riga}`)
        .join("\n")}`
    : undefined;

  // la conversazione come in Gmail: i messaggi precedenti sopra, quelli successivi sotto, questo aperto
  const precedenti = thread.filter((m) => m.receivedAt < email.receivedAt);
  const successivi = thread.filter((m) => m.receivedAt >= email.receivedAt);
  const oggi = new Date();

  return (
    <>
      {email.isUnread && <SegnaLetta emailId={email.id} />}
      <PageHeader
        title={email.subject || "(senza oggetto)"}
        backHref="/email"
        backLabel="Posta"
        backTasto="u"
        actions={<AzioniEmail emailId={email.id} archiviata={email.archiviata} speciale={email.speciale} creaAttivitaHref={`/attivita/nuova?email=${email.id}`} />}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <div className="space-y-4">
          {thread.length > 0 && (
            <p className="etichetta">
              Conversazione · {thread.length + 1} messaggi
            </p>
          )}
          <MessaggiConversazione messaggi={precedenti} oggi={oggi} />
          <Card>
            <CardBody className="space-y-3">
              <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
                <dt className="text-slate-500">Da</dt>
                <dd className="min-w-0 break-words">
                  <EmailSender email={email} />
                </dd>
                <dt className="text-slate-500">A</dt>
                <dd className="min-w-0 break-words text-slate-700">{toAddrs.join(", ") || "—"}</dd>
                {ccAddrs.length > 0 && (
                  <>
                    <dt className="text-slate-500">Cc</dt>
                    <dd className="min-w-0 break-words text-slate-700">{ccAddrs.join(", ")}</dd>
                  </>
                )}
                <dt className="text-slate-500">Data</dt>
                <dd className="text-slate-700">
                  {formatDateTime(email.receivedAt)} <span className="text-slate-400">({formatRelative(email.receivedAt)})</span>
                </dd>
                <dt className="text-slate-500">Casella</dt>
                <dd className="min-w-0 break-words text-slate-700">
                  {email.account.googleEmail} <span className="text-slate-400">· {email.account.user.nome}</span>
                </dd>
              </dl>
              <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                {email.archiviata && <Badge color="slate">Archiviata</Badge>}
                {attachments.length > 0 && (
                  <Badge color="slate">
                    <Paperclip className="h-3 w-3" /> {attachments.length} {attachments.length === 1 ? "allegato" : "allegati"}
                  </Badge>
                )}
                {isGoogleConfigured() && (
                  <span className="ml-auto">
                    <ScriviEmailButton
                      attivo={haServizio(mioAccount?.scope, "invio")}
                      mittente={mioAccount?.googleEmail ?? null}
                      a={rispondiA}
                      oggetto={oggettoRisposta}
                      citazione={citazione}
                      clientId={email.clientId ?? undefined}
                      rispostaA={email.id}
                      size="sm"
                      tasto="r"
                    />
                  </span>
                )}
                <a
                  href={gmailWebUrl(email.account.googleEmail, email.gmailId)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn("inline-flex min-h-10 items-center gap-1 text-sm font-medium rimando", !isGoogleConfigured() && "ml-auto")}
                >
                  <ExternalLink className="h-4 w-4" /> Apri in Gmail
                </a>
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardBody>
              <EmailBody bodyHtml={bodyHtml} bodyText={email.bodyText} />
            </CardBody>
          </Card>

          {attachments.length > 0 && (
            <Card>
              <CardHeader
                title={`Allegati (${attachments.length})`}
                description={
                  email.allegatiStato
                    ? email.clientId
                      ? "Si salvano da soli in «Da smistare», tra i documenti del cliente: da lì li sposti nella cartella giusta."
                      : "Appena associ l'email a un cliente si salvano da soli tra i suoi documenti, in «Da smistare»."
                    : email.clientId
                      ? "Salva gli allegati direttamente nell'area documenti del cliente."
                      : "Associa l'email a un cliente per salvare gli allegati tra i suoi documenti."
                }
              />
              <CardBody>
                <ul className="space-y-2">
                  {attachments.map((a) => (
                    <AttachmentSaveForm
                      key={a.attachmentId}
                      emailId={email.id}
                      attachment={a}
                      folders={cartelleOrdinate}
                      defaultFolderId={defaultFolderId}
                      enabled={!!email.clientId}
                      alreadySaved={savedNames.has(a.filename)}
                      nota={notaAllegato(a)}
                    />
                  ))}
                </ul>
              </CardBody>
            </Card>
          )}

          <MessaggiConversazione messaggi={successivi} oggi={oggi} />
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Associazione" description="Collega l'email a un cliente e, se utile, a un'attività" />
            <CardBody className="space-y-4">
              {email.client ? (
                <div className="space-y-2 text-sm">
                  <p className="flex items-start gap-2">
                    <Briefcase className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                    <span className="min-w-0">
                      <Link href={`/clienti/${email.client.id}`} className="font-medium rimando">
                        {email.client.denominazione}
                      </Link>
                      <span className="block text-xs text-slate-500">
                        {email.linkAuto ? "Associata automaticamente" : `Associata da ${email.linkedBy?.nome ?? "staff"}`}
                        {email.linkedAt ? ` · ${formatDate(email.linkedAt)}` : ""}
                      </span>
                    </span>
                  </p>
                  {email.task ? (
                    <p className="flex items-start gap-2">
                      <ListChecks className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                      <span className="min-w-0">
                        <Link href={`/attivita/${email.task.id}`} className="font-medium rimando">
                          {email.task.titolo}
                        </Link>
                        <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                          <Badge color={STATO_TASK_COLOR[email.task.stato] ?? "slate"}>{STATI_TASK[email.task.stato as keyof typeof STATI_TASK] ?? email.task.stato}</Badge>
                          scadenza {formatDate(email.task.scadenza)}
                        </span>
                      </span>
                    </p>
                  ) : (
                    <p className="flex items-center gap-2 text-slate-500">
                      <ListChecks className="h-4 w-4 shrink-0 text-slate-300" /> Nessuna attività collegata
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-sm text-slate-500">Non associata a nessun cliente.</p>
              )}
              <div className="border-t border-slate-100 pt-4">
                <AssociationForm
                  emailId={email.id}
                  currentClientId={email.clientId}
                  currentTaskId={email.taskId}
                  currentTask={
                    email.task
                      ? {
                          id: email.task.id,
                          titolo: email.task.titolo,
                          scadenzaLabel: `${formatDate(email.task.scadenza)}${(STATI_TASK_APERTI as string[]).includes(email.task.stato) ? "" : ` (${STATI_TASK[email.task.stato as keyof typeof STATI_TASK] ?? email.task.stato})`}`,
                        }
                      : null
                  }
                  clienti={clienti}
                  suggested={suggested}
                  ambigui={ambigui}
                />
              </div>
            </CardBody>
          </Card>

          {email.documenti.length > 0 && (
            <Card>
              <CardHeader title="Documenti salvati da questa email" />
              <ul className="divide-y divide-slate-100 text-sm">
                {email.documenti.map((d) => (
                  <li key={d.id} className="flex items-center justify-between gap-2 px-4 py-2 sm:px-5">
                    <span className="min-w-0 truncate">{d.nome}</span>
                    <span className="shrink-0 text-xs text-slate-500">{formatDate(d.createdAt)}</span>
                  </li>
                ))}
              </ul>
              {email.clientId && (
                <CardBody className="border-t border-slate-100 py-2">
                  <Link href={`/clienti/${email.clientId}?tab=documenti`} className="text-sm font-medium rimando">
                    Apri i documenti del cliente
                  </Link>
                </CardBody>
              )}
            </Card>
          )}
        </div>
      </div>
    </>
  );
}

interface MessaggioConversazione {
  id: string;
  subject: string;
  snippet: string | null;
  fromAddr: string;
  fromName: string | null;
  receivedAt: Date;
  isUnread: boolean;
  hasAttachments: boolean;
}

/** Gli altri messaggi della conversazione, chiusi su una riga come in Gmail: si aprono con un clic. */
function MessaggiConversazione({ messaggi, oggi }: { messaggi: MessaggioConversazione[]; oggi: Date }) {
  if (messaggi.length === 0) return null;
  return (
    <Card className="overflow-hidden">
      <ul className="divide-y divide-slate-100">
        {messaggi.map((m) => (
          <li key={m.id}>
            <Link href={`/email/${m.id}`} className="flex items-baseline gap-3 px-4 py-2.5 text-[13px] hover:bg-slate-50 sm:px-5">
              <span className={cn("w-32 shrink-0 truncate sm:w-44", m.isUnread ? "font-semibold text-slate-900" : "font-medium text-slate-800")}>{m.fromName || m.fromAddr}</span>
              <span className="min-w-0 flex-1 truncate text-slate-500">{m.snippet || m.subject || "(senza testo)"}</span>
              {m.hasAttachments && <Paperclip className="h-3.5 w-3.5 shrink-0 self-center text-slate-400" aria-label="Con allegati" />}
              <time className="tabular shrink-0 text-xs text-slate-500" title={formatDateTime(m.receivedAt)}>
                {formatDataBreve(m.receivedAt, oggi)}
              </time>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}
