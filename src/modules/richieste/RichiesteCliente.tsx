import { FileQuestion } from "lucide-react";
import { prisma } from "@/lib/db";
import { STATI_TASK_APERTI } from "@/lib/constants";
import { utentiPortale } from "@/lib/richieste";
import { conta, toDateInputValue } from "@/lib/utils";
import { Card, CardHeader } from "@/components/ui/Card";
import { getFolderTree } from "@/modules/documenti/service";
import type { FolderNode } from "@/modules/documenti/shared";
import { ChiediDocumento } from "./ChiediDocumento";
import { ElencoRichieste } from "./ElencoRichieste";
import { richiesteDelCliente } from "./service";

/** Le cartelle in cui il cliente può caricare: visibili (anche tramite le cartelle che le contengono) e con il caricamento aperto. */
function caricabili(nodi: FolderNode[], percorso = "", visibile = true): { id: string; nome: string }[] {
  return nodi.flatMap((n) => {
    const laVede = visibile && n.visibileCliente;
    const nome = percorso ? `${percorso} › ${n.nome}` : n.nome;
    return [...(laVede && n.clientePuoCaricare ? [{ id: n.id, nome }] : []), ...caricabili(n.children, nome, laVede)];
  });
}

/**
 * «Richieste al cliente» nella scheda del cliente (sezione Documenti): che cosa si aspetta da lui,
 * che cosa ha consegnato e va controllato, e il pulsante per chiedere un documento.
 */
export async function RichiesteCliente({ clientId, attivo }: { clientId: string; attivo: boolean }) {
  const [{ vive, passate }, cartelle, attivita, accessi] = await Promise.all([
    richiesteDelCliente(clientId),
    getFolderTree(clientId),
    prisma.task.findMany({ where: { clientId, stato: { in: STATI_TASK_APERTI } }, select: { id: true, titolo: true }, orderBy: [{ scadenza: "asc" }, { id: "asc" }], take: 50 }),
    utentiPortale(clientId),
  ]);
  const daControllare = vive.filter((r) => r.stato === "CONSEGNATA").length;
  const inAttesa = vive.length - daControllare;
  const descrizione =
    vive.length === 0
      ? "Quando ti serve un documento dal cliente, chiedilo qui: lo trova in cima al portale e carica lì i file."
      : [daControllare > 0 ? `${conta(daControllare, "consegna", "consegne")} da controllare` : null, inAttesa > 0 ? `${inAttesa} in attesa del cliente` : null].filter(Boolean).join(" · ");

  return (
    <Card className="mb-3" id="richieste">
      <CardHeader
        title={
          <span className="flex items-center gap-2">
            <FileQuestion className="h-5 w-5 text-slate-400" strokeWidth={1.75} /> Richieste al cliente
          </span>
        }
        description={descrizione}
        actions={attivo ? <ChiediDocumento dati={{ clientId, cartelle: caricabili(cartelle), attivita, accessi: accessi.length, oggi: toDateInputValue(new Date()) }} /> : undefined}
      />
      {vive.length > 0 && <ElencoRichieste richieste={vive} />}
      {passate.length > 0 && (
        <details className="border-t border-slate-100">
          <summary className="flex min-h-10 cursor-pointer items-center px-4 text-[13px] text-slate-600 hover:text-slate-900">Ultime richieste chiuse o annullate ({passate.length})</summary>
          <ElencoRichieste richieste={passate} passate />
        </details>
      )}
    </Card>
  );
}
