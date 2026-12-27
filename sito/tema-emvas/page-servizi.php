<?php
defined( 'ABSPATH' ) || exit;
get_header();
get_template_part( 'parti/testa', null, array( 'titolo' => 'Servizi', 'testo' => 'L’unico referente dei servizi professionali di natura legale, fiscale e del lavoro.' ) );
?>
<section class="sezione"><div class="largo">
	<ul class="griglia-servizi">
		<?php foreach ( emvas_servizi() as $i => $p ) : ?>
		<li><a href="<?php echo esc_url( get_permalink( $p ) ); ?>">
			<span class="numero"><?php echo esc_html( sprintf( '%02d', $i + 1 ) ); ?></span>
			<h2><?php echo emvas_titolo_di( $p ); // phpcs:ignore ?></h2>
			<p><?php echo esc_html( emvas_servizio_in_breve( $p ) ); ?></p>
		</a></li>
		<?php endforeach; ?>
		<li class="servizio-blu"><a href="<?php echo esc_url( home_url( '/#appuntamento' ) ); ?>">
			<h2>Non sai da dove partire?</h2>
			<p>Saremo lieti di ascoltarvi, offrirvi un parere e consigliarvi in via preliminare.</p>
			<span class="rimando">Richiedi un appuntamento</span>
		</a></li>
	</ul>
</div></section>
<?php
get_footer();
