// La prova «Non sono un robot» dal lato di chi la esegue (il browser, nella pagina di accesso): trovare il numero che,
// unito al sale, dà l'impronta SHA-256 indicata dalla piattaforma (src/lib/segreti.ts: nuovaSfida e sfidaSuperata).
// L'impronta è calcolata qui, riga per riga, e non con crypto.subtle: quella risponde in modo asincrono e per centinaia
// di migliaia di tentativi sarebbe lentissima. Nessuna dipendenza: si prova anche fuori dal browser.

const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe,
  0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7,
  0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
  0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);
const W = new Uint32Array(64);

/** SHA-256 di un testo fatto di soli caratteri ASCII (il sale è esadecimale, il numero ha solo cifre), in esadecimale. */
export function improntaAscii(testo: string): string {
  const lunga = testo.length, blocchi = ((lunga + 8) >> 6) + 1, dati = new Uint8Array(blocchi * 64);
  for (let i = 0; i < lunga; i++) dati[i] = testo.charCodeAt(i) & 0x7f;
  dati[lunga] = 0x80;
  const bit = lunga * 8;
  dati[dati.length - 4] = bit >>> 24;
  dati[dati.length - 3] = (bit >>> 16) & 255;
  dati[dati.length - 2] = (bit >>> 8) & 255;
  dati[dati.length - 1] = bit & 255;
  let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a, h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
  for (let p = 0; p < dati.length; p += 64) {
    for (let i = 0; i < 16; i++) W[i] = ((dati[p + i * 4]! << 24) | (dati[p + i * 4 + 1]! << 16) | (dati[p + i * 4 + 2]! << 8) | dati[p + i * 4 + 3]!) >>> 0;
    for (let i = 16; i < 64; i++) {
      const a = W[i - 15]!, b = W[i - 2]!;
      const s0 = ((a >>> 7) | (a << 25)) ^ ((a >>> 18) | (a << 14)) ^ (a >>> 3), s1 = ((b >>> 17) | (b << 15)) ^ ((b >>> 19) | (b << 13)) ^ (b >>> 10);
      W[i] = (W[i - 16]! + s0 + W[i - 7]! + s1) >>> 0;
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7)), ch = (e & f) ^ (~e & g), t1 = (h + S1 + ch + K[i]! + W[i]!) >>> 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10)), mag = (a & b) ^ (a & c) ^ (b & c), t2 = (S0 + mag) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0; h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
  }
  return [h0, h1, h2, h3, h4, h5, h6, h7].map((x) => x.toString(16).padStart(8, "0")).join("");
}

export interface Sfida {
  sale: string;
  traguardo: string;
  massimo: number;
  codice: string;
}

/**
 * Cerca il numero della prova, a blocchi, lasciando respirare la pagina tra un blocco e l'altro.
 * Rende null se nessun numero fino a `massimo` dà il traguardo (una prova malformata).
 */
export async function risolviSfida(s: Pick<Sfida, "sale" | "traguardo" | "massimo">, blocco = 20_000): Promise<number | null> {
  const fine = Math.min(Math.max(0, Math.floor(s.massimo)), 2_000_000);
  for (let da = 0; da < fine; da += blocco) {
    const a = Math.min(fine, da + blocco);
    for (let n = da; n < a; n++) if (improntaAscii(s.sale + n) === s.traguardo) return n;
    await new Promise((r) => setTimeout(r, 0));
  }
  return null;
}
