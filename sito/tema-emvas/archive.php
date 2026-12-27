<?php
/** Elenco di una categoria (o di un altro archivio). */
defined( 'ABSPATH' ) || exit;
get_header();
$cat = is_category() ? get_queried_object() : null;
get_template_part( 'parti/testa', null, array(
	'percorso' => array( 'Circolari' => emvas_link_circolari() ),
	'titolo'   => $cat ? emvas_titolo( $cat->name ) : wp_strip_all_tags( get_the_archive_title() ),
	'testo'    => $cat && $cat->description ? wp_strip_all_tags( $cat->description ) : '',
) );
get_template_part( 'parti/elenco', null, array( 'query' => $GLOBALS['wp_query'], 'categoria' => $cat ? $cat->term_id : 0, 'base' => $cat ? get_category_link( $cat ) : emvas_link_circolari() ) );
get_footer();
