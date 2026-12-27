import "server-only";
import { getDocumentProxy } from "unpdf";
import type { Linea, Pagina, Pezzo } from "@/lib/trascrizione";

/** Una circolare è lunga poche pagine: un file enorme è un errore, e terrebbe occupato il server. */
export const MAX_PAGINE_PDF = 60;

export class PdfNonLeggibile extends Error {}

type Matrice = [number, number, number, number, number, number];
const per = (m: Matrice, n: Matrice): Matrice => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
];
const punto = (m: Matrice, x: number, y: number) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]] as const;

/** Codici delle operazioni di disegno che servono (pdf.js, OPS). */
const OPS = { save: 10, restore: 11, transform: 12, constructPath: 91 } as const;

/** I bordi delle tabelle: Word li disegna come linee o come rettangoli sottilissimi. */
function lineeDi(op: { fnArray: number[]; argsArray: unknown[] }): Linea[] {
  const linee: Linea[] = [];
  let ctm: Matrice = [1, 0, 0, 1, 0, 0];
  const pila: Matrice[] = [];
  op.fnArray.forEach((fn, i) => {
    const args = op.argsArray[i] as unknown[] | null;
    if (fn === OPS.save) pila.push(ctm);
    else if (fn === OPS.restore) ctm = pila.pop() ?? ctm;
    else if (fn === OPS.transform && args) ctm = per(ctm, Array.from(args as ArrayLike<number>) as Matrice);
    else if (fn === OPS.constructPath && args) {
      const estremi = args[2] as ArrayLike<number> | null | undefined;
      if (!estremi || estremi.length < 4) return;
      const [ax, ay] = punto(ctm, estremi[0]!, estremi[1]!);
      const [bx, by] = punto(ctm, estremi[2]!, estremi[3]!);
      const [x0, x1, y0, y1] = [Math.min(ax, bx), Math.max(ax, bx), Math.min(ay, by), Math.max(ay, by)];
      const [w, h] = [x1 - x0, y1 - y0];
      if (h <= 3.5 && w > 6) linee.push({ x0, x1, y0: (y0 + y1) / 2, y1: (y0 + y1) / 2 });
      else if (w <= 3.5 && h > 6) linee.push({ x0: (x0 + x1) / 2, x1: (x0 + x1) / 2, y0, y1 });
    }
  });
  return linee;
}

interface VoceTesto {
  str?: string;
  transform?: number[];
  width?: number;
  height?: number;
  fontName?: string;
}

/** Legge le pagine di un PDF: testo con posizione e stile, e linee disegnate. */
export async function leggiPdf(dati: Uint8Array): Promise<Pagina[]> {
  let pdf;
  try {
    // pdf.js si prende il buffer: gli si dà una copia, l'originale serve ancora per salvarlo
    pdf = await getDocumentProxy(new Uint8Array(dati), { fontExtraProperties: true } as Parameters<typeof getDocumentProxy>[1]);
  } catch {
    throw new PdfNonLeggibile("Il file non è un PDF leggibile, oppure è protetto da una password.");
  }
  try {
    if (pdf.numPages > MAX_PAGINE_PDF) throw new PdfNonLeggibile(`Il PDF ha ${pdf.numPages} pagine: se ne possono trascrivere al massimo ${MAX_PAGINE_PDF}.`);
    const pagine: Pagina[] = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      const pagina = await pdf.getPage(n);
      const operazioni = await pagina.getOperatorList(); // carica anche i caratteri, da cui si sa se sono in grassetto
      const { width, height } = pagina.getViewport({ scale: 1 });
      const nomi = new Map<string, string>();
      const nomeDi = (f: string) => {
        if (!nomi.has(f)) {
          let nome = "";
          try {
            nome = String((pagina.commonObjs.get(f) as { name?: string } | null)?.name ?? "");
          } catch {
            // carattere non caricato: si tratta come testo normale
          }
          nomi.set(f, nome);
        }
        return nomi.get(f)!;
      };
      const pezzi: Pezzo[] = [];
      for (const voce of (await pagina.getTextContent()).items as VoceTesto[]) {
        const t = voce.transform;
        if (!voce.str || !t || t.length < 6 || Math.abs(t[1]!) > 0.01) continue; // il testo ruotato è decorazione
        const nome = nomeDi(voce.fontName ?? "");
        pezzi.push({ testo: voce.str, x: t[4]!, y: t[5]!, larghezza: voce.width ?? 0, corpo: voce.height || Math.abs(t[3]!), grassetto: /bold|black|heavy|semibold/i.test(nome), corsivo: /italic|oblique/i.test(nome) });
      }
      pagine.push({ larghezza: width, altezza: height, pezzi, linee: lineeDi(operazioni as unknown as { fnArray: number[]; argsArray: unknown[] }) });
      pagina.cleanup();
    }
    if (pagine.reduce((n, p) => n + p.pezzi.reduce((m, z) => m + z.testo.trim().length, 0), 0) < 200) {
      throw new PdfNonLeggibile("Questo PDF contiene immagini, non testo (probabilmente è una scansione): non si può trascrivere da solo.");
    }
    return pagine;
  } finally {
    await pdf.cleanup();
  }
}
