import "server-only";
import type { GoogleAccount } from "@prisma/client";
import { prisma } from "@/lib/db";
import { RUOLI_STAFF } from "@/lib/constants";
import { readUpload } from "@/lib/storage";
import { truncate } from "@/lib/utils";
import { googleFetch, googleRichiesta, nonTrovato } from "@/lib/google/api";
import { indirizzoApi } from "@/lib/google/indirizzi";
import { haServizio } from "@/lib/google/servizi";

/**
 * Archivio dello studio su Google Drive: una copia dei documenti dei clienti, in una cartella per
 * cliente con le stesse sottocartelle della piattaforma. Appartiene all'account Google
 * dell'amministratore che lo attiva. L'originale resta sempre sul server dello studio: Drive è una copia
 * comoda da consultare, non la fonte.
 */
export const NOME_ARCHIVIO = "Studio EMVAS · Archivio clienti";
const CARTELLA = "application/vnd.google-apps.folder";
const K = { account: "google.drive.accountId", radice: "google.drive.rootId", ultima: "google.drive.syncAt", errore: "google.drive.error" } as const;

export const linkCartellaDrive = (id: string) => `https://drive.google.com/drive/folders/${id}`;
export const linkFileDrive = (id: string) => `https://drive.google.com/file/d/${id}/view`;

async function leggi(key: string) {
  return (await prisma.setting.findUnique({ where: { key } }))?.value ?? null;
}
async function scrivi(key: string, value: string | null) {
  if (value === null) await prisma.setting.deleteMany({ where: { key } });
  else await prisma.setting.upsert({ where: { key }, create: { key, value }, update: { value } });
}

export interface StatoArchivio {
  attivo: boolean;
  accountId: string | null;
  proprietario: string | null; // indirizzo Google che possiede l'archivio
  radice: string | null;
  ultimaSincronizzazione: Date | null;
  errore: string | null;
  daCopiare: number;
  copiati: number;
}

export async function statoArchivio(): Promise<StatoArchivio> {
  const [accountId, radice, ultima, errore] = await Promise.all([leggi(K.account), leggi(K.radice), leggi(K.ultima), leggi(K.errore)]);
  const account = accountId ? await prisma.googleAccount.findUnique({ where: { id: accountId }, select: { googleEmail: true, scope: true } }) : null;
  const attivo = !!(account && radice && haServizio(account.scope, "drive"));
  const [daCopiare, copiati] = attivo ? await Promise.all([prisma.document.count({ where: { driveFileId: null } }), prisma.document.count({ where: { driveFileId: { not: null } } })]) : [0, 0];
  return { attivo, accountId, proprietario: account?.googleEmail ?? null, radice: attivo ? radice : null, ultimaSincronizzazione: ultima ? new Date(ultima) : null, errore, daCopiare, copiati };
}

async function accountArchivio(): Promise<{ account: GoogleAccount; radice: string } | null> {
  const [accountId, radice] = await Promise.all([leggi(K.account), leggi(K.radice)]);
  if (!accountId || !radice) return null;
  const account = await prisma.googleAccount.findUnique({ where: { id: accountId } });
  return account && haServizio(account.scope, "drive") ? { account, radice } : null;
}

async function creaCartella(account: GoogleAccount, nome: string, genitore?: string): Promise<string> {
  const f = await googleFetch<{ id: string }>(account, "drive", "/files?fields=id", {
    method: "POST",
    body: JSON.stringify({ name: nome, mimeType: CARTELLA, ...(genitore ? { parents: [genitore] } : {}) }),
  });
  return f.id;
}

