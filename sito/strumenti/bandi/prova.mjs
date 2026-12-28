#!/usr/bin/env node
// Prove della lettura dei bandi: node strumenti/bandi/prova.mjs
// Il file di Next Generation Business si legge senza eseguirlo; qui si controlla che la lettura capisca i valori scritti,
// si fermi davanti a qualunque altra cosa e che il controllo delle schede rifiuti quelle che non tornano.
import assert from "node:assert/strict";
import { leggiDati } from "./leggi-dati.mjs";
import { controlla, confronta } from "./importa.mjs";

let fatte = 0;
function prova(nome, f) {
	try { f(); fatte++; } catch (x) { console.error(`KO  ${nome}\n    ${x.message}`); process.exitCode = 1; }
}
const scheda = (id = "lazio-voucher", altro = "") => `{
	id: '${id}', titolo: 'Voucher per l\\'innovazione', ente: "Regione Lazio · Lazio Innova", regione: 'Lazio',
	tipologie: ['voucher'], finalita: ['digitale'], beneficiari: 'PMI', importo: 'Fino a 10.000 €', // commento in riga
	sintesi: 'Due righe.', apertura: '2026-11-01', chiusura: '2027-01-31', scadenza: 'Fino al 31 gennaio 2027', procedura: 'sportello',
	sezioni: [ { t: 'Cos\\u2019è', p: ['Un paragrafo.'], l: ['una voce;', 'un\\'altra.'] }, ],
	pdf: 'lazio-voucher.pdf', aggiornata: '2026-12-01'${altro}
}`;
const file = (bandi) => `/* intestazione con var BANDI = [finto] dentro un commento */
(function () { 'use strict';
	var TIPOLOGIE = { 'voucher': 'Voucher', 'fondo-perduto': 'Contributo a fondo perduto' };
	var FINALITA = { digitale: 'Digitalizzazione' };
	var BANDI = [ ${bandi.join(",\n")} ];
	window.NGB_BANDI = { TIPOLOGIE: TIPOLOGIE, FINALITA: FINALITA, BANDI: BANDI };
})();`;
const cinque = ["a", "b", "c", "d", "e"].map((x) => scheda(`bando-${x}`));

prova("legge testi, numeri, elenchi, schede e commenti", () => {
	const d = leggiDati(file([scheda()]));
	assert.equal(d.BANDI.length, 1);
	assert.equal(d.BANDI[0].titolo, "Voucher per l'innovazione");
	assert.equal(d.BANDI[0].sezioni[0].t, "Cos’è");
	assert.deepEqual(d.BANDI[0].sezioni[0].l, ["una voce;", "un'altra."]);
	assert.deepEqual(d.TIPOLOGIE, { voucher: "Voucher", "fondo-perduto": "Contributo a fondo perduto" });
});
for (const [nome, codice] of [
	["una chiamata", "fetch('https://esempio.it')"], ["una variabile", "TIPOLOGIE"], ["una somma di testi", "'a' + 'b'"], ["una funzione", "function () { return 1; }"],
	["un modello con apici rovesci", "`testo`"], ["new", "new Date()"], ["require", "require('fs')"], ["un'espressione fra parentesi", "(1)"],
]) {
	prova(`si ferma davanti a ${nome}`, () => assert.throws(() => leggiDati(file([scheda("x", `, altro: ${codice}`)])), /riga \d+/));
}
prova("non accetta campi che toccano il prototipo", () => assert.throws(() => leggiDati(file([scheda("x", ", __proto__: { a: 1 }")])), /non ammesso/));
prova("si ferma se manca una delle tre parti", () => assert.throws(() => leggiDati("var TIPOLOGIE = {}; var BANDI = [];"), /FINALITA/));

prova("una scheda in regola passa e perde i campi non previsti", () => {
	const d = controlla(leggiDati(file([...cinque, scheda("con-altro", ", inventato: 'x', revisore: true")])));
	assert.equal(d.bandi.length, 6);
	assert.equal(d.bandi[0].pdf, undefined);
	assert.equal(d.bandi[5].inventato, undefined);
	assert.equal(d.bandi[5].revisore, true);
	assert.ok(d.note.some((n) => n.includes("inventato")));
});
for (const [nome, cambia, atteso] of [
	["un identificativo con maiuscole", (s) => s.replace("id: 'bando-a'", "id: 'Bando A'"), /identificativo/],
	["un identificativo ripetuto", (s) => s.replace("id: 'bando-b'", "id: 'bando-a'"), /ripetuto/],
	["una data impossibile", (s) => s.replace("2027-01-31", "2027-02-31"), /data/],
	["la chiusura prima dell'apertura", (s) => s.replace("2027-01-31", "2026-10-01"), /prima/],
	["una tipologia sconosciuta", (s) => s.replace("['voucher']", "['regalo']"), /sconosciuta/],
	["un titolo che non è un testo", (s) => s.replace("titolo: 'Voucher per l\\'innovazione'", "titolo: 12"), /titolo/],
	["una sezione vuota", (s) => s.replace("p: ['Un paragrafo.'], l: ['una voce;', 'un\\'altra.']", "p: []"), /vuota/],
	["una procedura inventata", (s) => s.replace("'sportello'", "'lotteria'"), /procedura/],
]) {
	prova(`rifiuta ${nome}`, () => assert.throws(() => controlla(leggiDati(cambia(file(cinque)))), atteso));
}
prova("rifiuta un elenco troppo corto", () => assert.throws(() => controlla(leggiDati(file([scheda()]))), /incompleto/));

prova("dice che cosa è cambiato fra due letture", () => {
	const prima = controlla(leggiDati(file(cinque)));
	const dopo = controlla(leggiDati(file([...cinque.slice(1), scheda("bando-f")]).replace("id: 'bando-b', titolo: 'Voucher", "id: 'bando-b', titolo: 'Nuovo voucher")));
	assert.deepEqual(confronta(prima, dopo), { nuovi: ["bando-f"], tolti: ["bando-a"], cambiati: ["bando-b"], uguale: false });
	assert.equal(confronta(prima, prima).uguale, true);
	assert.equal(confronta(null, prima).uguale, false);
});

if (!process.exitCode) console.log(`Bandi: ${fatte} prove, tutto a posto`);
