import type { Metadata } from "next";
import { Bell, Blocks, ExternalLink, KeyRound, Mail, Server, ShieldCheck, Smartphone, UserRound } from "lucide-react";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth/guards";
import { isGoogleConfigured } from "@/lib/auth/google";
import { postaConfigurata } from "@/lib/mailer";
import { isPushConfigured } from "@/lib/notifications";
import { formatDate, formatDateTime, formatRelative } from "@/lib/utils";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/PageHeader";
import { Alert } from "@/components/ui/Alert";
import { ProfileForm } from "@/modules/impostazioni/ProfileForm";
import { PasswordForm } from "@/modules/impostazioni/PasswordForm";
import { NotificationPrefsForm } from "@/modules/impostazioni/NotificationPrefsForm";
import { GmailCard, type GmailStatus } from "@/modules/impostazioni/GmailCard";
import { GoogleWorkspaceCard, type StatoArchivioVista, type StatoServizio } from "@/modules/google/GoogleWorkspaceCard";
import { INFO_SERVIZI, haServizio, leggiServizi } from "@/lib/google/servizi";
import { linkCartellaDrive, statoArchivio } from "@/lib/google/drive";
import { SystemCard } from "@/modules/impostazioni/SystemCard";
import { statoJob } from "@/lib/cron/registro";
import { pianificatoreInternoAttivo } from "@/lib/cron/stato";
import { DuePassaggiCard, type StatoDuePassaggi } from "@/modules/sicurezza/DuePassaggiCard";
import { duePassaggiObbligatori } from "@/lib/auth/protezioni";
import { qrSvg } from "@/modules/sicurezza/qr";
import { indirizzoOtpauth, leggiImpronte, segretoLeggibile } from "@/lib/auth/totp";
import pkg from "../../../../package.json";

export const metadata: Metadata = { title: "Impostazioni" };

function str(v: string | string[] | undefined) {
  return typeof v === "string" ? v : "";
}

function SectionTitle({ icon: Icon, children }: { icon: typeof UserRound; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2">
      <Icon className="h-4 w-4 text-slate-400" /> {children}
    </span>
  );
}

