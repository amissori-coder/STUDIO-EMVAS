/* Ricerca nelle circolari, tutta nel browser: nessun dato esce dal computer di chi cerca. */
(function () {
	var qui = document.getElementById('ricerca');
	if (!qui) { return; }
	var radice = new URL('..', document.currentScript.src).href;
	var file = location.protocol === 'file:';
	var campo = qui.querySelector('input[type=search]'), stato = qui.querySelector('.quanti'), elenco = qui.querySelector('.righe');
	var altri = qui.querySelector('.dopo-elenco'), modulo = qui.querySelector('form');
	var MESI = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];
	var trovati = [], mostrati = 0;
	var tutti = window.EMVAS.articoli, parole = window.EMVAS.parole.split(' '), dove = window.EMVAS.dove.split(',');
	/** Gli articoli con una parola che comincia così: { posizione: true }. */
	function conParola(x) {
		var esito = {};
		parole.forEach(function (p, i) {
			if (p.lastIndexOf(x, 0) !== 0) { return; }
			var n = 0;
			dove[i].split(' ').forEach(function (d) { n += parseInt(d, 36); esito[n] = true; });
		});
		return esito;
	}
	function piana(t) { return t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9%]+/g, ' ').trim(); }
	function nodo(tipo, classe, testo) { var n = document.createElement(tipo); if (classe) { n.className = classe; } if (testo) { n.textContent = testo; } return n; }
	function riga(a) {
		var d = a[2].split('-'), li = nodo('li', 'riga'), t = nodo('time'), centro = nodo('div'), h = nodo('h3'), l = nodo('a', '', a[1]);
		t.dateTime = a[2]; t.append(nodo('b', '', String(+d[2])), MESI[d[1] - 1] + ' ' + d[0]);
		l.href = radice + a[0] + '/' + (file ? 'index.html' : ''); h.append(l);
		centro.append(nodo('p', 'riga-sopra', a[3] + (a[4] ? ' · n. ' + a[4] : '')), h, nodo('p', '', a[6]));
		li.append(t, centro);
		if (a[5]) {
			var p = nodo('a', 'riga-pdf', 'PDF'); p.append(nodo('span', 'nascosto', ': ' + a[1]));
			p.href = (file ? 'https://www.emvas.it' : radice.replace(/\/$/, '')) + a[5]; p.target = '_blank'; p.rel = 'noopener'; li.append(p);
		}
		return li;
	}
	function mostra() {
		trovati.slice(mostrati, mostrati + 20).forEach(function (x) { elenco.append(riga(x[1])); });
		mostrati = Math.min(trovati.length, mostrati + 20);
		altri.hidden = mostrati >= trovati.length;
	}
	function cerca(q) {
		var termini = piana(q).split(' ').filter(Boolean), intera = piana(q);
		elenco.textContent = ''; mostrati = 0; trovati = [];
		if (!termini.length) { stato.textContent = ''; elenco.hidden = altri.hidden = true; return; }
		var nelTesto = termini.map(conParola);
		tutti.forEach(function (a, n) {
			var titolo = ' ' + piana(a[1]) + ' n' + a[4] + ' ' + a[4] + ' ' + a[2].slice(0, 4), breve = ' ' + piana(a[6]), punti = 0;
			for (var i = 0; i < termini.length; i++) {
				var x = ' ' + termini[i];
				if (titolo.indexOf(x) >= 0) { punti += 10; } else if (breve.indexOf(x) >= 0) { punti += 4; } else if (nelTesto[i][n]) { punti += 1; } else { return; }
			}
			if (termini.length > 1 && titolo.indexOf(' ' + intera) >= 0) { punti += 15; }
			trovati.push([punti, a]);
		});
		// a parità di pertinenza prima le più recenti: l'elenco è già in ordine di data
		trovati.sort(function (a, b) { return b[0] - a[0]; });
		stato.textContent = trovati.length ? (trovati.length === 1 ? '1 pubblicazione' : trovati.length + ' pubblicazioni') + ' per «' + q.trim() + '»' : 'Nessuna circolare per «' + q.trim() + '». Prova con una parola più breve o con la sigla del tributo.';
		elenco.hidden = !trovati.length;
		mostra();
	}
	function via() { var q = new URLSearchParams(location.search).get('q') || ''; campo.value = q; cerca(q); }
	altri.querySelector('button').addEventListener('click', function () { var n = mostrati; mostra(); var l = elenco.children[n]; if (l) { l.querySelector('h3 a').focus(); } });
	modulo.addEventListener('submit', function (e) { e.preventDefault(); history.pushState(null, '', '?q=' + encodeURIComponent(campo.value)); cerca(campo.value); });
	window.addEventListener('popstate', via);
	via();
}());
