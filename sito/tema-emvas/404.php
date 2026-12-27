<?php
defined( 'ABSPATH' ) || exit;
get_header();
get_template_part( 'parti/testa', null, array( 'titolo' => 'Pagina non trovata', 'testo' => 'L’indirizzo non esiste o è cambiato.' ) );
?>
<section class="sezione"><div class="largo stretto">
	<p class="dichiarazione">Cerca tra le circolari, oppure torna alla pagina iniziale.</p>
	<?php get_search_form(); ?>
	<p class="bottoni"><a class="bottone" href="<?php echo esc_url( home_url( '/' ) ); ?>">Pagina iniziale</a> <a class="bottone bottone--chiaro" href="<?php echo esc_url( emvas_link_circolari() ); ?>">Tutte le circolari</a></p>
</div></section>
<?php
get_footer();
