<?php
/**
 * Lettura e pulizia dei contenuti del sito, solo al momento di mostrarli: quello che è salvato in WordPress
 * non cambia mai. Toglie i resti del vecchio impaginatore, trova i PDF delle circolari dentro il visualizzatore,
 * scrive in modo normale i titoli tutti maiuscoli.
 */
defined( 'ABSPATH' ) || exit;

/** «affidabilita’» diventa «affidabilità»; «po’» resta com'è. */
function emvas_accenti( $testo ) {
	return preg_replace_callback(
		'/(\p{L}+)([aeiou])[’\'](?=$|[\s),.;:])/u',
		function ( $m ) {
			$accenti = array( 'a' => 'à', 'e' => 'é', 'i' => 'ì', 'o' => 'ò', 'u' => 'ù' );
			if ( 'cio' === mb_strtolower( $m[1] ) ) {
				return $m[1] . 'è';
			}
			return in_array( mb_strtolower( $m[1] . $m[2] ), array( 'po', 'mo', 'va', 'fa', 'da', 'di', 'be' ), true ) ? $m[0] : $m[1] . $accenti[ $m[2] ];
		},
		$testo
	);
}

/** «TASSO DI INTERESSE LEGALE» diventa «Tasso di interesse legale»; le sigle restano maiuscole. */
function emvas_titolo( $testo ) {
	static $parole = null;
	if ( null === $parole ) {
		$parole = require __DIR__ . '/parole.php';
	}
	$testo   = trim( preg_replace( '/[\s\x{00A0}]+/u', ' ', html_entity_decode( wp_strip_all_tags( $testo ), ENT_QUOTES, 'UTF-8' ) ) );
	$testo   = str_replace( 'Trasferimento generazione e', 'Trasferimento generazionale e', $testo ); // refuso nel titolo della pagina
	$lettere = preg_replace( '/[^\p{L}]/u', '', $testo );
	if ( mb_strlen( $lettere ) < 5 || mb_strlen( preg_replace( '/[^\p{Lu}]/u', '', $lettere ) ) < 0.7 * mb_strlen( $lettere ) ) {
		return $testo;
	}
	$testo = preg_replace_callback(
		'/[\p{L}]+/u',
		function ( $m ) use ( $parole ) {
			$k = mb_strtolower( $m[0] );
			return isset( $parole[ $k ] ) ? $parole[ $k ] : $k;
		},
		$testo
	);
	$testo = emvas_accenti( $testo );
	// le leggi si citano con la maiuscola: L. 197/2022, D.L. 34/2020
	$testo = preg_replace( '/\bl\.\s*(?=\d)/u', 'L. ', $testo );
	$testo = preg_replace( '/\bd\.\s?l\./u', 'D.L.', $testo );
	// maiuscola all'inizio, dopo un punto o un trattino lungo
	return preg_replace_callback(
		'/(^[^\p{L}\d]*|[–—?!]\s+["“«]?|(?<!\b[lnc]|\bart|\bconv|\bc\.d)\.\s+(?=\p{L}{3}))(\p{Ll})/u',
		function ( $m ) {
			return $m[1] . mb_strtoupper( $m[2] );
		},
		$testo
	);
}

/** Il titolo di un articolo o di una pagina, pronto da stampare. */
function emvas_titolo_di( $post = null ) {
	return esc_html( emvas_titolo( get_the_title( $post ) ) );
}

/** Le stesse trasformazioni che WordPress fa ai testi, senza ciò che i plugin aggiungono in coda. */
function emvas_rendi( $testo ) {
	$testo = do_blocks( $testo );
	$testo = wptexturize( $testo );
	$testo = wpautop( $testo );
	$testo = shortcode_unautop( $testo );
	$testo = wp_filter_content_tags( $testo );
	return do_shortcode( $testo );
}

/** Toglie i comandi del vecchio impaginatore ([vc_row]…) e tiene il testo che contengono. */
function emvas_senza_impaginatore( $testo ) {
	$testo = preg_replace( '/\[(vc_raw_html|vc_raw_js|vc_gmaps)\b[^\]]*\].*?\[\/\1\]/s', '', $testo );
	return preg_replace( '/\[\/?(vc_|cg_|layerslider|rev_slider|mc4wp_form)[^\]]*\]/', "\n\n", $testo );
}

