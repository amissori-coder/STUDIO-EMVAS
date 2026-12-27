<?php
/** Pagina iniziale. */
defined( 'ABSPATH' ) || exit;
get_header();
$testi    = emvas_testi();
$persone  = emvas_professionisti();
$servizi  = emvas_servizi();
$titolo   = esc_html( emvas_dato( 'titolo' ) );
$risalto  = esc_html( emvas_dato( 'risalto' ) );
$titolo   = $risalto ? str_replace( $risalto, '<em>' . $risalto . '</em>', $titolo ) : $titolo;
$societa  = emvas_pagina( 'la-societa' );
$ultime   = new WP_Query( array( 'posts_per_page' => 6, 'ignore_sticky_posts' => true, 'no_found_rows' => true ) );
$modulo   = emvas_modulo_di( get_queried_object_id() );
$conteggi = wp_count_posts();
?>
<section class="apertura">
	<div class="largo">
		<div class="apertura-testo">
			<p class="sopra">Società tra professionisti</p>
			<h1><?php echo $titolo; // phpcs:ignore ?></h1>
			<p class="motto"><?php echo esc_html( emvas_dato( 'motto' ) ); ?></p>
			<p class="apertura-sommario"><?php echo esc_html( emvas_dato( 'apertura' ) ); ?></p>
			<p class="bottoni">
				<a class="bottone bottone--bianco" href="#appuntamento">Richiedi un appuntamento</a>
				<a class="bottone bottone--filo" href="<?php echo esc_url( emvas_link_circolari() ); ?>">Leggi le circolari</a>
			</p>
		</div>
		<?php if ( $persone ) : ?>
		<ul class="volti">
			<?php foreach ( array_slice( $persone, 0, 4 ) as $p ) : ?>
				<?php $chi = emvas_persona( $p ); ?>
			<li><a href="<?php echo esc_url( get_permalink( $p ) ); ?>">
				<?php echo $chi['foto'] ? wp_get_attachment_image( $chi['foto'], 'medium_large', false, array( 'alt' => '', 'sizes' => '(min-width: 1000px) 300px, 45vw', 'loading' => 'eager' ) ) : ''; ?>
				<span><b><?php echo esc_html( get_the_title( $p ) ); ?></b><?php echo esc_html( $chi['qualifica'] ); ?></span>
			</a></li>
			<?php endforeach; ?>
		</ul>
		<?php endif; ?>
	</div>
</section>
<div class="largo">
	<ul class="cifre">
		<li><b><?php echo esc_html( emvas_dato( 'soci' ) ); ?></b>Soci fondatori</li>
		<li><b><?php echo esc_html( emvas_dato( 'collaboratori' ) ); ?></b>Collaboratori</li>
		<li><b><?php echo esc_html( emvas_dato( 'aziende' ) ); ?></b>Aziende clienti</li>
		<li><b><?php echo esc_html( number_format_i18n( $conteggi->publish ) ); ?></b>Circolari e approfondimenti</li>
	</ul>
</div>

<section class="sezione" id="circolari">
	<div class="largo due-colonne due-colonne--elenco">
		<div class="fissa">
			<p class="sopra">Aggiornamento professionale</p>
			<h2>Le ultime <em>circolari</em></h2>
			<p>Ogni settimana le novità fiscali, del lavoro e di finanza agevolata spiegate dallo studio, con la circolare completa in PDF.</p>
			<?php get_search_form(); ?>
			<ul class="argomenti">
				<?php foreach ( array_slice( emvas_categorie(), 0, 6 ) as $c ) : ?>
				<li><a href="<?php echo esc_url( get_category_link( $c ) ); ?>"><?php echo esc_html( emvas_titolo( $c->name ) ); ?> <span><?php echo (int) $c->count; ?></span></a></li>
				<?php endforeach; ?>
			</ul>
		</div>
		<div>
			<ul class="righe">
				<?php
				while ( $ultime->have_posts() ) {
					$ultime->the_post();
					get_template_part( 'parti/riga' );
				}
				wp_reset_postdata();
				?>
			</ul>
			<p class="dopo-elenco"><a class="rimando" href="<?php echo esc_url( emvas_link_circolari() ); ?>">Tutte le circolari</a></p>
		</div>
	</div>
</section>

