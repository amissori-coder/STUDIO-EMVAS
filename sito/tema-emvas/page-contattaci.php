<?php
defined( 'ABSPATH' ) || exit;
$modulo = emvas_modulo_di( get_queried_object_id() );
get_header();
get_template_part( 'parti/testa', null, array( 'titolo' => 'Contatti', 'testo' => 'Saremo lieti di rispondere alle vostre domande, dal lunedì al venerdì dalle 9:00 alle 18:00.' ) );
?>
<section class="sezione">
	<div class="largo due-colonne">
		<div><h2 class="titolo-medio">Dove siamo</h2><?php get_template_part( 'parti/recapiti' ); ?></div>
		<div class="riquadro modulo"><h2 class="titolo-medio">Scrivici</h2>
			<?php echo $modulo ? $modulo : '<p>Chiamaci allo <a class="rimando" href="' . esc_url( emvas_tel() ) . '">' . esc_html( emvas_dato( 'telefono' ) ) . '</a>.</p>'; // phpcs:ignore ?>
		</div>
	</div>
</section>
<?php
get_footer();
