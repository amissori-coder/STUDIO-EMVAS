<?php
defined( 'ABSPATH' ) || exit;
// Con l'indirizzo della piattaforma il modulo è quello dello studio; finché manca resta quello che il sito usa già.
$emvas_iscrizioni = emvas_dato( 'iscrizioni' );
$emvas_newsletter = '';
if ( ! $emvas_iscrizioni && shortcode_exists( 'mc4wp_form' ) ) {
	$emvas_moduli     = get_posts( array( 'post_type' => 'mc4wp-form', 'numberposts' => 1, 'fields' => 'ids' ) );
	$emvas_newsletter = do_shortcode( '[mc4wp_form' . ( $emvas_moduli ? ' id="' . (int) $emvas_moduli[0] . '"' : '' ) . ']' );
}
?>
</main>
<footer class="piede">
	<?php if ( $emvas_iscrizioni || $emvas_newsletter ) : ?>
	<div class="largo piede-notizie">
		<div>
			<h2>La nostra newsletter</h2>
			<p>Le circolari di studio nella tua casella di posta.<?php echo $emvas_iscrizioni ? ' Dopo l’iscrizione ricevi un’email per confermare.' : ''; ?></p>
		</div>
		<?php if ( $emvas_iscrizioni ) : ?>
		<form class="newsletter" action="<?php echo esc_url( $emvas_iscrizioni ); ?>" method="post">
			<label for="piede-email">Il tuo indirizzo email</label>
			<input id="piede-email" type="email" name="email" placeholder="Il tuo indirizzo email" autocomplete="email" maxlength="254" required>
			<input type="text" name="azienda_web" tabindex="-1" autocomplete="off" aria-hidden="true" class="nascosto">
			<input type="submit" value="Iscriviti">
		</form>
		<?php else : ?>
		<div class="newsletter"><?php echo $emvas_newsletter; // phpcs:ignore ?></div>
		<?php endif; ?>
	</div>
	<?php endif; ?>
	<div class="largo piede-colonne">
		<div class="piede-studio">
			<img src="<?php echo esc_url( get_template_directory_uri() ); ?>/assets/img/logo-bianco.png" width="432" height="117" alt="Emvas" loading="lazy">
			<p>Un unico interlocutore, per progettare l’azienda del futuro ed iniziare a realizzarla a partire da oggi, per gestire efficientemente i processi quotidiani con nuove energie da dedicare al core business.</p>
		</div>
		<nav aria-label="Lo studio">
			<h2>Lo studio</h2>
			<ul>
				<li><a href="<?php echo esc_url( emvas_link( 'la-societa' ) ); ?>">La società</a></li>
				<li><a href="<?php echo esc_url( emvas_link( 'i-professionisti' ) ); ?>">I professionisti</a></li>
				<li><a href="<?php echo esc_url( emvas_link_circolari() ); ?>">Circolari</a></li>
				<li><a href="<?php echo esc_url( emvas_link( 'contattaci' ) ); ?>">Contatti</a></li>
			</ul>
		</nav>
		<nav aria-label="Servizi">
			<h2>Servizi</h2>
			<ul>
				<?php foreach ( emvas_servizi() as $p ) : ?>
				<li><a href="<?php echo esc_url( get_permalink( $p ) ); ?>"><?php echo emvas_titolo_di( $p ); // phpcs:ignore ?></a></li>
				<?php endforeach; ?>
			</ul>
		</nav>
		<div>
			<h2>Contatti</h2>
			<address>
				Emvas STP S.r.l.<br>
				<?php echo esc_html( emvas_dato( 'via' ) ); ?><br>
				<?php echo esc_html( emvas_dato( 'citta' ) ); ?><br>
				<a href="<?php echo esc_url( emvas_tel() ); ?>"><?php echo esc_html( emvas_dato( 'telefono' ) ); ?></a>
				<?php if ( emvas_dato( 'email' ) ) : ?>
				<br><a href="mailto:<?php echo esc_attr( antispambot( emvas_dato( 'email' ) ) ); ?>"><?php echo esc_html( antispambot( emvas_dato( 'email' ) ) ); ?></a>
				<?php endif; ?>
				<?php if ( emvas_dato( 'linkedin' ) ) : ?>
				<br><a href="<?php echo esc_url( emvas_dato( 'linkedin' ) ); ?>" rel="noopener">LinkedIn</a>
				<?php endif; ?>
			</address>
		</div>
	</div>
	<div class="largo piede-fondo">
		<p>© <?php echo esc_html( current_time( 'Y' ) ); ?> Emvas STP S.r.l.<?php echo emvas_dato( 'piva' ) ? ' · ' . esc_html( emvas_dato( 'piva' ) ) : ''; ?> · Foto del team: D’Appollonio Photography</p>
		<ul>
			<?php if ( emvas_pagina( 'termini-duso-emvas-stp-s-r-l' ) ) : ?>
			<li><a href="<?php echo esc_url( emvas_link( 'termini-duso-emvas-stp-s-r-l' ) ); ?>">Privacy e termini d’uso</a></li>
			<?php endif; ?>
			<?php if ( emvas_pagina( 'cookie-policy' ) ) : ?>
			<li><a href="<?php echo esc_url( emvas_link( 'cookie-policy' ) ); ?>">Cookie policy</a></li>
			<?php endif; ?>
		</ul>
	</div>
</footer>
<?php wp_footer(); ?>
</body>
</html>
