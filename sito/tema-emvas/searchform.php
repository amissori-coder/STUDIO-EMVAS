<?php
defined( 'ABSPATH' ) || exit;
$emvas_id = wp_unique_id( 'cerca-' );
?>
<form class="cerca" role="search" method="get" action="<?php echo esc_url( home_url( '/' ) ); ?>">
	<label class="nascosto" for="<?php echo esc_attr( $emvas_id ); ?>">Cerca nelle circolari</label>
	<input id="<?php echo esc_attr( $emvas_id ); ?>" type="search" name="s" value="<?php echo esc_attr( get_search_query() ); ?>" placeholder="Cerca: IMU, acconto IVA, omaggi…" required>
	<button type="submit"><?php echo emvas_icona( 'cerca' ); // phpcs:ignore ?><span class="nascosto">Cerca</span></button>
</form>
