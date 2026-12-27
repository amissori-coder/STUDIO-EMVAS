# Sito emvas.it

Il nuovo aspetto del sito pubblico dello studio: un tema WordPress fatto su misura, nella cartella `tema-emvas/`.
L'impostazione è quella del sito Revilaw (testata sottile scura, apertura blu notte con i ritratti in bianco e nero,
cifre a cavallo del fondo, griglia dei servizi), con i colori e la «V» del logo Emvas e le circolari al centro.

**I contenuti non si spostano.** Articoli, pagine, PDF, indirizzi e utenti restano nel WordPress attuale: il tema li legge
e li mostra in modo nuovo. Le circolari si continuano a pubblicare come prima. Per tornare all'aspetto di prima basta
riattivare il vecchio tema («Broker»).

## Installare

1. WordPress, **Aspetto → Temi → Aggiungi nuovo → Carica tema**: scegliere `emvas.zip` e premere *Installa ora*.
2. **Non attivarlo subito**: premere *Anteprima dal vivo*. Si vede il sito nuovo con i contenuti veri, mentre i visitatori
   vedono ancora quello di prima.
3. In quella schermata, voce **Studio Emvas**: controllare telefono, orari e cifre; aggiungere email, PEC e partita IVA
   (compaiono solo se compilate) e, quando la piattaforma è in uso, l'indirizzo dell'area clienti.
4. Premere **Attiva e pubblica**. Se il sito usa una cache, svuotarla.

Dopo l'attivazione provare i due moduli (pagina iniziale e Contatti), che sono quelli già impostati in Contact Form 7, e
l'iscrizione alla newsletter in fondo alla pagina, che resta quella usata finora (plugin «Mailchimp for WordPress»).

**Far arrivare le iscrizioni alla piattaforma**: solo quando la piattaforma è aggiornata e ha una casella da cui scrivere.
In *Personalizza → Studio Emvas → Iscrizione alle circolari* si incolla l'indirizzo mostrato in *Contatti → Collegamenti*
(`https://app.emvas.cloud/api/iscrizione`). Da quel momento chi si iscrive riceve dalla piattaforma un'email per confermare e il
plugin di Mailchimp si può disattivare. Svuotando il campo torna il modulo di prima.

**Aggiornare il tema**: si ricarica il nuovo `emvas.zip` dallo stesso punto e si conferma la sostituzione.

## Pubblicare una circolare

Come adesso: articolo con titolo, categoria «Circolari di studio», riassunto come citazione all'inizio, testo e il riquadro
del PDF (3D FlipBook). Il tema da solo:

- scrive in modo normale i titoli tutti maiuscoli (le sigle si aggiungono in `inc/parole.php`);
- prende il PDF dal riquadro e lo mostra come pulsante, con il numero letto da «CIRCOLARE N 55» o dal nome del file;
- mette in fondo gli hashtag, crea l'indice dai titoli, trasforma in elenchi le righe che iniziano con un trattino;
- toglie i resti di impaginazione incollati nel testo e i moduli della newsletter ripetuti a metà articolo;
- avvisa il lettore quando la pubblicazione ha più di diciotto mesi.

Queste trasformazioni avvengono solo quando la pagina si mostra: in WordPress il testo resta com'è stato scritto.

## Com'è fatto

| File | Che cosa contiene |
| --- | --- |
| `functions.php` | impostazioni; quali file dei vecchi plugin non caricare nelle pagine pubbliche; lingua e date |
| `inc/contenuti.php` | lettura e pulizia dei testi, ricerca dei PDF, titoli, riassunti, indice |
| `inc/dati.php` | dati dello studio (modificabili da *Personalizza*), ordine dei servizi e dei professionisti, testi della pagina iniziale |
| `inc/elenchi.php` | filtri per anno, ricerca, categorie, numeri di pagina |
| `front-page.php`, `page-*.php`, `single.php`, `archive.php`, `search.php` | le pagine |
| `parti/` | pezzi comuni: riga di una circolare, elenco, fascia del titolo, servizio, persona |
| `assets/` | stile, script, caratteri (Montserrat e Inter, serviti dal sito), logo e fotografie |

Le pagine si riconoscono dall'indirizzo: `servizi` e le sue sottopagine, `i-professionisti` e le sue sottopagine,
`la-societa`, `contattaci`, `schede-emvas-info` (tutte le pubblicazioni). Una nuova pagina creata sotto «Servizi» o sotto
«I professionisti» compare da sola nel menu e negli elenchi. I profili prendono la qualifica dalla prima riga in grassetto.

**Cambiare un ritratto**: in WordPress si apre la pagina del professionista e si imposta l'*immagine in evidenza*; vale più di
ogni altra. Senza, il tema usa il file `assets/img/persone/<indirizzo della pagina>.jpg` (quello di Andrea Missori è
la fotografia del sito Revilaw; gli altri tre sono le fotografie del vecchio sito, scontornate su fondo chiaro) e, se manca anche quello, l'immagine messa nel testo della pagina.
I ritratti del tema sono in formato 4:5, in bianco e nero, con fondo chiaro: conviene mantenere lo stesso taglio.

Il pacchetto si crea con `bash sito/crea-pacchetto.sh`.
