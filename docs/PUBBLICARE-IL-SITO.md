# Mettere in linea il sito nuovo

Il sito nuovo si pubblica su GitHub Pages, come quello di Revilaw: niente WordPress, niente canone, certificato di sicurezza
compreso. Il sito nuovo va su **www.emvas.tax**; www.emvas.it resta quello di adesso finché non si decide di rimandarlo lì
(passaggio 6).

## Prima di cominciare

- [ ] I testi e i ritratti vanno bene, e i colleghi fotografati sono d'accordo.
- [x] Partita IVA, registro delle imprese e capitale sociale in fondo alle pagine (dalla visura di aprile 2025; sul sito sono
      obbligatori per le società). Email e PEC si aggiungono in `contenuti/studio.json` quando lo studio decide quali mostrare.
- [x] Le pagine *Privacy e termini* e *Cookie* sono quelle del sito nuovo: niente Google Analytics, Mailchimp o Sendgrid.
      Da rileggere: i 12 mesi di conservazione delle richieste e il recapito per esercitare i diritti (oggi posta e telefono).
- [ ] La piattaforma sul Mac è aggiornata, altrimenti il modulo per gli appuntamenti non arriva a nessuno.

## 1. Creare lo spazio su GitHub

Su GitHub, *New repository*: nome **emvas-sito**, senza aggiungere altro (né README né licenza). Può restare **privato**, come
`revilaw-sito`: il piano dell'account pubblica le pagine anche da lì. Se in *Settings → Pages* GitHub chiede di passare a un altro
piano, basta renderlo pubblico: contiene soltanto quello che si vede già sul sito.

Poi si caricano i file del sito (cartella `sito/` di questo progetto, più i PDF in `file/`).

## 2. Accendere la pubblicazione

Nel repository `emvas-sito`: **Settings → Pages → Build and deployment → Source: GitHub Actions**. Poi **Actions → Pubblica il sito
→ Run workflow**. Dopo un paio di minuti il sito si vede all'indirizzo `https://amissori-coder.github.io/emvas-sito/`. Google non lo
considera: le pagine chiedono di non essere indicizzate.

## 3. Riguardarlo con calma

Una circolare recente e una vecchia, un PDF, la ricerca, il telefono, il modulo degli appuntamenti (fa nascere un'attività
«Richiamare …» nella piattaforma).

## 4. Portarci www.emvas.tax

Il dominio emvas.tax è stato preso con Google: i record si cambiano nel pannello **Squarespace Domains** (dove Google ha portato i
domini di Google Domains; si entra con lo stesso account Google) oppure partendo dalla console di amministrazione di Google
Workspace, **Account → Domini → Gestisci domini**, che porta al pannello giusto.

