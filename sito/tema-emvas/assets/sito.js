/* Menu sui telefoni, tendine da tastiera, filtri chiusi sugli schermi piccoli. Senza script il sito resta leggibile. */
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
	// i moduli del sito hanno la domanda scritta sopra il campo ma non collegata: la si dice ai lettori di schermo
	document.querySelectorAll('.modulo :is(input, select, textarea)').forEach(function (campo) {
		if (campo.type === 'hidden' || campo.type === 'submit' || campo.labels.length || campo.hasAttribute('aria-label')) { return; }
		var p = campo.closest('p'), prima = p && p.previousElementSibling;
		var testo = prima ? prima.textContent.trim() : campo.placeholder;
		if (testo) { campo.setAttribute('aria-label', testo.replace(/\s+/g, ' ')); }
	});
	if (window.matchMedia('(max-width: 999px)').matches) {
		document.querySelectorAll('.filtri .filtro[open]').forEach(function (d) { d.removeAttribute('open'); });
	}
}());
