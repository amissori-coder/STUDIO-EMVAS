<?php
defined( 'ABSPATH' ) || exit;
$args = wp_parse_args( $args, array( 'escluso' => 0 ) );
?>
<ul class="persone">
	<?php foreach ( emvas_professionisti() as $p ) : ?>
		<?php
		if ( $p->ID === $args['escluso'] ) {
			continue;
		}
		$chi = emvas_persona( $p );
		?>
	<li><a href="<?php echo esc_url( get_permalink( $p ) ); ?>">
		<?php echo $chi['foto'] ? wp_get_attachment_image( $chi['foto'], 'medium_large', false, array( 'alt' => '', 'sizes' => '(min-width: 1000px) 300px, 50vw' ) ) : ''; ?>
		<h3><?php echo esc_html( get_the_title( $p ) ); ?></h3>
		<p><?php echo esc_html( $chi['qualifica'] ); ?></p>
		<span class="rimando">Profilo</span>
	</a></li>
	<?php endforeach; ?>
</ul>
