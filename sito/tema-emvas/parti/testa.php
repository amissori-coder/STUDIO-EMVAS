<?php
/** La fascia blu in cima alle pagine interne: percorso, titolo, riga di testo. */
defined( 'ABSPATH' ) || exit;
$args = wp_parse_args( $args, array( 'percorso' => array(), 'titolo' => '', 'testo' => '' ) );
?>
<section class="testa">
	<div class="largo">
		<nav class="percorso" aria-label="Percorso"><a href="<?php echo esc_url( home_url( '/' ) ); ?>">Home</a><?php foreach ( $args['percorso'] as $nome => $url ) : ?><a href="<?php echo esc_url( $url ); ?>"><?php echo esc_html( $nome ); ?></a><?php endforeach; ?></nav>
		<h1><?php echo esc_html( $args['titolo'] ); ?></h1>
		<?php if ( $args['testo'] ) : ?>
		<p class="testa-testo"><?php echo esc_html( $args['testo'] ); ?></p>
		<?php endif; ?>
	</div>
</section>
