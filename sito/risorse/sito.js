/* Menu sui telefoni, tendine da tastiera, modulo per l'appuntamento. Senza script il sito resta leggibile. */
(function () {
	var menu = document.getElementById('menu');
	var apri = document.querySelector('.apri-menu');
	function chiudiTendine(tranne) {
		document.querySelectorAll('.con-tendina.aperta').forEach(function (li) {
			if (li !== tranne) { li.classList.remove('aperta'); li.querySelector('button').setAttribute('aria-expanded', 'false'); }
		});
	}
	function menuAperto(si) {
		menu.classList.toggle('aperto', si);
		apri.setAttribute('aria-expanded', String(si));
	}
	if (menu && apri) {
		apri.addEventListener('click', function () { menuAperto(!menu.classList.contains('aperto')); });
		menu.addEventListener('click', function (e) { if (e.target.closest('a')) { menuAperto(false); } });
	}
	document.querySelectorAll('.con-tendina > button').forEach(function (b) {
		b.addEventListener('click', function () {
			var li = b.parentNode, si = !li.classList.contains('aperta');
			chiudiTendine(li);
			li.classList.toggle('aperta', si);
			b.setAttribute('aria-expanded', String(si));
		});
	});
	document.addEventListener('click', function (e) { if (!e.target.closest('.con-tendina')) { chiudiTendine(null); } });
	document.addEventListener('keydown', function (e) {
		if (e.key !== 'Escape') { return; }
		var aperta = document.querySelector('.con-tendina.aperta > button');
		chiudiTendine(null);
		if (aperta) { aperta.focus(); } else if (menu && menu.classList.contains('aperto')) { menuAperto(false); apri.focus(); }
	});
	// Il riquadro con tutte le notizie del giorno lo apre il foglio di stile, al passaggio del mouse; Esc lo chiude finché
	// il mouse non esce dalla striscia.
	(function () {
		var s = document.querySelector('.striscia');
		if (!s || !s.querySelector('.striscia-tutte')) { return; }
		document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && s.matches(':hover')) { s.classList.add('chiusa'); } });
		s.addEventListener('mouseleave', function () { s.classList.remove('chiusa'); });
	})();
	// Le notizie del giorno scorrono da sole. Si fermano al passaggio del mouse, con il pulsante (la scelta vale finché si resta
	// sul sito) e quando ci si arriva con la tastiera; per chi ha chiesto meno animazioni restano ferme.
	(function () {
		var s = document.querySelector('.striscia');
		if (!s || matchMedia('(prefers-reduced-motion: reduce)').matches) { return; }
		var finestra = s.querySelector('.striscia-finestra'), nastro = s.querySelector('.striscia-nastro'), lista = nastro.querySelector('ul'), ferma = s.querySelector('.striscia-ferma');
		function ricorda(v) { try { if (v === undefined) { return sessionStorage.getItem('striscia') === 'ferma'; } sessionStorage.setItem('striscia', v ? 'ferma' : ''); } catch (e) { /* navigazione privata */ } return false; }
		function fermata(si) { s.classList.toggle('ferma', si); ferma.querySelector('.nascosto').textContent = si ? 'Fai scorrere le notizie' : 'Ferma le notizie'; }
		// una seconda copia, muta per chi ascolta la pagina, chiude il giro senza salti
		var copia = lista.cloneNode(true);
		copia.setAttribute('aria-hidden', 'true');
		copia.querySelectorAll('a').forEach(function (a) { a.tabIndex = -1; });
		nastro.appendChild(copia);
		function parti() {
			nastro.style.animationDuration = Math.round(lista.offsetWidth / 55) + 's'; // sempre alla stessa velocità, poche o tante notizie
			s.classList.add('va');
			ferma.hidden = false;
			fermata(ricorda());
		}
		if (document.fonts && document.fonts.ready) { document.fonts.ready.then(parti); } else { parti(); }
		ferma.addEventListener('click', function () { var si = !s.classList.contains('ferma'); fermata(si); ricorda(si); });
		lista.addEventListener('focusin', function (e) {
			if (!e.target.matches(':focus-visible')) { return; }
			s.classList.add('da-tastiera');
			finestra.scrollLeft = e.target.parentNode.offsetLeft - lista.offsetLeft;
		});
		lista.addEventListener('focusout', function () { s.classList.remove('da-tastiera'); finestra.scrollLeft = 0; });
	})();
	// «Non sono un robot», senza servizi esterni: la piattaforma manda un calcolo (trovare il numero che, unito al sale,
	// dà quell'impronta SHA-256), il browser lo fa in meno di un secondo e rimanda il numero. I programmi che riempiono
	// i moduli senza un browser vero si fermano qui.
	var K = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
		0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
		0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
		0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
	var W = new Int32Array(64);
	/** SHA-256 di un testo breve (fino a 55 caratteri semplici), in esadecimale. Con «primo», se le prime otto cifre non coincidono risponde subito ''. */
	function impronta(testo, primo) {
		var n = testo.length, i, a, b, t1, t2;
		for (i = 0; i < 16; i++) { W[i] = 0; }
		for (i = 0; i < n; i++) { W[i >> 2] |= testo.charCodeAt(i) << (24 - (i & 3) * 8); }
		W[n >> 2] |= 0x80 << (24 - (n & 3) * 8); W[15] = n * 8;
		for (i = 16; i < 64; i++) { a = W[i - 15]; b = W[i - 2]; W[i] = (W[i - 16] + ((a >>> 7 | a << 25) ^ (a >>> 18 | a << 14) ^ (a >>> 3)) + W[i - 7] + ((b >>> 17 | b << 15) ^ (b >>> 19 | b << 13) ^ (b >>> 10))) | 0; }
		var A = 0x6a09e667, B = 0xbb67ae85 | 0, C = 0x3c6ef372, D = 0xa54ff53a | 0, E = 0x510e527f, F = 0x9b05688c | 0, G = 0x1f83d9ab, H = 0x5be0cd19;
		for (i = 0; i < 64; i++) {
			t1 = (H + ((E >>> 6 | E << 26) ^ (E >>> 11 | E << 21) ^ (E >>> 25 | E << 7)) + ((E & F) ^ (~E & G)) + K[i] + W[i]) | 0;
			t2 = (((A >>> 2 | A << 30) ^ (A >>> 13 | A << 19) ^ (A >>> 22 | A << 10)) + ((A & B) ^ (A & C) ^ (B & C))) | 0;
			H = G; G = F; F = E; E = (D + t1) | 0; D = C; C = B; B = A; A = (t1 + t2) | 0;
		}
		if (primo !== undefined && ((0x6a09e667 + A) | 0) !== primo) { return ''; }
		return [0x6a09e667 + A, 0xbb67ae85 + B, 0x3c6ef372 + C, 0xa54ff53a + D, 0x510e527f + E, 0x9b05688c + F, 0x1f83d9ab + G, 0x5be0cd19 + H].map(function (x) { return ((x >>> 0) + 0x100000000).toString(16).slice(1); }).join('');
	}
	/** Il numero che risolve la prova; a pezzi, perché la pagina resti viva mentre conta. */
	function risolvi(s) {
		return new Promise(function (fatto, errore) {
			var primo = parseInt(s.traguardo.slice(0, 8), 16) | 0, n = 0;
			(function pezzo() {
				for (var fine = Math.min(n + 20000, s.massimo); n < fine; n++) { if (impronta(s.sale + n, primo) === s.traguardo) { fatto(String(n)); return; } }
				if (n >= s.massimo) { errore(new Error('')); } else { setTimeout(pezzo, 0); }
			})();
		});
	}
	// il modulo si manda senza lasciare la pagina; se la piattaforma non risponde si dice come fare
	document.querySelectorAll('form.appuntamento').forEach(function (f) {
		var esito = f.querySelector('.modulo-esito'), invia = f.querySelector('[type=submit]'), casella = f.querySelector('[name=umano]'), stato = f.querySelector('.robot-stato'), prova = null;
		function dice(testo, male) { esito.textContent = testo; esito.classList.toggle('modulo-esito--male', !!male); }
		function diceRobot(testo, fatto) { stato.textContent = testo; stato.classList.toggle('robot-stato--fatto', !!fatto); }
		function azzera() { prova = null; casella.checked = false; f.elements.sfida.value = ''; f.elements.sfida_numero.value = ''; diceRobot(''); }
		// la prova vale dieci minuti e una richiesta: superata una volta, si riusa finché la piattaforma non l'ha consumata
		function supera() {
			if (prova && prova.scade > Date.now()) { return prova.promessa; }
			diceRobot('Verifica in corso…');
			var p = { scade: Date.now() + 9 * 60000 };
			p.promessa = fetch(f.action + '/sfida', { headers: { Accept: 'application/json' } }).then(function (r) { return r.json(); }).then(function (s) {
				if (!s.ok) { throw new Error(s.messaggio || ''); }
				return risolvi(s).then(function (n) { if (prova === p) { f.elements.sfida.value = s.codice; f.elements.sfida_numero.value = n; diceRobot('Verifica riuscita', true); } });
			});
			p.promessa.catch(function () { if (prova === p) { azzera(); diceRobot('Verifica non riuscita: riprovate fra poco.'); } });
			prova = p;
			return p.promessa;
		}
		casella.addEventListener('change', function () {
			if (f.hasAttribute('data-anteprima')) { return; }
			if (casella.checked) { supera().catch(function () {}); } else { azzera(); }
		});
		f.addEventListener('submit', function (e) {
			e.preventDefault();
			if (f.hasAttribute('data-anteprima')) { dice('Questa è un’anteprima: il modulo si attiva quando il sito viene pubblicato.'); return; }
			invia.disabled = true; dice('Invio in corso…');
			supera().then(function () {
				return fetch(f.action, { method: 'POST', body: new URLSearchParams(new FormData(f)), headers: { Accept: 'application/json' } });
			}).then(function (r) {
				return r.json().then(function (j) { if (!r.ok || !j.ok) { throw new Error(j.messaggio || ''); } return j; });
			}).then(function (j) { f.reset(); azzera(); dice(j.messaggio || 'Richiesta inviata. Vi ricontatteremo al più presto.'); }).catch(function (x) {
				var nostro = x instanceof TypeError || x instanceof SyntaxError ? '' : x.message;
				// se la piattaforma non riconosce la prova (scaduta, già usata) va rifatta: si toglie la spunta
				if (/robot/i.test(nostro)) { azzera(); }
				dice(nostro || 'Non siamo riusciti a inviare la richiesta. Telefonate allo ' + esito.getAttribute('data-telefono') + '.', true);
			}).then(function () { invia.disabled = false; });
		});
	});
	// i bandi: la scelta per regione, tipo di agevolazione e finalità. L'indirizzo segue la scelta (?regione=Lazio&tipologia=voucher),
	// così un collegamento copiato riapre lo stesso elenco. Senza JavaScript la pagina mostra tutti i bandi.
	var bandi = document.getElementById('bandi'), filtri = bandi && bandi.querySelector('.bandi-filtri');
	if (filtri) {
		var campi = filtri.elements, righe = Array.prototype.slice.call(bandi.querySelectorAll('.bando')), togli = filtri.querySelector('[type=reset]');
		var statoBandi = bandi.querySelector('.bandi-stato'), vuoto = bandi.querySelector('.bandi-vuoto'), chiusi = bandi.querySelector('.bandi-chiusi');
		var mostraBandi = function (scrivi) {
			var r = campi.regione.value, t = campi.tipologia.value, f = campi.finalita.value, scelti = r || t || f, visti = 0;
			righe.forEach(function (li) {
				var sua = li.getAttribute('data-regione'), solo = li.getAttribute('data-solo');
				// chi sceglie una regione vede i bandi di quella regione e quelli nazionali che lì si possono chiedere
				var ok = (!r || sua === r || (r !== 'Nazionale' && sua === 'Nazionale' && (!solo || solo.split('|').indexOf(r) >= 0))) &&
					(!t || li.getAttribute('data-tipologie').split(' ').indexOf(t) >= 0) && (!f || li.getAttribute('data-finalita').split(' ').indexOf(f) >= 0);
				li.hidden = !ok;
				if (ok && !li.closest('.bandi-chiusi')) { visti++; }
			});
			Array.prototype.forEach.call(bandi.querySelectorAll('.bandi-gruppo'), function (g) {
				var n = g.querySelectorAll('.bando:not([hidden])').length;
				g.hidden = !n; g.querySelector('h2 span').textContent = n;
			});
			var conChiusi = chiusi && !chiusi.hidden;
			statoBandi.textContent = scelti ? (visti === 1 ? '1 bando aperto o in arrivo' : visti + ' bandi aperti o in arrivo') + ' per la vostra scelta' : '';
			vuoto.hidden = visti > 0 || conChiusi; togli.hidden = !scelti;
			if (scrivi) {
				var p = new URLSearchParams();
				if (r) { p.set('regione', r); } if (t) { p.set('tipologia', t); } if (f) { p.set('finalita', f); }
				history.replaceState(null, '', location.pathname + (p.toString() ? '?' + p : '') + location.hash);
			}
		};
		var chiesti = new URLSearchParams(location.search);
		['regione', 'tipologia', 'finalita'].forEach(function (k) {
			var v = chiesti.get(k), c = campi[k];
			if (v && Array.prototype.some.call(c.options, function (o) { return o.value === v; })) { c.value = v; }
		});
		filtri.hidden = false;
		filtri.addEventListener('change', function () { mostraBandi(true); });
		filtri.addEventListener('reset', function () { setTimeout(function () { mostraBandi(true); }); });
		filtri.addEventListener('submit', function (e) { e.preventDefault(); });
		mostraBandi(false);
	}
	// gli indirizzi di ricerca del vecchio sito
	var vecchia = new URLSearchParams(location.search).get('s'), cerca = document.querySelector('form.cerca');
	if (vecchia && cerca) { location.replace(cerca.action + '?q=' + encodeURIComponent(vecchia)); }
	// una circolare aperta dai risultati della ricerca: il motore evidenzia le parole cercate
	if (new URLSearchParams(location.search).get('q') && document.querySelector('.articolo-testo')) {
		var motore = document.createElement('script');
		motore.src = document.querySelector('script[src*="sito.js"]').src.replace('sito.js', 'cerca.js');
		document.head.append(motore);
	}
	// Podcast: il lettore. Senza questo script restano i comandi del browser; qui diventano quelli del sito: avvio e
	// pausa, posizione, quindici secondi indietro, velocità. L'audio si scarica solo quando si preme «Ascolta».
	var VELOCITA = [1, 1.25, 1.5, 2];
	function minuti(s) {
		s = Math.max(0, Math.floor(s));
		var h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, r = s % 60;
		return (h ? h + ':' + (m < 10 ? '0' : '') : '') + m + ':' + (r < 10 ? '0' : '') + r;
	}
	document.querySelectorAll('[data-lettore]').forEach(function (casa) {
		var audio = casa.querySelector('audio');
		if (!audio || !audio.canPlayType || !audio.canPlayType('audio/mpeg')) { return; }
		var durata = Number(casa.getAttribute('data-durata')) || 0, titolo = casa.getAttribute('data-titolo') || 'la puntata', daFare = null, passo = 0;
		var comandi = document.createElement('div');
		comandi.className = 'lettore-comandi';
		comandi.innerHTML = '<button type="button" class="lettore-via"><svg class="parti" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.2v13.6L19 12z"/></svg><svg class="ferma" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3.6v14H7zM13.4 5H17v14h-3.6z"/></svg></button>' +
			'<div class="lettore-corsa"><input type="range" min="0" step="1" value="0"><p class="lettore-tempi"><span class="lettore-ora">0:00</span><span class="lettore-fine"></span></p></div>' +
			'<button type="button" class="lettore-indietro" aria-label="Indietro di 15 secondi">−15</button><button type="button" class="lettore-passo"></button>';
		var via = comandi.querySelector('.lettore-via'), corsa = comandi.querySelector('input'), ora = comandi.querySelector('.lettore-ora'), fine = comandi.querySelector('.lettore-fine'), veloce = comandi.querySelector('.lettore-passo'), sotto = casa.querySelector('.lettore-sotto');
		function segna(t) {
			corsa.value = t; ora.textContent = minuti(t);
			corsa.style.setProperty('--fatto', (durata ? Math.min(100, t / durata * 100) : 0) + '%');
			corsa.setAttribute('aria-valuetext', minuti(t) + ' di ' + minuti(durata));
		}
		function lunga(d) { durata = d; corsa.max = Math.floor(d); fine.textContent = minuti(d); }
		function stato() {
			var inAscolto = !audio.paused && !audio.ended;
			casa.classList.toggle('in-ascolto', inAscolto);
			via.setAttribute('aria-label', (inAscolto ? 'Pausa: ' : 'Ascolta: ') + titolo);
		}
		function velocita() { veloce.textContent = String(VELOCITA[passo]).replace('.', ',') + '×'; veloce.setAttribute('aria-label', 'Velocità di ascolto: ' + (passo ? String(VELOCITA[passo]).replace('.', ',') + ' volte' : 'normale') + '. Premere per cambiarla'); }
		corsa.setAttribute('aria-label', 'Posizione nella puntata');
		lunga(durata); segna(0); stato(); velocita();
		audio.removeAttribute('controls');
		casa.insertBefore(comandi, audio);
		casa.classList.add('lettore--pronto');
		via.addEventListener('click', function () {
			if (!audio.paused) { audio.pause(); return; }
			document.querySelectorAll('[data-lettore] audio').forEach(function (a) { if (a !== audio) { a.pause(); } });
			var parte = audio.play();
			if (parte && parte.catch) { parte.catch(function () { stato(); }); }
		});
		corsa.addEventListener('input', function () {
			var t = Number(corsa.value);
			segna(t);
			if (audio.readyState > 0) { audio.currentTime = t; } else { daFare = t; }
		});
		comandi.querySelector('.lettore-indietro').addEventListener('click', function () {
			var t = Math.max(0, (audio.readyState > 0 ? audio.currentTime : Number(corsa.value)) - 15);
			segna(t);
			if (audio.readyState > 0) { audio.currentTime = t; } else { daFare = t; }
		});
		veloce.addEventListener('click', function () { passo = (passo + 1) % VELOCITA.length; audio.playbackRate = VELOCITA[passo]; velocita(); });
		audio.addEventListener('loadedmetadata', function () {
			if (isFinite(audio.duration) && audio.duration > 0) { lunga(audio.duration); }
			audio.playbackRate = VELOCITA[passo];
			if (daFare !== null) { audio.currentTime = daFare; daFare = null; }
		});
		audio.addEventListener('timeupdate', function () { if (daFare === null) { segna(audio.currentTime); } });
		['play', 'playing', 'pause', 'ended'].forEach(function (e) { audio.addEventListener(e, stato); });
		audio.addEventListener('error', function () {
			stato();
			if (sotto && !sotto.querySelector('.lettore-guasto')) { var g = document.createElement('span'); g.className = 'lettore-guasto'; g.setAttribute('role', 'alert'); g.textContent = 'L’audio non si è caricato: riprovare tra poco. '; sotto.prepend(g); }
		});
	});
	// l'indirizzo del podcast da incollare nelle app
	document.querySelectorAll('[data-copia]').forEach(function (b) {
		if (!navigator.clipboard) { return; }
		b.hidden = false;
		b.addEventListener('click', function () {
			navigator.clipboard.writeText(b.getAttribute('data-copia')).then(function () { b.textContent = 'Copiato'; setTimeout(function () { b.textContent = 'Copia'; }, 2500); });
		});
	});
	// quanto tempo assorbe oggi un processo
	document.querySelectorAll('form.conto').forEach(function (f) {
		var esito = f.querySelector('output');
		function numero(n) { return n.toLocaleString('it-IT', { maximumFractionDigits: n < 10 ? 1 : 0 }); }
		f.addEventListener('submit', function (e) { e.preventDefault(); });
		f.addEventListener('input', function () {
			var ore = f.elements.volte.value * f.elements.minuti.value / 60;
			if (!(ore > 0)) { esito.textContent = 'Inserite due numeri maggiori di zero.'; return; }
			var b = document.createElement('b');
			b.textContent = numero(ore) + (ore === 1 ? ' ora al mese' : ' ore al mese');
			esito.replaceChildren(b, ', ' + numero(ore * 12 / 8) + ' giornate di lavoro l’anno');
		});
	});
}());