/** Attiva l'archivio sull'account Google dell'utente (amministratore): crea la cartella principale. */
export async function attivaArchivio(userId: string): Promise<StatoArchivio> {
  const account = await prisma.googleAccount.findUnique({ where: { userId } });
  if (!account || !haServizio(account.scope, "drive")) throw new Error("Attiva prima il servizio Drive per il tuo account Google.");
  const attuale = await accountArchivio();
  if (attuale && attuale.account.id !== account.id) throw new Error(`L'archivio è già attivo sull'account ${attuale.account.googleEmail}.`);
  if (!attuale) {
    const radice = await creaCartella(account, NOME_ARCHIVIO);
    await scrivi(K.account, account.id);
    await scrivi(K.radice, radice);
    await scrivi(K.errore, null);
  }
  return statoArchivio();
}

/** Spegne l'archivio: la piattaforma dimentica le copie (i file restano su Drive, dove li gestisce il proprietario). */
export async function disattivaArchivio() {
  await prisma.$transaction([
    prisma.setting.deleteMany({ where: { key: { in: Object.values(K) } } }),
    prisma.client.updateMany({ where: { driveFolderId: { not: null } }, data: { driveFolderId: null } }),
    prisma.documentFolder.updateMany({ where: { driveFolderId: { not: null } }, data: { driveFolderId: null } }),
    prisma.document.updateMany({ where: { OR: [{ driveFileId: { not: null } }, { driveError: { not: null } }] }, data: { driveFileId: null, driveError: null } }),
  ]);
}

async function cartellaCliente(account: GoogleAccount, radice: string, clientId: string): Promise<string> {
  const c = await prisma.client.findUniqueOrThrow({ where: { id: clientId }, select: { denominazione: true, driveFolderId: true } });
  if (c.driveFolderId) return c.driveFolderId;
  const id = await creaCartella(account, c.denominazione, radice);
  await prisma.client.update({ where: { id: clientId }, data: { driveFolderId: id } });
  return id;
}

async function cartellaDocumenti(account: GoogleAccount, radice: string, folderId: string): Promise<string> {
  const f = await prisma.documentFolder.findUniqueOrThrow({ where: { id: folderId }, select: { nome: true, clientId: true, parentId: true, driveFolderId: true } });
  if (f.driveFolderId) return f.driveFolderId;
  const genitore = f.parentId ? await cartellaDocumenti(account, radice, f.parentId) : await cartellaCliente(account, radice, f.clientId);
  const id = await creaCartella(account, f.nome, genitore);
  await prisma.documentFolder.update({ where: { id: folderId }, data: { driveFolderId: id } });
  return id;
}

/** Caricamento «ripristinabile» in due passi: prima i dati del file, poi il contenuto. */
async function caricaFile(account: GoogleAccount, opts: { nome: string; mimeType: string; genitore: string; dati: Buffer }): Promise<string> {
  const avvio = await googleRichiesta(account, `${indirizzoApi("driveUpload")}/files?uploadType=resumable&fields=id`, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=UTF-8", "X-Upload-Content-Type": opts.mimeType, "X-Upload-Content-Length": String(opts.dati.length) },
    body: JSON.stringify({ name: opts.nome, parents: [opts.genitore] }),
  });
  const sessione = avvio.headers.get("location");
  if (!sessione) throw new Error("Google Drive non ha aperto la sessione di caricamento.");
  const fine = await googleRichiesta(account, sessione, { method: "PUT", headers: { "Content-Type": opts.mimeType }, body: new Uint8Array(opts.dati), signal: AbortSignal.timeout(120_000) });
  return ((await fine.json()) as { id: string }).id;
}

/** Dimentica le cartelle Drive di un cliente (cancellate a mano): alla prossima copia vengono ricreate. */
async function dimenticaCartelle(clientId: string) {
  await prisma.client.update({ where: { id: clientId }, data: { driveFolderId: null } });
  await prisma.documentFolder.updateMany({ where: { clientId }, data: { driveFolderId: null } });
}

export interface EsitoArchivio {
  ok: boolean;
  copiati: number;
  falliti: number;
  restanti: number;
  errore?: string;
}

