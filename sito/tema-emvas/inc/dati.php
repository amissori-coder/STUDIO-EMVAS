<?php
/**
 * I dati dello studio e i testi della pagina iniziale. I valori qui sotto vengono dal sito precedente; quelli
 * principali si cambiano da Aspetto > Personalizza > «Studio Emvas», senza toccare i file.
 */
defined( 'ABSPATH' ) || exit;

function emvas_campi() {
	return array(
		'telefono'     => array( 'Telefono', '06 69411430' ),
		'orari'        => array( 'Orari', 'Dal lunedì al venerdì, 9:00 – 18:00' ),
		'via'          => array( 'Via e numero', 'Piazza dell’Emporio 11A' ),
		'citta'        => array( 'CAP e città', '00153 Roma' ),
		'email'        => array( 'Email (se vuota non compare)', '' ),
		'pec'          => array( 'PEC (se vuota non compare)', '' ),
		'piva'         => array( 'Dati societari: partita IVA, REA, capitale (se vuoto non compare)', '' ),
		'linkedin'     => array( 'Pagina LinkedIn', 'https://www.linkedin.com/company/emvas-stp' ),
		'area_clienti' => array( 'Indirizzo dell’area clienti (se vuoto il pulsante non compare)', '' ),
		'iscrizioni'   => array( 'Iscrizione alle circolari: indirizzo della piattaforma (se vuoto il modulo non compare)', 'https://app.emvas.cloud/api/iscrizione' ),
		'titolo'       => array( 'Apertura: titolo', 'Per reagire al meglio ai cambiamenti legislativi, cogliendo le nuove opportunità' ),
		'risalto'      => array( 'Apertura: parole del titolo in azzurro', 'nuove opportunità' ),
		'motto'        => array( 'Apertura: motto', 'Un unico interlocutore, per progettare l’azienda del futuro.' ),
		'apertura'     => array( 'Apertura: testo', 'In uno scenario economico sempre più complesso, garantiamo l’assistenza più innovativa, puntuale ed efficiente.' ),
		'soci'         => array( 'Cifre: soci fondatori', '4' ),
		'collaboratori' => array( 'Cifre: collaboratori', '8' ),
		'aziende'      => array( 'Cifre: aziende clienti', '100+' ),
	);
}

/** Un dato dello studio. */
function emvas_dato( $nome ) {
	$campi = emvas_campi();
	return trim( (string) get_theme_mod( 'emvas_' . $nome, $campi[ $nome ][1] ) );
}

add_action(
	'customize_register',
	function ( $c ) {
		$c->add_section( 'emvas', array( 'title' => 'Studio Emvas', 'priority' => 1 ) );
		foreach ( emvas_campi() as $nome => $campo ) {
			$c->add_setting( 'emvas_' . $nome, array( 'default' => $campo[1], 'sanitize_callback' => in_array( $nome, array( 'linkedin', 'area_clienti', 'iscrizioni' ), true ) ? 'esc_url_raw' : 'sanitize_text_field' ) );
			$c->add_control( 'emvas_' . $nome, array( 'section' => 'emvas', 'label' => $campo[0], 'type' => in_array( $nome, array( 'titolo', 'motto', 'apertura', 'piva' ), true ) ? 'textarea' : 'text' ) );
		}
	}
);

/** Il numero di telefono in forma componibile. */
function emvas_tel() {
	return 'tel:+39' . preg_replace( '/\D/', '', emvas_dato( 'telefono' ) );
}

/** Una pagina del sito dal suo indirizzo («servizi/legal»). */
function emvas_pagina( $percorso ) {
	$p = get_page_by_path( $percorso );
	return $p && 'publish' === $p->post_status ? $p : null;
}

/** L'indirizzo di una pagina, o la pagina iniziale se non c'è. */
function emvas_link( $percorso ) {
	$p = emvas_pagina( $percorso );
	return $p ? get_permalink( $p ) : home_url( '/' );
}

/** Le pagine dentro un'altra, nell'ordine voluto; quelle nuove si aggiungono in fondo da sole. */
function emvas_sottopagine( $madre, $ordine ) {
	$p = emvas_pagina( $madre );
	if ( ! $p ) {
		return array();
	}
	$figlie = get_pages( array( 'parent' => $p->ID, 'sort_column' => 'menu_order,post_title' ) );
	usort(
		$figlie,
		function ( $a, $b ) use ( $ordine ) {
			$x = array_search( $a->post_name, $ordine, true );
			$y = array_search( $b->post_name, $ordine, true );
			return ( false === $x ? 99 : $x ) - ( false === $y ? 99 : $y );
		}
	);
	return $figlie;
}

function emvas_servizi() {
	return emvas_sottopagine( 'servizi', array( 'legal', 'tax', 'job', 'start-up-innovative', 'internazionalizzazione', 'marchi-e-brevetti', 'enti-no-profit', 'trasferimento-generazione-e-tutela-del-patrimonio' ) );
}

