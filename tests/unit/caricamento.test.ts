import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { MAX_BYTES_PER_REQUEST, suddividiInLotti } from "../../src/modules/documenti/shared";
import { limitePerFileMb } from "../../src/lib/caricamento";

const MB = 1024 * 1024;
const file = (nome: string, mb: number) => ({ nome, size: mb * MB });
const nomi = (lotti: { nome: string }[][]) => lotti.map((l) => l.map((f) => f.nome).join("+"));

describe("caricamento dei documenti in più richieste", () => {
  it("pochi file leggeri restano in una richiesta sola", () => {
    const lotti = suddividiInLotti([file("a", 2), file("b", 5), file("c", 1)]);
    assert.deepEqual(nomi(lotti), ["a+b+c"]);
  });

  it("dieci file da 25 MB non superano mai i 90 MB per richiesta", () => {
    const dieci = Array.from({ length: 10 }, (_, i) => file(`f${i}`, 25));
    const lotti = suddividiInLotti(dieci);
    assert.deepEqual(lotti.map((l) => l.length), [3, 3, 3, 1]);
    for (const l of lotti) assert.ok(l.reduce((s, f) => s + f.size, 0) <= MAX_BYTES_PER_REQUEST);
    assert.equal(lotti.flat().length, 10, "nessun file perso");
    assert.deepEqual(lotti.flat().map((f) => f.nome), dieci.map((f) => f.nome), "ordine conservato");
  });

  it("il limite è sotto i 100 MB accettati da Cloudflare, con margine per il resto della richiesta", () => {
    assert.ok(MAX_BYTES_PER_REQUEST <= 95 * MB);
  });

  it("un file che da solo supera il limite forma un lotto a sé", () => {
    const lotti = suddividiInLotti([file("piccolo", 1), file("enorme", 120), file("altro", 1)]);
    assert.deepEqual(nomi(lotti), ["piccolo", "enorme", "altro"]);
  });

  it("esattamente al limite sta ancora insieme; nessun file, nessun lotto", () => {
    assert.deepEqual(nomi(suddividiInLotti([file("a", 45), file("b", 45)])), ["a+b"]);
    assert.deepEqual(nomi(suddividiInLotti([file("a", 45), file("b", 45), file("c", 1)])), ["a+b", "c"]);
    assert.deepEqual(suddividiInLotti([]), []);
  });
});

describe("limite per singolo file", () => {
  it("usa il valore configurato, 25 MB se manca o non è un numero valido", () => {
    assert.equal(limitePerFileMb("40", undefined), 40);
    assert.equal(limitePerFileMb(undefined, undefined), 25);
    assert.equal(limitePerFileMb("", undefined), 25);
    assert.equal(limitePerFileMb("abc", undefined), 25);
    assert.equal(limitePerFileMb("-3", undefined), 25);
  });

  it("dietro Cloudflare non supera la dimensione di una richiesta", () => {
    assert.equal(limitePerFileMb("200", "cloudflare"), 90);
    assert.equal(limitePerFileMb("90", "cloudflare"), 90);
    assert.equal(limitePerFileMb("25", "cloudflare"), 25);
    // senza Cloudflare davanti il valore configurato resta quello
    assert.equal(limitePerFileMb("200", undefined), 200);
    assert.equal(limitePerFileMb("200", "altro"), 200);
  });
});
