<?php
/** Il profilo di un professionista. */
defined( 'ABSPATH' ) || exit;
$chi = emvas_persona( get_post() );
get_template_part( 'parti/testa', null, array( 'percorso' => array( 'I professionisti' => emvas_link( 'i-professionisti' ) ), 'titolo' => get_the_title(), 'testo' => $chi['qualifica'] ) );
?>
<section class="sezione">
	<div class="largo due-colonne due-colonne--persona">
		<figure class="ritratto"><?php echo $chi['foto'] ? wp_get_attachment_image( $chi['foto'], 'large', false, array( 'alt' => get_the_title(), 'sizes' => '(min-width: 1000px) 420px, 100vw' ) ) : ''; ?></figure>
		<div class="testo"><?php echo wp_kses_post( $chi['profilo'] ); ?>
			<p><a class="bottone" href="<?php echo esc_url( home_url( '/#appuntamento' ) ); ?>">Richiedi un appuntamento</a></p>
		</div>
	</div>
</section>
<section class="sezione sezione--tenue">
	<div class="largo">
		<h2 class="titolo-medio">Gli altri professionisti</h2>
		<?php get_template_part( 'parti/persone', null, array( 'escluso' => get_the_ID() ) ); ?>
	</div>
</section>