function emvas_professionisti() {
	return emvas_sottopagine( 'i-professionisti', array( 'andrea-missori', 'eugenio-samori', 'stefano-rocchi', 'valentina-martire' ) );
}

/** In poche parole che cosa comprende un servizio: i titoli dei suoi paragrafi, o le prime righe. */
function emvas_servizio_in_breve( $p ) {
	$voci = wp_list_pluck( emvas_voci( $p )['voci'], 'titolo' );
	if ( count( $voci ) > 1 ) {
		foreach ( $voci as $i => $v ) {
			$voci[ $i ] = $i && ! preg_match( '/^\p{Lu}{2}/u', $v ) ? mb_strtolower( mb_substr( $v, 0, 1 ) ) . mb_substr( $v, 1 ) : $v;
		}
		return implode( ', ', array_slice( $voci, 0, 4 ) ) . ( count( $voci ) > 4 ? '…' : '.' );
	}
	return emvas_riassunto( $p, 20 );
}

/** Qualifica e profilo di un professionista: la prima voce in grassetto è la qualifica. */
function emvas_persona( $p ) {
	$v = emvas_voci( $p );
	$q = $v['voci'] ? $v['voci'][0] : array( 'titolo' => '', 'testo' => $v['apertura'] );
	return array( 'qualifica' => $q['titolo'], 'profilo' => $q['testo'] );
}

/**
 * Il ritratto di un professionista. Nell'ordine: l'immagine in evidenza della sua pagina, il file
 * assets/img/persone/<indirizzo della pagina>.jpg del tema, la fotografia messa nel testo della pagina.
 */
function emvas_ritratto( $p, $misura, $attributi ) {
	$p    = get_post( $p );
	$file = '/assets/img/persone/' . $p->post_name . '.jpg';
	$id   = (int) get_post_thumbnail_id( $p );
	if ( ! $id && is_file( get_template_directory() . $file ) ) {
		$m = getimagesize( get_template_directory() . $file );
		return '<img class="ritratto-chiaro" src="' . esc_url( get_template_directory_uri() . $file ) . '" width="' . (int) $m[0] . '" height="' . (int) $m[1] . '" alt="' . esc_attr( $attributi['alt'] ) . '" loading="' . esc_attr( isset( $attributi['loading'] ) ? $attributi['loading'] : 'lazy' ) . '">';
	}
	$id = $id ? $id : emvas_immagine_di( $p );
	return $id ? wp_get_attachment_image( $id, $misura, false, $attributi ) : '';
}

/** Testi della pagina iniziale ripresi dal sito precedente. */
function emvas_testi() {
	return array(
		'perche' => array(
			array( 'Esperti', 'Al fianco di oltre 100 aziende, Emvas è molto più che una società tra professionisti.' ),
			array( 'Entusiasti', 'Un team giovane ed entusiasta è sempre pronto per aiutarti.' ),
			array( 'Professionali', 'Con i nostri esperti otterrai sempre il miglior risultato.' ),
		),
		'domande' => array(
			array( 'Devo costituire un’azienda, posso rivolgermi a voi?', 'Emvas assiste imprenditori e professionisti in ogni fase, dall’idea alla costituzione, fino alla liquidazione.' ),
			array( 'La vostra sede è a Roma, la nostra azienda è di Milano: possiamo rivolgerci a voi?', 'Emvas lavora con aziende dislocate in tutta Italia e anche all’estero. Oltre a garantire la nostra presenza presso la vostra sede, i nostri strumenti ci consentono uno scambio documentale immediato, anche cartaceo oltre che virtuale.' ),
			array( 'Abbiamo bisogno di un parere su una questione delicata, per poi decidere se affidarvi l’incarico. Il primo colloquio sarà a pagamento?', 'No, saremo lieti di ascoltarvi, offrirvi un parere e consigliarvi in via preliminare.' ),
		),
		'stp' => array(
			'La costituzione di società tra professionisti per l’esercizio di professioni regolamentate in ordini professionali è espressamente disciplinata dall’art. 10 della legge 12 novembre 2011, n. 183 (legge di stabilità per il 2012), e dal successivo decreto attuativo del Ministero della Giustizia 8 febbraio 2013, n. 34.',
			'L’unica forma associativa consentita ai professionisti prima della legge anzidetta era quella dello “studio associato”, costituito solo tra soggetti regolarmente iscritti ad un albo professionale, e comprendente nella denominazione il nome e il cognome di tutti gli associati.',
			'Nell’ambito di applicazione della società tra professionisti può esserci solo l’esercizio delle professioni “protette”: non possono avere per oggetto l’esercizio di attività professionali non organizzate in ordini e collegi. L’incarico professionale conferito alla società può essere eseguito solo dai soci in possesso dei requisiti per l’esercizio della prestazione professionale richiesta.',
		),
	);
}