/** L'identificativo della prima immagine messa con il vecchio impaginatore, altrimenti l'immagine in evidenza. */
function emvas_immagine_di( $post ) {
	$post = get_post( $post );
	if ( $post && preg_match( '/\[vc_single_image[^\]]*\bimage="(\d+)"/', $post->post_content, $m ) && wp_attachment_is_image( (int) $m[1] ) ) {
		return (int) $m[1];
	}
	return $post ? (int) get_post_thumbnail_id( $post ) : 0;
}

/** Il primo modulo di Contact Form 7 usato in una pagina, così com'è impostato nel sito. */
function emvas_modulo_di( $id ) {
	$post = get_post( $id );
	if ( $post && shortcode_exists( 'contact-form-7' ) && preg_match( '/\[contact-form-7[^\]]*\]/', $post->post_content, $m ) ) {
		return do_shortcode( $m[0] );
	}
	return '';
}

/** Un indirizzo del sito scritto con http diventa https se il sito è in https. */
function emvas_indirizzo( $url ) {
	$url = trim( html_entity_decode( $url, ENT_QUOTES, 'UTF-8' ) );
	return is_ssl() ? preg_replace( '#^http://(www\.)?emvas\.it/#i', 'https://www.emvas.it/', $url ) : $url;
}

/** Il file di un PDF sul server, se sta nella cartella dei caricamenti. */
function emvas_file_locale( $url ) {
	$pos = strpos( $url, '/wp-content/uploads/' );
	if ( false === $pos ) {
		return '';
	}
	$dir  = wp_upload_dir( null, false );
	$file = $dir['basedir'] . '/' . rawurldecode( substr( $url, $pos + 20 ) );
	return false === strpos( $file, '..' ) && is_file( $file ) ? $file : '';
}

/**
 * I PDF di un articolo: quelli dentro il visualizzatore (3D FlipBook), quelli incorporati e quelli collegati
 * dal testo che stanno su questo sito. Restituisce array( array( url, nome, numero ), … ).
 */
function emvas_pdf( $post = null, $reso = null ) {
	$post = get_post( $post );
	if ( ! $post ) {
		return array();
	}
	if ( null === $reso ) {
		$reso = $post->post_content;
		if ( preg_match_all( '/\[(dflip|pdf-embedder|embeddoc)\b[^\]]*\](?:[^\[]*\[\/\1\])?/', $reso, $m ) ) {
			$reso .= do_shortcode( implode( ' ', $m[0] ) );
		}
	}
	$trovati = array();
	$metti   = function ( $url, $nome ) use ( &$trovati ) {
		$url = emvas_indirizzo( str_replace( '\\/', '/', $url ) );
		$k   = strtolower( rawurldecode( preg_replace( '#^https?://#', '', $url ) ) );
		$nome = trim( preg_replace( '/[\s\x{00A0}]+/u', ' ', html_entity_decode( wp_strip_all_tags( $nome ), ENT_QUOTES, 'UTF-8' ) ) );
		if ( ! isset( $trovati[ $k ] ) ) {
			$trovati[ $k ] = array( 'url' => $url, 'nome' => $nome );
		} elseif ( '' === $trovati[ $k ]['nome'] ) {
			$trovati[ $k ]['nome'] = $nome;
		}
	};
	// visualizzatore 3D FlipBook: il nome sta nel riquadro, l'indirizzo nello script accanto
	if ( preg_match_all( '/window\.option_df_(\d+)\s*=\s*\{.*?"source"\s*:\s*"([^"]+?\.pdf)"/is', $reso, $m, PREG_SET_ORDER ) ) {
		foreach ( $m as $x ) {
			$nome = preg_match( '/id="df_' . $x[1] . '"[^>]*>(.*?)<\/div>/s', $reso, $n ) ? $n[1] : '';
			$metti( $x[2], $nome );
		}
	}
	if ( preg_match_all( '/<a\b[^>]*href=["\']([^"\']+?\.pdf)["\'][^>]*>(.*?)<\/a>/is', $reso, $m, PREG_SET_ORDER ) ) {
		foreach ( $m as $x ) {
			if ( false !== strpos( $x[1], '/wp-content/uploads/' ) && false !== stripos( $x[1], 'emvas' ) ) {
				$metti( $x[1], $x[2] );
			}
		}
	}
	$esito = array();
	foreach ( $trovati as $p ) {
		$numero = 0;
		if ( preg_match( '/circolare\s*n?[.°\s]*(\d{1,3})\b/iu', $p['nome'], $n ) || preg_match( '#/(\d{1,3})_[^/]*\.pdf$#i', $p['url'], $n ) ) {
			$numero = (int) $n[1];
		}
		$generico = '' === $p['nome'] || preg_match( '/^(scarica|download|clicca|qui|leggi|apri|circolare\s*n?[.°\s]*\d+$)/iu', $p['nome'] ) || preg_match( '/\.pdf$/i', $p['nome'] );
		$p['numero'] = $numero;
		$p['nome']   = $numero ? 'Circolare n. ' . $numero : ( $generico ? emvas_nome_file( $p['url'] ) : emvas_titolo( $p['nome'] ) );
		$esito[]     = $p;
	}
	return $esito;
}

