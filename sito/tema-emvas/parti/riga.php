<?php
/** Una circolare in elenco: data, titolo, riassunto, PDF. */
defined( 'ABSPATH' ) || exit;
$pdf = emvas_pdf();
$cat = emvas_categoria_di();
$num = $pdf ? $pdf[0]['numero'] : 0;
?>
<li class="riga">
	<time datetime="<?php echo esc_attr( get_the_date( 'Y-m-d' ) ); ?>"><b><?php echo esc_html( get_the_date( 'j' ) ); ?></b><?php echo esc_html( emvas_data( 'breve' ) ); ?></time>
	<div>
		<p class="riga-sopra"><?php echo $cat ? esc_html( emvas_titolo( $cat->name ) ) : ''; ?><?php echo $num ? ' · n. ' . (int) $num : ''; ?></p>
		<h3><a href="<?php the_permalink(); ?>"><?php echo emvas_titolo_di(); // phpcs:ignore ?></a></h3>
		<p><?php echo esc_html( emvas_riassunto( null, 26 ) ); ?></p>
	</div>
	<?php if ( $pdf ) : ?>
	<a class="riga-pdf" href="<?php echo esc_url( $pdf[0]['url'] ); ?>" target="_blank" rel="noopener"><?php echo emvas_icona( 'pdf' ); // phpcs:ignore ?>PDF<span class="nascosto">: <?php echo emvas_titolo_di(); // phpcs:ignore ?></span></a>
	<?php endif; ?>
</li>
