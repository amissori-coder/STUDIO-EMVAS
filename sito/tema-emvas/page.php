<?php
/** Una pagina. Servizi e professionisti hanno la loro forma; le altre mostrano il testo. */
defined( 'ABSPATH' ) || exit;
the_post();
$madre = wp_get_post_parent_id( get_the_ID() ) ? get_post_field( 'post_name', wp_get_post_parent_id( get_the_ID() ) ) : '';
get_header();
if ( 'servizi' === $madre ) {
	get_template_part( 'parti/servizio' );
} elseif ( 'i-professionisti' === $madre ) {
	get_template_part( 'parti/persona' );
} else {
	$x      = emvas_scomponi();
	$modulo = emvas_modulo_di( get_the_ID() );
	get_template_part( 'parti/testa', null, array( 'titolo' => emvas_titolo( get_the_title() ) ) );
	?>
	<div class="largo articolo articolo--pagina">
		<div class="articolo-testo">
			<?php if ( $x['corpo'] || $x['sommario'] || $modulo ) : ?>
			<div class="testo"><?php echo $x['sommario'] . $x['corpo']; // phpcs:ignore ?></div>
				<?php echo $modulo ? '<div class="modulo">' . $modulo . '</div>' : ''; // phpcs:ignore ?>
			<?php else : ?>
			<p class="dichiarazione">Questa pagina è in preparazione.</p>
			<p>Per informazioni chiamaci allo <a class="rimando" href="<?php echo esc_url( emvas_tel() ); ?>"><?php echo esc_html( emvas_dato( 'telefono' ) ); ?></a> o <a class="rimando" href="<?php echo esc_url( emvas_link( 'contattaci' ) ); ?>">scrivici</a>.</p>
			<?php endif; ?>
			<?php foreach ( $x['pdf'] as $p ) : ?>
			<p><a class="rimando" href="<?php echo esc_url( $p['url'] ); ?>" target="_blank" rel="noopener"><?php echo esc_html( $p['nome'] ); ?> (PDF)</a></p>
			<?php endforeach; ?>
		</div>
	</div>
	<?php
}
get_footer();
