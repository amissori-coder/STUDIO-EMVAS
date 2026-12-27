import "server-only";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { sommarioDi } from "@/lib/circolari-regole";
import { fileArticolo, indirizzoArticolo, introduzioneProposta, nomeFilePdf, oraDiRoma, pulisciTesto } from "@/lib/circolari-testo";
import { leggiPdf } from "@/lib/leggi-pdf";
import { fileDelSito, percorsiDelSito, scriviNelSito, sitoCircolari } from "@/lib/sito";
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
 * Pubblica la bozza: prima il PDF, poi l'articolo, scritti nell'archivio del sito, che si rigenera da solo. La
 * seconda volta aggiorna lo stesso articolo; se nel frattempo qualcuno ha corretto il suo file si ferma, a meno di
 * `sovrascrivi`.
 */
export async function mandaSulSito(id: string, { sovrascrivi }: { sovrascrivi: boolean }): Promise<EsitoPubblicazione> {
  const b = await prisma.bozzaCircolare.findUniqueOrThrow({ where: { id } });
  const adesso = new Date();
  // indirizzo, data e numero dell'articolo si decidono alla prima pubblicazione e non cambiano più
  const data = b.pubblicataIl ?? adesso;
  const giorno = oraDiRoma(data).slice(0, 10);
  const wpId = b.wpId ?? Math.floor(adesso.getTime() / 10_000);
  const slug = b.link ? new URL(b.link).pathname.split("/").filter(Boolean).at(-1)! : await indirizzoLibero(indirizzoArticolo(b.titolo), giorno.slice(0, 4));
  const file = `contenuti/articoli/${giorno.slice(0, 4)}/${giorno}-${slug}.html`;
  const attuale = b.link ? await fileDelSito(file) : null;
  if (attuale && b.wpModificata && attuale.versione !== b.wpModificata && !sovrascrivi) return { ok: false, motivo: "MODIFICATA_SUL_SITO" };

  let pdf = b.wpPdf;
  if (!pdf) {
    pdf = `/documenti/${giorno.slice(0, 4)}/${nomeFilePdf(b.numero, b.titolo)}`;
    if (await fileDelSito(`file${pdf}`)) pdf = pdf.replace(/\.pdf$/, `-${wpId}.pdf`);
    await scriviNelSito(`file${pdf}`, await readUpload(b.pdfPercorso), `PDF: ${b.titolo}`, { rigenera: false });
    // salvato subito: se l'articolo non riesce, riprovando non si carica un secondo PDF
    await prisma.bozzaCircolare.update({ where: { id }, data: { wpPdf: pdf } });
  }
  const testo = fileArticolo(b, { id: wpId, data, modificato: b.pubblicataIl ? adesso : null, pdf, riassunto: sommarioDi(`<p>${b.introduzione}</p>`) ?? b.introduzione });
  const versione = await scriviNelSito(file, testo, `${b.pubblicataIl ? "Aggiorna" : "Pubblica"}: ${b.titolo}`, { versione: attuale?.versione });
  const link = `${sitoCircolari()}/${slug}/`;
  await prisma.bozzaCircolare.update({ where: { id }, data: { wpId, link, wpModificata: versione, pubblicataIl: data } });
  return { ok: true, link };
}

/** Due articoli non possono avere lo stesso indirizzo: ogni anno esce una circolare sul tasso legale, e allora si aggiunge l'anno. */
async function indirizzoLibero(slug: string, anno: string) {
  const file = await percorsiDelSito();
  const preso = (s: string) => file.some((f) => f.startsWith("contenuti/") && (f.endsWith(`/${s}.html`) || new RegExp(`/\\d{4}-\\d{2}-\\d{2}-${s}\\.html$`).test(f)));
  for (const s of [slug, `${slug}-${anno}`]) if (!preso(s)) return s;
  for (let n = 2; ; n++) if (!preso(`${slug}-${anno}-${n}`)) return `${slug}-${anno}-${n}`;
}
