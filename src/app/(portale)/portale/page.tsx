import type { Metadata } from "next";
import Link from "next/link";
import { Building2, Clock, FolderOpen, Info, UserRound } from "lucide-react";
import { requireClientUser } from "@/lib/auth/guards";
import { Alert } from "@/components/ui/Alert";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { circolariDaLeggere, circolariPerPortale } from "@/lib/circolari";
import { PortalCircolari } from "@/modules/portale/PortalCircolari";
import { PortalDocumentList } from "@/modules/portale/PortalDocumentList";
import { PortalFolderCard } from "@/modules/portale/PortalFolderCard";
import { PortalRichieste } from "@/modules/portale/PortalRichieste";
import { richiestePerPortale } from "@/modules/richieste/service";
import { getMaxUploadBytes } from "@/lib/storage";
import { getPortalClients, getPortalFolderTree, getPortalRecentDocuments, resolvePortalClient, type PortalFolder } from "@/modules/portale/service";

export const metadata: Metadata = { title: "Area clienti" };

function folderNameMap(nodes: PortalFolder[], map = new Map<string, string>()) {
  for (const n of nodes) {
    map.set(n.id, n.nome);
    folderNameMap(n.children, map);
  }
  return map;
}

export default async function PortalePage(props: PageProps<"/portale">) {
  const user = await requireClientUser();
  const sp = await props.searchParams;
  const requested = typeof sp.cliente === "string" ? sp.cliente : null;
  const clients = await getPortalClients(user);
  // `?cliente=` ha la precedenza sul cookie; il selettore nell'intestazione lo legge e allinea il cookie.
  const client = await resolvePortalClient(clients, requested);

  if (!client) {
    // collegato ad aziende che lo studio ha archiviato: dire «non ancora collegato» sarebbe falso
    const collegato = user.clientIds.length > 0;
    return (
      <>
        <h1 className="mb-4 titolo-pagina">Ciao {user.nome}</h1>
        <EmptyState
          icon={<Building2 />}
          title={collegato ? "L'area documenti non è al momento attiva" : "Il tuo accesso non è ancora collegato a un'azienda"}
          description={
            collegato
              ? "Lo studio ha chiuso l'area documenti dell'azienda a cui è collegato il tuo accesso. Se pensi che sia un errore, contatta lo studio."
              : "Lo studio deve associare il tuo utente a un cliente per mostrarti le cartelle dei documenti. Contatta lo studio per completare l'attivazione."
          }
        />
      </>
    );
  }

  const [folders, recenti, daLeggere] = await Promise.all([getPortalFolderTree(client.id), getPortalRecentDocuments(user, client.id, 8), circolariDaLeggere(user.id)]);
  const circolari = daLeggere === null ? [] : await circolariPerPortale(user.id, 3);
  const nomi = folderNameMap(folders);
  const richieste = await richiestePerPortale(client.id, user.id, new Set(nomi.keys()));

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm text-slate-500">Ciao {user.nome}, benvenuto nell&apos;area documenti di</p>
        <h1 className="mt-0.5 titolo-pagina">{client.denominazione}</h1>
        {client.referente && (
          <p className="mt-1 inline-flex items-center gap-1.5 text-sm text-slate-600">
            <UserRound className="h-4 w-4 text-slate-400" /> Il tuo referente in studio: <span className="font-medium">{client.referente.nome}</span>
          </p>
        )}
      </div>

      <PortalRichieste clientId={client.id} richieste={richieste} maxBytes={getMaxUploadBytes()} />

      <Alert kind="info" title="Come funziona">
        {richieste.length > 0
          ? "Quando lo studio ti chiede un documento lo trovi qui sopra: tocca «Scegli file» (oppure «Scatta una foto» dal telefono) e conferma. Per mandare altro, apri la cartella giusta qui sotto."
          : "Carica qui i documenti per lo studio: apri la cartella giusta, tocca «Scegli file» (oppure «Scatta una foto» dal telefono) e conferma. Quando lo studio ti chiede un documento preciso, la richiesta compare in cima a questa pagina."}{" "}
        Lo studio riceve subito un avviso per ogni caricamento.
      </Alert>

      <section>
        <h2 className="mb-3 flex items-center gap-2 text-base font-semibold text-slate-900">
          <FolderOpen className="h-5 w-5 text-slate-600" /> Le tue cartelle
        </h2>
        {folders.length === 0 ? (
          <EmptyState icon={<FolderOpen />} title="Nessuna cartella disponibile" description="Lo studio non ha ancora predisposto cartelle per i tuoi documenti. Contatta lo studio se pensi sia un errore." />
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {folders.map((f) => (
              <PortalFolderCard key={f.id} folder={f} />
            ))}
          </div>
        )}
      </section>

      <Card>
        <CardHeader
          title={
            <span className="flex items-center gap-2">
              <Clock className="h-5 w-5 text-slate-400" /> Ultimi documenti caricati
            </span>
          }
          description="I file più recenti, tuoi e dello studio."
        />
        {recenti.length === 0 ? (
          <CardBody>
            <p className="flex items-center gap-2 text-sm text-slate-500">
              <Info className="h-4 w-4 shrink-0" /> Non ci sono ancora documenti: apri una cartella qui sopra per caricare il primo.
            </p>
          </CardBody>
        ) : (
          <PortalDocumentList documents={recenti} currentUserId={user.id} folderNames={Object.fromEntries(nomi)} />
        )}
      </Card>

      {circolari.length > 0 && (
        <Card>
          <CardHeader
            title="Circolari dello studio"
            actions={
              <Link href="/portale/circolari" className="rimando inline-flex min-h-10 items-center text-sm lg:min-h-0">
                Vedi tutte
              </Link>
            }
          />
          <PortalCircolari circolari={circolari} conSommario={false} />
        </Card>
      )}
    </div>
  );
}
