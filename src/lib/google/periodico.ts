import "server-only";
import { sincronizzaTuttiICalendari } from "@/lib/google/calendario";
import { sincronizzaTuttiIContatti } from "@/lib/google/contatti";
import { sincronizzaArchivio, statoArchivio } from "@/lib/google/drive";

/**
 * Sincronizzazioni periodiche di Google Workspace (calendari, contatti, archivio su Drive), eseguite
 * dopo l'importazione della posta. Ogni servizio registra il proprio esito (mostrato in Impostazioni):
 * un errore di Google non deve mai far fallire l'importazione della posta né gli altri servizi.
 */
export async function sincronizzaWorkspace() {
  const passo = async (nome: string, fn: () => Promise<unknown>) => {
    try {
      await fn();
    } catch (e) {
      console.error(`[google ${nome}]`, e instanceof Error ? e.message : e);
    }
  };
  await passo("calendario", sincronizzaTuttiICalendari);
  await passo("contatti", sincronizzaTuttiIContatti);
  await passo("drive", async () => {
    if ((await statoArchivio()).attivo) await sincronizzaArchivio();
  });
}
