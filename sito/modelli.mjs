// Le pagine del sito. Ogni funzione restituisce HTML; gli indirizzi si scrivono dalla radice («/circolari/») e
// genera.mjs li rende relativi alla pagina.

const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];

export const e = (t) => String(t ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const numero = (n) => n.toLocaleString("it-IT", { useGrouping: "always" });

/** «mese» = dicembre 2026, «breve» = dic 2026, altrimenti 20 dicembre 2026. */
export function data(iso, forma) {
	const [a, m, g] = iso.slice(0, 10).split("-").map(Number);
	if (forma === "breve") return `${MESI[m - 1].slice(0, 3)} ${a}`;
	return `${forma === "mese" ? "" : `${g === 1 ? "1°" : g} `}${MESI[m - 1]} ${a}`;
}

const ICONE = {
	cerca: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
	giu: '<path d="m6 9 6 6 6-6"/>',
	freccia: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
	pdf: '<path d="M14 3H6v18h12V7z"/><path d="M14 3v4h4M9 13h6M9 17h4"/>',
	scarica: '<path d="M12 4v11m-5-5 5 5 5-5M5 20h14"/>',
	pausa: '<path d="M9 5v14M15 5v14"/>',
	avanti: '<path d="M8 5l11 7-11 7z"/>',
	lucchetto: '<rect x="5" y="11" width="14" height="10" rx="1.5"/><path d="M8 11V7.5a4 4 0 0 1 8 0V11"/>',
	cuffie: '<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="14" width="4" height="6" rx="1.5"/><rect x="17" y="14" width="4" height="6" rx="1.5"/>',
};
const icona = (n) => `<svg class="icona" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">${ICONE[n]}</svg>`;

const se = (cosa, html) => (cosa ? html : "");
const mappa = (elenco, f) => elenco.map(f).join("");
const attiva = (si, valore = "true") => (si ? ` aria-current="${valore}"` : "");
const alPlurale = (n, uno, molti) => `${numero(n)} ${n === 1 ? uno : molti}`;
export const telefono = (s) => `tel:+39${s.telefono.replace(/\D/g, "")}`;

// ---------------------------------------------------------------------------
// Cornice
// ---------------------------------------------------------------------------
/** L'intera pagina. p: { percorso, titolo, descrizione, sezione, tipo, dati (JSON-LD), testa (HTML in più), indicizza,
 *  condivisa: { titolo, descrizione, immagine: { indirizzo, testo } } = quello che compare nell'anteprima quando si condivide
 *  il collegamento, se diverso dal titolo della pagina e dall'immagine dello studio } */
export function cornice(sito, p, corpo) {
	const s = sito.studio;
	const assoluto = s.indirizzoSito + p.percorso;
	const titolo = p.percorso === "/" ? `Emvas – ${s.qualifica} a Roma` : `${p.titolo} – Emvas`;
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
<meta property="og:title" content="${e(p.condivisa?.titolo ?? p.titolo)}">
${se(p.condivisa?.descrizione ?? p.descrizione, `<meta property="og:description" content="${e(p.condivisa?.descrizione ?? p.descrizione)}">\n`)}<meta property="og:url" content="${e(assoluto)}">
<meta property="og:image" content="${s.indirizzoSito}${p.condivisa?.immagine?.indirizzo ?? "/risorse/img/condivisione.jpg"}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
${p.condivisa?.immagine ? `<meta property="og:image:type" content="image/png">\n<meta property="og:image:alt" content="${e(p.condivisa.immagine.testo)}">\n` : ""}<meta name="twitter:card" content="summary_large_image">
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
		<p>${e(s.via)}, ${e(s.cap)} ${e(s.citta)}</p>
		<ul>
			<li class="barra-orari">${e(s.orari)}</li>
			<li><a href="${telefono(s)}">Tel. ${e(s.telefono)}</a></li>
			${se(s.linkedin, `<li class="barra-rete"><a href="${e(s.linkedin)}" rel="noopener">LinkedIn</a></li>`)}
			${se(s.areaClienti, `<li><a class="barra-area" href="${e(s.areaClienti)}" rel="noopener">${icona("lucchetto")}Area riservata</a></li>`)}
		</ul>
	</div>
</section>
<header class="testata">
	<div class="largo">
		<a class="logo" href="/"><img src="/risorse/img/logo.png" width="432" height="117" alt="Emvas, pagina iniziale"></a>
		<button class="apri-menu" type="button" aria-expanded="false" aria-controls="menu"><span></span><span></span><b class="nascosto">Menu</b></button>
		<nav id="menu" class="menu" aria-label="Principale">
			<ul>
				<li><a href="/la-societa/"${attiva(p.sezione === "societa")}>Lo studio</a></li>
				<li><a href="/i-professionisti/"${attiva(p.sezione === "persone")}>Professionisti</a></li>
				<li class="con-tendina">
					<a href="/servizi/"${attiva(p.sezione === "servizi")}>Servizi</a>
					<button type="button" aria-expanded="false" aria-controls="tendina-servizi">${icona("giu")}<span class="nascosto">Elenco dei servizi</span></button>
					<ul id="tendina-servizi" class="tendina">${mappa(sito.servizi, (x) => `<li><a href="${x.indirizzo}">${e(x.menu ?? x.titolo)}</a></li>`)}</ul>
				</li>
				<li class="con-tendina">
					<a href="/circolari/"${attiva(p.sezione === "circolari")}>Circolari</a>
					<button type="button" aria-expanded="false" aria-controls="tendina-circolari">${icona("giu")}<span class="nascosto">Circolari: archivio e anni</span></button>
					<div id="tendina-circolari" class="tendina tendina--anni">
						<a class="tendina-voce" href="/circolari/"><b>Tutte le circolari</b><span>L’archivio completo, con la ricerca nel testo</span></a>
						<p class="tendina-titolo" id="tendina-anni">Per anno</p>
						<ul aria-labelledby="tendina-anni">${mappa(sito.anni, (x) => `<li><a href="${x.indirizzo}">${x.anno}</a></li>`)}</ul>
					</div>
				</li>
				${se(sito.bandi, `<li><a href="/bandi/"${attiva(p.sezione === "bandi")}>Bandi</a></li>`)}
				<li><a href="/contattaci/"${attiva(p.sezione === "contatti")}>Contatti</a></li>
			</ul>
			<a class="bottone" href="/#appuntamento">Richiedi un appuntamento</a>
		</nav>
	</div>
</header>
${striscia(sito)}
<main id="contenuto">
${corpo}
</main>
${piede(sito)}
</body>
</html>
`;
}

/** Le notizie dell'ultimo giorno, che scorrono sotto la testata. Il movimento lo aggiunge risorse/sito.js: senza script, o per chi ha
 *  chiesto meno animazioni, la striscia resta ferma e si scorre con il dito.
 *  Passandoci sopra con il mouse si apre un riquadro con tutte le notizie del giorno (lo apre risorse/sito.css): è un doppione
 *  della striscia, quindi chi ascolta la pagina o la percorre con la tastiera non lo incontra. */
const striscia = (sito) => {
	const s = sito.notizie?.striscia;
	if (!s) return "";
	// il podcast c'è sempre: quello del giorno o, finché non arriva, la pagina con l'ultima puntata. Sempre sul sito: Spotify e
	// Apple Podcast stanno nella pagina della notizia (scelta del titolare, 30 dicembre 2026)
	const puntata = sito.podcast?.delGiorno(s.giorno), ascoltalo = puntata ? [`${s.indirizzo}#podcast`, "Ascolta il podcast"] : sito.podcast && ["/podcast/", "Ascolta l’ultimo podcast"];
	return `<section class="striscia" aria-label="Notizie del giorno">
	<div class="largo">
		<a class="striscia-giorno" href="/notizie/"><b>Notizie</b> <time datetime="${s.giorno}">${data(s.giorno).replace(/ \d{4}$/, "")}</time></a>
		<div class="striscia-finestra"><div class="striscia-nastro"><ul>${mappa(s.sue, (n) => `<li><a href="${n.indirizzo}"><span>${e(n.materia)}</span> ${e(n.titolo)}</a></li>`)}</ul></div></div>
		<button class="striscia-ferma" type="button" hidden>${icona("pausa")}${icona("avanti")}<span class="nascosto">Ferma le notizie</span></button>
	</div>
	<div class="striscia-tutte" aria-hidden="true">
		<div class="striscia-dentro">
			<div class="striscia-quadro">
				<div class="striscia-testa">
					<p><span>Notizie del giorno</span><b>${data(s.giorno)}</b></p>
					<p class="striscia-rimandi">${ascoltalo ? `<a href="${ascoltalo[0]}" tabindex="-1">${icona("cuffie")}${ascoltalo[1]}</a>` : ""}<a href="${s.indirizzo}" tabindex="-1">Leggi tutte${icona("freccia")}</a></p>
				</div>
				<div class="striscia-elenco">${mappa(s.sue, (n) => `<a href="${n.indirizzo}" tabindex="-1"><span>${e(n.materia)}</span><b>${e(n.titolo)}</b></a>`)}</div>
			</div>
		</div>
	</div>
</section>`;
};

function piede(sito) {
	const s = sito.studio;
	return `<footer class="piede">
	${se(
		s.moduloIscrizione,
		`<div class="largo piede-notizie">
		<div>
			<h2>La nostra newsletter</h2>
			<p>Le circolari dello studio nella vostra casella di posta. Dopo l’iscrizione arriva un’email per confermare.</p>
		</div>
		<form class="newsletter" action="${e(s.moduloIscrizione)}" method="post">
			<label for="piede-email">Indirizzo email</label>
			<input id="piede-email" type="email" name="email" placeholder="Indirizzo email" autocomplete="email" maxlength="254" required>
			<input type="text" name="azienda_web" tabindex="-1" autocomplete="off" aria-hidden="true" class="trappola">
			<input type="submit" value="Iscriviti">
		</form>
	</div>`,
	)}
	<div class="largo piede-colonne">
		<div class="piede-studio">
			<img src="/risorse/img/logo-bianco.png" width="432" height="117" alt="Emvas" loading="lazy">
			<p>${e(s.qualifica)}: un unico referente per l’impresa.</p>
		</div>
		<nav aria-label="Lo studio">
			<h2>Lo studio</h2>
			<ul>
				<li><a href="/la-societa/">Chi siamo</a></li>
				<li><a href="/i-professionisti/">I professionisti</a></li>
				<li><a href="/circolari/">Circolari</a></li>
				${se(sito.notizie, `<li><a href="/notizie/">Notizie del giorno</a></li>`)}
				${se(sito.podcast, `<li><a href="/podcast/">Podcast</a></li>`)}
				${se(sito.bandi, `<li><a href="/bandi/">Bandi e agevolazioni</a></li>`)}
				${se(s.areaClienti, `<li><a href="${e(s.areaClienti)}" rel="noopener">Area riservata</a></li>`)}
				<li><a href="/contattaci/">Contatti</a></li>
			</ul>
		</nav>
		<nav aria-label="Servizi">
			<h2>Servizi</h2>
			<ul>${mappa(sito.servizi, (x) => `<li><a href="${x.indirizzo}">${e(x.menu ?? x.titolo)}</a></li>`)}</ul>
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

/** Il titolo in cima alle pagine interne; «dentro» è quello che la pagina aggiunge nella fascia (la ricerca). */
function testa({ percorso = [], titolo, testo, dentro = "" }) {
	return `<section class="testa">
	<div class="largo">
		<nav class="percorso" aria-label="Percorso"><a href="/">Home</a>${mappa(percorso, ([n, u]) => `<a href="${u}">${e(n)}</a>`)}</nav>
		<h1>${e(titolo)}</h1>
		${se(testo, `<p class="testa-testo">${e(testo)}</p>`)}
		${dentro}
	</div>
</section>`;
}

// ---------------------------------------------------------------------------
// Pezzi comuni
// ---------------------------------------------------------------------------
/** Il campo di ricerca. Con un anno cerca solo lì; i risultati stanno sempre in /circolari/. */
const cerca = (id, anno) => `<form class="cerca" role="search" method="get" action="/circolari/">
	<label class="nascosto" for="${id}">Cerca nelle circolari${se(anno, ` del ${anno}`)}</label>
	<input id="${id}" type="search" name="q" placeholder="${anno ? `Cerca nelle circolari del ${anno}` : "Argomento, norma, articolo, data o importo"}" autocomplete="off" required>
	${se(anno, `<input type="hidden" name="anno" value="${anno}">`)}
	<button type="submit">${icona("cerca")}<span>Cerca</span></button>
</form>`;

/** Gli anni, sempre tutti in vista. */
const anni = (sito, ora) => `<nav class="anni" aria-label="Circolari per anno"><ul>
	<li><a href="/circolari/" data-anno=""${attiva(!ora, "page")}><b>Tutti</b> <span>${numero(sito.articoli.length)}</span></a></li>
	${mappa(sito.anni, (x) => `<li><a href="${x.indirizzo}" data-anno="${x.anno}"${attiva(x.anno === ora, "page")}><b>${x.anno}</b> <span>${x.quanti}</span></a></li>`)}
</ul></nav>`;

const linkPdf = (a, classe = "") => se(a.pdf[0], a.pdf[0] && `<a${classe && ` class="${classe}"`} href="${e(a.pdf[0].indirizzo)}" target="_blank" rel="noopener">PDF<span class="nascosto">: ${e(a.titolo)}</span></a>`);

/** Una circolare in elenco, con il sommario. La ricerca disegna i risultati allo stesso modo (risorse/cerca.js). */
const riga = (a) => `<li class="riga">
	<time datetime="${a.data.slice(0, 10)}"><b>${Number(a.data.slice(8, 10))}</b>${data(a.data, "breve")}</time>
	<div>
		${se(a.numero, `<p class="riga-sopra">Circolare n. ${a.numero}</p>`)}
		<h3><a href="${a.indirizzo}">${e(a.titolo)}</a></h3>
		<p>${e(a.riassunto)}</p>
	</div>
	${linkPdf(a, "riga-pdf")}
</li>`;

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

const ARGOMENTI = ["Fiscale", "Lavoro", "Legale", "Intelligenza artificiale", "Bandi e agevolazioni", "Altro"]; // gli stessi di src/lib/richieste-sito.ts nella piattaforma
/** Il modulo per l'appuntamento: arriva alla piattaforma dello studio. Senza l'indirizzo restano telefono ed email.
 *  «argomento» è la voce già scelta, «riferimento» una riga in più per chi richiama (per esempio il bando da cui si scrive). */
function modulo(sito, { argomento = ARGOMENTI[0], riferimento = "" } = {}) {
	const s = sito.studio;
	if (!s.moduloAppuntamento) {
		return `<p>Telefonate allo <a class="rimando" href="${telefono(s)}">${e(s.telefono)}</a>, ${e(s.orari.toLowerCase())}.</p>${se(s.email, `<p>Oppure scrivete a <a class="rimando" href="mailto:${e(s.email)}">${e(s.email)}</a>.</p>`)}`;
	}
	return `<form class="appuntamento" action="${e(s.moduloAppuntamento)}" method="post"${sito.pubblicato ? "" : " data-anteprima"}>
	<label for="m-nome">Nome e cognome</label>
	<input id="m-nome" name="nome" type="text" autocomplete="name" maxlength="120" required>
	<label for="m-tema">Argomento</label>
	<select id="m-tema" name="argomento">${mappa(ARGOMENTI, (a) => `<option${a === argomento ? " selected" : ""}>${a}</option>`)}</select>
	${se(riferimento, `<input type="hidden" name="riferimento" value="${e(riferimento)}">`)}
	<label for="m-telefono">Numero di telefono</label>
	<input id="m-telefono" name="telefono" type="tel" autocomplete="tel" maxlength="40" required>
	<label for="m-email">Email <span class="hint">vi mandiamo una copia della richiesta</span></label>
	<input id="m-email" name="email" type="email" autocomplete="email" maxlength="254" required>
	<input type="text" name="azienda_web" tabindex="-1" autocomplete="off" aria-hidden="true" class="trappola">
	<p class="modulo-nota">Useremo questi dati solo per ricontattarvi. <a class="rimando" href="/termini-duso-emvas-stp-s-r-l/">Privacy</a></p>
	<p class="robot"><label><input type="checkbox" name="umano" value="1" required> Non sono un robot</label><span class="robot-stato" role="status"></span></p>
	<input type="hidden" name="sfida"><input type="hidden" name="sfida_numero">
	<noscript><p class="modulo-nota">Per inviare la richiesta da questa pagina serve JavaScript. In alternativa telefonate allo ${e(s.telefono)}.</p></noscript>
	<input type="submit" value="Invia la richiesta">
	<p class="modulo-esito" role="status" data-telefono="${e(s.telefono)}"></p>
</form>`;
}

// ---------------------------------------------------------------------------
// Pagine
// ---------------------------------------------------------------------------
/** La qualifica in due parole, per le didascalie dei ritratti: «Dottore commercialista e revisore legale». */
const qualificaBreve = (q) => q.split(/, | e /).slice(0, 2).join(" e ");

/** «39 punti»: il numero in grande, l'unità più piccola. */
const cifra = (n) => { const [, v, u] = /^(\S+)\s*(.*)$/.exec(n); return `<b>${e(v)}${se(u, `<small> ${e(u)}</small>`)}</b>`; };

export function home(sito) {
	const s = sito.studio, a = s.apertura, ai = sito.servizi.find((x) => x.slug === "intelligenza-artificiale");
	const titolo = a.risalto ? e(a.titolo).replace(e(a.risalto), `<em>${e(a.risalto)}</em>`) : e(a.titolo);
	return `<section class="apertura">
	<div class="largo">
		<div class="apertura-testo">
			<p class="sopra">${e(s.qualifica)}</p>
			<h1>${titolo}</h1>
			${se(a.motto, `<p class="motto">${e(a.motto)}</p>`)}
			<p class="apertura-sommario">${e(a.testo)}</p>
			<p class="bottoni"><a class="bottone bottone--bianco" href="#appuntamento">Richiedi un appuntamento</a> <a class="bottone bottone--filo" href="/circolari/">Consulta le circolari</a></p>
		</div>
		<ul class="volti">${mappa(sito.persone.slice(0, 4), (x) => `<li><a href="${x.indirizzo}">${ritratto(x, "", false)}<span><b>${e(x.titolo)}</b>${e(qualificaBreve(x.qualifica))}</span></a></li>`)}</ul>
	</div>
</section>
<div class="largo">
	<div class="cifre">
		<ul>${mappa(s.cifre, ([n, t, u]) => `<li>${u ? `<a href="${u}">${cifra(n)}${e(t)} ${icona("freccia")}</a>` : `${cifra(n)}${e(t)}`}</li>`)}</ul>
		${se(s.cifreFonte, s.cifreFonte && `<p class="cifre-fonte">${e(s.cifreFonte[0])} <a href="${e(s.cifreFonte[2])}" rel="noopener">${e(s.cifreFonte[1])}</a></p>`)}
	</div>
</div>
${se(
	ai,
	ai && `<section class="sezione" id="intelligenza-artificiale">
	<div class="largo due-colonne due-colonne--pari">
		<div>
			<p class="sopra">Intelligenza artificiale</p>
			<h2>L’intelligenza artificiale nei <em>processi aziendali</em></h2>
			<div class="dichiarazione">${ai.apertura.match(/<p>[\s\S]*?<\/p>/)?.[0] ?? ""}</div>
			${ai.apertura.replace(/<p>[\s\S]*?<\/p>/, "")}
			<p class="bottoni"><a class="bottone" href="${ai.indirizzo}">Il metodo dello studio</a></p>
		</div>
		<ol class="tappe">${mappa([...ai.corpo.matchAll(/<section id="([^"]+)" data-voce="([^"]+)" data-breve="([^"]+)">/g)], ([, id, t, x]) => `<li><h3><a href="${ai.indirizzo}#${id}">${t}</a></h3><p>${x}</p></li>`)}</ol>
	</div>
</section>`,
)}
<section class="sezione sezione--tenue" id="servizi">
	<div class="largo">
		<div class="intestazione">
			<div><p class="sopra">I servizi</p><h2>Legale, fisco e lavoro<br>con un <em>unico referente</em></h2></div>
			<p class="dichiarazione">Ogni incarico ha una propria specificità: lo affidiamo a un gruppo di lavoro formato dai professionisti più adatti.</p>
		</div>
		${grigliaServizi(sito, "h3", "Il primo colloquio è gratuito")}
	</div>
</section>
<section class="sezione" id="circolari">
	<div class="largo due-colonne due-colonne--elenco">
		<div class="fissa">
			<p class="sopra">Aggiornamento professionale</p>
			<h2>Le ultime <em>circolari</em></h2>
			<p>Le novità fiscali, del lavoro e di finanza agevolata spiegate dallo studio, con il testo completo e il PDF. La ricerca legge ogni circolare per intero e porta al paragrafo giusto.</p>
			${cerca("cerca-home")}
			<h3 class="filtro-titolo">Per anno</h3>
			${anni(sito, null).replace(' aria-current="page"', "")}
		</div>
		<div>
			<ul class="righe">${mappa(sito.articoli.slice(0, 6), riga)}</ul>
			<p class="dopo-elenco"><a class="rimando" href="${sito.anni[0].indirizzo}">Tutte le circolari del ${sito.anni[0].anno}</a></p>
		</div>
	</div>
</section>
<section class="sezione sezione--tenue" id="societa">
	<div class="largo due-colonne">
		<div>
			<p class="sopra">Lo studio</p>
			<h2>Quattro professionisti, <em>una squadra</em></h2>
			<div class="dichiarazione">${sito.societa.paragrafi[0] ?? ""}</div>
			${sito.societa.paragrafi[1] ?? ""}
			<p><a class="rimando" href="/la-societa/">Conoscere Emvas</a></p>
		</div>
		<figure class="foto-taglio"><img src="/risorse/img/archi.jpg" width="1000" height="1200" alt="" loading="lazy"></figure>
	</div>
	<div class="largo"><ul class="punti">${mappa(sito.societa.voci, (v) => `<li><h3>${v.titolo}</h3>${v.testo}</li>`)}</ul></div>
</section>
<section class="sezione" id="domande">
	<div class="largo due-colonne due-colonne--domande">
		<div><p class="sopra">Domande frequenti</p><h2>Prima di <em>iniziare</em></h2></div>
		<div class="domande">${mappa(s.domande, ([d, r]) => `<details><summary>${e(d)}</summary><p>${e(r)}</p></details>`)}</div>
	</div>
</section>
<section class="contatti" id="appuntamento">
	<div class="largo due-colonne">
		<div>
			<p class="sopra">Contatti</p>
			<h2>Richiedere un <em>appuntamento</em></h2>
			<p>Il primo colloquio serve a capire la situazione e a darvi un’indicazione preliminare, senza impegno. ${s.moduloAppuntamento ? "Compilate il modulo e vi ricontatteremo al più presto, oppure telefonate" : "Telefonate"} allo <a href="${telefono(s)}">${e(s.telefono)}</a>.</p>
			${recapiti(s)}
		</div>
		<div class="riquadro modulo">${modulo(sito)}</div>
	</div>
</section>`;
}

/** Le schede numerate dei servizi; l'ultima invita al primo colloquio e, se la riga è piena, la chiude per intero. */
const grigliaServizi = (sito, h, chiusa) => `<ul class="griglia-servizi">${mappa(
	sito.servizi,
	(x, i) => `<li><a href="${x.indirizzo}"><span class="numero">${String(i + 1).padStart(2, "0")}</span><${h}>${e(x.titolo)}</${h}><p>${e(x.breve)}</p></a></li>`,
)}<li class="servizio-blu${sito.servizi.length % 3 ? "" : " servizio-blu--largo"}"><a href="/#appuntamento"><${h}>${chiusa}</${h}><p>Vi ascoltiamo e vi diamo un’indicazione preliminare sulla vostra situazione.</p><span class="rimando">Richiedi un appuntamento</span></a></li></ul>`;

export const servizi = (sito) => `${testa({ titolo: "Servizi", testo: "Un unico referente per i servizi professionali di natura legale, fiscale e del lavoro." })}
<section class="sezione"><div class="largo">${grigliaServizi(sito, "h2", "Non sapete da dove partire?")}</div></section>`;

// vedute di architettura disegnate per il sito (strumenti/immagini): nessuna fotografia di terzi
const FOTO = { legal: "portico.jpg", tax: "griglia.jpg", job: "scala.jpg" };
const invito = `<div class="lato-contatto">
	<h2>Parlarne con lo studio</h2>
	<p>Il primo colloquio serve a capire la situazione e a darvi un’indicazione preliminare.</p>
	<a class="bottone" href="/#appuntamento">Richiedi un appuntamento</a>
</div>`;
const altriServizi = (x, sito) => `<nav class="indice" aria-labelledby="altri-servizi">
	<h2 id="altri-servizi">Gli altri servizi</h2>
	<ul>${mappa(sito.servizi.filter((y) => y !== x), (y) => `<li><a href="${y.indirizzo}">${e(y.menu ?? y.titolo)}</a></li>`)}</ul>
</nav>`;
export function servizio(x, sito) {
	const cima = testa({ percorso: [["Servizi", "/servizi/"]], titolo: x.titolo });
	// una pagina con le sue sezioni, scritte per intero nel file di contenuto
	if (x.forma === "estesa") return `${cima}
<div class="largo estesa">
	<div class="dichiarazione">${x.apertura}</div>
	${x.corpo}
	<section class="estesa-fine">${invito}${altriServizi(x, sito)}</section>
</div>`;
	return `${cima}
<section class="sezione">
	<div class="largo due-colonne due-colonne--servizio">
		<div>
			${se(x.apertura, `<div class="dichiarazione">${x.apertura}</div>`)}
			<ul class="voci${x.voci[0]?.titolo ? "" : " voci--semplici"}">${mappa(x.voci, (v) => `<li>${se(v.titolo, `<h2>${v.titolo}</h2>`)}<div>${v.testo}</div></li>`)}</ul>
		</div>
		<div class="servizio-lato">
			${se(FOTO[x.slug], `<figure class="foto-taglio"><img src="/risorse/img/${FOTO[x.slug]}" width="1000" height="1200" alt="" loading="lazy"></figure>`)}
			${invito}
			${altriServizi(x, sito)}
		</div>
	</div>
</section>`;
}

export const professionisti = (sito) => `${testa({ titolo: "I professionisti", testo: "Dottori commercialisti, consulenti del lavoro e avvocati, iscritti ai rispettivi albi, che lavorano insieme sugli incarichi dei clienti." })}
<section class="sezione"><div class="largo"><ul class="profili">${mappa(
	sito.persone,
	(x) => `<li>
	<a href="${x.indirizzo}" tabindex="-1" aria-hidden="true">${ritratto(x)}</a>
	<div>
		<p class="sopra">${e(x.area)}</p>
		<h2><a href="${x.indirizzo}">${e(x.titolo)}</a></h2>
		<p class="qualifica">${e(x.qualifica)}</p>
		${x.apertura.match(/<p>[\s\S]*?<\/p>/)?.[0] ?? ""}
		<p><a class="rimando" href="${x.indirizzo}">Profilo completo<span class="nascosto"> di ${e(x.titolo)}</span></a></p>
	</div>
</li>`,
)}</ul></div></section>`;

export const persona = (x, sito) => `${testa({ percorso: [["I professionisti", "/i-professionisti/"]], titolo: x.titolo, testo: x.qualifica })}
<section class="sezione">
	<div class="largo scheda">
		<div class="scheda-lato">
			${ritratto(x, x.titolo, false)}
			<h2>Iscrizioni</h2>
			<dl>${mappa(x.iscrizione, (v) => { const [dove, n] = v.split(" | "); return `<div><dt>${e(dove)}</dt><dd>${e(n)}</dd></div>`; })}</dl>
			${se(x.lingue, `<h2>Lingue</h2><p>${e(x.lingue)}</p>`)}
			<a class="bottone" href="/#appuntamento">Richiedi un appuntamento</a>
		</div>
		<div>
			<p class="sopra">${e(x.area)}</p>
			<div class="dichiarazione">${x.apertura}</div>
			${mappa(x.voci, (v) => `<section class="scheda-voce"><h2>${v.titolo}</h2>${v.testo}</section>`)}
		</div>
	</div>
</section>
<section class="sezione sezione--tenue"><div class="largo"><h2 class="titolo-medio">Gli altri professionisti</h2>${persone(sito, x)}</div></section>`;

export const societa = (sito) => `${testa({ titolo: "Lo studio", testo: "Un unico referente per i servizi professionali di natura legale, fiscale e del lavoro." })}
<section class="sezione">
	<div class="largo due-colonne">
		<div class="societa-testo">${sito.societa.apertura}</div>
		<figure class="foto-taglio"><img src="/risorse/img/archi.jpg" width="1000" height="1200" alt=""></figure>
	</div>
	<div class="largo"><ul class="punti">${mappa(sito.societa.voci, (v) => `<li><h2>${v.titolo}</h2>${v.testo}</li>`)}</ul></div>
</section>
<section class="sezione sezione--tenue">
	<div class="largo due-colonne due-colonne--domande">
		<h2>Che cos’è una società tra <em>professionisti</em></h2>
		<div class="testo">${mappa(sito.studio.stp, (t) => `<p>${e(t)}</p>`)}</div>
	</div>
</section>
<section class="sezione"><div class="largo"><h2 class="titolo-medio">I professionisti</h2>${persone(sito)}</div></section>`;

export const contatti = (sito) => `${testa({ titolo: "Contatti", testo: "Lo studio è aperto dal lunedì al venerdì, dalle 9:00 alle 18:00." })}
<section class="sezione">
	<div class="largo due-colonne">
		<div><h2 class="titolo-medio">Dove siamo</h2>${recapiti(sito.studio)}</div>
		<div class="riquadro modulo"><h2 class="titolo-medio">Richiedere un appuntamento</h2>${modulo(sito)}</div>
	</div>
</section>`;

export const testo = (p) => `${testa({ titolo: p.titolo })}
<div class="largo articolo articolo--pagina"><div class="articolo-testo"><div class="testo">${p.corpo}</div></div></div>`;

// ---------------------------------------------------------------------------
// Circolari
// ---------------------------------------------------------------------------
const ESEMPI = ["DL 104/2023", "art. 119", "“regime forfetario”", "omaggi clienti", "16.12.2025"];
/** L'archivio: la ricerca nella fascia in alto, gli anni a sinistra, risultati o ultime pubblicazioni a destra. I risultati li scrive risorse/cerca.js. */
export const archivio = (sito, testi) => `<div id="ricerca" data-testi="${e(JSON.stringify(testi))}" data-sito="${e(sito.studio.indirizzoSito)}">
${testa({
	titolo: "Circolari",
	testo: `${numero(sito.articoli.length)} circolari e approfondimenti, dal ${sito.anni.at(-1).anno} a oggi, da leggere per intero o da scaricare in PDF.`,
	dentro: `${cerca("cerca-archivio")}
		<p class="esempi">Per esempio: ${mappa(ESEMPI, (q, i) => `${i ? ", " : ""}<a href="/circolari/?q=${encodeURIComponent(q)}">${e(q)}</a>`)}</p>
		<details class="aiuto"><summary>Come funziona la ricerca</summary>
			<ul>
				<li>Cerca nel testo completo e mostra le circolari in cui tutte le parole stanno nello stesso paragrafo, con il punto esatto.</li>
				<li>Singolare e plurale valgono allo stesso modo: «detrazione» trova anche «detrazioni», ma non «detrarre».</li>
				<li>Le norme si possono scrivere come si vuole: DL 104/2023, D.L. n. 104 del 2023 e DL 10.8.2023 n. 104 sono la stessa cosa. Lo stesso vale per date e importi: 5000 e 5.000.</li>
				<li>Le virgolette cercano la frase esatta: “regime forfetario”.</li>
				<li>Il segno meno esclude una parola: IMU -agricoli. L’asterisco completa una parola: rottam*.</li>
				<li>Il numero di una circolare si cerca con il suo anno: circolare 12/2025.</li>
			</ul>
		</details>`,
})}
<section class="sezione sezione--archivio"><div class="largo due-colonne due-colonne--elenco">
	<div class="fissa filtri">
		<h2 class="filtro-titolo">Per anno</h2>
		${anni(sito)}
	</div>
	<div>
		<div class="esito-testa"><p class="esito-stato" role="status"></p><p class="ordine" hidden>Ordine: <a href="/circolari/" data-ordine="">pertinenza</a> <a href="/circolari/" data-ordine="data">data</a></p></div>
		<div class="esito-avvisi"></div>
		<div class="esito-righe"></div>
		<noscript><p>La ricerca ha bisogno di JavaScript. In alternativa si può scegliere un anno e scorrere l’elenco completo.</p></noscript>
		<div id="sfoglia">
			<h2 class="titolo-medio">Le ultime pubblicazioni</h2>
			<ul class="righe">${mappa(sito.articoli.slice(0, 10), riga)}</ul>
			<p class="dopo-elenco"><a class="rimando" href="${sito.anni[0].indirizzo}">Tutte le circolari del ${sito.anni[0].anno}</a></p>
		</div>
	</div>
</div></section>
</div>
<script src="/risorse/cerca.js?v=${sito.versione}" defer></script>`;

/** Il registro di un anno: tutte le pubblicazioni, mese per mese. */
export function anno(sito, y) {
	const suoi = sito.articoli.filter((a) => a.data.startsWith(y)), i = sito.anni.findIndex((x) => x.anno === y);
	const mesi = Object.entries(Object.groupBy(suoi, (a) => a.data.slice(0, 7))).sort((a, b) => (a[0] < b[0] ? 1 : -1));
	const accanto = (x, testo) => se(x, x && `<a class="rimando" href="${x.indirizzo}">${testo} ${x.anno}</a>`);
	return `${testa({ percorso: [["Circolari", "/circolari/"]], titolo: `Circolari ${y}`, testo: `${alPlurale(suoi.length, "pubblicazione", "pubblicazioni")}, in ordine di data.`, dentro: cerca("cerca-anno", y) })}
<section class="sezione sezione--archivio"><div class="largo due-colonne due-colonne--elenco">
	<div class="fissa filtri">
		<h2 class="filtro-titolo">Per anno</h2>
		${anni(sito, y)}
		<a class="rimando" href="/circolari/">Cerca in tutti gli anni</a>
	</div>
	<div>
		${mappa(mesi, ([m, sue]) => `<section class="mese"><h2>${MESI[Number(m.slice(5)) - 1]}</h2>
		<ul class="registro">${mappa(sue, (a) => `<li><time datetime="${a.data.slice(0, 10)}">${Number(a.data.slice(8, 10))} ${MESI[Number(m.slice(5)) - 1].slice(0, 3)}</time><span>${se(a.numero, `n. ${a.numero}`)}</span><h3><a href="${a.indirizzo}">${e(a.titolo)}</a></h3>${linkPdf(a)}</li>`)}</ul></section>`)}
		<p class="accanto">${accanto(sito.anni[i + 1], "Anno precedente:")}${accanto(sito.anni[i - 1], "Anno successivo:")}</p>
	</div>
</div></section>`;
}

/** p: { affini, prima, dopo } = le circolari sullo stesso tema, quella precedente e quella successiva. */
export function articolo(a, sito, p) {
	const mesi = (Date.parse(sito.oggi) - Date.parse(a.data.slice(0, 10))) / (30 * 864e5), y = a.data.slice(0, 4);
	const piccola = (x, sopra) => se(x, x && `<li><a href="${x.indirizzo}"><time datetime="${x.data.slice(0, 10)}">${sopra ?? data(x.data)}</time><h3>${e(x.titolo)}</h3></a></li>`);
	return `<article>
	<section class="testa testa--articolo">
		<div class="largo">
			<nav class="percorso" aria-label="Percorso"><a href="/">Home</a><a href="/circolari/">Circolari</a><a href="/circolari/${y}/">${y}</a></nav>
			<h1>${e(a.titolo)}</h1>
			<p class="testa-dati"><time datetime="${a.data.slice(0, 10)}">${data(a.data)}</time>${se(a.numero, ` · Circolare n. ${a.numero}`)}</p>
		</div>
	</section>
	<div class="largo articolo">
		<div class="articolo-testo" data-parole="${p.parole}">
			${se(mesi > 18, `<p class="avviso-data">Questa pubblicazione è di ${data(a.data, "mese")}: norme, importi e scadenze possono essere cambiati. <a class="rimando" href="/#appuntamento">Chiedere allo studio</a></p>`)}
			${p.puntata ? ascolta(p.puntata, { sopra: "Podcast", titolo: "La circolare da ascoltare", livello: "h2" }) : ""}
			${se(a.sommario, `<div class="sommario">${a.sommario}</div>`)}
			<div class="testo">${a.corpo}</div>
		</div>
		<div class="articolo-lato">
			${mappa(a.pdf, (x, i) => `<a class="scheda-pdf${i ? " scheda-pdf--altra" : ""}" href="${e(x.indirizzo)}" target="_blank" rel="noopener">${icona("pdf")}<span><b>${e(x.nome)}</b>${a.numero && !i ? "La circolare completa, PDF" : "Documento PDF"}${se(x.peso, `, ${x.peso}`)}</span>${icona("scarica")}</a>`)}
			${se(
				a.indice.length > 2,
				`<nav class="indice" aria-labelledby="titolo-indice"><h2 id="titolo-indice">In questa circolare</h2><ol>${mappa(a.indice, (v) => `<li${v.livello > 2 ? ' class="sotto"' : ""}><a href="#${v.id}">${v.testo}</a></li>`)}</ol></nav>`,
			)}
			${invito.replace("Parlarne con lo studio", "Un dubbio su questo tema?").replace(/<p>.*<\/p>/, "<p>I professionisti dello studio sono a disposizione.</p>")}
		</div>
	</div>
</article>
<section class="sezione sezione--tenue">
	<div class="largo">
		${se(p.affini.length, `<h2 class="titolo-medio">Sullo stesso tema</h2><ul class="altre">${mappa(p.affini, (x) => piccola(x))}</ul>`)}
		<h2 class="titolo-medio">In ordine di data</h2>
		<ul class="altre altre--due">${piccola(p.prima, `Precedente, ${data((p.prima ?? a).data)}`)}${piccola(p.dopo, `Successiva, ${data((p.dopo ?? a).data)}`)}</ul>
		<p class="dopo-elenco"><a class="rimando" href="/circolari/${y}/">Tutte le circolari del ${y}</a></p>
	</div>
</section>`;
}

// ---------------------------------------------------------------------------
// Notizie del giorno
// ---------------------------------------------------------------------------
/** «12 minuti», «1 minuto», «1 ora e 5 minuti». */
function durataInParole(secondi) {
	const minuti = Math.max(1, Math.round(secondi / 60)), ore = Math.floor(minuti / 60), resto = minuti % 60;
	const m = (n) => (n === 1 ? "1 minuto" : `${n} minuti`);
	return ore ? `${ore === 1 ? "1 ora" : `${ore} ore`}${resto ? ` e ${m(resto)}` : ""}` : m(minuti);
}
const megabyte = (byte) => `${(byte / 1048576).toLocaleString("it-IT", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}\u00a0MB`;

/** Il lettore di una puntata. Senza JavaScript restano i comandi del browser; risorse/sito.js li sostituisce con i propri
 *  (avvio, posizione, quindici secondi indietro, velocità). L'audio si scarica solo quando si preme «Ascolta». */
const lettore = (p) => `<div class="lettore" data-lettore data-durata="${p.durata}" data-titolo="${e(p.titolo)}">
	<audio controls preload="none" src="${p.audio}"></audio>
	<p class="lettore-sotto">${durataInParole(p.durata)} · <a href="${p.audio}" download>Scarica l’audio</a> <span>(MP3, ${megabyte(p.peso)})</span></p>
</div>`;

/** Dove il podcast è iscritto (studio.json, podcast.spotify e podcast.apple): si accettano solo i loro indirizzi veri. */
const suApp = (sito) => [["Spotify", /^https:\/\/open\.spotify\.com\/show\/[A-Za-z0-9]+$/, sito.studio.podcast?.spotify], ["Apple Podcast", /^https:\/\/podcasts\.apple\.com\/[\w\-/%.]+$/, sito.studio.podcast?.apple]].filter(([, forma, u]) => forma.test(u ?? "")).map(([nome, , u]) => ({ nome, indirizzo: u }));
/** «Spotify e Apple Podcast», con i collegamenti; vuoto se non è iscritto da nessuna parte. */
const leApp = (sito) => suApp(sito).map((x) => `<a href="${e(x.indirizzo)}" rel="noopener">${x.nome}</a>`).join(" e ");

/** Il riquadro «da ascoltare»: sopra che cos'è, il titolo, il lettore. livello = il titolo giusto per la pagina (h2, h3); app = leApp(). */
const ascolta = (p, { sopra = "Podcast", titolo = p.titolo, livello = "h2", ancora = "podcast", tutte = true, app = "" } = {}) => `<section class="ascolta" id="${ancora}" aria-label="Podcast: ${e(p.titolo)}">
	<p class="ascolta-sopra">${icona("cuffie")}${e(sopra)}</p>
	<${livello} class="ascolta-titolo">${e(titolo)}</${livello}>
	${lettore(p)}
	${se(tutte, `<p class="ascolta-tutte">${se(app, `<span>Anche su ${app}</span>`)}<a href="/podcast/">Tutte le puntate</a></p>`)}
</section>`;

/** La pagina del podcast: l'ultima puntata in evidenza, le precedenti in elenco, come abbonarsi dalle app. */
export function podcast(sito) {
	const P = sito.podcast, [prima, ...altre] = P.puntate, indirizzo = `${sito.studio.indirizzoSito}/podcast.xml`;
	const dove = suApp(sito);
	const argomenti = (p) => se(p.argomenti.length > 1, `<ul class="ascolta-argomenti">${mappa(p.argomenti.slice(0, 12), (t) => `<li>${e(t)}</li>`)}</ul>`);
	return `${testa({ titolo: "Podcast", testo: "Le notizie del giorno su fisco, lavoro e impresa e le circolari dello studio, da ascoltare: in macchina, in treno, tra un appuntamento e l’altro." })}
<section class="sezione sezione--archivio"><div class="largo due-colonne due-colonne--elenco">
	<div class="fissa filtri">
		${se(dove.length, `<h2 class="filtro-titolo">Dove ascoltarlo</h2>
		<ul class="piattaforme">${mappa(dove, (x) => `<li><a class="bottone bottone--chiaro" href="${e(x.indirizzo)}" rel="noopener">${icona("cuffie")}Ascolta su ${x.nome}</a></li>`)}</ul>`)}
		<h2 class="filtro-titolo">${dove.length ? "Nelle altre app" : "Nelle app di podcast"}</h2>
		<p class="abbonati-testo">Per ricevere ogni puntata nell’app che usate già (${dove.some((x) => x.nome === "Apple Podcast") ? "" : "Apple Podcast, "}Pocket Casts, AntennaPod e le altre): scegliete «aggiungi per indirizzo» e incollate questo.</p>
		<p class="abbonati"><input type="text" readonly value="${e(indirizzo)}" aria-label="Indirizzo del podcast" onfocus="this.select()"><button type="button" class="bottone bottone--chiaro" data-copia="${e(indirizzo)}" hidden>Copia</button></p>
		<a class="rimando" href="/notizie/">Le notizie del giorno, da leggere</a>
	</div>
	<div>
		${ascolta(prima, { sopra: `Ultima puntata · ${data(prima.data)}`, livello: "h2", ancora: prima.slug, tutte: false })}
		${argomenti(prima)}
		<p class="dopo-elenco"><a class="rimando" href="${prima.indirizzo.replace(/#.*/, "")}">${prima.circolareDi ? "Leggere la circolare" : `Leggere le notizie del ${data(prima.data)}`}</a></p>
		${se(altre.length, `<h2 class="titolo-medio titolo-puntate">Le puntate precedenti</h2>
		<ul class="righe puntate">${mappa(altre, (p) => `<li class="riga riga--puntata" id="${p.slug}">
			<time datetime="${p.data}"><b>${Number(p.data.slice(8, 10))}</b>${data(p.data, "breve")}</time>
			<div><h3><a href="${p.indirizzo.replace(/#.*/, "")}">${e(p.titolo)}</a></h3>${se(p.argomenti.length > 1, `<p>${e(p.argomenti.slice(0, 4).join(" · "))}${p.argomenti.length > 4 ? "…" : ""}</p>`)}${lettore(p)}</div>
		</li>`)}</ul>`)}
		<p class="fonte">Sintesi a cura dello studio. Ha carattere informativo e non sostituisce un parere sul caso concreto.</p>
	</div>
</div></section>`;
}

const GIORNI_IN_PAGINA = 5, SETTIMANA = ["lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato", "domenica"];
const giornoDellaSettimana = (iso) => SETTIMANA[(new Date(`${iso.slice(0, 10)}T00:00:00Z`).getUTCDay() + 6) % 7];
const maiuscola = (t) => t[0].toUpperCase() + t.slice(1);

/** Il campo di ricerca delle notizie. Con un mese cerca solo lì; i risultati stanno sempre in /notizie/. */
const cercaNotizie = (id, mese) => `<form class="cerca" role="search" method="get" action="/notizie/">
	<label class="nascosto" for="${id}">Cerca nelle notizie${mese ? ` di ${data(`${mese}-01`, "mese")}` : ""}</label>
	<input id="${id}" type="search" name="q" placeholder="${mese ? `Cerca nelle notizie di ${data(`${mese}-01`, "mese")}` : "Cerca nelle notizie: argomento, norma, scadenza o data"}" autocomplete="off" required>
	${mese ? `<input type="hidden" name="mese" value="${mese}">` : ""}
	<button type="submit">${icona("cerca")}<span>Cerca</span></button>
</form>`;

/** Il calendario di un mese: i giorni che hanno notizie portano alla loro pagina. scelto = il giorno aperto. */
function calendario(sito, mese, scelto) {
	const N = sito.notizie, [a, m] = mese.split("-").map(Number), giorni = new Date(Date.UTC(a, m, 0)).getUTCDate(), vuoti = (new Date(Date.UTC(a, m - 1, 1)).getUTCDay() + 6) % 7;
	const conNotizie = new Map(N.giorni.map((g) => [g.giorno, g])), k = N.mesi.findIndex((x) => x.mese === mese), dopo = N.mesi[k - 1], prima = N.mesi[k + 1]; // i mesi sono in ordine dal più recente
	const caselle = [...Array(vuoti).fill(0), ...Array.from({ length: giorni }, (_, i) => i + 1)];
	while (caselle.length % 7) caselle.push(0);
	const casella = (n) => {
		const iso = `${mese}-${String(n).padStart(2, "0")}`, g = conNotizie.get(iso);
		if (!n) return "<td></td>";
		return g ? `<td><a href="${g.indirizzo}" aria-label="${data(iso)}: ${alPlurale(g.sue.length, "notizia", "notizie")}"${attiva(iso === scelto, "date")}>${n}</a></td>` : `<td><span>${n}</span></td>`;
	};
	const verso = (x, segno, nome) => (x ? `<a href="${x.indirizzo}" aria-label="${nome}: ${data(`${x.mese}-01`, "mese")}">${segno}</a>` : "<span></span>");
	return `<div class="calendario">
		<p class="calendario-mese">${verso(prima, "‹", "Mese precedente")}<a href="/notizie/${mese}/">${data(`${mese}-01`, "mese")}</a>${verso(dopo, "›", "Mese successivo")}</p>
		<table class="calendario-giorni">
			<caption class="nascosto">Notizie di ${data(`${mese}-01`, "mese")}: i giorni con un collegamento hanno notizie</caption>
			<thead><tr>${mappa(SETTIMANA, (g) => `<th scope="col"><span aria-hidden="true">${g[0].toUpperCase()}</span><span class="nascosto">${g}</span></th>`)}</tr></thead>
			<tbody>${mappa(Array.from({ length: caselle.length / 7 }, (_, r) => caselle.slice(r * 7, r * 7 + 7)), (riga) => `<tr>${mappa(riga, casella)}</tr>`)}</tbody>
		</table>
	</div>`;
}

/** Le notizie in elenco: gli ultimi giorni con la ricerca (o = { testi }), un mese intero ({ mese }) oppure un giorno ({ giorno, prima, dopo }).
 *  Nella prima i risultati della ricerca li scrive risorse/cerca.js, come per le circolari. */
export function notizie(sito, o = {}) {
	const N = sito.notizie, { mese, giorno, testi } = o, giorni = giorno ? [giorno] : mese ? mese.giorni : N.giorni.slice(0, GIORNI_IN_PAGINA);
	const delMese = giorno ? giorno.giorno.slice(0, 7) : mese ? mese.mese : N.mesi[0].mese, nomeMese = data(`${delMese}-01`, "mese");
	const puntata = mese ? null : sito.podcast?.delGiorno(giorno ? giorno.giorno : N.giorni[0].giorno);
	const vicino = (g, rel, prima) => (g ? `<a rel="${rel}" href="${g.indirizzo}">${prima ? "‹ " : ""}${maiuscola(giornoDellaSettimana(g.giorno))} ${data(g.giorno).replace(/ \d{4}$/, "")}${prima ? "" : " ›"}</a>` : "<span></span>");
	const elenco = mappa(giorni, ({ giorno: d, sue, indirizzo }) => `<section class="mese giorno"><h2>${giorno ? `${maiuscola(giornoDellaSettimana(d))}, ${alPlurale(sue.length, "notizia", "notizie")}` : `<a href="${indirizzo}">${maiuscola(giornoDellaSettimana(d))} ${data(d)}</a>`}</h2>
		<ul class="righe">${mappa(sue, (n) => `<li class="riga riga--notizia"><div><p class="riga-sopra">${e(n.materia)}</p><h3><a href="${n.indirizzo}">${e(n.titolo)}</a></h3><p>${e(n.riassunto)}</p></div></li>`)}</ul></section>`);
	return `${testi ? `<div id="ricerca" data-archivio="notizie" data-testi="${e(JSON.stringify(testi))}" data-sito="${e(sito.studio.indirizzoSito)}">\n` : ""}${testa({
		percorso: giorno ? [["Notizie del giorno", "/notizie/"], [nomeMese, `/notizie/${delMese}/`]] : mese ? [["Notizie del giorno", "/notizie/"]] : [],
		titolo: giorno ? `Notizie del ${data(giorno.giorno)}` : mese ? `Notizie, ${nomeMese}` : "Notizie del giorno",
		testo: "Le novità su fisco, lavoro e impresa spiegate in breve dallo studio. Per gli approfondimenti ci sono le circolari.",
		dentro: `${cercaNotizie(giorno ? "cerca-giorno" : mese ? "cerca-mese" : "cerca-notizie", mese ? mese.mese : "")}${se(testi, `
		<details class="aiuto"><summary>Come funziona la ricerca</summary>
			<ul>
				<li>Cerca nel testo completo delle notizie di tutti i giorni e mostra il punto in cui le parole compaiono insieme.</li>
				<li>Singolare e plurale valgono allo stesso modo; le norme, le date e gli importi si possono scrivere come si vuole: DL 104/2023, 31 dicembre 2026, 5000 o 5.000.</li>
				<li>Le virgolette cercano la frase esatta, il segno meno esclude una parola, l’asterisco la completa: rottam*.</li>
				<li>Per le notizie di un giorno preciso basta sceglierlo dal calendario; i mesi a fianco restringono i risultati.</li>
			</ul>
		</details>`)}`,
	})}
<section class="sezione sezione--archivio"><div class="largo due-colonne due-colonne--elenco">
	<div class="fissa filtri">
		<h2 class="filtro-titolo">Per giorno</h2>
		${calendario(sito, delMese, giorno?.giorno)}
		<h2 class="filtro-titolo">Per mese</h2>
		<nav class="anni" aria-label="Notizie per mese"><ul>
			<li><a href="/notizie/" data-anno=""${attiva(!mese && !giorno, "page")}><b>Ultime</b> <span>${numero(N.elenco.length)}</span></a></li>
			${mappa(N.mesi, (m) => `<li><a href="${m.indirizzo}" data-anno="${m.mese}" data-quando="a ${data(`${m.mese}-01`, "mese")}"${attiva(m === mese, "page")}><b>${data(`${m.mese}-01`, "breve")}</b> <span>${m.quante}</span></a></li>`)}
		</ul></nav>
		<a class="rimando" href="/circolari/">Le circolari dello studio</a>
	</div>
	<div>${se(testi, `
		<div class="esito-testa"><p class="esito-stato" role="status"></p><p class="ordine" hidden>Ordine: <a href="/notizie/" data-ordine="">pertinenza</a> <a href="/notizie/" data-ordine="data">data</a></p></div>
		<div class="esito-avvisi"></div>
		<div class="esito-righe"></div>
		<noscript><p>La ricerca ha bisogno di JavaScript. In alternativa si può scegliere un giorno dal calendario o un mese.</p></noscript>
		<div id="sfoglia">`)}${se(giorno, `
		<nav class="vicini" aria-label="Giorno precedente e successivo">${vicino(o.prima, "prev", true)}${vicino(o.dopo, "next", false)}</nav>`)}
		${puntata ? ascolta(puntata, { sopra: "Podcast del giorno", titolo: `${puntata.titolo}, da ascoltare`, app: leApp(sito) }) : ""}
		${elenco}${!giorno && !mese && N.giorni.length > GIORNI_IN_PAGINA ? `
		<p class="dopo-elenco"><a class="rimando" href="${N.giorni[GIORNI_IN_PAGINA].indirizzo}">Le notizie del giorno prima: ${data(N.giorni[GIORNI_IN_PAGINA].giorno)}</a></p>` : ""}${se(testi, `
		</div>`)}
	</div>
</div></section>${testi ? `\n</div>\n<script src="/risorse/cerca.js?v=${sito.versione}" defer></script>` : ""}`;
}

/** Una notizia; altre = quelle dello stesso giorno; p.parole = l'impronta del dizionario, per chi arriva dalla ricerca. */
export function notizia(n, sito, altre, p = {}) {
	const mesi = (Date.parse(sito.oggi) - Date.parse(n.data)) / (30 * 864e5), m = n.data.slice(0, 7), puntata = sito.podcast?.delGiorno(n.data);
	return `<article>
	<section class="testa testa--articolo">
		<div class="largo">
			<nav class="percorso" aria-label="Percorso"><a href="/">Home</a><a href="/notizie/">Notizie del giorno</a><a href="/notizie/${m}/">${data(n.data, "mese")}</a><a href="/notizie/${n.data}/">${data(n.data).replace(/ \d{4}$/, "")}</a></nav>
			<h1>${e(n.titolo)}</h1>
			<p class="testa-dati"><time datetime="${n.data}">${data(n.data)}</time> · ${e(n.materia)}</p>
		</div>
	</section>
	<div class="largo articolo">
		<div class="articolo-testo" data-archivio="notizie" data-parole="${p.parole ?? ""}">
			${se(mesi > 3, `<p class="avviso-data">Questa notizia è del ${data(n.data)}: norme, importi e scadenze possono essere cambiati. <a class="rimando" href="/#appuntamento">Chiedere allo studio</a></p>`)}
			${puntata ? `<div class="ascolta-in-cima">${ascolta(puntata, { sopra: "Podcast del giorno", titolo: `${puntata.titolo}, da ascoltare`, app: leApp(sito) })}</div>` : ""}
			<div class="sommario">${n.sommario}</div>
			<div class="testo">${n.corpo}</div>
			${sito.podcast ? `<p class="ascolta-rimando">${icona("cuffie")}<span>${puntata ? `<a href="/notizie/${n.data}/#podcast">Ascolta il podcast del ${data(n.data)}</a>, ${durataInParole(puntata.durata)}` : `<a href="/podcast/">Ascolta il podcast dello studio</a>`}${se(leApp(sito), `, anche su ${leApp(sito)}`)}</span></p>` : ""}
			<p class="fonte notizia-fonte">Sintesi a cura dello studio. Ha carattere informativo e non sostituisce un parere sul caso concreto.</p>
		</div>
		<div class="articolo-lato articolo-lato--invito">${invito.replace("Parlarne con lo studio", "Vi riguarda?").replace(/<p>.*<\/p>/, "<p>I professionisti dello studio sono a disposizione per capire che cosa cambia per voi.</p>")}</div>
	</div>
</article>
${se(altre.length, `<section class="sezione sezione--tenue">
	<div class="largo">
		<h2 class="titolo-medio">Le altre notizie del ${data(n.data)}</h2>
		<ul class="altre altre--notizie">${mappa(altre, (x) => `<li><a href="${x.indirizzo}"><span class="riga-sopra">${e(x.materia)}</span><h3>${e(x.titolo)}</h3></a></li>`)}</ul>
		<p class="dopo-elenco"><a class="rimando" href="/notizie/${n.data}/">Tutte le notizie del ${data(n.data)}</a></p>
	</div>
</section>`)}`;
}

// ---------------------------------------------------------------------------
// Bandi: le schede arrivano da contenuti/bandi.json, riscritto ogni settimana da strumenti/bandi/importa.mjs.
// Sono testi di un altro sito: qui passano sempre da e(), mai come HTML.
// ---------------------------------------------------------------------------
const GRUPPI = [["scadenza", "In scadenza"], ["aperto", "Aperti"], ["apertura", "In apertura"], ["arrivo", "In arrivo"]];
const STATO = { scadenza: "In scadenza", aperto: "Aperto", apertura: "In apertura", arrivo: "In arrivo", chiuso: "Chiuso" };
const nomi = (chiavi, voci) => chiavi.map((k) => voci[k]).join(", ");
const dove = (b) => (b.regione !== "Nazionale" ? b.regione : b.soloIn ? `Solo in ${b.soloIn.join(", ")}` : "Tutta Italia");

/** La colonna a sinistra di un bando in elenco: il giorno che conta (chiusura o apertura), oppure lo stato in parole. */
function quando(b) {
	const giorno = b.stato === "apertura" ? b.apertura : b.stato === "arrivo" ? "" : b.chiusura ?? "";
	const sopra = { scadenza: "Scade il", aperto: giorno ? "Scade il" : "Aperto", apertura: "Apre il", arrivo: "In arrivo", chiuso: "Chiuso il" }[b.stato];
	return `<p class="bando-quando bando-quando--${b.stato}"><span>${sopra}</span>${se(giorno, giorno && `<time datetime="${giorno}"><b>${Number(giorno.slice(8))}</b>${data(giorno, "breve")}</time>`)}</p>`;
}

/** Un bando in elenco. I dati «data-…» servono ai filtri (risorse/sito.js). */
const rigaBando = (b, sito, h = "h3") => `<li class="bando" data-regione="${e(b.regione)}"${se(b.soloIn, ` data-solo="${e((b.soloIn ?? []).join("|"))}"`)} data-tipologie="${b.tipologie.join(" ")}" data-finalita="${b.finalita.join(" ")}">
	${quando(b)}
	<div>
		<p class="riga-sopra">${e(dove(b))} · ${e(b.ente)}</p>
		<${h}><a href="${b.indirizzo}">${e(b.titolo)}</a></${h}>
		<p>${e(b.sintesi)}</p>
		<dl class="bando-dati">
			<div><dt>Importo</dt><dd>${e(b.importo)}</dd></div>
			<div><dt>Per chi</dt><dd>${e(b.beneficiari)}</dd></div>
			<div><dt>Agevolazione</dt><dd>${e(nomi(b.tipologie, sito.bandi.tipologie))}</dd></div>
		</dl>
	</div>
</li>`;

const avvertenza = (sito) => `Sono sintesi: per requisiti, importi e scadenze fanno fede il testo del bando e le comunicazioni dell’ente che lo gestisce.`;

/** L'elenco: i filtri a sinistra (compaiono con JavaScript), i bandi a destra divisi per stato, i chiusi in fondo. */
export function bandi(sito) {
	const B = sito.bandi, vivi = B.elenco.filter((b) => b.stato !== "chiuso"), chiusi = B.elenco.filter((b) => b.stato === "chiuso");
	const regioni = [...new Set(B.elenco.map((b) => b.regione).filter((r) => r !== "Nazionale"))].sort((a, b) => a.localeCompare(b, "it"));
	const usate = (campo, voci) => Object.entries(voci).filter(([k]) => B.elenco.some((b) => b[campo].includes(k)));
	const scelta = (nome, etichetta, tutte, opzioni) => `<label for="bandi-${nome}">${etichetta}</label>
			<select id="bandi-${nome}" name="${nome}"><option value="">${tutte}</option>${mappa(opzioni, ([v, t]) => `<option value="${e(v)}">${e(t)}</option>`)}</select>`;
	return `<div id="bandi">
${testa({
	titolo: "Bandi e agevolazioni",
	testo: "Contributi a fondo perduto, finanziamenti agevolati e voucher per le imprese, nazionali e regionali. Lo studio vi aiuta a capire quali fanno al caso vostro e a preparare la domanda.",
	dentro: `<p class="testa-dati">${alPlurale(vivi.length, "bando aperto o in arrivo", "bandi aperti o in arrivo")} · elenco aggiornato al ${data(B.letto)}</p>`,
})}
<section class="sezione sezione--archivio"><div class="largo due-colonne due-colonne--elenco">
	<div class="fissa filtri">
		<form class="bandi-filtri modulo" hidden>
			<h2 class="filtro-titolo">Scegliere i bandi</h2>
			${scelta("regione", "Dove ha sede l’impresa", "Tutta Italia", [["Nazionale", "Solo bandi nazionali"], ...regioni.map((r) => [r, r])])}
			${scelta("tipologia", "Tipo di agevolazione", "Tutti i tipi", usate("tipologie", B.tipologie))}
			${scelta("finalita", "A che cosa serve", "Tutte le finalità", usate("finalita", B.finalita))}
			<button type="reset" class="rimando" hidden>Togliere i filtri</button>
		</form>
		<div class="lato-contatto">
			<h2>Non sapete quale scegliere?</h2>
			<p>Raccontateci l’investimento che avete in programma: vi diciamo quali agevolazioni si possono chiedere.</p>
			<a class="bottone" href="/contattaci/">Scrivere allo studio</a>
		</div>
	</div>
	<div>
		<p class="esito-stato bandi-stato" role="status"></p>
		${mappa(GRUPPI, ([k, nome]) => {
			const suoi = vivi.filter((b) => b.stato === k);
			return se(suoi.length, `<section class="bandi-gruppo"><h2>${nome} <span>${suoi.length}</span></h2><ul class="bandi">${mappa(suoi, (b) => rigaBando(b, sito))}</ul></section>`);
		})}
		${se(chiusi.length, `<details class="bandi-gruppo bandi-chiusi"><summary><h2>Chiusi <span>${chiusi.length}</span></h2></summary><ul class="bandi">${mappa(chiusi, (b) => rigaBando(b, sito))}</ul></details>`)}
		<p class="bandi-vuoto" hidden>Nessun bando in elenco corrisponde alla scelta. Lo studio può comunque verificare se ci sono agevolazioni adatte al vostro caso: <a class="rimando" href="/contattaci/">scriveteci</a>.</p>
		<p class="fonte bandi-fonte">Le schede sono curate da <a class="rimando" href="${e(B.fonte.pagina)}" rel="noopener">${e(B.fonte.nome)}</a> e vengono rilette ogni settimana; l’ultima lettura è del ${data(B.letto)}. ${avvertenza(sito)}</p>
	</div>
</div></section>
</div>`;
}

/** La scheda di un bando. altri = qualche altro bando ancora aperto, dello stesso territorio o con la stessa finalità. */
export function bando(b, sito, altri) {
	const B = sito.bandi;
	const mancano = b.chiusura ? Math.round((Date.parse(b.chiusura) - Date.parse(sito.oggi)) / 864e5) : 0;
	const avviso = { chiuso: `Questo bando è chiuso. La scheda resta per consultazione: lo studio può dirvi se sono previste nuove edizioni o agevolazioni simili.`, arrivo: "Bando annunciato ma non ancora pubblicato: importi, requisiti e date possono cambiare.", scadenza: mancano > 1 ? `Mancano ${mancano} giorni alla chiusura.` : mancano === 1 ? "Domani è l’ultimo giorno per presentare la domanda." : "Oggi è l’ultimo giorno per presentare la domanda." }[b.stato];
	const fatto = (nome, valore) => se(valore, `<div><dt>${nome}</dt><dd>${e(valore)}</dd></div>`);
	return `<article>
	<section class="testa testa--articolo">
		<div class="largo">
			<nav class="percorso" aria-label="Percorso"><a href="/">Home</a><a href="/bandi/">Bandi e agevolazioni</a></nav>
			<h1>${e(b.titolo)}</h1>
			<p class="testa-dati">${e(dove(b))} · ${e(b.ente)}</p>
		</div>
	</section>
	<div class="largo articolo">
		<div class="articolo-testo">
			${se(avviso, `<p class="avviso-data">${e(avviso)}</p>`)}
			<div class="sommario"><p>${e(b.sintesi)}</p></div>
			<div class="testo">${mappa(b.sezioni, (x) => `<h2>${e(x.t)}</h2>${mappa(x.p ?? [], (t) => `<p>${e(t)}</p>`)}${se(x.l, `<ul>${mappa(x.l ?? [], (t) => `<li>${e(t)}</li>`)}</ul>`)}`)}</div>
			<p class="fonte bandi-fonte">Scheda aggiornata al ${data(b.aggiornata)}, a cura di <a class="rimando" href="${e(B.fonte.pagina)}#${b.id}" rel="noopener">${e(B.fonte.nome)}</a>. ${avvertenza(sito).replace("Sono sintesi", "È una sintesi")}</p>
		</div>
		<div class="articolo-lato">
			<dl class="bando-scheda">
				<div><dt>Stato</dt><dd><b class="stato stato--${b.stato}">${STATO[b.stato]}</b></dd></div>
				${fatto("Scadenza", b.scadenza)}
				${fatto("Importo", b.importo)}
				${fatto("Per chi", b.beneficiari)}
				${fatto("Agevolazione", nomi(b.tipologie, B.tipologie))}
				${fatto("A che cosa serve", nomi(b.finalita, B.finalita))}
				${fatto("Procedura", { sportello: "A sportello: le domande si valutano in ordine di arrivo", graduatoria: "A graduatoria" }[b.procedura])}
				${fatto("Dove", dove(b))}
				${fatto("Ente", b.ente)}
				${fatto("Revisore legale", b.revisore === true ? "Il bando chiede la certificazione del revisore legale" : b.revisore)}
			</dl>
			<div class="lato-contatto">
				<h2>Vi interessa questo bando?</h2>
				<p>Lo studio verifica con voi se l’impresa ha i requisiti e vi assiste nella domanda.</p>
				<a class="bottone" href="#richiesta">Chiedere allo studio</a>
			</div>
		</div>
	</div>
</article>
<section class="sezione sezione--tenue" id="richiesta">
	<div class="largo due-colonne">
		<div>
			<h2>Parlarne con lo <em>studio</em></h2>
			<p class="dichiarazione">Ogni bando ha requisiti, spese ammesse e tempi suoi. Prima di presentare la domanda conviene verificare che l’impresa e l’investimento rientrino davvero.</p>
			<p>Lasciate un recapito: vi richiamiamo per capire la vostra situazione e dirvi se e come partecipare. Nella richiesta è già indicato il bando.</p>
		</div>
		<div class="riquadro modulo"><h2 class="titolo-medio">Richiedere un appuntamento</h2>${modulo(sito, { argomento: "Bandi e agevolazioni", riferimento: `Bando: ${b.titolo}` })}</div>
	</div>
</section>
${se(altri.length, `<section class="sezione"><div class="largo">
	<h2 class="titolo-medio">Altri bandi aperti</h2>
	<ul class="bandi">${mappa(altri, (x) => rigaBando(x, sito))}</ul>
	<p class="dopo-elenco"><a class="rimando" href="/bandi/">Tutti i bandi</a></p>
</div></section>`)}`;
}

export const nonTrovata = () => `${testa({ titolo: "Pagina non trovata", testo: "L’indirizzo non esiste o è cambiato." })}
<section class="sezione"><div class="largo stretto">
	<p class="dichiarazione">Si può cercare tra le circolari oppure tornare alla pagina iniziale.</p>
	${cerca("cerca-404")}
	<p class="bottoni"><a class="bottone" href="/">Pagina iniziale</a> <a class="bottone bottone--chiaro" href="/circolari/">Tutte le circolari</a></p>
</div></section>`;
