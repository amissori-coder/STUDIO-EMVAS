// Le pagine del sito. Ogni funzione restituisce HTML; gli indirizzi si scrivono dalla radice («/circolari/») e
// genera.mjs li rende relativi alla pagina.

export const PER_PAGINA = 20;
const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];

export const e = (t) => String(t ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const numero = (n) => n.toLocaleString("it-IT", { useGrouping: "always" });

/** «breve» = dic 2026, «mese» = dicembre 2026, altrimenti 20 dicembre 2026. */
export function data(iso, forma) {
	const [a, m, g] = iso.slice(0, 10).split("-").map(Number);
	if (forma === "breve") return `${MESI[m - 1].slice(0, 3)} ${a}`;
	return `${forma === "mese" ? "" : `${g === 1 ? "1°" : g} `}${MESI[m - 1]} ${a}`;
}

const ICONE = {
	cerca: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
	giu: '<path d="m6 9 6 6 6-6"/>',
	freccia: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
	indietro: '<path d="M19 12H5m6 6-6-6 6-6"/>',
	pdf: '<path d="M14 3H6v18h12V7z"/><path d="M14 3v4h4M9 13h6M9 17h4"/>',
	scarica: '<path d="M12 4v11m-5-5 5 5 5-5M5 20h14"/>',
};
const icona = (n) => `<svg class="icona" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">${ICONE[n]}</svg>`;

const se = (cosa, html) => (cosa ? html : "");
const mappa = (elenco, f) => elenco.map(f).join("");
const attiva = (si, valore = "true") => (si ? ` aria-current="${valore}"` : "");
export const indirizzoCategoria = (slug) => `/category/${slug}/`;
export const telefono = (s) => `tel:+39${s.telefono.replace(/\D/g, "")}`;

// ---------------------------------------------------------------------------
// Cornice
// ---------------------------------------------------------------------------
/** L'intera pagina. p: { percorso, titolo, descrizione, sezione, tipo, dati (JSON-LD), testa (HTML in più), indicizza } */
export function cornice(sito, p, corpo) {
	const s = sito.studio;
	const assoluto = s.indirizzoSito + p.percorso;
	const titolo = p.percorso === "/" ? "Emvas – Commercialisti, consulenti del lavoro e avvocati a Roma" : `${p.titolo} – Emvas`;
	const indicizza = sito.pubblicato && p.indicizza !== false;
	return `<!doctype html>
<html lang="it-IT">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${e(titolo)}</title>
${se(p.descrizione, `<meta name="description" content="${e(p.descrizione)}">\n`)}${indicizza ? `<link rel="canonical" href="${e(assoluto)}">` : '<meta name="robots" content="noindex">'}
<meta property="og:type" content="${p.tipo ?? "website"}">
<meta property="og:site_name" content="Emvas">
<meta property="og:locale" content="it_IT">
<meta property="og:title" content="${e(p.titolo)}">
${se(p.descrizione, `<meta property="og:description" content="${e(p.descrizione)}">\n`)}<meta property="og:url" content="${e(assoluto)}">
<meta property="og:image" content="${s.indirizzoSito}/risorse/img/condivisione.jpg">
<meta name="theme-color" content="#05203d">
<link rel="icon" href="/risorse/img/icona.svg" type="image/svg+xml">
${se(!sito.anteprima, `<link rel="preload" href="/risorse/font/montserrat-latin.woff2" as="font" type="font/woff2" crossorigin>`)}
<link rel="stylesheet" href="/risorse/sito.css?v=${sito.versione}">
<link rel="alternate" type="application/rss+xml" title="Emvas, circolari" href="/feed.xml">
${mappa(p.dati ?? [], (d) => `<script type="application/ld+json">${JSON.stringify(d).replace(/</g, "\\u003c")}</script>\n`)}<script src="/risorse/sito.js?v=${sito.versione}" defer></script>
</head>
<body>
<a class="salta" href="#contenuto">Vai al contenuto</a>
<section class="barra" aria-label="Recapiti">
	<div class="largo">
		<p>Società tra professionisti: legale, fiscale e lavoro</p>
		<ul>
			<li class="barra-orari">${e(s.orari)}</li>
			<li><a href="${telefono(s)}">${e(s.telefono)}</a></li>
			${se(s.linkedin, `<li><a href="${e(s.linkedin)}" rel="noopener">LinkedIn</a></li>`)}
			${se(s.areaClienti, `<li><a href="${e(s.areaClienti)}">Area clienti</a></li>`)}
		</ul>
	</div>
</section>
<header class="testata">
	<div class="largo">
		<a class="logo" href="/"><img src="/risorse/img/logo.png" width="432" height="117" alt="Emvas, pagina iniziale"></a>
		<button class="apri-menu" type="button" aria-expanded="false" aria-controls="menu"><span></span><span></span><b class="nascosto">Menu</b></button>
		<nav id="menu" class="menu" aria-label="Principale">
			<ul>
				<li><a href="/la-societa/"${attiva(p.sezione === "societa")}>La società</a></li>
				<li><a href="/i-professionisti/"${attiva(p.sezione === "persone")}>Professionisti</a></li>
				<li class="con-tendina">
					<a href="/servizi/"${attiva(p.sezione === "servizi")}>Servizi</a>
					<button type="button" aria-expanded="false" aria-controls="tendina-servizi">${icona("giu")}<span class="nascosto">Elenco dei servizi</span></button>
					<ul id="tendina-servizi" class="tendina">${mappa(sito.servizi, (x) => `<li><a href="${x.indirizzo}">${e(x.titolo)}</a></li>`)}</ul>
				</li>
				<li class="con-tendina">
					<a href="/circolari/"${attiva(p.sezione === "circolari")}>Circolari</a>
					<button type="button" aria-expanded="false" aria-controls="tendina-circolari">${icona("giu")}<span class="nascosto">Argomenti delle circolari</span></button>
					<ul id="tendina-circolari" class="tendina"><li><a href="/circolari/">Tutte le pubblicazioni</a></li>${mappa(sito.categorie, (c) => `<li><a href="${indirizzoCategoria(c.slug)}">${e(c.nome)}</a></li>`)}</ul>
				</li>
				<li><a href="/contattaci/"${attiva(p.sezione === "contatti")}>Contatti</a></li>
			</ul>
			<a class="bottone" href="/#appuntamento">Richiedi un appuntamento</a>
		</nav>
	</div>
</header>
<main id="contenuto">
${corpo}
</main>
${piede(sito)}
</body>
</html>
`;
}

function piede(sito) {
	const s = sito.studio;
	return `<footer class="piede">
	${se(
		s.moduloIscrizione,
		`<div class="largo piede-notizie">
		<div>
			<h2>La nostra newsletter</h2>
			<p>Le circolari di studio nella tua casella di posta. Dopo l’iscrizione ricevi un’email per confermare.</p>
		</div>
		<form class="newsletter" action="${e(s.moduloIscrizione)}" method="post">
			<label for="piede-email">Il tuo indirizzo email</label>
			<input id="piede-email" type="email" name="email" placeholder="Il tuo indirizzo email" autocomplete="email" maxlength="254" required>
			<input type="text" name="azienda_web" tabindex="-1" autocomplete="off" aria-hidden="true" class="trappola">
			<input type="submit" value="Iscriviti">
		</form>
	</div>`,
	)}
	<div class="largo piede-colonne">
		<div class="piede-studio">
			<img src="/risorse/img/logo-bianco.png" width="432" height="117" alt="Emvas" loading="lazy">
			<p>Un unico interlocutore, per progettare l’azienda del futuro ed iniziare a realizzarla a partire da oggi, per gestire efficientemente i processi quotidiani con nuove energie da dedicare al core business.</p>
		</div>
		<nav aria-label="Lo studio">
			<h2>Lo studio</h2>
			<ul>
				<li><a href="/la-societa/">La società</a></li>
				<li><a href="/i-professionisti/">I professionisti</a></li>
				<li><a href="/circolari/">Circolari</a></li>
				<li><a href="/contattaci/">Contatti</a></li>
			</ul>
		</nav>
		<nav aria-label="Servizi">
			<h2>Servizi</h2>
			<ul>${mappa(sito.servizi, (x) => `<li><a href="${x.indirizzo}">${e(x.titolo)}</a></li>`)}</ul>
		</nav>
		<div>
			<h2>Contatti</h2>
			<address>
				${e(s.nome)}<br>${e(s.via)}<br>${e(s.cap)} ${e(s.citta)}<br>
				<a href="${telefono(s)}">${e(s.telefono)}</a>
				${se(s.email, `<br><a href="mailto:${e(s.email)}">${e(s.email)}</a>`)}
				${se(s.linkedin, `<br><a href="${e(s.linkedin)}" rel="noopener">LinkedIn</a>`)}
			</address>
		</div>
	</div>
	<div class="largo piede-fondo">
		<p>© ${sito.oggi.slice(0, 4)} ${e(s.nome)}${se(s.datiSocietari, ` · ${e(s.datiSocietari)}`)}${se(s.creditoFoto, ` · ${e(s.creditoFoto)}`)}</p>
		<ul>
			<li><a href="/termini-duso-emvas-stp-s-r-l/">Privacy e termini d’uso</a></li>
			<li><a href="/cookie-policy/">Cookie policy</a></li>
		</ul>
	</div>
</footer>`;
}

/** La fascia blu in cima alle pagine interne. */
function testa({ percorso = [], titolo, testo }) {
	return `<section class="testa">
	<div class="largo">
		<nav class="percorso" aria-label="Percorso"><a href="/">Home</a>${mappa(percorso, ([n, u]) => `<a href="${u}">${e(n)}</a>`)}</nav>
		<h1>${e(titolo)}</h1>
		${se(testo, `<p class="testa-testo">${e(testo)}</p>`)}
	</div>
</section>`;
}

// ---------------------------------------------------------------------------
// Pezzi comuni
// ---------------------------------------------------------------------------
const cerca = (id) => `<form class="cerca" role="search" method="get" action="/cerca/">
	<label class="nascosto" for="${id}">Cerca nelle circolari</label>
	<input id="${id}" type="search" name="q" placeholder="Cerca: IMU, acconto IVA, omaggi…" required>
	<button type="submit">${icona("cerca")}<span class="nascosto">Cerca</span></button>
</form>`;

/** Una circolare in elenco. La ricerca nel browser disegna la stessa riga (risorse/cerca.js). */
function riga(a, sito) {
	const pdf = a.pdf[0];
	return `<li class="riga">
	<time datetime="${a.data.slice(0, 10)}"><b>${Number(a.data.slice(8, 10))}</b>${data(a.data, "breve")}</time>
	<div>
		<p class="riga-sopra">${e(sito.nomeCategoria[a.categorie[0]])}${se(a.numero, ` · n. ${a.numero}`)}</p>
		<h3><a href="${a.indirizzo}">${e(a.titolo)}</a></h3>
		<p>${e(a.riassunto)}</p>
	</div>
	${se(pdf, pdf && `<a class="riga-pdf" href="${e(pdf.indirizzo)}" target="_blank" rel="noopener">${icona("pdf")}PDF<span class="nascosto">: ${e(a.titolo)}</span></a>`)}
</li>`;
}

const ritratto = (x, alt = "", pigro = true) => `<img class="ritratto-chiaro" src="/risorse/img/persone/${x.slug}.jpg" width="${x.misure[0]}" height="${x.misure[1]}" alt="${e(alt)}"${pigro ? ' loading="lazy"' : ""}>`;

const persone = (sito, escluso) => `<ul class="persone">${mappa(
	sito.persone.filter((x) => x !== escluso),
	(x) => `<li><a href="${x.indirizzo}">${ritratto(x)}<h3>${e(x.titolo)}</h3><p>${e(x.qualifica)}</p><span class="rimando">Profilo</span></a></li>`,
)}</ul>`;

function recapiti(s) {
	const posta = (nome, v) => se(v, `<div><dt>${nome}</dt><dd><a href="mailto:${e(v)}">${e(v)}</a></dd></div>`);
	const dove = `${s.via}, ${s.cap} ${s.citta}`;
	return `<dl class="recapiti">
	<div><dt>Sede</dt><dd>${e(s.nome)}<br>${e(dove)}<br><a class="rimando" href="https://www.google.com/maps/search/?api=1&amp;query=${encodeURIComponent(`Emvas, ${dove}`)}" rel="noopener" target="_blank">Apri la mappa</a></dd></div>
	<div><dt>Telefono</dt><dd><a href="${telefono(s)}">${e(s.telefono)}</a></dd></div>
	<div><dt>Orari</dt><dd>${e(s.orari)}</dd></div>
	${posta("Email", s.email)}${posta("PEC", s.pec)}
</dl>`;
}

/** Il modulo per l'appuntamento: arriva alla piattaforma dello studio. Senza l'indirizzo restano telefono ed email. */
function modulo(sito) {
	const s = sito.studio;
	if (!s.moduloAppuntamento) {
		return `<p>Chiamaci allo <a class="rimando" href="${telefono(s)}">${e(s.telefono)}</a>, ${e(s.orari.toLowerCase())}.</p>${se(s.email, `<p>Oppure scrivi a <a class="rimando" href="mailto:${e(s.email)}">${e(s.email)}</a>.</p>`)}`;
	}
	return `<form class="appuntamento" action="${e(s.moduloAppuntamento)}" method="post"${sito.pubblicato ? "" : " data-anteprima"}>
	<label for="m-nome">Nome e cognome</label>
	<input id="m-nome" name="nome" type="text" autocomplete="name" maxlength="120" required>
	<label for="m-tema">Mi piacerebbe parlare di</label>
	<select id="m-tema" name="argomento"><option>Fiscale</option><option>Lavoro</option><option>Legale</option><option>Altro</option></select>
	<label for="m-telefono">Numero di telefono</label>
	<input id="m-telefono" name="telefono" type="tel" autocomplete="tel" maxlength="40" required>
	<label for="m-email">Email <span class="hint">facoltativa</span></label>
	<input id="m-email" name="email" type="email" autocomplete="email" maxlength="254">
	<input type="text" name="azienda_web" tabindex="-1" autocomplete="off" aria-hidden="true" class="trappola">
	<p class="modulo-nota">Useremo questi dati solo per ricontattarti. <a class="rimando" href="/termini-duso-emvas-stp-s-r-l/">Privacy</a></p>
	<input type="submit" value="Invia">
	<p class="modulo-esito" role="status" data-telefono="${e(s.telefono)}"></p>
</form>`;
}

// ---------------------------------------------------------------------------
// Pagine
// ---------------------------------------------------------------------------
export function home(sito) {
	const s = sito.studio, a = s.apertura;
	const titolo = e(a.titolo).replace(e(a.risalto), `<em>${e(a.risalto)}</em>`);
	return `<section class="apertura">
	<div class="largo">
		<div class="apertura-testo">
			<p class="sopra">Società tra professionisti</p>
			<h1>${titolo}</h1>
			<p class="motto">${e(a.motto)}</p>
			<p class="apertura-sommario">${e(a.testo)}</p>
			<p class="bottoni"><a class="bottone bottone--bianco" href="#appuntamento">Richiedi un appuntamento</a> <a class="bottone bottone--filo" href="/circolari/">Leggi le circolari</a></p>
		</div>
		<ul class="volti">${mappa(sito.persone.slice(0, 4), (x) => `<li><a href="${x.indirizzo}">${ritratto(x, "", false)}<span><b>${e(x.titolo)}</b>${e(x.qualifica)}</span></a></li>`)}</ul>
	</div>
</section>
<div class="largo">
	<ul class="cifre">${mappa([...s.cifre, [numero(sito.articoli.length), "Circolari e approfondimenti"]], ([n, t]) => `<li><b>${e(n)}</b>${e(t)}</li>`)}</ul>
</div>
<section class="sezione" id="circolari">
	<div class="largo due-colonne due-colonne--elenco">
		<div class="fissa">
			<p class="sopra">Aggiornamento professionale</p>
			<h2>Le ultime <em>circolari</em></h2>
			<p>Ogni settimana le novità fiscali, del lavoro e di finanza agevolata spiegate dallo studio, con la circolare completa in PDF.</p>
			${cerca("cerca-home")}
			<ul class="argomenti">${mappa(sito.categorie.slice(0, 6), (c) => `<li><a href="${indirizzoCategoria(c.slug)}">${e(c.nome)} <span>${c.quanti}</span></a></li>`)}</ul>
		</div>
		<div>
			<ul class="righe">${mappa(sito.articoli.slice(0, 6), (x) => riga(x, sito))}</ul>
			<p class="dopo-elenco"><a class="rimando" href="/circolari/">Tutte le circolari</a></p>
		</div>
	</div>
</section>
<section class="sezione sezione--tenue" id="servizi">
	<div class="largo">
		<div class="intestazione">
			<div><p class="sopra">I servizi</p><h2>Legale, fisco e lavoro<br>con un <em>unico referente</em></h2></div>
			<p class="dichiarazione">Ogni incarico ha una propria specificità, e ad ognuno dedichiamo un team composto dai professionisti più adatti.</p>
		</div>
		${grigliaServizi(sito, "h3", "Il primo colloquio è gratuito")}
	</div>
</section>
<section class="sezione" id="societa">
	<div class="largo due-colonne">
		<div>
			<p class="sopra">La società</p>
			<h2>Quattro professionisti, <em>una squadra</em></h2>
			<div class="dichiarazione">${sito.societa.paragrafi[0] ?? ""}</div>
			${sito.societa.paragrafi[1] ?? ""}
			<p><a class="rimando" href="/la-societa/">Conosci la società</a></p>
			<ul class="punti">${mappa(s.perche, ([t, x]) => `<li><h3>${e(t)}</h3><p>${e(x)}</p></li>`)}</ul>
		</div>
		<figure class="foto-taglio"><img src="/risorse/img/legale.jpg" width="1000" height="1200" alt="Un professionista dello studio consulta un codice" loading="lazy"></figure>
	</div>
</section>
<section class="sezione sezione--tenue" id="domande">
	<div class="largo due-colonne due-colonne--domande">
		<div><p class="sopra">Domande frequenti</p><h2>Prima di <em>iniziare</em></h2></div>
		<div class="domande">${mappa(s.domande, ([d, r]) => `<details><summary>${e(d)}</summary><p>${e(r)}</p></details>`)}</div>
	</div>
</section>
<section class="contatti" id="appuntamento">
	<div class="largo due-colonne">
		<div>
			<p class="sopra">Contatti</p>
			<h2>Richiedi un <em>appuntamento</em></h2>
			<p>Ti piacerebbe parlare con uno dei nostri esperti? ${s.moduloAppuntamento ? "Compila il modulo e sarai ricontattato al più presto. Altrimenti chiamaci" : "Chiamaci"} allo <a href="${telefono(s)}">${e(s.telefono)}</a>.</p>
			${recapiti(s)}
		</div>
		<div class="riquadro modulo">${modulo(sito)}</div>
	</div>
</section>`;
}

const grigliaServizi = (sito, h, invito) => `<ul class="griglia-servizi">${mappa(
	sito.servizi,
	(x, i) => `<li><a href="${x.indirizzo}"><span class="numero">${String(i + 1).padStart(2, "0")}</span><${h}>${e(x.titolo)}</${h}><p>${e(x.breve)}</p></a></li>`,
)}<li class="servizio-blu"><a href="/#appuntamento"><${h}>${invito}</${h}><p>Saremo lieti di ascoltarvi, offrirvi un parere e consigliarvi in via preliminare.</p><span class="rimando">Richiedi un appuntamento</span></a></li></ul>`;

export const servizi = (sito) => `${testa({ titolo: "Servizi", testo: "L’unico referente dei servizi professionali di natura legale, fiscale e del lavoro." })}
<section class="sezione"><div class="largo">${grigliaServizi(sito, "h2", "Non sai da dove partire?")}</div></section>`;

const FOTO = { legal: "legale.jpg", tax: "studio.jpg", job: "lavoro.jpg" };
export function servizio(x, sito) {
	const semplici = !x.voci[0]?.titolo;
	return `${testa({ percorso: [["Servizi", "/servizi/"]], titolo: x.titolo })}
<section class="sezione">
	<div class="largo due-colonne due-colonne--servizio">
		<div>
			${se(x.apertura, `<div class="dichiarazione">${x.apertura}</div>`)}
			<ul class="voci${semplici ? " voci--semplici" : ""}">${mappa(x.voci, (v) => `<li>${se(v.titolo, `<h2>${v.titolo}</h2>`)}<div>${v.testo}</div></li>`)}</ul>
		</div>
		<div class="servizio-lato">
			${se(FOTO[x.slug], `<figure class="foto-taglio"><img src="/risorse/img/${FOTO[x.slug]}" width="1000" height="1200" alt="" loading="lazy"></figure>`)}
			<div class="lato-contatto">
				<h2>Parliamone</h2>
				<p>Il primo colloquio serve a capire la situazione e a consigliarvi in via preliminare.</p>
				<a class="bottone" href="/#appuntamento">Richiedi un appuntamento</a>
			</div>
			<nav class="indice" aria-labelledby="altri-servizi">
				<h2 id="altri-servizi">Gli altri servizi</h2>
				<ul>${mappa(sito.servizi.filter((y) => y !== x), (y) => `<li><a href="${y.indirizzo}">${e(y.titolo)}</a></li>`)}</ul>
			</nav>
		</div>
	</div>
</section>`;
}

export const professionisti = (sito) => `${testa({ titolo: "I professionisti", testo: "Commercialisti, consulenti del lavoro e avvocati, iscritti ai propri albi, che lavorano insieme su ogni incarico." })}
<section class="sezione"><div class="largo">${persone(sito).replace(/h3>/g, "h2>")}</div></section>`;

export const persona = (x, sito) => `${testa({ percorso: [["I professionisti", "/i-professionisti/"]], titolo: x.titolo, testo: x.qualifica })}
<section class="sezione">
	<div class="largo due-colonne due-colonne--persona">
		<figure class="ritratto">${ritratto(x, x.titolo, false)}</figure>
		<div class="testo">${x.corpo}<p><a class="bottone" href="/#appuntamento">Richiedi un appuntamento</a></p></div>
	</div>
</section>
<section class="sezione sezione--tenue"><div class="largo"><h2 class="titolo-medio">Gli altri professionisti</h2>${persone(sito, x)}</div></section>`;

export const societa = (sito) => `${testa({ titolo: "La società", testo: "Per i clienti, l’unico referente dei servizi professionali di natura legale, fiscale e del lavoro." })}
<section class="sezione">
	<div class="largo due-colonne">
		<div class="societa-testo">${sito.societa.apertura}</div>
		<figure class="foto-taglio"><img src="/risorse/img/legale.jpg" width="1000" height="1200" alt="Un professionista dello studio consulta un codice"></figure>
	</div>
	<div class="largo"><ul class="punti punti--tre">${mappa(sito.societa.voci, (v) => `<li><h2>${v.titolo}</h2>${v.testo}</li>`)}</ul></div>
</section>
<section class="sezione sezione--tenue">
	<div class="largo due-colonne due-colonne--domande">
		<h2>Che cos’è una società tra <em>professionisti</em></h2>
		<div class="testo">${mappa(sito.studio.stp, (t) => `<p>${e(t)}</p>`)}</div>
	</div>
</section>
<section class="sezione"><div class="largo"><h2 class="titolo-medio">I professionisti</h2>${persone(sito)}</div></section>`;

export const contatti = (sito) => `${testa({ titolo: "Contatti", testo: "Saremo lieti di rispondere alle vostre domande, dal lunedì al venerdì dalle 9:00 alle 18:00." })}
<section class="sezione">
	<div class="largo due-colonne">
		<div><h2 class="titolo-medio">Dove siamo</h2>${recapiti(sito.studio)}</div>
		<div class="riquadro modulo"><h2 class="titolo-medio">Richiedi un appuntamento</h2>${modulo(sito)}</div>
	</div>
</section>`;

export const testo = (p) => `${testa({ titolo: p.titolo })}
<div class="largo articolo articolo--pagina"><div class="articolo-testo"><div class="testo">${p.corpo}</div></div></div>`;

// ---------------------------------------------------------------------------
// Circolari
// ---------------------------------------------------------------------------
/** Un elenco: base = indirizzo senza anno né pagina; anno = 0 per tutti. */
export function elenco(sito, { titolo, testo: sotto, percorso, categoria, base, anno, articoli, pagina, pagine, quanti }) {
	const daAnno = (a) => (a ? `${base}${a}/` : base);
	let corpo = "", ultimo = "";
	for (const a of articoli) {
		const suo = a.data.slice(0, 4);
		if (suo !== ultimo) corpo += `${ultimo ? "</ul>" : ""}<h2 class="anno">${suo}</h2><ul class="righe">`;
		ultimo = suo;
		corpo += riga(a, sito);
	}
	const anni = [...new Set((categoria ? sito.articoli.filter((a) => a.categorie.includes(categoria)) : sito.articoli).map((a) => a.data.slice(0, 4)))];
	return `${testa({ percorso, titolo, testo: sotto })}
<section class="sezione sezione--elenco">
	<div class="largo due-colonne due-colonne--elenco">
		<div class="fissa filtri" role="group" aria-label="Filtri">
			${cerca("cerca-elenco")}
			<details class="filtro" open><summary>Argomenti</summary>
			<ul class="argomenti argomenti--colonna"><li><a href="/circolari/"${attiva(!categoria, "page")}>Tutte</a></li>${mappa(sito.categorie, (c) => `<li><a href="${indirizzoCategoria(c.slug)}"${attiva(c.slug === categoria, "page")}>${e(c.nome)} <span>${c.quanti}</span></a></li>`)}</ul></details>
			<details class="filtro" open><summary>Anno</summary>
			<ul class="anni"><li><a href="${base}"${attiva(!anno)}>Tutti</a></li>${mappa(anni, (a) => `<li><a href="${daAnno(a)}"${attiva(a === anno)}>${a}</a></li>`)}</ul></details>
		</div>
		<div>
			<p class="quanti">${quanti === 1 ? "1 pubblicazione" : `${numero(quanti)} pubblicazioni`}${se(anno, ` nel ${anno}`)}</p>
			${corpo}</ul>
			${numeri(daAnno(anno), pagina, pagine)}
		</div>
	</div>
</section>`;
}

export const indirizzoPagina = (base, n) => (n > 1 ? `${base}page/${n}/` : base);

function numeri(base, ora, tot) {
	if (tot < 2) return "";
	const mostra = [...new Set([1, ora - 1, ora, ora + 1, tot])].filter((n) => n >= 1 && n <= tot).sort((a, b) => a - b);
	let html = ora > 1 ? `<a class="page-numbers" rel="prev" href="${indirizzoPagina(base, ora - 1)}">${icona("indietro")}<span class="nascosto">Pagina precedente</span></a>` : "";
	mostra.forEach((n, i) => {
		const prima = mostra[i - 1];
		if (prima && n - prima === 2) html += `<a class="page-numbers" href="${indirizzoPagina(base, n - 1)}">${n - 1}</a>`;
		else if (prima && n - prima > 2) html += '<span class="page-numbers dots">…</span>';
		html += n === ora ? `<span class="page-numbers current" aria-current="page">${n}</span>` : `<a class="page-numbers" href="${indirizzoPagina(base, n)}">${n}</a>`;
	});
	if (ora < tot) html += `<a class="page-numbers" rel="next" href="${indirizzoPagina(base, ora + 1)}">${icona("freccia")}<span class="nascosto">Pagina successiva</span></a>`;
	return `<nav class="pagine" aria-label="Pagine dell’elenco">${html}</nav>`;
}

export function articolo(a, sito) {
	const cat = a.categorie[0], nome = sito.nomeCategoria[cat];
	const altre = sito.articoli.filter((x) => x !== a && x.categorie.includes(cat)).slice(0, 4);
	const mesi = (Date.parse(sito.oggi) - Date.parse(a.data.slice(0, 10))) / (30 * 864e5);
	return `<article>
	<section class="testa testa--articolo">
		<div class="largo">
			<nav class="percorso" aria-label="Percorso"><a href="/">Home</a><a href="/circolari/">Circolari</a><a href="${indirizzoCategoria(cat)}">${e(nome)}</a></nav>
			<h1>${e(a.titolo)}</h1>
			<p class="testa-dati"><time datetime="${a.data.slice(0, 10)}">${data(a.data)}</time>${se(a.numero, ` · Circolare n. ${a.numero}`)}</p>
		</div>
	</section>
	<div class="largo articolo">
		<div class="articolo-testo">
			${se(mesi > 18, `<p class="avviso-data">Questa pubblicazione è di ${data(a.data, "mese")}: norme, importi e scadenze possono essere cambiati. <a class="rimando" href="/#appuntamento">Chiedi allo studio</a></p>`)}
			${se(a.sommario, `<div class="sommario">${a.sommario}</div>`)}
			<div class="testo">${a.corpo}</div>
			${se(a.etichette, `<p class="etichette">${e(a.etichette)}</p>`)}
		</div>
		<div class="articolo-lato">
			${mappa(a.pdf, (p, i) => `<a class="scheda-pdf${i ? " scheda-pdf--altra" : ""}" href="${e(p.indirizzo)}" target="_blank" rel="noopener">${icona("pdf")}<span><b>${e(p.nome)}</b>${a.numero && !i ? "La circolare completa, PDF" : "Documento PDF"}${se(p.peso, `, ${p.peso}`)}</span>${icona("scarica")}</a>`)}
			${se(
				a.indice.length > 2,
				`<nav class="indice" aria-labelledby="titolo-indice"><h2 id="titolo-indice">In questa circolare</h2><ol>${mappa(a.indice, (v) => `<li${v.livello > 2 ? ' class="sotto"' : ""}><a href="#${v.id}">${v.testo}</a></li>`)}</ol></nav>`,
			)}
			<div class="lato-contatto">
				<h2>Hai un dubbio su questo tema?</h2>
				<p>Parlane con i nostri professionisti.</p>
				<a class="bottone" href="/#appuntamento">Richiedi un appuntamento</a>
			</div>
		</div>
	</div>
</article>
${se(
	altre.length,
	`<section class="sezione sezione--tenue">
	<div class="largo">
		<h2 class="titolo-medio">Altre pubblicazioni in «${e(nome)}»</h2>
		<ul class="altre">${mappa(altre, (x) => `<li><a href="${x.indirizzo}"><time datetime="${x.data.slice(0, 10)}">${data(x.data)}</time><h3>${e(x.titolo)}</h3></a></li>`)}</ul>
	</div>
</section>`,
)}`;
}

export const ricerca = (sito) => `${testa({ percorso: [["Circolari", "/circolari/"]], titolo: "Cerca nelle circolari" })}
<section class="sezione sezione--elenco"><div class="largo stretto" id="ricerca">
	${cerca("cerca-pagina")}
	<p class="quanti" role="status"></p>
	<ul class="righe" hidden></ul>
	<p class="dopo-elenco" hidden><button type="button" class="bottone bottone--chiaro">Mostra altri risultati</button></p>
	<script src="/risorse/indice.js?v=${sito.oggi}" defer></script><script src="/risorse/cerca.js?v=${sito.versione}" defer></script>
	<noscript><p>La ricerca ha bisogno di JavaScript. In alternativa <a class="rimando" href="/circolari/">sfoglia tutte le circolari</a>.</p></noscript>
</div></section>`;

export const nonTrovata = () => `${testa({ titolo: "Pagina non trovata", testo: "L’indirizzo non esiste o è cambiato." })}
<section class="sezione"><div class="largo stretto">
	<p class="dichiarazione">Cerca tra le circolari, oppure torna alla pagina iniziale.</p>
	${cerca("cerca-404")}
	<p class="bottoni"><a class="bottone" href="/">Pagina iniziale</a> <a class="bottone bottone--chiaro" href="/circolari/">Tutte le circolari</a></p>
</div></section>`;