/** Un nome leggibile ricavato dal nome del file. */
function emvas_nome_file( $url ) {
	$n = preg_replace( '/\.pdf$/i', '', rawurldecode( basename( wp_parse_url( $url, PHP_URL_PATH ) ? wp_parse_url( $url, PHP_URL_PATH ) : $url ) ) );
	$n = trim( preg_replace( '/\s+/', ' ', preg_replace( '/[-_]+/', ' ', preg_replace( '/-\d$/', '', $n ) ) ) );
	return mb_strtoupper( mb_substr( $n, 0, 1 ) ) . mb_substr( $n, 1 );
}

/** Il testo di un nodo, con gli spazi ridotti a uno. */
function emvas_testo_nodo( $nodo ) {
	return trim( preg_replace( '/[\s\x{00A0}\x{200B}\x{FEFF}]+/u', ' ', $nodo->textContent ) );
}

/** Sostituisce un nodo con il suo contenuto. */
function emvas_sciogli( $nodo ) {
	while ( $nodo->firstChild ) {
		$nodo->parentNode->insertBefore( $nodo->firstChild, $nodo );
	}
	$nodo->parentNode->removeChild( $nodo );
}

/** Dà un altro nome a un elemento tenendo contenuto e attributi utili. */
function emvas_rinomina( $nodo, $nome ) {
	$nuovo = $nodo->ownerDocument->createElement( $nome );
	while ( $nodo->firstChild ) {
		$nuovo->appendChild( $nodo->firstChild );
	}
	$nodo->parentNode->replaceChild( $nuovo, $nodo );
	return $nuovo;
}

/**
 * Le parti di un articolo o di una pagina, pronte da impaginare:
 * sommario (HTML), corpo (HTML), pdf, etichette (gli hashtag), indice dei paragrafi.
 */
