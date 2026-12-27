<?php
/** Risultati della ricerca nelle circolari. */
defined( 'ABSPATH' ) || exit;
get_header();
get_template_part( 'parti/testa', null, array( 'percorso' => array( 'Circolari' => emvas_link_circolari() ), 'titolo' => 'Ricerca: «' . get_search_query( false ) . '»' ) );
get_template_part( 'parti/elenco', null, array( 'query' => $GLOBALS['wp_query'], 'categoria' => 0, 'base' => add_query_arg( 's', rawurlencode( get_search_query( false ) ), home_url( '/' ) ) ) );
get_footer();
