<?php
defined( 'ABSPATH' ) || exit;
the_post();
$v     = emvas_voci();
$testi = emvas_testi();
get_header();
get_template_part( 'parti/testa', null, array( 'titolo' => 'La società', 'testo' => 'Per i clienti, l’unico referente dei servizi professionali di natura legale, fiscale e del lavoro.' ) );
?>
<section class="sezione">
	<div class="largo due-colonne">
		<div class="societa-testo"><?php echo wp_kses_post( $v['apertura'] ); ?></div>
		<figure class="foto-taglio"><img src="<?php echo esc_url( get_template_directory_uri() ); ?>/assets/img/legale.jpg" width="1000" height="1200" alt="Un professionista dello studio consulta un codice"></figure>
	</div>
	<?php if ( $v['voci'] ) : ?>
	<div class="largo">
		<ul class="punti punti--tre">
			<?php foreach ( $v['voci'] as $x ) : ?>
			<li><h2><?php echo esc_html( $x['titolo'] ); ?></h2><?php echo wp_kses_post( $x['testo'] ); ?></li>
			<?php endforeach; ?>
		</ul>
	</div>
	<?php endif; ?>
</section>
<section class="sezione sezione--tenue">
	<div class="largo due-colonne due-colonne--domande">
		<h2>Che cos’è una società tra <em>professionisti</em></h2>
		<div class="testo"><?php foreach ( $testi['stp'] as $t ) : ?><p><?php echo esc_html( $t ); ?></p><?php endforeach; ?></div>
	</div>
</section>
<section class="sezione">
	<div class="largo">
		<h2 class="titolo-medio">I professionisti</h2>
		<?php get_template_part( 'parti/persone' ); ?>
	</div>
</section>
<?php
get_footer();
