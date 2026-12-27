<?php
/** Tutte le pubblicazioni insieme (la pagina «Schede emvas.info» del sito). */
defined( 'ABSPATH' ) || exit;
$q = new WP_Query( array(
	'post_type'           => 'post',
	'posts_per_page'      => EMVAS_PER_PAGINA,
	'paged'               => max( 1, (int) get_query_var( 'paged' ), (int) get_query_var( 'page' ) ),
	'ignore_sticky_posts' => true,
	'date_query'          => emvas_anno() ? array( array( 'year' => emvas_anno() ) ) : array(),
) );
get_header();
get_template_part( 'parti/testa', null, array( 'titolo' => 'Circolari e approfondimenti', 'testo' => 'Le novità fiscali, del lavoro e di finanza agevolata spiegate dallo studio, con la circolare completa in PDF.' ) );
get_template_part( 'parti/elenco', null, array( 'query' => $q, 'categoria' => 0, 'base' => get_permalink( get_queried_object_id() ) ) );
get_footer();
