import { ExternalLink, FolderSync } from "lucide-react";
import type { CurrentUser } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import { linkCartellaDrive } from "@/lib/google/drive";
import { conta } from "@/lib/utils";
import { getMaxUploadBytes } from "@/lib/storage";
import { RichiesteCliente } from "@/modules/richieste/RichiesteCliente";
import { DocumentsManager } from "./DocumentsManager";
import { getClientDocuments, getFolderList } from "./service";

const LIMITE_DOCUMENTI = 500;

/**
 * Tab "Documenti" nella scheda cliente (lato studio): carica cartelle e documenti (fino a 500)
 * e li passa al gestore client-side che gestisce selezione cartella, upload e azioni.
 */
export async function ClientDocumentsTab({ clientId, user }: { clientId: string; user: CurrentUser }) {
  const [folders, documents, drive] = await Promise.all([
    getFolderList(clientId),
    getClientDocuments(clientId, { limit: LIMITE_DOCUMENTI }),
    prisma.client.findUnique({ where: { id: clientId }, select: { driveFolderId: true, attivo: true, _count: { select: { documenti: { where: { driveFileId: { not: null } } } } } } }),
  ]);
  return (
    <>
      {drive?.driveFolderId && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-[13px] text-slate-600">
          <span className="inline-flex items-center gap-2">
            <FolderSync className="h-4 w-4 text-slate-900" />
            Copia su Google Drive: {conta(drive._count.documenti, "documento", "documenti")} nell&apos;archivio dello studio.
          </span>
          <a
            href={linkCartellaDrive(drive.driveFolderId)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-8 items-center gap-1 font-medium rimando"
          >
            <ExternalLink className="h-4 w-4" /> Apri la cartella in Drive
          </a>
        </div>
      )}
      <RichiesteCliente clientId={clientId} attivo={drive?.attivo ?? false} />
      <DocumentsManager
        clientId={clientId}
        currentUserId={user.id}
        folders={folders}
        documents={documents}
        maxBytes={getMaxUploadBytes()}
        truncated={documents.length >= LIMITE_DOCUMENTI}
      />
    </>
  );
}
