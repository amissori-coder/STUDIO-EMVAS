<?php
defined( 'ABSPATH' ) || exit;
get_header();
get_template_part( 'parti/testa', null, array( 'titolo' => 'I professionisti', 'testo' => 'Commercialisti, consulenti del lavoro e avvocati, iscritti ai propri albi, che lavorano insieme su ogni incarico.' ) );
?>
<section class="sezione"><div class="largo"><?php get_template_part( 'parti/persone' ); ?></div></section>
<?php
get_footer();
