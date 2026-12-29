/* Ricerca nel testo completo delle circolari e, a parte, delle notizie del giorno, tutta nel browser: nessun dato esce dal computer di chi cerca.
   1 testo, 2 parole e varianti, 3 riferimenti di legge, date e importi, 4 la domanda, 5 il confronto, 6 la pagina. */
(function () {
	'use strict';
	const nelBrowser = typeof document !== 'undefined';

	// 1. Una copia del testo senza maiuscole né accenti, lunga quanto l'originale: le posizioni coincidono.
	const SEGNI = { '’': "'", '‘': "'", '`': "'", '“': '"', '”': '"', '«': '"', '»': '"', '–': '-', '—': '-', '‑': '-', '\u00a0': ' ', '\u2009': ' ', '\u202f': ' ' };
	const piano = (t) => t.toLowerCase().replace(/[^\x00-\x7f]/g, (c) => SEGNI[c] || c.normalize('NFD')[0]);
	const ESC = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	const FINE = '(?![a-z0-9])';

	// 2. Singolare e plurale: «detrazione» trova «detrazioni», non «detrarre». Il dizionario dice quali forme esistono.
	let dizionario = new Map();
	const VUOTE = new Set(('a ad al allo alla ai agli alle all da dal dallo dalla dai dagli dalle dall di del dello della dei degli delle dell in nel nello nella nei negli nelle nell su sul sullo sulla sui sugli sulle sull con col per tra fra ' +
		'il lo la i gli le l un uno una d c e ed o od che chi cui non si se sono sia essere ha hanno mi ci vi ne come quando quanto quanta quanti quante quale quali cosa dove perche anche piu cd euro').split(' '));
	const FISSE = { fini: ['fine'], opere: ['opera'], opera: ['opere'], legge: ['leggi'], leggi: ['legge'], anno: ['anni'], anni: ['anno'] };
	const DOPPIE = [[/^forfet(?=ar|iz)/, 'forfett'], [/^forfett(?=ar|iz)/, 'forfet']];
	function numeroDiverso(w) {
		if (FISSE[w]) { return FISSE[w]; }
		const r = w.slice(0, -1), c = (x) => (dizionario.get(x) || 0), forse = [], u = w.slice(-1);
		if (w.length < 4 || !/[aeio]$/.test(w)) { return []; }
		if (/[cg]o$/.test(w)) { forse.push(r + 'hi', r + 'i'); }
		else if (/io$/.test(w)) { forse.push(r); }
		else if (u === 'o') { forse.push(r + 'i'); }
		else if (/[cg]a$/.test(w)) { forse.push(r + 'he'); if (/ga$/.test(w)) { forse.push(r + 'hi'); } }
		else if (/[cg]ia$/.test(w)) { forse.push(w.slice(0, -2) + 'e', r + 'e'); }
		else if (u === 'a') { if (c(r + 'e')) { forse.push(r + 'e'); } if (/ista$/.test(w) || !c(r + 'e')) { forse.push(r + 'i'); } }
		else if (/[cg]he$/.test(w)) { forse.push(w.slice(0, -2) + 'a'); }
		else if (/[cg]hi$/.test(w)) { forse.push(w.slice(0, -2) + 'o'); }
		else if (u === 'e') {
			// «imposte» è il plurale di «imposta»; «termine» è un singolare, anche se esiste «termina»
			const plurale = c(r + 'a') && (!c(r + 'i') || c(r + 'o'));
			forse.push(plurale ? r + 'a' : r + 'i');
			if (/[cg]e$/.test(w)) { forse.push(r + 'ia'); }
		} else {
			if (c(w + 'o')) { forse.push(w + 'o'); }
			const o = c(r + 'o'), e = c(r + 'e');
			if (o && o * 10 > e) { forse.push(r + 'o'); } else if (e) { forse.push(r + 'e'); }
			if (!forse.length || /ist$/.test(r)) { forse.push(r + 'a'); }
		}
		return forse;
	}
	/** Le forme con cui una parola compare davvero nelle circolari. */
	function forme(w, accento) {
		const basi = [w];
		for (const [da, a] of DOPPIE) { if (da.test(w)) { basi.push(w.replace(da, a)); } }
		const tutte = new Set(basi);
		if (!accento) { basi.forEach((b) => numeroDiverso(b).forEach((x) => tutte.add(x))); }
		return dizionario.size ? [...tutte].filter((x) => dizionario.has(x)) : [...tutte];
	}
	function distanza(a, b, max) {
		if (Math.abs(a.length - b.length) > max) { return max + 1; }
		let prima = [], ora = Array.from({ length: b.length + 1 }, (_, i) => i);
		for (let i = 1; i <= a.length; i++) {
			const piuSu = prima; prima = ora; ora = [i];
			for (let j = 1; j <= b.length; j++) {
				ora[j] = Math.min(prima[j] + 1, ora[j - 1] + 1, prima[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
				if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) { ora[j] = Math.min(ora[j], piuSu[j - 2] + 1); }
			}
		}
		return ora[b.length];
	}
	/** «Forse cercavi»: la parola delle circolari più simile, e a parità la più usata. */
	function simile(w) {
		const max = w.length < 4 ? 0 : w.length < 7 ? 1 : 2;
		let scelta = '', punti = Infinity;
		if (max) {
			dizionario.forEach((quante, x) => {
				if (quante < 2 || x.length < 3) { return; }
				const d = distanza(w, x, max);
				const p = d * 10 - Math.log2(quante) + (x[0] === w[0] ? 0 : 4);
				if (d <= max && p < punti) { punti = p; scelta = x; }
			});
		}
		return scelta;
	}
	// modi diversi di dire la stessa identica cosa: la pagina avverte quando li usa
	const UGUALI = [
		[['CU', 'cu'], ['certificazione unica', 'certificazion[ei]\\s+unic(?:a|he)']],
		[['TFR', 'tfr'], ['trattamento di fine rapporto', 'trattament[oi]\\s+di\\s+fine\\s+rapporto']],
		[['CPB', 'cpb'], ['concordato preventivo biennale', 'concordato\\s+preventivo\\s+biennale']],
		[['ISA', 'isa'], ['indici sintetici di affidabilità', 'indici\\s+sintetici\\s+di\\s+affidabilita']],
		[['ETS', 'ets'], ['enti del Terzo settore', 'ent[ei]\\s+del\\s+terzo\\s+settore']],
		[['RUNTS', 'runts'], ['registro unico nazionale del Terzo settore', 'registro\\s+unico\\s+nazionale\\s+del\\s+terzo\\s+settore']],
		[['DURC', 'durc'], ['documento unico di regolarità contributiva', 'documento\\s+unico\\s+di\\s+regolarita\\s+contributiva']],
		[['ZES', 'zes'], ['zona economica speciale', 'zon[ae]\\s+economic(?:a|he)\\s+special[ei]']],
		[['ISEE', 'isee'], ['indicatore della situazione economica equivalente', 'indicatore\\s+della\\s+situazione\\s+economica\\s+equivalente']],
		[['smart working', 'smart[ -]?working'], ['lavoro agile', 'lavoro\\s+agile']],
		[['fattura elettronica', 'fattur[ae]\\s+elettronic(?:a|he)'], ['fatturazione elettronica', 'fatturazione\\s+elettronica'], ['e-fattura', 'e-fattur[ae]']],
		[['rateazione', 'rateazion[ei]'], ['rateizzazione', 'rateizzazion[ei]']],
		[['affitti brevi', 'affitt[oi]\\s+brev[ei]'], ['locazioni brevi', 'locazion[ei]\\s+brev[ei]']],
		[['partita IVA', 'partit[ae]\\s+iva'], ['P.IVA', 'p\\.?\\s?iva']],
		[['autovettura', 'autovettur[ae]'], ['automobile', 'automobil[ei]'], ['auto', 'auto']],
	];

	// 3. Una norma si scrive in molti modi: DL 104/2023, D.L. n. 104 del 2023, DL 10.8.2023 n. 104. Qui sono la stessa cosa.
	const MESI = 'gennaio febbraio marzo aprile maggio giugno luglio agosto settembre ottobre novembre dicembre'.split(' ');
	const COMMA = 'bis|ter|quater|quinquies|sexies|septies|octies|novies|decies|undecies|duodecies|terdecies|quaterdecies|quinquiesdecies|sexiesdecies|septiesdecies';
	const TIPI = [
		['DLgs.', 'd\\.?\\s?lgs\\.?|d\\.\\s?leg\\.?|decreto legislativo'],
		['DPCM', 'd\\.?p\\.?c\\.?m\\.?'],
		['DPR', 'd\\.?p\\.?r\\.?|decreto del presidente della repubblica'],
		['DL', 'd\\.?\\s?l\\.?|decreto[- ]legge'],
		['DM', 'd\\.?m\\.?|decreto (?:inter)?ministeriale'],
		['L.', 'l\\.?|legge'],
		['circolare', 'circ\\.?|circolar[ei]', 1],
		['risoluzione', 'ris\\.?|risoluzion[ei]', 1],
		['provvedimento', 'provv?\\.?|provvediment[oi]', 1],
		['risposta a interpello', 'rispost[ae](?: a(?:d)?)?(?: interpell[oi])?|interpell[oi]', 1],
		['Cassazione', 'cass\\.?|cassazione|sentenza|sent\\.?|ordinanza|ord\\.?', 1],
		['regolamento', 'reg\\.?|regolamento', 1],
		['direttiva', 'dir\\.?|direttiv[ae]', 1],
	];
	const ENTI = [['Agenzia delle Entrate', "(?:dell')?(?:agenzia(?: delle)? entrate|ade|ae)", 'agenzia(?:\\s+delle)?\\s+entrate|ade'], ['INPS', "(?:dell')?inps", 'inps'], ['INAIL', "(?:dell')?inail", 'inail'], ['MEF', '(?:del )?(?:mef|ministero dell.economia[a-z ]*)', 'mef|min[a-z.]*\\s+(?:dell.)?economia']];
	const GIORNO = "\\d{1,2}(?:\\s*[./-]\\s*\\d{1,2}\\s*[./-]\\s*|[°o]?\\s+(?:" + MESI.join('|') + ')\\s+)';
	const annoPieno = (y) => (y.length === 4 ? y : (Number(y) > 40 ? '19' : '20') + y);
	const cifre = (n) => n.split('').reverse().join('').replace(/(\d{3})(?=\d)/g, '$1.').split('').reverse().join('').replace(/\./g, '\\.?');
	const nonLegge = (t, da) => /(?:^|[^a-z])d\.\s?$|decreto[- ]$|proposta di $/.test(t.slice(Math.max(0, da - 14), da));

	function norma(tipo, ente, n, y) {
		const t = TIPI.find((x) => x[0] === tipo), A = y ? '(?:' + y + '|' + y.slice(2) + ')' : '(?:\\d{4}|\\d{2})', num = '(?:n(?:\\.|r\\.?|um\\.?)?\\s*)?' + n + '(?:\\s?/\\s?[a-z]{1,3}(?=[\\s/,;.)]))?';
		const mezzo = !t ? '' : ente ? "[a-z'.() ]{0,30}?(?:" + ente + ")[a-z'.() ]{0,30}?" : t[2] ? "[a-z'.() ]{0,70}?" : '\\s*';
		const inizio = t ? '(?:' + t[1] + ')' + mezzo + '(?:\\d{1,4}/\\d{2,4}\\s*(?:,|e|ed|e del)\\s*){0,4}' : '';
		const modi = [inizio + num + '\\s*/\\s*' + A + '(?!\\d)', inizio + num + "\\s+del(?:l')?\\s*(?:" + GIORNO + ')?' + A + '(?!\\d)', inizio + (t ? "(?:del(?:l')?\\s*)?" : '') + GIORNO + A + '\\s*,?\\s*n\\.?\\s*' + n + '(?!\\d)'];
		if (!y) { modi.push(inizio + num + '(?!\\d|\\s*[./]\\s*\\d)'); }
		if (y && (!t || t[2])) { modi.push(inizio + '(?:n\\.?\\s*)?' + y + '\\s*/\\s*' + n + '(?!\\d)'); }
		return { tipo: 'norma', testo: (t ? (tipo === 'circolare' && ente ? 'circolare ' : tipo + ' ') : '') + n + (y ? '/' + y : ''), re: new RegExp(modi.join('|'), 'g'), numero: true, vieta: tipo === 'L.' ? nonLegge : null, dello: !ente && (!t || tipo === 'circolare') ? { numero: Number(n), anno: y } : null };
	}
	const elenco = '(?:\\d+[a-z0-9 -]{0,16}(?:,|\\be\\b|\\bed\\b|\\bo\\b|-)\\s*){0,8}';
	const dopo = (s) => (s ? '\\s*-?\\s*' + s + FINE : '(?!\\d)(?!\\s*-?\\s*(?:' + COMMA + ')' + FINE + ')');
	const articolo = (n, s) => ({ tipo: 'articolo', testo: 'art. ' + n + (s ? '-' + s : ''), re: new RegExp('(?:artt?\\.?|articol[oi])\\s*' + elenco + n + dopo(s), 'g') });
	const comma = (n, s) => ({ tipo: 'comma', testo: 'comma ' + n + (s ? '-' + s : ''), re: new RegExp('(?:co\\.|comma|commi)\\s*' + elenco + n + dopo(s), 'g') });
	const giorno = (g, m, y) => ({ tipo: 'data', testo: Number(g) + ' ' + MESI[m - 1] + ' ' + y, numero: true, re: new RegExp('0?' + Number(g) + '(?:\\s*[./-]\\s*0?' + Number(m) + '\\s*[./-]\\s*(?:' + y + '|' + y.slice(2) + ')(?!\\d)|[°o]?\\s+' + MESI[m - 1] + '\\s+' + y + '(?!\\d))', 'g') });
	function valore(scritto, cento) {
		const [intero, decimali] = scritto.replace(/\.(?=\d{3}(?:\D|$))/g, '').split(',');
		if (/\./.test(intero)) { return { tipo: 'numero', testo: scritto, numero: true, re: new RegExp(ESC(scritto) + '(?![\\d]|[.,]\\d)', 'g') }; }
		const coda = decimali && /[1-9]/.test(decimali) ? ',' + decimali.replace(/0+$/, '') + '0*' : '(?:,0+)?';
		if (cento) { return { tipo: 'numero', testo: scritto + '%', numero: true, re: new RegExp(cifre(intero) + coda + '\\s?(?:%|per\\s?cento)', 'g') }; }
		if (/^(19|20)\d\d$/.test(intero) && !decimali) { return { tipo: 'anno', testo: intero, anno: intero, re: new RegExp(intero + '(?![\\d]|[.,]\\d)', 'g'), vieta: (t, da) => { const c = t.slice(Math.max(0, da - 5), da); return /\d$/.test(c) || (/\d\s?\/\s?$/.test(c) && !/7[37]0\/$/.test(c)); } }; }
		return { tipo: 'numero', testo: scritto, numero: true, re: new RegExp(cifre(intero) + coda + '(?![\\d]|[.,]\\d)', 'g') };
	}

	function parola(w, accento) {
		if (/^\d/.test(w) && /^\d+$/.test(w)) { return valore(w); }
		const sigla = w.length > 1 && w.length < 6 && /^[a-z]+$/.test(w) ? '|' + w.split('').join('\\.\\s?') + '\\.?' : '';
		const cifra = w.match(/^([a-z]{1,2})(\d+)$/);
		if (cifra) { return { tipo: 'parola', testo: w, re: new RegExp(cifra[1] + '\\s?' + cifra[2] + FINE, 'g') }; }
		const trovate = forme(w, accento);
		if (dizionario.size && !trovate.length) {
			const cominciano = w.length > 2 && [...dizionario.keys()].some((x) => x.startsWith(w));
			if (cominciano) { return Object.assign(inizia(w), { incompleta: true }); }
			return { tipo: 'parola', testo: w, re: new RegExp('(?:' + ESC(w) + sigla + ')' + FINE, 'g'), manca: true, forse: simile(w) };
		}
		return { tipo: 'parola', testo: w, forme: trovate, re: new RegExp('(?:' + trovate.concat(trovate.includes(w) ? [] : [w]).sort((a, b) => b.length - a.length).map(ESC).join('|') + sigla + ')' + FINE, 'g') };
	}
	const inizia = (w) => ({ tipo: 'inizio', testo: w + '…', re: new RegExp(ESC(w) + '[a-z0-9]*', 'g') });
	const frase = (t) => ({ tipo: 'frase', testo: '“' + t + '”', re: new RegExp(piano(t).trim().split(/\s+/).map(ESC).join('\\s+') + '(?![a-z0-9])', 'g') });

	// 4. La domanda diventa un elenco di cose da trovare, tutte obbligatorie.
	function leggi(q) {
		const unita = [], escluse = [];
		let t = ' ' + q + ' ';
		const togli = (re, f) => { t = t.replace(re, (...m) => { const x = f(...m); if (x === false) { return m[0]; } unita.push(...[].concat(x || [])); return ' ¤ '; }); };
		t = t.replace(/(\s-)?["“”«»]([^"“”«»]+)["“”«»]/g, (_, meno, f) => { if (/[\p{L}\d]/u.test(f)) { (meno ? escluse : unita).push(frase(f)); } return ' ¤ '; });
		// «TARI» e «società» si cercano così come sono, senza plurali
		const sigle = /[A-Z]{6}/.test(q) ? [] : t.match(/(?<![\p{L}\d.])[A-Z]{2,5}(?![\p{L}\d])/gu) || [];
		const accentate = new Set((t.match(/[\p{L}]+[àèéìòù](?![\p{L}])/giu) || []).concat(sigle).map(piano));
		t = piano(t);
		t = t.replace(/\s-([a-z0-9][a-z0-9.]*)/g, (_, w) => { escluse.push(parola(w.replace(/\./g, ''))); return ' ¤ '; });
		t = t.replace(/(^|[^a-z0-9.])((?:[a-z]\.){2,6}[a-z]?)(?![a-z0-9])/g, (_, p, x) => p + x.replace(/\./g, '') + ' ');
		for (const gruppo of UGUALI) {
			const quale = gruppo.find(([, re]) => new RegExp('(?:^|[^a-z0-9])(?:' + re + ')' + FINE).test(t));
			if (quale) {
				t = t.replace(new RegExp('(^|[^a-z0-9])(?:' + quale[1] + ')' + FINE), '$1 ¤ ');
				unita.push({ tipo: 'uguali', testo: quale[0], anche: gruppo.filter((x) => x !== quale).map((x) => x[0]), re: new RegExp('(?:' + gruppo.map((x) => x[1]).join('|') + ')' + FINE, 'g') });
			}
		}
		// norme: «dl 104/2023», «d.lgs. 74 del 2000», «circolare agenzia entrate 9/E/2022», «art. 119», «104/2023»
		const T = '(' + TIPI.map((x) => x[1]).join('|') + ')', EN = '(?:\\s*(' + ENTI.map((x) => x[1]).join('|') + '))?', N = "\\s*(?:(?:n\\.?|nr\\.?|numero)\\s*)?(\\d{1,6})(?:\\s?/\\s?[a-z]{1,2}(?=[\\s/]))?";
		const quale = (x) => { const y = x.trim(); return (TIPI.find((k) => new RegExp('^(?:' + k[1] + ')$').test(y)) || [])[0]; };
		const ente = (x) => (x ? (ENTI.find((k) => new RegExp('^(?:' + k[1] + ')$').test(x.trim())) || [])[2] : '');
		const europea = (tipo, n, y) => (/^(19|20)\d\d$/.test(n) && !/^(19|20)\d\d$/.test(y) ? [y, n] : [n, annoPieno(y)]);
		const PRIMA = '(^|[^a-z0-9.])';
		togli(new RegExp(PRIMA + T + EN + "\\s*(?:del(?:l')?\\s*)?(?:" + GIORNO + ')(\\d{4}|\\d{2})\\s*,?\\s*n\\.?\\s*(\\d+)(?!\\d)', 'g'), (_, p, x, en, y, n) => norma(quale(x), ente(en), n, annoPieno(y)));
		togli(new RegExp(PRIMA + T + EN + N + "(?:\\s*/\\s*|\\s+del(?:l')?\\s*(?:" + GIORNO + ')?)(\\d{4}|\\d{2})(?:/[a-z]{2,3})?(?![\\d.])', 'g'), (_, p, x, en, n, y) => { const [a, b] = europea(x, n, y); return norma(quale(x), ente(en), a, b); });
		togli(new RegExp(PRIMA + T + EN + "\\s*(?:del(?:l')?\\s*)?(?=" + GIORNO + '\\d)', 'g'), () => null);
		togli(/(^|[^a-z0-9])(?:artt?\.?|articol[oi])\s*(\d+(?:\s*-?\s*[a-z]+ies|\s*-?\s*(?:bis|ter|quater)(?![a-z]))?(?:\s*(?:,|e)\s*\d+(?:\s*-?\s*(?:bis|ter|quater|[a-z]+ies)(?![a-z]))?(?![./\d]))*)/g, (_, p, x) => x.split(/,|\be\b/).map((y) => { const m = y.match(/(\d+)\s*-?\s*([a-z]*)/); return articolo(m[1], m[2]); }));
		togli(/(^|[^a-z0-9])(?:co\.?|comma|commi)\s*(\d+)(?:\s*-?\s*(bis|ter|quater|[a-z]+ies)(?![a-z]))?/g, (_, p, n, s) => comma(n, s || ''));
		togli(new RegExp('(^|[^a-z0-9.,/])(\\d{1,2})\\s*[./-]\\s*(\\d{1,2})\\s*[./-]\\s*(\\d{4}|\\d{2})(?!\\d)', 'g'), (_, p, g, m, y) => (g > 0 && g < 32 && m > 0 && m < 13 ? giorno(g, m, annoPieno(y)) : false));
		togli(new RegExp('(^|[^a-z0-9])(\\d{1,2})[°o]?\\s+(' + MESI.join('|') + ')\\s+(\\d{4})(?!\\d)', 'g'), (_, p, g, m, y) => giorno(g, MESI.indexOf(m) + 1, y));
		togli(new RegExp(PRIMA + T + EN + N + '(?![\\d%]|[.,]\\d|\\s?%)', 'g'), (_, p, x, en, n) => (/^(19|20)\d\d$/.test(n) || /^l$/.test(x) ? false : norma(quale(x), ente(en), n, '')));
		togli(/(^|[^a-z0-9.,/])(?:n\.?\s*)?(\d{1,6})\s?\/\s?(\d{4}|\d{2})(?![\d/])/g, (_, p, n, y) => { const [a, b] = europea('', n, y); return norma('', '', a, b); });
		togli(/(^|[^a-z0-9.,])(\d+(?:[.,]\d+)*)\s*(?:%|per\s?cento)/g, (_, p, n) => valore(n, true));
		togli(/(^|[^a-z0-9.,])(?:€\s*)?(\d+(?:[.,]\d+)+)(?![\d])/g, (_, p, n) => valore(n));
		t = t.replace(/(^|[^a-z0-9])((?:[a-z]\.){1,6}[a-z]?)(?![a-z0-9])/g, (_, p, s) => p + s.replace(/\./g, '') + ' ');
		const resto = (t.match(/[a-z0-9]+\*?/g) || []);
		let utili = resto.filter((w) => !VUOTE.has(w));
		// «circolare omaggi»: la parola circolare è in ogni testo e non aiuta a scegliere
		const senza = utili.filter((w) => !/^circolar[ei]$/.test(w));
		if (senza.length || unita.length) { utili = senza; }
		if (!utili.length && !unita.length && resto.length) { unita.push(frase(resto.join(' '))); }
		for (const w of new Set(utili)) { unita.push(w.endsWith('*') ? inizia(w.slice(0, -1)) : parola(w, accentate.has(w))); }
		return { unita: unita.slice(0, 20), escluse };
	}

	// 5. Il confronto con un testo.
	function trova(u, t) {
		const esito = [];
		let m;
		u.re.lastIndex = 0;
		while ((m = u.re.exec(t))) {
			const da = m.index, prima = t[da - 1];
			if (!m[0] || (prima && /[a-z0-9]/.test(prima)) || (u.numero && /\d[.,/]$/.test(t.slice(Math.max(0, da - 2), da))) || (u.vieta && u.vieta(t, da))) { u.re.lastIndex = da + 1; continue; }
			esito.push([da, da + m[0].length]);
		}
		return esito;
	}
	/** Il pezzo di testo più corto che contiene tutte le cose cercate: più è corto, più la risposta è centrata. */
	function finestra(liste) {
		const tutte = [];
		liste.forEach((l, i) => l.forEach((x) => tutte.push([x[0], x[1], i])));
		tutte.sort((a, b) => a[0] - b[0]);
		const quante = new Map();
		let da = 0, scelta = null;
		tutte.forEach((x) => {
			quante.set(x[2], (quante.get(x[2]) || 0) + 1);
			while (quante.size === liste.length) {
				const largo = x[1] - tutte[da][0];
				if (!scelta || largo < scelta[1] - scelta[0]) { scelta = [tutte[da][0], x[1]]; }
				const k = tutte[da][2], n = quante.get(k) - 1;
				if (n) { quante.set(k, n); } else { quante.delete(k); }
				da++;
			}
		});
		return scelta;
	}
	/** Dove un articolo risponde alla domanda. Livelli: 6 numero della circolare, 5 titolo, 4 titolo di un paragrafo o sommario,
	 *  3 parole vicine nel testo, 2 stesso paragrafo, 1 parole in punti diversi, 0 non risponde. */
	function valuta(a, d) {
		const n = d.unita.length, tutte = (1 << n) - 1;
		for (const x of d.escluse) { if (trova(x, a.piano).length || a.parti.some((p) => trova(x, p.pianoTitolo).length || trova(x, p.piano).length)) { return null; } }
		let nelTitolo = 0, sua = 0, quante = 0, ovunque = 0;
		d.unita.forEach((u, i) => {
			if (trova(u, a.piano).length || (u.anno && a.data.startsWith(u.anno))) { nelTitolo |= 1 << i; }
			if (u.dello && a.numero === u.dello.numero && (!u.dello.anno || a.data.startsWith(u.dello.anno))) { sua |= 1 << i; }
		});
		const punti = [], catena = [];
		a.parti.forEach((p, k) => {
			let titolo = 0, testo = 0;
			const liste = d.unita.map((u, i) => { const x = trova(u, p.piano); if (x.length) { testo |= 1 << i; quante += x.length; } if (trova(u, p.pianoTitolo).length) { titolo |= 1 << i; } return x; });
			catena[p.livello] = titolo; catena.length = p.livello + 1;
			const sopra = catena.reduce((s, x) => s | x, 0);
			ovunque |= sopra | testo;
			if ((sopra | testo | nelTitolo) !== tutte || !(titolo | testo)) { return; }
			const vicine = finestra(liste.filter((l) => l.length));
			const mancano = tutte & ~(nelTitolo | sopra);
			let livello = 2;
			if (!mancano && titolo) { livello = 4; } else if (p.sommario && (testo | nelTitolo) === tutte) { livello = 4; } else if (n === 1 ? liste[0].length > 2 : vicine && (testo | sopra | nelTitolo) === tutte && (testo & mancano) === mancano && vicine[1] - vicine[0] < 60 + 50 * n) { livello = 3; }
			punti.push({ parte: k, livello, vicine: vicine || [0, 0] });
		});
		ovunque |= nelTitolo;
		let livello = sua === tutte || (sua && (sua | nelTitolo | ovunque) === tutte) ? 6 : nelTitolo === tutte && d.unita.some((u) => !u.anno) ? 5 : punti.reduce((m, p) => Math.max(m, p.livello), 0);
		if (livello === 2 && n === 1 && quante > 2) { livello = 3; }
		if (!livello && ovunque === tutte) { livello = 1; }
		if (!livello) { return null; }
		if (livello === 1) {
			a.parti.forEach((p, k) => { const l = d.unita.map((u) => trova(u, p.piano)).flat(); if (l.length && punti.length < 3) { punti.push({ parte: k, livello: 1, vicine: l[0] }); } });
		}
		punti.sort((x, y) => y.livello - x.livello || (y.livello === 3 ? (x.vicine[1] - x.vicine[0]) - (y.vicine[1] - y.vicine[0]) : 0) || x.parte - y.parte);
		return { articolo: a, livello, punti, quante };
	}
	/** Gli articoli come arrivano da risorse/testi/<anno>.js: [slug, titolo, data, numero, pdf, riassunto, [[id, livello, titolo, testo]…]]. */
	function prepara(x) {
		const [slug, titolo, data, numero, pdf, riassunto, parti, sopra] = x; // sopra = la riga sopra il titolo (la materia di una notizia)
		return { slug, titolo, data, numero, pdf, riassunto, sopra: sopra || '', piano: piano(titolo), parti: parti.map(([id, livello, t, testo]) => ({ id, livello: Math.max(0, livello - 1), titolo: t, testo, sommario: id === '-', pianoTitolo: piano(t), piano: piano(testo) })) };
	}
	function cerca(q, articoli) {
		const d = leggi(q), trovati = [];
		if (d.unita.length) { for (const a of articoli) { const v = valuta(a, d); if (v) { trovati.push(v); } } }
		trovati.sort((x, y) => y.livello - x.livello || (x.articolo.data < y.articolo.data ? 1 : -1));
		return { domanda: d, trovati };
	}
	/** Tolta una parola, quanti risultati restano: serve quando non c'è niente. */
	function senzaUna(q, articoli) {
		const d = leggi(q);
		if (d.unita.length < 2 || d.unita.length > 6) { return []; }
		return d.unita.map((u, i) => {
			const unita = d.unita.filter((_, k) => k !== i);
			return { tolta: u.testo, resta: unita.map((x) => x.testo.replace(/…$/, '*')).join(' '), quanti: articoli.filter((a) => { const v = valuta(a, { unita, escluse: d.escluse }); return v && v.livello > 1; }).length };
		}).filter((x) => x.quanti).sort((a, b) => b.quanti - a.quanti).slice(0, 3);
	}
	const parole = (testo) => { dizionario = new Map(testo.split(' ').map((x) => { const [w, n] = x.split(':'); return [w, parseInt(n, 36)]; })); };
	const motore = { piano, leggi, trova, cerca, prepara, parole, senzaUna, forme };
	if (!nelBrowser) { module.exports = motore; return; }

	// 6. La pagina. Lo stesso motore serve due archivi, ognuno con i suoi testi e il suo dizionario: le circolari, divise per
	// anno, e le notizie del giorno, divise per mese. La pagina dice quale con data-archivio; senza, sono le circolari.
	const ARCHIVI = {
		circolari: { pagina: 'circolari/', parole: 'parole', periodo: 'anno', nessuna: 'in nessuna circolare', una: 'Un’altra pubblicazione contiene', altre: 'pubblicazioni contengono', tutti: 'Cerca in tutti gli anni' },
		notizie: { pagina: 'notizie/', parole: 'parole-notizie', periodo: 'mese', nessuna: 'in nessuna notizia', una: 'Un’altra notizia contiene', altre: 'notizie contengono', tutti: 'Cerca in tutti i mesi' }
	};
	let A = ARCHIVI.circolari;
	const mio = document.currentScript, radice = new URL('..', mio.src).href, daFile = location.protocol === 'file:';
	const EMVAS = window.EMVAS = window.EMVAS || {};
	const chiedi = new URLSearchParams(location.search);
	const nodo = (tipo, classe, ...dentro) => { const x = document.createElement(tipo); if (classe) { x.className = classe; } x.append(...dentro); return x; };
	const carica = (file) => new Promise((si, no) => { const s = document.createElement('script'); s.src = radice + 'risorse/testi/' + file; s.onload = si; s.onerror = no; document.head.append(s); });
	EMVAS.parole = parole;
	const indirizzo = (q, anno, ordine) => { const p = new URLSearchParams(); if (q) { p.set('q', q); } if (anno) { p.set(A.periodo, anno); } if (ordine) { p.set('ordine', ordine); } return radice + A.pagina + (daFile ? 'index.html' : '') + (String(p) ? '?' + p : ''); };

	// 6a. Una circolare aperta dai risultati: le parole cercate restano evidenziate.
	const testo = document.querySelector('.articolo-testo');
	if (testo) {
		const q = chiedi.get('q');
		if (!q) { return; }
		A = ARCHIVI[testo.getAttribute('data-archivio')] || A;
		carica(A.parole + '.js?v=' + testo.getAttribute('data-parole')).catch(() => {}).then(() => {
			const d = leggi(q), pezzi = [], punti = [];
			let intero = '';
			const giro = document.createTreeWalker(testo, NodeFilter.SHOW_TEXT);
			while (giro.nextNode()) { const n = giro.currentNode; pezzi.push([intero.length, n]); intero += n.data; if (n.parentElement.closest('p,li,td,th,h2,h3,h4,h5') !== (giro.nextNode() ? giro.currentNode.parentElement.closest('p,li,td,th,h2,h3,h4,h5') : null)) { intero += '\n'; } if (giro.currentNode !== n) { giro.previousNode(); } }
			const trovate = d.unita.map((u) => trova(u, piano(intero))).flat();
			const posto = (i, fine) => { let k = pezzi.length - 1; while (k > 0 && (pezzi[k][0] > i || (fine && pezzi[k][0] === i))) { k--; } return [pezzi[k][1], Math.min(i - pezzi[k][0], pezzi[k][1].length)]; };
			for (const [da, a] of trovate) { const r = document.createRange(); r.setStart(...posto(da)); r.setEnd(...posto(a, true)); punti.push(r); }
			if (window.Highlight && CSS.highlights && punti.length) { CSS.highlights.set('cercate', new Highlight(...punti)); }
			const torna = nodo('a', 'rimando', 'Torna ai risultati');
			torna.href = indirizzo(q, chiedi.get(A.periodo), chiedi.get('ordine'));
			testo.prepend(nodo('p', 'torna', punti.length ? (punti.length === 1 ? '1 punto evidenziato' : punti.length + ' punti evidenziati') + ' per «' + q + '». ' : '', torna));
			if (location.hash) { const p = document.getElementById(decodeURIComponent(location.hash.slice(1))); if (p) { p.scrollIntoView(); } }
		});
		return;
	}

	// 6b. L'archivio.
	const qui = document.getElementById('ricerca');
	if (!qui) { return; }
	A = ARCHIVI[qui.getAttribute('data-archivio')] || A;
	const campo = qui.querySelector('input[type=search]'), modulo = qui.querySelector('form'), stato = qui.querySelector('.esito-stato'), avvisi = qui.querySelector('.esito-avvisi');
	const righe = qui.querySelector('.esito-righe'), ordini = qui.querySelector('.ordine'), anni = [...document.querySelectorAll('.anni a')], sfoglia = document.getElementById('sfoglia');
	const file = JSON.parse(qui.getAttribute('data-testi')), PER_VOLTA = 20;
	// il periodo scelto a fianco: un anno («2026») per le circolari, un mese («2026-12») per le notizie
	const nelPeriodo = (x, periodo) => !periodo || x.articolo.data.startsWith(periodo);
	const quando = () => { const l = anni.find((a) => a.getAttribute('data-anno') === anno); return anno ? ' ' + ((l && l.getAttribute('data-quando')) || 'nel ' + anno) : ''; };
	let articoli = [], pronti = null, ultima = '', esito = null, anno = '', ordine = '', timer = 0;
	const contiAllInizio = anni.map((a) => a.querySelector('span').textContent);

	EMVAS.testi = (elenco) => { articoli.push(...elenco.map(prepara)); };
	function archivio() {
		if (!pronti) {
			let fatti = 0;
			const nomi = Object.keys(file);
			pronti = Promise.all(nomi.map((n) => carica(n + '.js?v=' + file[n]).then(() => { fatti++; if (campo.value.trim() && fatti < nomi.length) { stato.textContent = 'Apro l’archivio: ' + fatti + ' di ' + nomi.length + '…'; } })))
				.catch((e) => { pronti = null; stato.textContent = 'L’archivio non si è caricato per intero. Controllare la connessione e riprovare.'; throw e; });
		}
		return pronti;
	}
	/** Testo con le parole trovate evidenziate, dentro i nodi (mai come HTML). */
	function evidenzia(intero, da = 0, a = intero.length) {
		const p = piano(intero), segni = esito.domanda.unita.map((u) => trova(u, p)).flat().filter((x) => x[1] > da && x[0] < a).sort((x, y) => x[0] - y[0]);
		const esce = [];
		let ora = da;
		for (const [i, f] of segni) { if (i < ora) { continue; } esce.push(intero.slice(ora, i), nodo('mark', '', intero.slice(i, Math.min(f, a)))); ora = Math.min(f, a); }
		esce.push(intero.slice(ora, a));
		return esce;
	}
	function brano(t, [da, a]) {
		if (a - da > 320) { a = da + 60; }
		let i = Math.max(0, da - 110), f = Math.min(t.length, Math.max(a + 130, i + 300));
		const capo = t.lastIndexOf('\n', da), fine = t.indexOf('\n', a);
		if (capo >= i) { i = capo + 1; } else if (i) { i = t.indexOf(' ', i) + 1; }
		if (fine >= 0 && fine < f && fine - i > 120) { f = fine; } else if (f < t.length) { f = t.lastIndexOf(' ', f); }
		return [i ? '…' : '', ...evidenzia(t, i, f), f < t.length && t[f] !== '\n' ? '…' : ''];
	}
	const dataLunga = (d) => { const [y, m, g] = d.split('-'); return (Number(g) === 1 ? '1°' : Number(g)) + ' ' + MESI[m - 1] + ' ' + y; };
	/** Il titolo di un paragrafo; se nella circolare ce n'è più d'uno uguale («Omaggi ai clienti»), anche quello della sezione che lo contiene. */
	function nomeParte(a, k) {
		const p = a.parti[k];
		if (a.parti.filter((x) => x.titolo === p.titolo).length > 1) {
			for (let i = k - 1; i >= 0; i--) { if (a.parti[i].livello < p.livello && a.parti[i].titolo) { return a.parti[i].titolo + ' › ' + p.titolo; } }
		}
		return p.titolo;
	}
	function riga(x) {
		const a = x.articolo, base = radice + a.slug + '/' + (daFile ? 'index.html' : '') + '?' + new URLSearchParams({ q: ultima, ...(anno && { [A.periodo]: anno }), ...(ordine && { ordine }) });
		const vai = (p) => base + (p.id && p.id !== '-' ? '#' + p.id : '');
		// come le righe degli elenchi (modelli.mjs): il giorno in grande, mese e anno sotto, il PDF a destra
		const [y, m, g] = a.data.split('-'), li = nodo('li', 'esito'), dentro = nodo('div', ''), quando = nodo('time', '', nodo('b', '', String(Number(g))), MESI[m - 1].slice(0, 3) + ' ' + y), titolo = nodo('a', '', ...evidenzia(a.titolo));
		quando.dateTime = a.data; titolo.href = base;
		if (a.numero) { dentro.append(nodo('p', 'riga-sopra', 'Circolare n. ' + a.numero)); } else if (a.sopra) { dentro.append(nodo('p', 'riga-sopra', a.sopra)); }
		dentro.append(nodo('h3', '', titolo));
		li.append(quando, dentro);
		if (a.pdf) { const p = nodo('a', 'riga-pdf', 'PDF', nodo('span', 'nascosto', ': ' + a.titolo)); p.href = (daFile ? qui.getAttribute('data-sito') : radice.replace(/\/$/, '')) + a.pdf; p.target = '_blank'; p.rel = 'noopener'; li.append(p); }
		const buoni = x.punti.filter((p) => a.parti[p.parte].testo), primo = buoni[0];
		if (primo) {
			const parte = a.parti[primo.parte], b = nodo('p', 'brano');
			if (parte.titolo) { const l = nodo('a', 'punto', ...evidenzia(nomeParte(a, primo.parte))); l.href = vai(parte); b.append(l); }
			b.append(nodo('span', '', ...brano(parte.testo, primo.vicine)));
			dentro.append(b);
			const altri = buoni.slice(1).filter((p) => a.parti[p.parte].titolo && p.livello > 1);
			if (altri.length) {
				const q = nodo('p', 'altri-punti', 'Anche in: ');
				altri.slice(0, 3).forEach((p, i) => { const z = a.parti[p.parte], l = nodo('a', '', nomeParte(a, p.parte)); l.href = vai(z); q.append(i ? '; ' : '', l); });
				if (altri.length > 3) { q.append(altri.length === 4 ? ' e in un altro punto' : ' e in altri ' + (altri.length - 3) + ' punti'); }
				dentro.append(q);
			}
		} else { dentro.append(nodo('p', 'brano', nodo('span', '', a.riassunto))); }
		return li;
	}
	const GRUPPI = { 6: 'Circolare con questo numero', 5: 'Nel titolo', 4: 'Nel sommario o nei titoli dei paragrafi', 3: 'Nel testo', 2: 'Nel testo' };
	function lista(elenco, conGruppi, livelloTitolo) {
		const fuori = nodo('div', '');
		let mostrati = 0, gruppo = '', ul = null;
		const altri = nodo('button', 'bottone bottone--chiaro');
		altri.type = 'button';
		const avanti = (sposta) => {
			let primaNuova = null;
			for (const x of elenco.slice(mostrati, mostrati + PER_VOLTA)) {
				const g = conGruppi ? GRUPPI[x.livello] : ' ';
				if (g !== gruppo) { gruppo = g; ul = nodo('ul', 'esiti'); if (g !== ' ') { altri.before(nodo(livelloTitolo, 'gruppo', g + ' ', nodo('span', '', String(elenco.filter((y) => GRUPPI[y.livello] === g).length)))); } altri.before(ul); }
				const r = riga(x); ul.append(r); primaNuova = primaNuova || r;
			}
			mostrati = Math.min(elenco.length, mostrati + PER_VOLTA);
			altri.hidden = mostrati >= elenco.length;
			altri.textContent = 'Mostra altri ' + Math.min(PER_VOLTA, elenco.length - mostrati) + ' risultati';
			if (sposta && primaNuova) { primaNuova.querySelector('h3 a').focus(); }
		};
		altri.addEventListener('click', () => avanti(true));
		fuori.append(altri);
		avanti();
		return fuori;
	}
	const quanti = (n) => (n === 1 ? '1 risultato' : n.toLocaleString('it-IT') + ' risultati');
	function collega(testoLink, q) { const l = nodo('a', 'rimando', testoLink); l.href = indirizzo(q, anno, ordine); l.addEventListener('click', (e) => { e.preventDefault(); campo.value = q; vai(true); }); return l; }
	function disegna() {
		const q = ultima, vivo = Boolean(q), scelti = vivo ? esito.trovati.filter((x) => nelPeriodo(x, anno)) : [];
		sfoglia.hidden = vivo; righe.textContent = avvisi.textContent = ''; ordini.hidden = true;
		anni.forEach((a, i) => {
			const y = a.getAttribute('data-anno'), n = esito && vivo ? esito.trovati.filter((x) => x.livello > 1 && nelPeriodo(x, y)).length : 0;
			a.querySelector('span').textContent = vivo ? n.toLocaleString('it-IT') : contiAllInizio[i];
			a.classList.toggle('vuoto', vivo && !n);
			if ((vivo ? anno : '') === y) { a.setAttribute('aria-current', 'true'); } else { a.removeAttribute('aria-current'); }
			a.href = vivo ? indirizzo(q, y, ordine) : a.getAttribute('data-casa');
		});
		if (!vivo) { stato.textContent = ''; return; }
		const buoni = scelti.filter((x) => x.livello > 1), sparsi = scelti.filter((x) => x.livello === 1), u = esito.domanda.unita;
		stato.textContent = buoni.length ? quanti(buoni.length) + quando() : 'Nessun risultato' + quando() + ' per «' + q + '».';
		u.filter((x) => x.anche).forEach((x) => { avvisi.append(nodo('p', '', '«' + x.testo + '» vale anche come ' + x.anche.map((y) => '«' + y + '»').join(' e ') + '. ', collega('Cerca solo «' + x.testo + '»', q.replace(new RegExp(ESC(x.testo), 'i'), '"' + x.testo + '"')))); });
		u.filter((x) => x.incompleta).forEach((x) => { avvisi.append(nodo('p', '', '«' + x.testo.slice(0, -1) + '» da sola non compare: ecco le parole che iniziano così.')); });
		u.filter((x) => x.manca).forEach((x) => { avvisi.append(nodo('p', '', '«' + x.testo + '» non compare ' + A.nessuna + '. ', x.forse ? 'Forse cercavi ' : '', x.forse ? collega('«' + x.forse + '»', piano(q).replace(x.testo, x.forse)) : '', x.forse ? '?' : '')); });
		if (buoni.length) {
			ordini.hidden = buoni.length < 2;
			ordini.querySelectorAll('a').forEach((a) => { const o = a.getAttribute('data-ordine'); a.href = indirizzo(q, anno, o); if (o === ordine) { a.setAttribute('aria-current', 'true'); } else { a.removeAttribute('aria-current'); } });
			const elenco = ordine ? [...buoni].sort((x, y) => (x.articolo.data < y.articolo.data ? 1 : -1)) : buoni;
			righe.append(lista(elenco, !ordine, 'h2'));
		} else {
			if (anno && esito.trovati.some((x) => x.livello > 1)) { const l = nodo('a', 'rimando', A.tutti); l.href = indirizzo(q, '', ordine); l.addEventListener('click', (e) => { e.preventDefault(); anno = ''; ricorda(true); disegna(); }); avvisi.append(nodo('p', '', l)); }
			else { senzaUna(q, articoli).forEach((x) => { avvisi.append(nodo('p', '', 'Senza «' + x.tolta.replace(/…$/, '') + '»: ', collega(quanti(x.quanti), x.resta))); }); }
		}
		if (sparsi.length) {
			const d = nodo('details', 'sparsi', nodo('summary', '', (sparsi.length === 1 ? A.una : 'Altre ' + sparsi.length + ' ' + A.altre) + ' le stesse parole, ma in punti diversi'));
			d.addEventListener('toggle', () => { if (d.open && d.children.length < 2) { d.append(lista(sparsi, false, 'h2')); } });
			righe.append(d);
			if (!buoni.length) { d.open = true; }
		}
	}
	function ricorda(nuova) { history[nuova ? 'pushState' : 'replaceState'](null, '', indirizzo(ultima, ultima ? anno : '', ultima ? ordine : '')); }
	function vai(nuova) {
		clearTimeout(timer);
		const q = campo.value.trim();
		if (!q) { ultima = ''; esito = null; anno = ''; if (nuova !== null) { ricorda(false); } disegna(); return Promise.resolve(); }
		stato.textContent = articoli.length ? '' : 'Apro l’archivio…';
		return archivio().then(() => {
			if (campo.value.trim() !== q) { return; }
			ultima = q; esito = cerca(q, articoli);
			if (nuova !== null) { ricorda(nuova); }
			disegna();
		}).catch(() => {});
	}
	function daIndirizzo() { const p = new URLSearchParams(location.search); campo.value = p.get('q') || ''; anno = p.get(A.periodo) || ''; ordine = p.get('ordine') || ''; vai(null); }
	modulo.addEventListener('submit', (e) => { e.preventDefault(); vai(true); });
	campo.addEventListener('focus', () => { archivio().catch(() => {}); }, { once: true });
	campo.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => vai(false), 350); });
	const cliccabile = (e) => e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey;
	anni.forEach((a) => { a.setAttribute('data-casa', a.href); a.addEventListener('click', (e) => { if (ultima && cliccabile(e)) { e.preventDefault(); anno = a.getAttribute('data-anno'); ricorda(true); disegna(); } }); });
	ordini.addEventListener('click', (e) => { const a = e.target.closest('a'); if (a && cliccabile(e)) { e.preventDefault(); ordine = a.getAttribute('data-ordine'); ricorda(true); disegna(); } });
	qui.querySelectorAll('.esempi a').forEach((a) => { a.addEventListener('click', (e) => { if (cliccabile(e)) { e.preventDefault(); campo.value = new URL(a.href).searchParams.get('q'); vai(true); campo.focus(); } }); });
	window.addEventListener('popstate', daIndirizzo);
	daIndirizzo();
}());