/** Copia su Drive i documenti che ancora non ci sono (al massimo `limite` per esecuzione). */
export async function sincronizzaArchivio(limite = 150): Promise<EsitoArchivio> {
  const esito: EsitoArchivio = { ok: true, copiati: 0, falliti: 0, restanti: 0 };
  const archivio = await accountArchivio();
  if (!archivio) return { ...esito, ok: false, errore: "L'archivio su Drive non è attivo." };
  const { account, radice } = archivio;
  try {
    const documenti = await prisma.document.findMany({
      where: { driveFileId: null },
      select: { id: true, nome: true, mimeType: true, storagePath: true, clientId: true, folderId: true },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take: limite,
    });
    for (const d of documenti) {
      try {
        const copia = async () => {
          const genitore = d.folderId ? await cartellaDocumenti(account, radice, d.folderId) : await cartellaCliente(account, radice, d.clientId);
          return caricaFile(account, { nome: d.nome, mimeType: d.mimeType || "application/octet-stream", genitore, dati: await readUpload(d.storagePath) });
        };
        let id: string;
        try {
          id = await copia();
        } catch (e) {
          if (!nonTrovato(e)) throw e;
          await dimenticaCartelle(d.clientId); // cartella cancellata su Drive: si ricrea e si riprova una volta
          id = await copia();
        }
        await prisma.document.update({ where: { id: d.id }, data: { driveFileId: id, driveError: null } });
        esito.copiati++;
      } catch (e) {
        esito.falliti++;
        await prisma.document.update({ where: { id: d.id }, data: { driveError: truncate(e instanceof Error ? e.message : "Errore", 300) } }).catch(() => undefined);
      }
    }
    esito.restanti = await prisma.document.count({ where: { driveFileId: null } });
    await scrivi(K.ultima, new Date().toISOString());
    await scrivi(K.errore, esito.falliti ? `${esito.falliti} documenti non copiati all'ultima esecuzione` : null);
    esito.ok = esito.falliti === 0;
    return esito;
  } catch (e) {
    const errore = e instanceof Error ? e.message : "Errore sconosciuto";
    await scrivi(K.errore, truncate(errore, 500));
    return { ...esito, ok: false, errore };
  }
}

/** Sposta nel cestino di Drive la copia di un documento eliminato dalla piattaforma. Non lancia mai. */
export async function cestinaSuDrive(driveFileId: string | null | undefined) {
  if (!driveFileId) return;
  try {
    const archivio = await accountArchivio();
    if (!archivio) return;
    await googleFetch(archivio.account, "drive", `/files/${encodeURIComponent(driveFileId)}`, { method: "PATCH", body: JSON.stringify({ trashed: true }) });
  } catch (e) {
    if (!nonTrovato(e)) console.error("[google drive] cestino", e instanceof Error ? e.message : e);
  }
}

/** Dà accesso in lettura all'archivio ai colleghi attivi dello studio (per indirizzo email). */
export async function condividiArchivio(): Promise<{ condivisi: number; falliti: string[] }> {
  const archivio = await accountArchivio();
  if (!archivio) throw new Error("L'archivio su Drive non è attivo.");
  const colleghi = await prisma.user.findMany({ where: { attivo: true, ruolo: { in: RUOLI_STAFF } }, select: { email: true, googleAccount: { select: { googleEmail: true } } } });
  const indirizzi = [...new Set(colleghi.map((u) => (u.googleAccount?.googleEmail ?? u.email).toLowerCase()))].filter((e) => e !== archivio.account.googleEmail.toLowerCase());
  let condivisi = 0;
  const falliti: string[] = [];
  for (const emailAddress of indirizzi) {
    try {
      await googleFetch(archivio.account, "drive", `/files/${encodeURIComponent(archivio.radice)}/permissions?sendNotificationEmail=false`, { method: "POST", body: JSON.stringify({ type: "user", role: "reader", emailAddress }) });
      condivisi++;
    } catch {
      falliti.push(emailAddress);
    }
  }
  return { condivisi, falliti };
}
