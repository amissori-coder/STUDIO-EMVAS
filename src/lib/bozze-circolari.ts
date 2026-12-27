import "server-only";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { contenutoArticolo, indirizzoArticolo, introduzioneProposta, nomeFilePdf, pulisciTesto } from "@/lib/circolari-testo";
import { leggiPdf } from "@/lib/leggi-pdf";
import { articoloSulSito, caricaPdfSulSito, salvaArticolo } from "@/lib/sito";
import { deleteUpload, readUpload, saveUpload } from "@/lib/storage";
import { trascrivi } from "@/lib/trascrizione";

/**
 * Dal PDF di una circolare all'articolo sul sito: si legge il PDF, lo studio controlla e corregge il testo,
 * poi l'articolo si pubblica con il PDF allegato. Da lì in poi vale il giro normale delle circolari
 * (circolari.ts): la piattaforma la trova sul sito e avvisa clienti e iscritti.
 */

const CARTELLA = "circolari"; // non può coincidere con un cliente: i loro identificativi sono generati

export async function nuovaBozza(file: { nome: string; dati: Uint8Array }, user: { id: string }) {
  // copia: la lettura del PDF svuota l'area di memoria che riceve
  const t = trascrivi(await leggiPdf(new Uint8Array(file.dati)));
  const html = pulisciTesto(t.html);
  const numero = t.numero ?? (Number(/^(\d{1,3})[_\s.-]/.exec(file.nome)?.[1]) || null);
  const pdfPercorso = await saveUpload({ clientId: CARTELLA, originalName: file.nome, data: file.dati });
  try {
    const b = await prisma.bozzaCircolare.create({
      data: {
        titolo: t.titolo.slice(0, 300),
        numero,
        introduzione: introduzioneProposta(html),
        html,
        pdfNome: file.nome.slice(0, 200),
        pdfPercorso,
        mancanti: t.mancanti.length ? JSON.stringify(t.mancanti.slice(0, 200)) : null,
        creataDaId: user.id,
      },
    });
    await audit({ userId: user.id, azione: "BOZZA_CIRCOLARE_CREATA", entita: "BozzaCircolare", entitaId: b.id, dettagli: { titolo: b.titolo, file: b.pdfNome } });
    return b;
  } catch (e) {
    await deleteUpload(pdfPercorso);
    throw e;
  }
}

export async function eliminaBozza(id: string) {
  const b = await prisma.bozzaCircolare.delete({ where: { id } });
  await deleteUpload(b.pdfPercorso).catch((e) => console.error("[circolari] PDF non eliminato:", e));
  return b;
}

export type EsitoPubblicazione = { ok: true; link: string } | { ok: false; motivo: "MODIFICATA_SUL_SITO" };

/**
 * Manda la bozza sul sito, pubblica o da rivedere in WordPress. La seconda volta aggiorna lo stesso articolo;
 * se nel frattempo qualcuno lo ha corretto sul sito si ferma, a meno di `sovrascrivi`.
 */
export async function mandaSulSito(id: string, { pubblica, sovrascrivi }: { pubblica: boolean; sovrascrivi: boolean }): Promise<EsitoPubblicazione> {
  const b = await prisma.bozzaCircolare.findUniqueOrThrow({ where: { id } });
  let wpId = b.wpId;
  let giaPubblica = false;
  if (wpId) {
    const attuale = await articoloSulSito(wpId);
    if (!attuale) wpId = null; // eliminato dal sito: se ne crea uno nuovo
    else if (b.wpModificata && attuale.modificata !== b.wpModificata && !sovrascrivi) return { ok: false, motivo: "MODIFICATA_SUL_SITO" };
    else giaPubblica = attuale.stato === "publish";
  }
  let wpPdf = b.wpPdf;
  if (!wpPdf) {
    wpPdf = await caricaPdfSulSito(nomeFilePdf(b.numero, b.titolo), await readUpload(b.pdfPercorso), b.numero ? `Circolare n. ${b.numero}` : b.titolo);
    // salvato subito: se l'articolo non riesce, riprovando non si carica un secondo PDF
    await prisma.bozzaCircolare.update({ where: { id }, data: { wpPdf } });
  }
  const a = await salvaArticolo(wpId, {
    titolo: b.titolo,
    slug: indirizzoArticolo(b.titolo),
    sommario: b.introduzione.replace(/\s+/g, " ").trim(),
    contenuto: contenutoArticolo(b, wpPdf),
    pubblica: pubblica || giaPubblica, // un articolo già visibile non torna in bozza
  });
  await prisma.bozzaCircolare.update({
    where: { id },
    data: { wpId: a.wpId, link: a.link, wpModificata: a.modificata, pubblicataIl: a.stato === "publish" ? (b.pubblicataIl ?? new Date()) : null },
  });
  return { ok: true, link: a.link };
}
