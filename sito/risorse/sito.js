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
	// il modulo si manda senza lasciare la pagina; se la piattaforma non risponde si dice come fare
	document.querySelectorAll('form.appuntamento').forEach(function (f) {
		var esito = f.querySelector('.modulo-esito'), invia = f.querySelector('[type=submit]');
		function dice(testo, male) { esito.textContent = testo; esito.classList.toggle('modulo-esito--male', !!male); }
		f.addEventListener('submit', function (e) {
			e.preventDefault();
			if (f.hasAttribute('data-anteprima')) { dice('Questa è un’anteprima: il modulo si attiva quando il sito viene pubblicato.'); return; }
			invia.disabled = true; dice('Invio in corso…');
			fetch(f.action, { method: 'POST', body: new URLSearchParams(new FormData(f)), headers: { Accept: 'application/json' } }).then(function (r) {
				return r.json().then(function (j) { if (!r.ok || !j.ok) { throw new Error(j.messaggio || ''); } return j; });
			}).then(function (j) { f.reset(); dice(j.messaggio || 'Richiesta inviata. Vi ricontatteremo al più presto.'); }).catch(function (x) {
				var nostro = x instanceof TypeError || x instanceof SyntaxError ? '' : x.message;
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