export default async function ImpostazioniPage(props: PageProps<"/impostazioni">) {
  const user = await requireStaff();
  const sp = await props.searchParams;
  const messaggio = str(sp.messaggio);
  const errore = str(sp.errore);
  const isAdmin = user.ruolo === "ADMIN";
  const elaborazioni = isAdmin ? await statoJob() : [];
  const googleConfigured = isGoogleConfigured();

  const db = await prisma.user.findUnique({
    where: { id: user.id },
    select: {
      passwordHash: true,
      totpAttivo: true,
      totpSecret: true,
      totpConfermato: true,
      totpRecupero: true,
      googleAccount: {
        select: { id: true, googleEmail: true, scope: true, lastSyncAt: true, syncError: true, historyId: true, refreshToken: true, calendarSyncAt: true, calendarError: true, contactsSyncAt: true, contactsError: true, _count: { select: { emails: true } } },
      },
    },
  });
  const scope = db?.googleAccount?.scope;
  const ga = db?.googleAccount ?? null;
  const archivio = googleConfigured ? await statoArchivio() : null;
  const servizi: StatoServizio[] = INFO_SERVIZI.filter((i) => i.chiave !== "gmail" && (!i.soloAdmin || isAdmin)).map((i) => ({
    chiave: i.chiave,
    nome: i.nome,
    descrizione: i.descrizione,
    permesso: i.permesso,
    attivo: haServizio(scope, i.chiave),
    ultima: i.chiave === "calendario" && ga?.calendarSyncAt ? formatRelative(ga.calendarSyncAt) : i.chiave === "contatti" && ga?.contactsSyncAt ? formatRelative(ga.contactsSyncAt) : null,
    errore: i.chiave === "calendario" ? (ga?.calendarError ?? null) : i.chiave === "contatti" ? (ga?.contactsError ?? null) : null,
  }));
  const archivioVista: StatoArchivioVista | null = archivio
    ? {
        attivo: archivio.attivo,
        mio: !!ga && archivio.accountId === ga.id,
        proprietario: archivio.proprietario,
        link: archivio.radice && isAdmin ? linkCartellaDrive(archivio.radice) : null,
        copiati: archivio.copiati,
        daCopiare: archivio.daCopiare,
        ultima: archivio.ultimaSincronizzazione ? formatRelative(archivio.ultimaSincronizzazione) : null,
        errore: archivio.errore,
      }
    : null;
  const attivati = messaggio === "google-attivato" ? leggiServizi(str(sp.servizi)).map((k) => INFO_SERVIZI.find((i) => i.chiave === k)?.nome ?? k) : [];

  const gmail: GmailStatus | null = db?.googleAccount && haServizio(scope, "gmail")
    ? {
        googleEmail: db.googleAccount.googleEmail,
        lastSyncLabel: db.googleAccount.lastSyncAt ? formatRelative(db.googleAccount.lastSyncAt) : "Mai eseguita",
        lastSyncTitle: db.googleAccount.lastSyncAt ? formatDateTime(db.googleAccount.lastSyncAt) : null,
        syncError: db.googleAccount.syncError,
        hasHistory: !!db.googleAccount.historyId,
        hasRefreshToken: !!db.googleAccount.refreshToken,
        emailCount: db.googleAccount._count.emails,
      }
    : null;

  const duePassaggi: StatoDuePassaggi = db?.totpAttivo
    ? { stato: "attiva", attivaDal: db.totpConfermato ? formatDate(db.totpConfermato) : null, codiciRimasti: leggiImpronte(db.totpRecupero).length }
    : db?.totpSecret
      ? { stato: "configurazione", segreto: segretoLeggibile(db.totpSecret), qrSvg: await qrSvg(indirizzoOtpauth(db.totpSecret, user.email)) }
      : { stato: "spenta" };
  const recupero = /^recupero-(\d+)$/.exec(messaggio);

  return (
    <>
      <PageHeader title="Impostazioni" description="Il tuo profilo, la sicurezza dell'account, le notifiche e le integrazioni." />

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <Card>
          <CardHeader title={<SectionTitle icon={UserRound}>Profilo</SectionTitle>} description="Come ti vedono i colleghi." />
          <CardBody>
            <ProfileForm nome={user.nome} email={user.email} telefono={user.telefono} colore={user.colore} />
          </CardBody>
        </Card>

        <Card>
          <CardHeader title={<SectionTitle icon={KeyRound}>Password</SectionTitle>} description="Cambia la password di accesso alla piattaforma." />
          <CardBody>
            <PasswordForm hasPassword={!!db?.passwordHash} email={user.email} />
          </CardBody>
        </Card>

        <Card id="verifica-due-passaggi" className="scroll-mt-20">
          <CardHeader
            title={<SectionTitle icon={ShieldCheck}>Verifica in due passaggi</SectionTitle>}
            description="Un codice dal telefono, oltre alla password, a ogni accesso."
          />
          <CardBody>
            <DuePassaggiCard dati={duePassaggi} hasPassword={!!db?.passwordHash} avvisoRecupero={recupero ? Number(recupero[1]) : null} obbligatoria={duePassaggiObbligatori()} />
          </CardBody>
        </Card>

        <Card>
          <CardHeader title={<SectionTitle icon={Bell}>Notifiche</SectionTitle>} description="Scegli come ricevere gli avvisi su scadenze, chat, email e assenze." />
          <CardBody>
            <NotificationPrefsForm notificaEmail={user.notificaEmail} notificaPush={user.notificaPush} pushConfigured={isPushConfigured()} mailerConfigured={await postaConfigurata()} />
          </CardBody>
        </Card>

        <Card>
          <CardHeader title={<SectionTitle icon={Mail}>Gmail</SectionTitle>} description="Importa le email della tua casella Google e associale ai clienti." />
          <CardBody>
            {googleConfigured ? (
              <GmailCard status={gmail} messaggio={messaggio} errore={errore} />
            ) : (
              <div className="space-y-3">
                <Alert kind="info" title="Integrazione Google non configurata">
                  Per collegare Gmail l&apos;amministratore deve impostare <code className="rounded bg-white/70 px-1 font-mono text-xs">GOOGLE_CLIENT_ID</code> e{" "}
                  <code className="rounded bg-white/70 px-1 font-mono text-xs">GOOGLE_CLIENT_SECRET</code> nel file <code className="rounded bg-white/70 px-1 font-mono text-xs">.env</code> del server e riavviare
                  l&apos;applicazione.
                </Alert>
                <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-600">
                  <li>Su Google Cloud Console crea un progetto e abilita la Gmail API.</li>
                  <li>Configura la schermata di consenso OAuth.</li>
                  <li>
                    Crea credenziali OAuth 2.0 «Applicazione web» con URI di reindirizzamento <span className="font-mono text-xs">{"{APP_URL}"}/api/auth/google/callback</span>.
                  </li>
                  <li>Inserisci le credenziali nel .env e riavvia.</li>
                </ol>
                <p className="flex items-start gap-1.5 text-sm text-slate-600">
                  <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <span>
                    Istruzioni complete nel file <span className="font-mono text-xs">README.md</span> del progetto, sezione «Google / Gmail».
                  </span>
                </p>
              </div>
            )}
          </CardBody>
        </Card>

        <Card id="google" className="scroll-mt-20 xl:col-span-2">
          <CardHeader
            title={<SectionTitle icon={Blocks}>Google Workspace</SectionTitle>}
            description="Calendar, Meet, Contatti, Drive e invio da Gmail: i servizi Google dello studio dentro la piattaforma."
          />
          <CardBody>
            {googleConfigured ? (
              <GoogleWorkspaceCard account={ga?.googleEmail ?? null} servizi={servizi} archivio={archivioVista} attivati={attivati} />
            ) : (
              <Alert kind="info" title="Integrazione Google non configurata">
                I servizi Google si attivano dopo che l&apos;amministratore ha impostato le credenziali Google sul server (vedi la scheda Gmail qui accanto).
              </Alert>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title={<SectionTitle icon={Smartphone}>Installa l&apos;app sul telefono</SectionTitle>} description="Studio EMVAS funziona come app: icona sulla schermata Home, apertura a schermo intero e notifiche push." />
          <CardBody>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="text-sm font-semibold text-slate-900">Android (Chrome)</p>
                <ol className="mt-1 list-decimal space-y-1 pl-5 text-sm text-slate-600">
                  <li>Apri questo sito in Chrome.</li>
                  <li>Tocca il menu ⋮ in alto a destra.</li>
                  <li>Scegli «Installa app» (o «Aggiungi a schermata Home»).</li>
                </ol>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="text-sm font-semibold text-slate-900">iPhone / iPad (Safari)</p>
                <ol className="mt-1 list-decimal space-y-1 pl-5 text-sm text-slate-600">
                  <li>Apri questo sito in Safari.</li>
                  <li>Tocca il pulsante Condividi (quadrato con la freccia).</li>
                  <li>Scegli «Aggiungi alla schermata Home» e conferma.</li>
                </ol>
              </div>
            </div>
            <p className="mt-3 text-xs text-slate-500">Dopo l&apos;installazione apri l&apos;app dall&apos;icona e attiva le notifiche dalla sezione Notifiche qui sopra.</p>
          </CardBody>
        </Card>

        {isAdmin && (
          <Card>
            <CardHeader title={<SectionTitle icon={Server}>Stato sistema</SectionTitle>} description="Configurazione del server e strumenti di amministrazione." />
            <CardBody>
              <SystemCard
                status={{
                  googleConfigured,
                  pushConfigured: isPushConfigured(),
                  mailerConfigured: await postaConfigurata(),
                  cronEnabled: pianificatoreInternoAttivo(),
                  elaborazioni: elaborazioni.map((e) => ({
                    nome: e.nome,
                    etichetta: e.etichetta,
                    cadenza: e.cadenza,
                    stato: e.stato,
                    ultimaRiuscitaLabel: e.ultimaRiuscita ? formatRelative(e.ultimaRiuscita) : null,
                    dettaglio: e.ultimoDettaglio ? e.ultimoDettaglio.slice(0, 300) : null,
                  })),
                  appUrl: process.env.APP_URL ?? "http://localhost:3000",
                  version: pkg.version,
                  nodeEnv: process.env.NODE_ENV ?? "development",
                }}
              />
            </CardBody>
          </Card>
        )}
      </div>
    </>
  );
}