1. In `emvas-sito`, **Settings → Pages → Custom domain**: `www.emvas.tax`, *Save*.
2. Nel pannello DNS di emvas.tax. Prima fai una foto dei record che ci sono: servono per tornare indietro.

   | Nome | Tipo | Che cosa mettere |
   | --- | --- | --- |
   | `www` | CNAME | `amissori-coder.github.io` (se c'è già un record `www`, al suo posto) |
   | `@` (emvas.tax senza www) | A | `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153` |

   **Non toccare** i record MX, TXT, SPF, DKIM e i CNAME che finiscono in `googlehosted.com`: servono alla posta e agli altri
   servizi di Google.
3. In `contenuti/studio.json` aggiungere `"pubblicato": true`: da lì in poi Google può leggere il sito e il modulo degli
   appuntamenti spedisce davvero. Va fatto solo quando www.emvas.tax risponde in https con il suo certificato; se il certificato
   non arriva entro un'ora, togliere e rimettere il dominio personalizzato in *Settings → Pages*.
4. Quando GitHub lo permette (di solito entro un'ora), spuntare **Enforce HTTPS** nella stessa pagina.

**Tornare indietro**: togliere i quattro record A e il CNAME `www`, e il dominio personalizzato da *Settings → Pages*.

## 5. Dopo

- **Piattaforma sul Mac**: aggiornarla. Da quel momento legge le circolari da www.emvas.tax e il modulo degli appuntamenti arriva
  con l'argomento giusto.
- **Piattaforma → Contatti → Collegamenti**: collegare il sito con la chiave di GitHub. Da lì in poi le circolari si pubblicano dalla
  piattaforma e gli avvisi ai clienti continuano da soli.
- **Google Search Console**: aggiungere www.emvas.tax e inviare `https://www.emvas.tax/sitemap.xml`.
- **Bandi**: la pagina `/bandi/` si aggiorna da sola, ogni martedì mattina, dal sito Next Generation Business; ogni mattina il sito
  si rigenera per tenere giusto lo stato dei bandi. Come funziona e che cosa fare se una lettura non riesce: `sito/README.md`,
  *I bandi*.

## 6. Rimandare www.emvas.it a www.emvas.tax

Finché resta acceso il vecchio WordPress, Google vede le stesse circolari su due indirizzi. Il rimando si fa sul sito vecchio, che è
un WordPress su Aruba: basta aggiungere un blocco di righe **in cima** al file `.htaccess`, quello che sta nella stessa cartella di
`wp-config.php`. Il blocco è in `sito/strumenti/rimando/htaccess-emvas-it.txt`:

```apache
# BEGIN Rimando a www.emvas.tax
<IfModule mod_rewrite.c>
RewriteEngine On
RewriteRule ^\.well-known/ - [L]
RewriteRule ^tag/([^/]+) https://www.emvas.tax/circolari/?q=$1 [R=301,L]
RewriteRule ^(author|download|download-category|page)/ https://www.emvas.tax/circolari/ [R=301,L]
RewriteRule ^feed/?$ https://www.emvas.tax/feed.xml [R=301,L]
RewriteRule ^(sitemap_index|sitemap|wp-sitemap)\.xml$ https://www.emvas.tax/sitemap.xml [R=301,L]
RewriteRule ^(20[0-9][0-9])(/.*)?$ https://www.emvas.tax/circolari/$1/ [R=301,L]
RewriteRule ^(category/[^/]+)/.+$ https://www.emvas.tax/$1/ [R=301,L]
RewriteRule ^servizi/(brevetti|internazionalizzazione-2|noprofit|patrimonio|startup)(/.*)?$ https://www.emvas.tax/servizi/ [R=301,L]
RewriteCond %{REQUEST_URI} !^/(servizi|i-professionisti|category|circolari|bandi|wp-content|risorse)/
RewriteRule ^([^/]+)/.+$ https://www.emvas.tax/$1/ [R=301,L]
RewriteRule ^(.*)$ https://www.emvas.tax/$1 [R=301,L]
</IfModule>
# END Rimando a www.emvas.tax
```

Va messo sopra la riga `# BEGIN WordPress`, senza cancellare niente di quello che c'è. Ci si arriva in due modi:

- **da WordPress**, se c'è Yoast SEO: *Yoast SEO → Strumenti → Modifica file*, riquadro del file `.htaccess`;
- **da Aruba**: con il gestore dei file del pannello dell'hosting oppure con un programma FTP (i file che cominciano col punto sono
  nascosti: va attivata la voce che li mostra).

Che cosa fanno le righe:

| Indirizzo su emvas.it | Dove porta su www.emvas.tax |
| --- | --- |
| circolari, pagine, PDF e immagini | lo stesso indirizzo |
| etichette (`/tag/iva/`) | la ricerca con quella parola (`/circolari/?q=iva`) |
| pagine degli allegati di WordPress (`/circolare/allegato/`) | la circolare a cui appartengono |
| archivi per data (`/2021/03/`) | l'anno (`/circolari/2021/`) |
| autore, download, pagine 2, 3… dell'archivio | l'archivio delle circolari |
| `/feed/` e la mappa del sito di Yoast | `feed.xml` e `sitemap.xml` |

Sono state provate su un server Apache con tutti i 2072 indirizzi della mappa del sito vecchio: ognuno arriva a una pagina che
esiste. Da quel momento il vecchio sito e il suo pannello di WordPress non si aprono più dal browser; per tornare indietro basta
togliere il blocco. La posta di emvas.it non c'entra e continua a funzionare. **Non disdire il dominio emvas.it né il suo spazio
su Aruba**: il rimando vive lì e va tenuto almeno un anno.

Dopo il rimando, nella **Search Console**: aggiungere la proprietà di www.emvas.tax, inviare `https://www.emvas.tax/sitemap.xml` e,
dalla proprietà di emvas.it, usare **Impostazioni → Cambio di indirizzo**.
