import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { antirobotAttivo, deveAttivareDuePassaggi, duePassaggiObbligatori, haDuePassaggi } from "../../src/lib/auth/protezioni";
import { improntaAscii, risolviSfida } from "../../src/lib/sfida-browser";

const sha = (t: string) => createHash("sha256").update(t).digest("hex");

describe("verifica in due passaggi obbligatoria per lo studio", () => {
  const senza = { totpAttivo: false, totpSecret: null }, aMeta = { totpAttivo: false, totpSecret: "ABC" }, attiva = { totpAttivo: true, totpSecret: "ABC" };

  it("è obbligatoria se il file di configurazione non dice altro", () => {
    assert.equal(duePassaggiObbligatori({}), true);
    assert.equal(duePassaggiObbligatori({ DUE_PASSAGGI_STAFF: "" }), true);
    assert.equal(duePassaggiObbligatori({ DUE_PASSAGGI_STAFF: "obbligatori" }), true);
    assert.equal(duePassaggiObbligatori({ DUE_PASSAGGI_STAFF: "qualsiasi altra cosa" }), true);
  });

  it("si spegne solo scrivendo «facoltativi»", () => {
    assert.equal(duePassaggiObbligatori({ DUE_PASSAGGI_STAFF: "facoltativi" }), false);
    assert.equal(duePassaggiObbligatori({ DUE_PASSAGGI_STAFF: " Facoltativi " }), false);
  });

  it("una chiave ancora in configurazione non è una verifica attiva", () => {
    assert.equal(haDuePassaggi(senza), false);
    assert.equal(haDuePassaggi(aMeta), false);
    assert.equal(haDuePassaggi(attiva), true);
    assert.equal(haDuePassaggi({ totpAttivo: true, totpSecret: null }), false);
  });

  it("amministratori e collaboratori senza verifica la devono attivare prima di entrare", () => {
    for (const ruolo of ["ADMIN", "COLLABORATORE"]) {
      assert.equal(deveAttivareDuePassaggi({ ruolo, ...senza }, {}), true, ruolo);
      assert.equal(deveAttivareDuePassaggi({ ruolo, ...aMeta }, {}), true, `${ruolo} a metà`);
      assert.equal(deveAttivareDuePassaggi({ ruolo, ...attiva }, {}), false, `${ruolo} già attiva`);
    }
  });

  it("i clienti no, e nemmeno un ruolo sconosciuto", () => {
    assert.equal(deveAttivareDuePassaggi({ ruolo: "CLIENTE", ...senza }, {}), false);
    assert.equal(deveAttivareDuePassaggi({ ruolo: "", ...senza }, {}), false);
    assert.equal(deveAttivareDuePassaggi({ ruolo: "admin", ...senza }, {}), false);
  });

  it("con «facoltativi» nessuno è obbligato", () => {
    assert.equal(deveAttivareDuePassaggi({ ruolo: "ADMIN", ...senza }, { DUE_PASSAGGI_STAFF: "facoltativi" }), false);
  });
});

describe("casella «Non sono un robot» all'accesso", () => {
  it("è attiva se il file di configurazione non dice altro e si spegne solo con «spento»", () => {
    assert.equal(antirobotAttivo({}), true);
    assert.equal(antirobotAttivo({ ACCESSO_ANTIROBOT: "attivo" }), true);
    assert.equal(antirobotAttivo({ ACCESSO_ANTIROBOT: "no" }), true);
    assert.equal(antirobotAttivo({ ACCESSO_ANTIROBOT: "spento" }), false);
    assert.equal(antirobotAttivo({ ACCESSO_ANTIROBOT: " SPENTO " }), false);
  });

  it("l'impronta calcolata nel browser è quella vera, per testi di ogni lunghezza", () => {
    assert.equal(improntaAscii(""), sha(""));
    assert.equal(improntaAscii("abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    // intorno ai confini dei blocchi da 64 byte (55, 56, 63, 64, 119, 120…) e come nelle prove: sale esadecimale + numero
    for (let n = 0; n <= 200; n++) { const t = "a".repeat(n); assert.equal(improntaAscii(t), sha(t), `lunghezza ${n}`); }
    for (let n = 0; n < 3000; n += 7) { const t = `631085892b647928ff018d9e${n * 131}`; assert.equal(improntaAscii(t), sha(t), t); }
  });

  it("trova il numero della prova, anche il primo e l'ultimo possibile", async () => {
    const sale = "0f1e2d3c4b5a69788796a5b4";
    for (const numero of [0, 1, 4321, 39_999]) {
      assert.equal(await risolviSfida({ sale, traguardo: sha(`${sale}${numero}`), massimo: 40_000 }), numero);
    }
  });

  it("una prova senza soluzione entro il massimo dà null, senza girare all'infinito", async () => {
    const sale = "0f1e2d3c4b5a69788796a5b4";
    assert.equal(await risolviSfida({ sale, traguardo: sha(`${sale}50000`), massimo: 40_000 }), null);
    assert.equal(await risolviSfida({ sale, traguardo: "x", massimo: 0 }), null);
    assert.equal(await risolviSfida({ sale, traguardo: sha(`${sale}7`), massimo: Number.NaN }), null);
  });
});
