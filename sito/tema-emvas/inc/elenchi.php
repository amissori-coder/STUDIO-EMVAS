<?php
/**
 * Elenchi delle circolari: filtri per anno, ricerca, impaginazione.
 */
defined( 'ABSPATH' ) || exit;

define( 'EMVAS_PER_PAGINA', 20 );

/** L'anno chiesto nell'indirizzo (?anno=2025). */
function emvas_anno() {
	$a = isset( $_GET['anno'] ) ? (int) $_GET['anno'] : 0; // phpcs:ignore WordPress.Security.NonceVerification
	return $a >= 2000 && $a <= (int) current_time( 'Y' ) ? $a : 0;
}

add_action(
	'pre_get_posts',
	function ( $q ) {
		if ( is_admin() || ! $q->is_main_query() ) {
			return;
		}
		if ( $q->is_archive() || $q->is_home() || $q->is_search() ) {
			$q->set( 'posts_per_page', EMVAS_PER_PAGINA );
			if ( emvas_anno() ) {
				$q->set( 'date_query', array( array( 'year' => emvas_anno() ) ) );
			}
		}
		if ( $q->is_search() ) {
			$q->set( 'post_type', 'post' );
		}
	}
);

/** Le categorie con almeno un articolo, prima le più ricche; senza la singola «offerte di lavoro». */
function emvas_categorie() {
	return array_filter(
		get_categories( array( 'orderby' => 'count', 'order' => 'DESC' ) ),
		function ( $c ) {
			return 'offerte-di-lavoro' !== $c->slug;
		}
	);
}

/** Dove stanno tutte le pubblicazioni insieme. */
function emvas_link_circolari() {
	$p = emvas_pagina( 'schede-emvas-info' );
	return $p ? get_permalink( $p ) : home_url( '/category/circolari-di-studio/' );
}

/** Gli anni in cui ci sono articoli, nella categoria mostrata. */
function emvas_anni( $categoria = 0 ) {
	global $wpdb;
	$sql = "SELECT DISTINCT YEAR(p.post_date) FROM $wpdb->posts p";
	if ( $categoria ) {
		$sql .= $wpdb->prepare( " INNER JOIN $wpdb->term_relationships r ON r.object_id = p.ID INNER JOIN $wpdb->term_taxonomy t ON t.term_taxonomy_id = r.term_taxonomy_id AND t.taxonomy = 'category' AND t.term_id = %d", $categoria );
	}
	return array_map( 'intval', $wpdb->get_col( $sql . " WHERE p.post_type = 'post' AND p.post_status = 'publish' ORDER BY 1 DESC" ) ); // phpcs:ignore
}

/** La categoria principale di un articolo: la più specifica tra quelle assegnate. */
function emvas_categoria_di( $post = null ) {
	$c = get_the_category( get_post( $post )->ID );
	usort(
		$c,
		function ( $a, $b ) {
			return $a->count - $b->count;
		}
	);
	foreach ( $c as $x ) {
		if ( 'circolari-di-studio' === $x->slug ) {
			return $x;
		}
	}
	return $c ? $c[0] : null;
}

/** I numeri di pagina. */
function emvas_pagine( $query ) {
	if ( $query->max_num_pages < 2 ) {
		return;
	}
	$base = str_replace( 999999, '%#%', esc_url( get_pagenum_link( 999999 ) ) );
	$link = paginate_links(
		array(
			'base'      => $base,
			'format'    => '',
			'current'   => max( 1, (int) get_query_var( 'paged' ), (int) get_query_var( 'page' ) ),
			'total'     => $query->max_num_pages,
			'mid_size'  => 1,
			'prev_text' => emvas_icona( 'indietro' ) . '<span class="nascosto">Pagina precedente</span>',
			'next_text' => emvas_icona( 'freccia' ) . '<span class="nascosto">Pagina successiva</span>',
		)
	);
	echo '<nav class="pagine" aria-label="Pagine dell’elenco">' . $link . '</nav>'; // phpcs:ignore
}