function emvas_scomponi( $post = null ) {
	static $fatti = array();
	$post  = get_post( $post );
	$vuoto = array( 'sommario' => '', 'corpo' => '', 'pdf' => array(), 'etichette' => '', 'indice' => array() );
	if ( ! $post ) {
		return $vuoto;
	}
	if ( isset( $fatti[ $post->ID ] ) ) {
		return $fatti[ $post->ID ];
	}
	$grezzo = preg_replace( '/\[contact-form-7[^\]]*\]/', '', emvas_senza_impaginatore( $post->post_content ) );
	$html   = emvas_rendi( $grezzo );
	$pdf    = emvas_pdf( $post, $html );
	if ( '' === trim( wp_strip_all_tags( $html ) ) && false === stripos( $html, '<img' ) ) {
		$fatti[ $post->ID ] = $vuoto;
		return $vuoto;
	}

	$doc    = new DOMDocument();
	$prima  = libxml_use_internal_errors( true );
	$doc->loadHTML( '<?xml encoding="UTF-8"><html><body><div id="radice">' . $html . '</div></body></html>', LIBXML_NONET );
	libxml_clear_errors();
	libxml_use_internal_errors( $prima );
	$xp     = new DOMXPath( $doc );
	$radice = $xp->query( '//div[@id="radice"]' )->item( 0 );
	if ( ! $radice ) {
		$fatti[ $post->ID ] = array_merge( $vuoto, array( 'corpo' => $html, 'pdf' => $pdf ) );
		return $fatti[ $post->ID ];
	}

	// 1. ciò che non è testo: script, moduli, riquadri del visualizzatore
	foreach ( iterator_to_array( $xp->query( './/script|.//style|.//noscript|.//form|.//input|.//button|.//select|.//textarea|.//svg|.//link|.//meta|.//comment()|.//div[contains(@class,"_df_")]|.//a[contains(@class,"pdfemb-viewer")]', $radice ) ) as $n ) {
		if ( $n->parentNode ) {
			$n->parentNode->removeChild( $n );
		}
	}
	// 2. i contenitori si sciolgono, restano solo gli elementi di testo
	$tenuti = array_flip( array( 'p', 'br', 'strong', 'b', 'em', 'i', 'u', 'sup', 'sub', 'ul', 'ol', 'li', 'a', 'img', 'figure', 'figcaption', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption', 'blockquote', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'pre', 'iframe' ) );
	$attributi = array(
		'a'      => array( 'href' ),
		'img'    => array( 'src', 'srcset', 'sizes', 'alt', 'width', 'height' ),
		'td'     => array( 'colspan', 'rowspan' ),
		'th'     => array( 'colspan', 'rowspan' ),
		'ol'     => array( 'start' ),
		'iframe' => array( 'src', 'title', 'width', 'height', 'allowfullscreen' ),
	);
	foreach ( array_reverse( iterator_to_array( $xp->query( './/*', $radice ) ) ) as $n ) {
		$nome = strtolower( $n->nodeName );
		if ( ! isset( $tenuti[ $nome ] ) ) {
			emvas_sciogli( $n );
			continue;
		}
		foreach ( iterator_to_array( $n->attributes ) as $a ) {
			if ( ! isset( $attributi[ $nome ] ) || ! in_array( $a->nodeName, $attributi[ $nome ], true ) ) {
				$n->removeAttribute( $a->nodeName );
			}
		}
	}
	// 3. il testo rimasto sciolto torna dentro un paragrafo
	$blocchi = array_flip( array( 'p', 'ul', 'ol', 'table', 'blockquote', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'pre', 'figure', 'iframe' ) );
	$gruppo  = null;
	foreach ( iterator_to_array( $radice->childNodes ) as $n ) {
		if ( isset( $blocchi[ strtolower( $n->nodeName ) ] ) ) {
			$gruppo = null;
			continue;
		}
		if ( ! $gruppo ) {
			if ( XML_TEXT_NODE === $n->nodeType && '' === emvas_testo_nodo( $n ) ) {
				continue;
			}
			$gruppo = $doc->createElement( 'p' );
			$radice->insertBefore( $gruppo, $n );
		}
		$gruppo->appendChild( $n );
	}
	// un titolo o un elenco finito dentro un paragrafo ne esce
	foreach ( iterator_to_array( $xp->query( './/p[ul or ol or table or h1 or h2 or h3 or h4 or blockquote or p]', $radice ) ) as $n ) {
		emvas_sciogli( $n );
	}

	// 4. titoli: al massimo un livello sotto quello della pagina, scritti in modo normale
	$minimo = 9;
	foreach ( $xp->query( './/h1|.//h2|.//h3|.//h4|.//h5|.//h6', $radice ) as $n ) {
		$minimo = min( $minimo, (int) substr( $n->nodeName, 1 ) );
	}
	foreach ( iterator_to_array( $xp->query( './/h1|.//h2|.//h3|.//h4|.//h5|.//h6', $radice ) ) as $n ) {
		$testo = emvas_testo_nodo( $n );
		if ( '' === $testo ) {
			if ( $xp->query( './/img', $n )->length ) {
				emvas_rinomina( $n, 'p' );
			} else {
				$n->parentNode->removeChild( $n );
			}
			continue;
		}
		if ( mb_strlen( $testo ) > 170 || $xp->query( './/img', $n )->length ) {
			emvas_rinomina( $n, 'p' );
			continue;
		}
		$livello = min( 6, max( 2, (int) substr( $n->nodeName, 1 ) - $minimo + 2 ) );
		$nuovo   = $n->nodeName === 'h' . $livello ? $n : emvas_rinomina( $n, 'h' . $livello );
		if ( ! $xp->query( './/a', $nuovo )->length ) {
			$pulito = rtrim( emvas_titolo( $testo ), " :" );
			while ( $nuovo->firstChild ) {
				$nuovo->removeChild( $nuovo->firstChild );
			}
			$nuovo->appendChild( $doc->createTextNode( $pulito ) );
		}
	}

	// negli articoli una riga tutta in grassetto è un titoletto
	if ( 'post' === $post->post_type ) {
		$con_titoli = $xp->query( './/h2', $radice )->length > 0;
		foreach ( iterator_to_array( $xp->query( './p[strong or b]', $radice ) ) as $n ) {
			$testo = emvas_testo_nodo( $n );
			$forte = $xp->query( './strong|./b', $n );
			if ( 1 === $forte->length && emvas_testo_nodo( $forte->item( 0 ) ) === $testo && mb_strlen( $testo ) > 3 && mb_strlen( $testo ) < 130 && ! preg_match( '/[.;,]$/u', $testo ) && ! preg_match( '/^(download|scarica)/iu', $testo ) && ! $xp->query( './/a|.//img|.//br', $n )->length ) {
				$nuovo = emvas_rinomina( $n, $con_titoli ? 'h4' : 'h2' );
				while ( $nuovo->firstChild ) {
					$nuovo->removeChild( $nuovo->firstChild );
				}
				$nuovo->appendChild( $doc->createTextNode( rtrim( emvas_titolo( $testo ), ' :' ) ) );
			}
		}
	}

	// 5. hashtag, scritte «Download circolare completa», elenchi fatti con i trattini
	$etichette = array();
	foreach ( iterator_to_array( $xp->query( './/p', $radice ) ) as $n ) {
		$testo = emvas_testo_nodo( $n );
		if ( preg_match( '/^(?:#[\p{L}\p{N}_’\'.\-]+[\s,;]*){2,}$/u', $testo ) ) {
			$etichette[] = $testo;
			$n->parentNode->removeChild( $n );
		} elseif ( $pdf && mb_strlen( $testo ) < 60 && preg_match( '/^(download|scarica)\b[\p{L}\s]*(circolare|completa|pdf)?\W*$/iu', $testo ) && ! $xp->query( './/a|.//img', $n )->length ) {
			$n->parentNode->removeChild( $n );
		} else {
			emvas_elenco_da_trattini( $n );
		}
	}

	// 6. pulizia degli elementi rimasti vuoti
	do {
		$tolti = 0;
		foreach ( iterator_to_array( $xp->query( './/p|.//strong|.//b|.//em|.//i|.//u|.//li|.//ul|.//ol|.//blockquote|.//a|.//figure|.//pre|.//sup|.//sub', $radice ) ) as $n ) {
			if ( $n->parentNode && '' === emvas_testo_nodo( $n ) && ! $xp->query( './/img|.//iframe|.//table', $n )->length ) {
				$n->parentNode->removeChild( $n );
				$tolti++;
			}
		}
	} while ( $tolti );
	foreach ( iterator_to_array( $xp->query( './/p/br[not(preceding-sibling::node()[normalize-space()]) or not(following-sibling::node()[normalize-space()])]', $radice ) ) as $n ) {
		if ( ! $xp->query( './/img', $n->parentNode )->length ) {
			$n->parentNode->removeChild( $n );
		}
	}

	// 7. il primo riquadro citato è il sommario della circolare
	$sommario = '';
	$primo    = $xp->query( './*[1]', $radice )->item( 0 );
	if ( $primo && 'blockquote' === $primo->nodeName && mb_strlen( emvas_testo_nodo( $primo ) ) > 30 ) {
		foreach ( $primo->childNodes as $n ) {
			$sommario .= $doc->saveHTML( $n );
		}
		$radice->removeChild( $primo );
	}

	// 8. collegamenti, tabelle, video, immagini, indice
	$casa = wp_parse_url( home_url(), PHP_URL_HOST );
	foreach ( $xp->query( './/a[@href]', $radice ) as $n ) {
		$url = emvas_indirizzo( $n->getAttribute( 'href' ) );
		$n->setAttribute( 'href', $url );
		$host = wp_parse_url( $url, PHP_URL_HOST );
		if ( $host && $host !== $casa ) {
			$n->setAttribute( 'rel', 'noopener' );
			$n->setAttribute( 'target', '_blank' );
		}
	}
	foreach ( iterator_to_array( $xp->query( './/table', $radice ) ) as $n ) {
		$scatola = $doc->createElement( 'div' );
		$scatola->setAttribute( 'class', 'tabella' );
		$scatola->setAttribute( 'tabindex', '0' );
		$n->parentNode->replaceChild( $scatola, $n );
		$scatola->appendChild( $n );
	}
	foreach ( iterator_to_array( $xp->query( './/iframe', $radice ) ) as $n ) {
		$scatola = $doc->createElement( 'div' );
		$scatola->setAttribute( 'class', 'video' );
		$n->setAttribute( 'loading', 'lazy' );
		$n->parentNode->replaceChild( $scatola, $n );
		$scatola->appendChild( $n );
	}
	foreach ( $xp->query( './/img', $radice ) as $n ) {
		$n->setAttribute( 'src', emvas_indirizzo( $n->getAttribute( 'src' ) ) );
		$n->setAttribute( 'loading', 'lazy' );
		if ( ! $n->hasAttribute( 'alt' ) ) {
			$n->setAttribute( 'alt', '' );
		}
	}
	$indice = array();
	// con pochi titoli principali l'indice elenca anche i paragrafi
	foreach ( array( './/h2', './/h2|.//h3', './/h2|.//h3|.//h4' ) as $quali ) {
		if ( $xp->query( $quali, $radice )->length > 2 ) {
			break;
		}
	}
	foreach ( $xp->query( $quali, $radice ) as $n ) {
		$id = 'p' . ( count( $indice ) + 1 ) . '-' . mb_substr( sanitize_title( emvas_testo_nodo( $n ) ), 0, 40 );
		$n->setAttribute( 'id', $id );
		$indice[] = array( 'id' => $id, 'testo' => emvas_testo_nodo( $n ), 'livello' => (int) substr( $n->nodeName, 1 ) );
	}

	$corpo = '';
	foreach ( $radice->childNodes as $n ) {
		$corpo .= $doc->saveHTML( $n );
	}
	$fatti[ $post->ID ] = array(
		'sommario'  => trim( $sommario ),
		'corpo'     => trim( $corpo ),
		'pdf'       => $pdf,
		'etichette' => implode( ' ', $etichette ),
		'indice'    => $indice,
	);
	return $fatti[ $post->ID ];
}

/** Un paragrafo con almeno due righe che iniziano con un trattino diventa un elenco vero. */
function emvas_elenco_da_trattini( $p ) {
	$doc    = $p->ownerDocument;
	$righe  = array( array() );
	foreach ( iterator_to_array( $p->childNodes ) as $n ) {
		if ( 'br' === $n->nodeName ) {
			$righe[] = array();
		} else {
			$righe[ count( $righe ) - 1 ][] = $n;
		}
	}
	$segno = '/^[\s\x{00A0}]*[–•·‐\-][\s\x{00A0}]+/u';
	$voci  = 0;
	foreach ( $righe as $r ) {
		$voci += $r && XML_TEXT_NODE === $r[0]->nodeType && preg_match( $segno, $r[0]->nodeValue ) ? 1 : 0;
	}
	if ( $voci < 2 ) {
		return;
	}
	$ul    = null;
	$testo = null;
	foreach ( $righe as $r ) {
		if ( ! $r ) {
			continue;
		}
		if ( XML_TEXT_NODE === $r[0]->nodeType && preg_match( $segno, $r[0]->nodeValue ) ) {
			$r[0]->nodeValue = preg_replace( $segno, '', htmlspecialchars( $r[0]->nodeValue, ENT_QUOTES, 'UTF-8' ) );
			if ( ! $ul ) {
				$ul = $doc->createElement( 'ul' );
				$p->parentNode->insertBefore( $ul, $p );
			}
			$li = $doc->createElement( 'li' );
			foreach ( $r as $n ) {
				$li->appendChild( $n );
			}
			$ul->appendChild( $li );
			$testo = null;
		} else {
			if ( ! $testo ) {
				$testo = $doc->createElement( 'p' );
				$p->parentNode->insertBefore( $testo, $p );
				$ul = null;
			} else {
				$testo->appendChild( $doc->createElement( 'br' ) );
			}
			foreach ( $r as $n ) {
				$testo->appendChild( $n );
			}
		}
	}
	$p->parentNode->removeChild( $p );
}

/**
 * Le voci di una pagina scritta come «titolo in grassetto, poi il testo» (servizi, società).
 * Restituisce array( 'apertura' => HTML, 'voci' => array( array( titolo, testo HTML ), … ) ).
 */
function emvas_voci( $post = null ) {
	$corpo = emvas_scomponi( $post )['corpo'];
	$esito = array( 'apertura' => '', 'voci' => array() );
	if ( '' === $corpo ) {
		return $esito;
	}
	$doc   = new DOMDocument();
	$prima = libxml_use_internal_errors( true );
	$doc->loadHTML( '<?xml encoding="UTF-8"><html><body><div id="radice">' . $corpo . '</div></body></html>', LIBXML_NONET );
	libxml_clear_errors();
	libxml_use_internal_errors( $prima );
	$xp = new DOMXPath( $doc );
	foreach ( $xp->query( '//div[@id="radice"]/*' ) as $n ) {
		$righe = in_array( $n->nodeName, array( 'ul', 'ol' ), true ) ? iterator_to_array( $xp->query( './li', $n ) ) : array( $n );
		foreach ( $righe as $r ) {
			$testo  = emvas_testo_nodo( $r );
			$forte  = $xp->query( './strong[1]|./b[1]', $r )->item( 0 );
			$titolo = $forte && ! $forte->previousSibling ? emvas_testo_nodo( $forte ) : '';
			$intero = $titolo && $titolo === $testo;
			$titolo = emvas_accenti( $titolo );
			if ( $intero ) {
				$esito['voci'][] = array( 'titolo' => $titolo, 'testo' => '' );
			} elseif ( $titolo && 'li' === $r->nodeName ) {
				$r->removeChild( $forte );
				$esito['voci'][] = array( 'titolo' => $titolo, 'testo' => '<p>' . esc_html( emvas_testo_nodo( $r ) ) . '</p>' );
			} elseif ( $esito['voci'] ) {
				$esito['voci'][ count( $esito['voci'] ) - 1 ]['testo'] .= 'li' === $r->nodeName ? '<p>' . esc_html( $testo ) . '</p>' : $doc->saveHTML( $r );
			} else {
				$esito['apertura'] .= 'li' === $r->nodeName ? '<p>' . esc_html( $testo ) . '</p>' : $doc->saveHTML( $r );
			}
		}
	}
	return $esito;
}

/** Poche righe di riassunto, senza hashtag. */
function emvas_riassunto( $post = null, $parole = 34 ) {
	$parti = emvas_scomponi( $post );
	$testo = $parti['sommario'] ? $parti['sommario'] : $parti['corpo'];
	$testo = preg_replace( '/<h\d[^>]*>.*?<\/h\d>/s', ' ', $testo );
	$testo = preg_replace( '/([\p{L}\p{N})])\s*(?=(?:<\/(?:strong|b|em)>)?\s*(?:<\/p>|<\/li>|<br\s*\/?>))/u', '$1.', $testo );
	$testo = emvas_accenti( trim( preg_replace( '/\s+/u', ' ', wp_strip_all_tags( str_replace( array( '<', '&shy;', "\xC2\xAD" ), array( ' <', '', '' ), $testo ) ) ) ) );
	// le circolari iniziano tutte con la stessa formula: in elenco si va subito al punto
	$corto = preg_replace( '/^(?:Con\s+la|La)\s+presente\s+circolare\s+(?:si\s+)?(?:analizza(?:no)?|illustra(?:no)?|esamina(?:no)?|riepiloga(?:no)?|riassume|ha\s+ad\s+oggetto|ha\s+per\s+oggetto|fornisce|tratta|descrive|prende\s+in\s+esame|presenta)\b[\s,:]*/iu', '', $testo );
	if ( mb_strlen( $corto ) > 40 ) {
		$testo = mb_strtoupper( mb_substr( $corto, 0, 1 ) ) . mb_substr( $corto, 1 );
	}
	return wp_trim_words( str_replace( array( ' ,', ' .', ' ;', ' )' ), array( ',', '.', ';', ')' ), $testo ), $parole, '…' );
}
