import "server-only";
import type { GoogleAccount } from "@prisma/client";
import { prisma } from "@/lib/db";
import { truncate } from "@/lib/utils";
import { GoogleApiError, accountConServizio, googleFetch, nonTrovato } from "@/lib/google/api";
import { personaGoogle, pianoRiconciliazione, voce, type DatiContatto } from "@/lib/google/riconcilia";
import type { EsitoSincronizzazione } from "@/lib/google/calendario";

export const NOME_GRUPPO = "Clienti Studio EMVAS";
const MAX_SCRITTURE = 300;
const CAMPI = "names,organizations,emailAddresses,phoneNumbers";

async function assicuraGruppo(account: GoogleAccount): Promise<string> {
  if (account.contactGroup) return account.contactGroup;
  let resourceName: string | undefined;
  try {
    const g = await googleFetch<{ resourceName: string }>(account, "people", "/contactGroups", { method: "POST", body: JSON.stringify({ contactGroup: { name: NOME_GRUPPO } }) });
    resourceName = g.resourceName;
  } catch (e) {
    // etichetta già esistente (creata in un collegamento precedente): la si riusa
    if (!(e instanceof GoogleApiError) || e.status !== 409) throw e;
    const elenco = await googleFetch<{ contactGroups?: { resourceName: string; name?: string }[] }>(account, "people", "/contactGroups?pageSize=1000");
    resourceName = elenco.contactGroups?.find((g) => g.name === NOME_GRUPPO)?.resourceName;
    if (!resourceName) throw e;
  }
  await prisma.googleAccount.update({ where: { id: account.id }, data: { contactGroup: resourceName } });
  return resourceName;
}

/** Rubrica desiderata: i clienti attivi e i loro referenti, se hanno un'email o un telefono. */
async function contattiDesiderati(gruppo: string) {
  const clienti = await prisma.client.findMany({
    where: { attivo: true },
    select: { id: true, denominazione: true, email: true, telefono: true, contatti: { select: { id: true, nome: true, email: true, telefono: true, ruolo: true } } },
    orderBy: [{ denominazione: "asc" }, { id: "asc" }],
  });
  const voci = [];
  for (const c of clienti) {
    if (c.email || c.telefono) {
      const dati: DatiContatto = { nome: c.denominazione, azienda: null, ruolo: null, email: c.email, telefono: c.telefono };
      voci.push(voce(`client:${c.id}`, personaGoogle(dati, gruppo)));
    }
    for (const p of c.contatti) {
      if (!p.email && !p.telefono) continue;
      const dati: DatiContatto = { nome: p.nome, azienda: c.denominazione, ruolo: p.ruolo, email: p.email, telefono: p.telefono };
      voci.push(voce(`contact:${p.id}`, personaGoogle(dati, gruppo)));
    }
  }
  return voci;
}

/**
 * Porta nella rubrica Google dell'utente i clienti e i loro referenti, sotto l'etichetta dedicata.
 * A senso unico: tocca solo i contatti creati dalla piattaforma, mai gli altri della rubrica.
 */
export async function sincronizzaContatti(userId: string): Promise<EsitoSincronizzazione> {
  const esito: EsitoSincronizzazione = { ok: true, creati: 0, aggiornati: 0, eliminati: 0, invariati: 0, parziale: false };
  const account = await accountConServizio(userId, "contatti");
  if (!account) return { ...esito, ok: false, errore: "Contatti non è attivo per questo utente." };
  try {
    const gruppo = await assicuraGruppo(account);
    const desiderate = await contattiDesiderati(gruppo);
    const links = await prisma.googleLink.findMany({ where: { accountId: account.id, tipo: "CONTATTO" }, select: { chiave: true, googleId: true, hash: true } });
    const piano = pianoRiconciliazione(desiderate, links);
    let scritture = 0;
    const spazio = () => scritture < MAX_SCRITTURE;

    const crea = async (v: (typeof piano.crea)[number]) => {
      const p = await googleFetch<{ resourceName: string }>(account, "people", "/people:createContact", { method: "POST", body: JSON.stringify(v.dati) });
      await prisma.googleLink.upsert({
        where: { accountId_tipo_chiave: { accountId: account.id, tipo: "CONTATTO", chiave: v.chiave } },
        create: { accountId: account.id, tipo: "CONTATTO", chiave: v.chiave, googleId: p.resourceName, hash: v.hash },
        update: { googleId: p.resourceName, hash: v.hash },
      });
    };

    for (const c of piano.elimina) {
      if (!spazio()) break;
      scritture++;
      try {
        await googleFetch(account, "people", `/${c.googleId}:deleteContact`, { method: "DELETE" });
      } catch (e) {
        if (!nonTrovato(e)) throw e;
      }
      await prisma.googleLink.deleteMany({ where: { accountId: account.id, tipo: "CONTATTO", chiave: c.chiave } });
      esito.eliminati++;
    }
    for (const v of piano.aggiorna) {
      if (!spazio()) break;
      scritture++;
      try {
        // per aggiornare serve la versione corrente del contatto (etag)
        const attuale = await googleFetch<{ etag: string }>(account, "people", `/${v.googleId}?personFields=names`);
        const { memberships: _memberships, ...campi } = v.dati;
        void _memberships;
        await googleFetch(account, "people", `/${v.googleId}:updateContact?updatePersonFields=${CAMPI}`, { method: "PATCH", body: JSON.stringify({ etag: attuale.etag, ...campi }) });
        await prisma.googleLink.updateMany({ where: { accountId: account.id, tipo: "CONTATTO", chiave: v.chiave }, data: { hash: v.hash } });
      } catch (e) {
        if (!nonTrovato(e)) throw e;
        await crea(v); // contatto cancellato a mano dalla rubrica: si ricrea
      }
      esito.aggiornati++;
    }
    for (const v of piano.crea) {
      if (!spazio()) break;
      scritture++;
      await crea(v);
      esito.creati++;
    }
    esito.invariati = piano.invariate;
    esito.parziale = esito.creati + esito.aggiornati + esito.eliminati < piano.crea.length + piano.aggiorna.length + piano.elimina.length;
    await prisma.googleAccount.update({ where: { id: account.id }, data: { contactsSyncAt: new Date(), contactsError: null } });
    return esito;
  } catch (e) {
    const errore = e instanceof Error ? e.message : "Errore sconosciuto";
    await prisma.googleAccount.update({ where: { id: account.id }, data: { contactsError: truncate(errore, 500) } }).catch(() => undefined);
    return { ...esito, ok: false, errore };
  }
}

export async function sincronizzaTuttiIContatti() {
  const { SCOPE_SERVIZIO } = await import("@/lib/google/servizi");
  const accounts = await prisma.googleAccount.findMany({ where: { scope: { contains: SCOPE_SERVIZIO.contatti }, user: { attivo: true } }, select: { userId: true } });
  const risultati: Record<string, EsitoSincronizzazione> = {};
  for (const a of accounts) risultati[a.userId] = await sincronizzaContatti(a.userId);
  return risultati;
}
