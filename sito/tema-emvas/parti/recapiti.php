<?php defined( 'ABSPATH' ) || exit; ?>
<dl class="recapiti">
	<div><dt>Sede</dt><dd>Emvas STP S.r.l.<br><?php echo esc_html( emvas_dato( 'via' ) ); ?>, <?php echo esc_html( emvas_dato( 'citta' ) ); ?><br><a class="rimando" href="https://www.google.com/maps/search/?api=1&amp;query=<?php echo rawurlencode( 'Emvas, ' . emvas_dato( 'via' ) . ', ' . emvas_dato( 'citta' ) ); ?>" rel="noopener" target="_blank">Apri la mappa</a></dd></div>
	<div><dt>Telefono</dt><dd><a href="<?php echo esc_url( emvas_tel() ); ?>"><?php echo esc_html( emvas_dato( 'telefono' ) ); ?></a></dd></div>
	<div><dt>Orari</dt><dd><?php echo esc_html( emvas_dato( 'orari' ) ); ?></dd></div>
	<?php foreach ( array( 'email' => 'Email', 'pec' => 'PEC' ) as $k => $nome ) : ?>
		<?php if ( emvas_dato( $k ) ) : ?>
	<div><dt><?php echo esc_html( $nome ); ?></dt><dd><a href="mailto:<?php echo esc_attr( antispambot( emvas_dato( $k ) ) ); ?>"><?php echo esc_html( antispambot( emvas_dato( $k ) ) ); ?></a></dd></div>
		<?php endif; ?>
	<?php endforeach; ?>
</dl>
