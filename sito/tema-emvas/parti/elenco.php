<?php
/** Elenco delle circolari con ricerca, argomenti e anni. Argomenti: query, categoria (0 = tutte), base (indirizzo). */
defined( 'ABSPATH' ) || exit;
$q    = $args['query'];
$anno = emvas_anno();
$ann  = 0;
?>
<section class="sezione sezione--elenco">
	<div class="largo due-colonne due-colonne--elenco">
		<div class="fissa filtri" role="group" aria-label="Filtri">
			<?php get_search_form(); ?>
			<details class="filtro" open><summary>Argomenti</summary>
			<ul class="argomenti argomenti--colonna">
				<li><a href="<?php echo esc_url( emvas_link_circolari() ); ?>"<?php echo ! $args['categoria'] && ! is_search() ? ' aria-current="page"' : ''; ?>>Tutte</a></li>
				<?php foreach ( emvas_categorie() as $c ) : ?>
				<li><a href="<?php echo esc_url( get_category_link( $c ) ); ?>"<?php echo $args['categoria'] === $c->term_id ? ' aria-current="page"' : ''; ?>><?php echo esc_html( emvas_titolo( $c->name ) ); ?> <span><?php echo (int) $c->count; ?></span></a></li>
				<?php endforeach; ?>
			</ul></details>
			<details class="filtro" open><summary>Anno</summary>
			<ul class="anni">
				<li><a href="<?php echo esc_url( $args['base'] ); ?>"<?php echo $anno ? '' : ' aria-current="true"'; ?>>Tutti</a></li>
				<?php foreach ( emvas_anni( $args['categoria'] ) as $a ) : ?>
				<li><a href="<?php echo esc_url( add_query_arg( 'anno', $a, $args['base'] ) ); ?>"<?php echo $a === $anno ? ' aria-current="true"' : ''; ?>><?php echo (int) $a; ?></a></li>
				<?php endforeach; ?>
			</ul></details>
		</div>
		<div>
			<?php if ( $q->have_posts() ) : ?>
				<p class="quanti"><?php echo esc_html( 1 === (int) $q->found_posts ? '1 pubblicazione' : number_format_i18n( $q->found_posts ) . ' pubblicazioni' ); ?><?php echo $anno ? ' nel ' . (int) $anno : ''; ?></p>
				<?php
				while ( $q->have_posts() ) {
					$q->the_post();
					if ( ! is_search() && (int) get_the_date( 'Y' ) !== $ann ) {
						echo ( $ann ? '</ul>' : '' ) . '<h2 class="anno">' . (int) get_the_date( 'Y' ) . '</h2><ul class="righe">';
						$ann = (int) get_the_date( 'Y' );
					} elseif ( is_search() && ! $ann ) {
						echo '<ul class="righe">';
						$ann = 1;
					}
					get_template_part( 'parti/riga' );
				}
				echo '</ul>';
				emvas_pagine( $q );
				wp_reset_postdata();
				?>
			<?php else : ?>
				<p class="dichiarazione">Nessuna circolare trovata.</p>
				<p>Prova con una parola più breve o con la sigla del tributo, oppure <a class="rimando" href="<?php echo esc_url( emvas_link_circolari() ); ?>">sfoglia tutte le circolari</a>.</p>
			<?php endif; ?>
		</div>
	</div>
</section>