<section class="sezione sezione--tenue" id="servizi">
	<div class="largo">
		<div class="intestazione">
			<div>
				<p class="sopra">I servizi</p>
				<h2>Legale, fisco e lavoro<br>con un <em>unico referente</em></h2>
			</div>
			<p class="dichiarazione">Ogni incarico ha una propria specificità, e ad ognuno dedichiamo un team composto dai professionisti più adatti.</p>
		</div>
		<ul class="griglia-servizi">
			<?php foreach ( $servizi as $i => $p ) : ?>
			<li><a href="<?php echo esc_url( get_permalink( $p ) ); ?>">
				<span class="numero"><?php echo esc_html( sprintf( '%02d', $i + 1 ) ); ?></span>
				<h3><?php echo emvas_titolo_di( $p ); // phpcs:ignore ?></h3>
				<p><?php echo esc_html( emvas_servizio_in_breve( $p ) ); ?></p>
			</a></li>
			<?php endforeach; ?>
			<li class="servizio-blu"><a href="#appuntamento">
				<h3>Il primo colloquio è gratuito</h3>
				<p>Saremo lieti di ascoltarvi, offrirvi un parere e consigliarvi in via preliminare.</p>
				<span class="rimando">Richiedi un appuntamento</span>
			</a></li>
		</ul>
	</div>
</section>

<section class="sezione" id="societa">
	<div class="largo due-colonne">
		<div>
			<p class="sopra">La società</p>
			<h2>Quattro professionisti, <em>una squadra</em></h2>
			<?php if ( $societa ) : ?>
				<?php preg_match_all( '/<p>.*?<\/p>/s', emvas_voci( $societa )['apertura'], $m ); ?>
				<div class="dichiarazione"><?php echo wp_kses_post( isset( $m[0][0] ) ? $m[0][0] : '' ); ?></div>
				<?php echo wp_kses_post( isset( $m[0][1] ) ? $m[0][1] : '' ); ?>
				<p><a class="rimando" href="<?php echo esc_url( get_permalink( $societa ) ); ?>">Conosci la società</a></p>
			<?php endif; ?>
			<ul class="punti">
				<?php foreach ( $testi['perche'] as $x ) : ?>
				<li><h3><?php echo esc_html( $x[0] ); ?></h3><p><?php echo esc_html( $x[1] ); ?></p></li>
				<?php endforeach; ?>
			</ul>
		</div>
		<figure class="foto-taglio"><img src="<?php echo esc_url( get_template_directory_uri() ); ?>/assets/img/legale.jpg" width="1000" height="1200" alt="Un professionista dello studio consulta un codice" loading="lazy"></figure>
	</div>
</section>

<section class="sezione sezione--tenue" id="domande">
	<div class="largo due-colonne due-colonne--domande">
		<div>
			<p class="sopra">Domande frequenti</p>
			<h2>Prima di <em>iniziare</em></h2>
		</div>
		<div class="domande">
			<?php foreach ( $testi['domande'] as $x ) : ?>
			<details><summary><?php echo esc_html( $x[0] ); ?></summary><p><?php echo esc_html( $x[1] ); ?></p></details>
			<?php endforeach; ?>
		</div>
	</div>
</section>

<section class="contatti" id="appuntamento">
	<div class="largo due-colonne">
		<div>
			<p class="sopra">Contatti</p>
			<h2>Richiedi un <em>appuntamento</em></h2>
			<p>Ti piacerebbe parlare con uno dei nostri esperti? Compila il modulo e sarai ricontattato al più presto. Altrimenti chiamaci allo <a href="<?php echo esc_url( emvas_tel() ); ?>"><?php echo esc_html( emvas_dato( 'telefono' ) ); ?></a>.</p>
			<?php get_template_part( 'parti/recapiti' ); ?>
		</div>
		<div class="riquadro modulo">
			<?php if ( $modulo ) : ?>
				<?php echo $modulo; // phpcs:ignore ?>
			<?php else : ?>
				<p>Chiamaci allo <a class="rimando" href="<?php echo esc_url( emvas_tel() ); ?>"><?php echo esc_html( emvas_dato( 'telefono' ) ); ?></a>, <?php echo esc_html( mb_strtolower( emvas_dato( 'orari' ) ) ); ?>.</p>
			<?php endif; ?>
		</div>
	</div>
</section>
<?php
get_footer();
