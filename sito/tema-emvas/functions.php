<?php
/**
 * Tema Emvas: impostazioni, menu, dati dello studio, pulizia di ciò che non serve.
 */
defined( 'ABSPATH' ) || exit;

define( 'EMVAS_VERSIONE', '1.0.0' );

require __DIR__ . '/inc/contenuti.php';
require __DIR__ . '/inc/dati.php';
require __DIR__ . '/inc/elenchi.php';

add_action(
	'after_setup_theme',
	function () {
		add_theme_support( 'title-tag' );
		add_theme_support( 'post-thumbnails' );
		add_theme_support( 'automatic-feed-links' );
		add_theme_support( 'html5', array( 'search-form', 'gallery', 'caption', 'style', 'script' ) );
		add_image_size( 'emvas-ritratto', 640, 800, array( 'center', 'top' ) );
		register_nav_menus( array( 'emvas' => 'Menu principale (facoltativo: senza, il tema usa il suo)' ) );
	}
);

add_action(
	'wp_enqueue_scripts',
	function () {
		$v = EMVAS_VERSIONE . '.' . filemtime( __DIR__ . '/assets/sito.css' );
		wp_enqueue_style( 'emvas', get_template_directory_uri() . '/assets/sito.css', array(), $v );
		wp_enqueue_script( 'emvas', get_template_directory_uri() . '/assets/sito.js', array(), $v, true );
	}
);

/*
 * Il visualizzatore dei PDF, il vecchio impaginatore, la giostra di immagini e simili non servono più a chi
 * legge: il tema mostra il PDF con un collegamento diretto. I plugin restano installati e attivi, ma i loro
 * file non si caricano nelle pagine pubbliche.
 */
function emvas_senza_file_inutili( $tag, $handle, $src ) {
	if ( is_admin() || ! $src ) {
		return $tag;
	}
	return preg_match( '#/plugins/(3d-flipbook-dflip-lite|dflip|LayerSlider|js_composer|embed-any-document|pdf-embedder|download-manager|instagram-feed|redux-framework)/#', $src ) ? '' : $tag;
}
add_filter( 'script_loader_tag', 'emvas_senza_file_inutili', 99, 3 );
add_filter(
	'style_loader_tag',
	function ( $tag, $handle, $src ) {
		return false !== strpos( (string) $src, 'fonts.googleapis.com' ) ? '' : emvas_senza_file_inutili( $tag, $handle, $src );
	},
	99,
	3
);
remove_action( 'wp_head', 'print_emoji_detection_script', 7 );
remove_action( 'wp_print_styles', 'print_emoji_styles' );

add_action(
	'wp_head',
	function () {
		$u = esc_url( get_template_directory_uri() );
		if ( ! has_site_icon() ) {
			echo '<link rel="icon" href="' . $u . '/assets/img/icona.svg" type="image/svg+xml">' . "\n"; // phpcs:ignore
		}
		echo '<link rel="preload" href="' . $u . '/assets/font/montserrat-latin.woff2" as="font" type="font/woff2" crossorigin>' . "\n"; // phpcs:ignore
		echo '<meta name="theme-color" content="#05203d">' . "\n";
	},
	2
);

/* I titoli tutti maiuscoli si scrivono in modo normale anche nella scheda del browser. */
add_filter(
	'document_title_parts',
	function ( $p ) {
		$p['title'] = emvas_titolo( $p['title'] );
		if ( isset( $p['site'] ) && 'TAX' === $p['site'] ) {
			$p['site'] = 'Emvas';
		}
		return $p;
	}
);

/* La pagina «About Us» contiene ancora i testi di esempio del vecchio tema: porta a «La società». */
add_action(
	'template_redirect',
	function () {
		if ( is_page( 'about-us' ) ) {
			$p = get_page_by_path( 'la-societa' );
			wp_safe_redirect( $p ? get_permalink( $p ) : home_url( '/' ), 302 );
			exit;
		}
	}
);

/* Il sito è in italiano, qualunque sia la lingua impostata nel pannello. */
add_filter(
	'language_attributes',
	function () {
		return 'lang="it-IT"';
	}
);

/** Una data in italiano: 'breve' = «dic 2026», 'lunga' = «20 dicembre 2026», 'mese' = «dicembre 2026». */
function emvas_data( $forma = 'lunga', $post = null ) {
	$mesi = array( '', 'gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre' );
	list( $a, $m, $g ) = array_map( 'intval', explode( '-', substr( get_post( $post )->post_date, 0, 10 ) ) );
	if ( 'breve' === $forma ) {
		return mb_substr( $mesi[ $m ], 0, 3 ) . ' ' . $a;
	}
	return ( 'mese' === $forma ? '' : ( 1 === $g ? '1°' : $g ) . ' ' ) . $mesi[ $m ] . ' ' . $a;
}

/* I commenti non sono usati sul sito. */
add_filter( 'comments_open', '__return_false' );

/** Un'icona a filo, disegnata qui: nessun carattere di icone da scaricare. */
function emvas_icona( $nome ) {
	$t = array(
		'cerca'    => '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
		'giu'      => '<path d="m6 9 6 6 6-6"/>',
		'freccia'  => '<path d="M5 12h14m-6-6 6 6-6 6"/>',
		'indietro' => '<path d="M19 12H5m6 6-6-6 6-6"/>',
		'pdf'      => '<path d="M14 3H6v18h12V7z"/><path d="M14 3v4h4M9 13h6M9 17h4"/>',
		'scarica'  => '<path d="M12 4v11m-5-5 5 5 5-5M5 20h14"/>',
		'fuori'    => '<path d="M14 5h5v5m0-5-9 9M18 14v5H5V6h5"/>',
	);
	return '<svg class="icona" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">' . $t[ $nome ] . '</svg>';
}
