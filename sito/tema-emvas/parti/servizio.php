<?php
/** Un servizio: le voci del testo in righe, la fotografia o il disegno della pagina, gli altri servizi. */
defined( 'ABSPATH' ) || exit;
$v    = emvas_voci();
$foto = array( 'legal' => 'legale.jpg', 'tax' => 'studio.jpg', 'job' => 'lavoro.jpg' );
$slug = get_post_field( 'post_name', get_the_ID() );
get_template_part( 'parti/testa', null, array( 'percorso' => array( 'Servizi' => emvas_link( 'servizi' ) ), 'titolo' => emvas_titolo( get_the_title() ) ) );
$righe = $v['voci'];
if ( ! $righe ) {
	preg_match_all( '/<(p|li)>(.*?)<\/\1>/s', preg_replace( '/<br\s*\/?>/', '</p><p>', $v['apertura'] ), $m );
	foreach ( $m[2] as $t ) {
		$righe[] = array( 'titolo' => '', 'testo' => '<p>' . trim( $t ) . '</p>' );
	}
	$v['apertura'] = '';
}
?>
<section class="sezione">
	<div class="largo due-colonne due-colonne--servizio">
		<div>
			<?php echo $v['apertura'] ? '<div class="dichiarazione">' . wp_kses_post( $v['apertura'] ) . '</div>' : ''; ?>
			<ul class="voci<?php echo $righe && '' === $righe[0]['titolo'] ? ' voci--semplici' : ''; ?>">
				<?php foreach ( $righe as $r ) : ?>
				<li><?php echo $r['titolo'] ? '<h2>' . esc_html( $r['titolo'] ) . '</h2>' : ''; ?><div><?php echo wp_kses_post( $r['testo'] ); ?></div></li>
				<?php endforeach; ?>
			</ul>
		</div>
		<div class="servizio-lato">
			<?php if ( isset( $foto[ $slug ] ) ) : ?>
			<figure class="foto-taglio"><img src="<?php echo esc_url( get_template_directory_uri() . '/assets/img/' . $foto[ $slug ] ); ?>" width="1000" height="1200" alt="" loading="lazy"></figure>
			<?php endif; ?>
			<div class="lato-contatto">
				<h2>Parliamone</h2>
				<p>Il primo colloquio serve a capire la situazione e a consigliarvi in via preliminare.</p>
				<a class="bottone" href="<?php echo esc_url( home_url( '/#appuntamento' ) ); ?>">Richiedi un appuntamento</a>
			</div>
			<nav class="indice" aria-labelledby="altri-servizi">
				<h2 id="altri-servizi">Gli altri servizi</h2>
				<ul><?php foreach ( emvas_servizi() as $p ) : ?><?php if ( $p->ID !== get_the_ID() ) : ?><li><a href="<?php echo esc_url( get_permalink( $p ) ); ?>"><?php echo emvas_titolo_di( $p ); // phpcs:ignore ?></a></li><?php endif; ?><?php endforeach; ?></ul>
			</nav>
		</div>
	</div>
</section>
