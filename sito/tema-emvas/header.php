<?php
defined( 'ABSPATH' ) || exit;
$emvas_su_servizi = is_page( 'servizi' ) || ( is_page() && wp_get_post_parent_id( get_queried_object_id() ) && 'servizi' === get_post_field( 'post_name', wp_get_post_parent_id( get_queried_object_id() ) ) );
$emvas_su_persone = is_page( 'i-professionisti' ) || ( is_page() && wp_get_post_parent_id( get_queried_object_id() ) && 'i-professionisti' === get_post_field( 'post_name', wp_get_post_parent_id( get_queried_object_id() ) ) );
$emvas_su_elenchi = is_single() || is_archive() || is_search() || is_page( array( 'schede-emvas-info', 'speciali-emvas-info' ) );
$emvas_attiva     = function ( $si ) {
	return $si ? ' aria-current="true"' : '';
};
?>
<!doctype html>
<html <?php language_attributes(); ?>>
<head>
<meta charset="<?php bloginfo( 'charset' ); ?>">
<meta name="viewport" content="width=device-width, initial-scale=1">
<?php wp_head(); ?>
</head>
<body <?php body_class(); ?>>
<?php wp_body_open(); ?>
<a class="salta" href="#contenuto">Vai al contenuto</a>
<section class="barra" aria-label="Recapiti">
	<div class="largo">
		<p>Società tra professionisti: legale, fiscale e lavoro</p>
		<ul>
			<li class="barra-orari"><?php echo esc_html( emvas_dato( 'orari' ) ); ?></li>
			<li><a href="<?php echo esc_url( emvas_tel() ); ?>"><?php echo esc_html( emvas_dato( 'telefono' ) ); ?></a></li>
			<?php if ( emvas_dato( 'linkedin' ) ) : ?>
			<li><a href="<?php echo esc_url( emvas_dato( 'linkedin' ) ); ?>" rel="noopener">LinkedIn</a></li>
			<?php endif; ?>
			<?php if ( emvas_dato( 'area_clienti' ) ) : ?>
			<li><a href="<?php echo esc_url( emvas_dato( 'area_clienti' ) ); ?>">Area clienti</a></li>
			<?php endif; ?>
		</ul>
	</div>
</section>
<header class="testata">
	<div class="largo">
		<a class="logo" href="<?php echo esc_url( home_url( '/' ) ); ?>"><img src="<?php echo esc_url( get_template_directory_uri() ); ?>/assets/img/logo.png" width="432" height="117" alt="Emvas, pagina iniziale"></a>
		<button class="apri-menu" type="button" aria-expanded="false" aria-controls="menu"><span></span><span></span><b class="nascosto">Menu</b></button>
		<nav id="menu" class="menu" aria-label="Principale">
			<?php if ( has_nav_menu( 'emvas' ) ) : ?>
				<?php wp_nav_menu( array( 'theme_location' => 'emvas', 'container' => false, 'depth' => 1, 'items_wrap' => '<ul>%3$s</ul>' ) ); ?>
			<?php else : ?>
			<ul>
				<li><a href="<?php echo esc_url( emvas_link( 'la-societa' ) ); ?>"<?php echo $emvas_attiva( is_page( 'la-societa' ) ); // phpcs:ignore ?>>La società</a></li>
				<li><a href="<?php echo esc_url( emvas_link( 'i-professionisti' ) ); ?>"<?php echo $emvas_attiva( $emvas_su_persone ); // phpcs:ignore ?>>Professionisti</a></li>
				<li class="con-tendina">
					<a href="<?php echo esc_url( emvas_link( 'servizi' ) ); ?>"<?php echo $emvas_attiva( $emvas_su_servizi ); // phpcs:ignore ?>>Servizi</a>
					<button type="button" aria-expanded="false" aria-controls="tendina-servizi"><?php echo emvas_icona( 'giu' ); // phpcs:ignore ?><span class="nascosto">Elenco dei servizi</span></button>
					<ul id="tendina-servizi" class="tendina">
						<?php foreach ( emvas_servizi() as $p ) : ?>
						<li><a href="<?php echo esc_url( get_permalink( $p ) ); ?>"><?php echo emvas_titolo_di( $p ); // phpcs:ignore ?></a></li>
						<?php endforeach; ?>
					</ul>
				</li>
				<li class="con-tendina">
					<a href="<?php echo esc_url( emvas_link_circolari() ); ?>"<?php echo $emvas_attiva( $emvas_su_elenchi ); // phpcs:ignore ?>>Circolari</a>
					<button type="button" aria-expanded="false" aria-controls="tendina-circolari"><?php echo emvas_icona( 'giu' ); // phpcs:ignore ?><span class="nascosto">Argomenti delle circolari</span></button>
					<ul id="tendina-circolari" class="tendina">
						<li><a href="<?php echo esc_url( emvas_link_circolari() ); ?>">Tutte le pubblicazioni</a></li>
						<?php foreach ( emvas_categorie() as $c ) : ?>
						<li><a href="<?php echo esc_url( get_category_link( $c ) ); ?>"><?php echo esc_html( emvas_titolo( $c->name ) ); ?></a></li>
						<?php endforeach; ?>
					</ul>
				</li>
				<li><a href="<?php echo esc_url( emvas_link( 'contattaci' ) ); ?>"<?php echo $emvas_attiva( is_page( 'contattaci' ) ); // phpcs:ignore ?>>Contatti</a></li>
			</ul>
			<?php endif; ?>
			<a class="bottone" href="<?php echo esc_url( home_url( '/#appuntamento' ) ); ?>">Richiedi un appuntamento</a>
		</nav>
	</div>
</header>
<main id="contenuto">
