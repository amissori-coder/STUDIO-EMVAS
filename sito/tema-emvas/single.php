<?php
/** Una circolare. */
defined( 'ABSPATH' ) || exit;
get_header();
the_post();
$x     = emvas_scomponi();
$cat   = emvas_categoria_di();
$altre = $cat ? get_posts( array( 'category' => $cat->term_id, 'numberposts' => 4, 'exclude' => array( get_the_ID() ) ) ) : array();
$mesi  = ( current_time( 'timestamp' ) - get_post_time( 'U' ) ) / MONTH_IN_SECONDS;
?>
<article>
	<section class="testa testa--articolo">
		<div class="largo">
			<nav class="percorso" aria-label="Percorso"><a href="<?php echo esc_url( home_url( '/' ) ); ?>">Home</a><a href="<?php echo esc_url( emvas_link_circolari() ); ?>">Circolari</a><?php if ( $cat ) : ?><a href="<?php echo esc_url( get_category_link( $cat ) ); ?>"><?php echo esc_html( emvas_titolo( $cat->name ) ); ?></a><?php endif; ?></nav>
			<h1><?php echo emvas_titolo_di(); // phpcs:ignore ?></h1>
			<p class="testa-dati"><time datetime="<?php echo esc_attr( get_the_date( 'Y-m-d' ) ); ?>"><?php echo esc_html( emvas_data() ); ?></time><?php echo $x['pdf'] && $x['pdf'][0]['numero'] ? ' · ' . esc_html( $x['pdf'][0]['nome'] ) : ''; ?></p>
		</div>
	</section>
	<div class="largo articolo">
		<div class="articolo-testo">
			<?php if ( $mesi > 18 ) : ?>
			<p class="avviso-data">Questa pubblicazione è di <?php echo esc_html( emvas_data( 'mese' ) ); ?>: norme, importi e scadenze possono essere cambiati. <a class="rimando" href="<?php echo esc_url( home_url( '/#appuntamento' ) ); ?>">Chiedi allo studio</a></p>
			<?php endif; ?>
			<?php if ( $x['sommario'] ) : ?>
			<div class="sommario"><?php echo $x['sommario']; // phpcs:ignore ?></div>
			<?php endif; ?>
			<div class="testo"><?php echo $x['corpo']; // phpcs:ignore ?></div>
			<?php if ( $x['etichette'] ) : ?>
			<p class="etichette"><?php echo esc_html( $x['etichette'] ); ?></p>
			<?php endif; ?>
		</div>
		<div class="articolo-lato">
			<?php foreach ( $x['pdf'] as $i => $p ) : ?>
				<?php $file = emvas_file_locale( $p['url'] ); ?>
			<a class="scheda-pdf<?php echo $i ? ' scheda-pdf--altra' : ''; ?>" href="<?php echo esc_url( $p['url'] ); ?>" target="_blank" rel="noopener">
				<?php echo emvas_icona( 'pdf' ); // phpcs:ignore ?>
				<span><b><?php echo esc_html( $p['nome'] ); ?></b><?php echo $p['numero'] ? 'La circolare completa, PDF' : 'Documento PDF'; ?><?php echo $file ? ', ' . esc_html( size_format( filesize( $file ) ) ) : ''; ?></span>
				<?php echo emvas_icona( 'scarica' ); // phpcs:ignore ?>
			</a>
			<?php endforeach; ?>
			<?php if ( count( $x['indice'] ) > 2 ) : ?>
			<nav class="indice" aria-labelledby="titolo-indice">
				<h2 id="titolo-indice">In questa circolare</h2>
				<ol><?php foreach ( $x['indice'] as $v ) : ?><li<?php echo $v['livello'] > 2 ? ' class="sotto"' : ''; ?>><a href="#<?php echo esc_attr( $v['id'] ); ?>"><?php echo esc_html( $v['testo'] ); ?></a></li><?php endforeach; ?></ol>
			</nav>
			<?php endif; ?>
			<div class="lato-contatto">
				<h2>Hai un dubbio su questo tema?</h2>
				<p>Parlane con i nostri professionisti.</p>
				<a class="bottone" href="<?php echo esc_url( home_url( '/#appuntamento' ) ); ?>">Richiedi un appuntamento</a>
			</div>
		</div>
	</div>
</article>
<?php if ( $altre ) : ?>
<section class="sezione sezione--tenue">
	<div class="largo">
		<h2 class="titolo-medio">Altre pubblicazioni in «<?php echo esc_html( emvas_titolo( $cat->name ) ); ?>»</h2>
		<ul class="altre">
			<?php foreach ( $altre as $p ) : ?>
			<li><a href="<?php echo esc_url( get_permalink( $p ) ); ?>"><time datetime="<?php echo esc_attr( get_the_date( 'Y-m-d', $p ) ); ?>"><?php echo esc_html( emvas_data( 'lunga', $p ) ); ?></time><h3><?php echo emvas_titolo_di( $p ); // phpcs:ignore ?></h3></a></li>
			<?php endforeach; ?>
		</ul>
	</div>
</section>
<?php endif; ?>
<?php
get_footer();
