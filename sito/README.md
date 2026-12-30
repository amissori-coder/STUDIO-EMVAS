# Sito dello studio (www.emvas.tax)

Il sito pubblico dello studio: pagine semplici, senza WordPress, senza database e senza niente da aggiornare. I testi sono
file nella cartella `contenuti/`; a ogni modifica un programma (`genera.mjs`) ne ricava le pagine, un altro (`prova.mjs`)
controlla che tutti i collegamenti funzionino e il sito si pubblica da solo su GitHub Pages in un paio di minuti. Se un
controllo fallisce, resta in linea la versione di prima. Lo stesso succede se GitHub non riesce a caricare le pagine: la
pubblicazione riprova da sola una volta; se fallisce ancora, in **Actions** si apre l'ultima esecuzione e si preme
**Re-run all jobs**.

Gli indirizzi sono quelli del sito precedente, pagine, circolari e PDF compresi: i collegamenti salvati dai clienti e i risultati
di Google continuano a funzionare.

## Pubblicare una circolare

Dalla piattaforma dello studio: **Circolari → Nuova circolare dal PDF**. Trascrive il testo, lo fa controllare e scrive qui
l'articolo e il PDF.

A mano, da GitHub: il PDF in `file/documenti/2027/`, poi un file `contenuti/articoli/2027/2027-01-15-titolo-breve.html`:

```
---
titolo: Titolo della circolare
data: 2027-01-15 10:30
numero: 3
categorie: circolari-di-studio
pdf: /documenti/2027/3_titolo_breve.pdf | Circolare n. 3
---
<!-- sommario -->
<p>Due o tre righe: a chi serve, che cosa cambia, entro quando.</p>
<!-- testo -->
<h2>Premessa</h2>
<p>…</p>
```

L'indirizzo è la parte del nome dopo la data (`/titolo-breve/`). Facoltativi: `numero`, `modificato` e `riassunto` (altrimenti
si usa il sommario). Con `avviso: no` la circolare sta sul sito come le altre ma non entra in `circolari.json`: la piattaforma non la
vede, quindi non scrive ai clienti e non la mostra nella loro area. Togliendo la riga torna una circolare normale. La categoria non si vede sul sito: `circolari-di-studio` dice alla piattaforma che è una circolare da
segnalare ai clienti, `approfondimenti` che è un articolo. Il titolo dice l'argomento, senza «Circolare n. 3»: il numero e la data
compaiono da soli. Non ci sono etichette: le circolari si trovano per anno o con la ricerca.

Una figura (un modello compilato, uno schema) si mette in `risorse/figure/` e si richiama nel testo così, con una descrizione
per chi non può vederla e per i motori di ricerca:
`<figure><img src="/risorse/figure/nome.webp" alt="Che cosa mostra" width="1030" height="650" loading="lazy"></figure>`.
Un'immagine in cima al testo senza descrizione (`alt=""`) è una copertina del vecchio sito e non si mostra.

Il PDF che arriva da Eutekne si prepara con `python3 strumenti/circolari/pdf.py originale.pdf arrivo.pdf`: toglie i riferimenti alla
casa editrice (anche dai collegamenti e dalle proprietà del file) e rifà la copertina con il logo dello studio, controllando che il
testo resti uguale. `strumenti/circolari/testo.py` ne ricava la trascrizione (`bozza`) e la confronta parola per parola con
l'articolo (`confronta`). Servono Python 3 con `pypdf`, `pdfplumber` e `Pillow`.

## Le notizie del giorno

La striscia che scorre sotto la testata, in tutte le pagine, porta alle notizie dell'ultimo giorno; le precedenti restano in
`/notizie/`, divise per mese. Ogni notizia è un file in `contenuti/notizie/2026/2026-12-28-titolo-breve.html`, con `titolo`, `data`,
`materia` (Fisco, Lavoro o Impresa) e `ordine` nella striscia, poi sommario e testo come nelle circolari.

- Le scrive ogni mattina Claude dal giornale Eutekne.info: come, con quali regole e quali controlli è in
  `strumenti/notizie/ISTRUZIONI.md`. Sono sintesi originali: il giornale non si copia e non entra nell'archivio.
- Non sono circolari: non compaiono in `circolari.json`, nel feed e nella ricerca delle circolari, quindi non fanno partire
  avvisi ai clienti.
- **Per ritrovare quelle dei giorni passati** ogni giorno ha la sua pagina, `/notizie/2026-12-28/`, con il passaggio al giorno
  prima e a quello dopo e, quando la si condivide, la sua data nell'anteprima. In `/notizie/` e nelle pagine dei mesi un
  calendario mostra i giorni che hanno notizie; ogni notizia rimanda al suo giorno.
- **La ricerca nelle notizie** sta in `/notizie/` e usa lo stesso motore delle circolari (`risorse/cerca.js`), con testi e
  dizionario suoi: `risorse/testi/notizie-2026-12.js`, uno per mese, e `parole-notizie.js`. I due archivi restano separati:
  chi cerca nelle circolari non trova notizie. I mesi a fianco restringono i risultati; dalle pagine di un mese e di un giorno
  la ricerca porta sempre a `/notizie/`.
- Se per più di sette giorni non ne arrivano di nuove la striscia sparisce da sola, e torna con la prossima.
- In fondo a ogni notizia c'è solo «Sintesi a cura dello studio»: il giornale da cui partono non si nomina in nessuna pagina,
  per scelta del titolare (30 dicembre 2026). Lo controlla `strumenti/notizie/prova.mjs`, su tutto il sito. Lo stesso giorno il
  nome è stato tolto dai PDF già pubblicati: due scritte nel testo, 208 collegamenti nascosti in 55 file e, in 398 file, il
  titolo nelle proprietà (era l'indirizzo dell'editore, ora è «Circolare n. N/anno - titolo»). Per i PDF nuovi lo fa
  `strumenti/circolari/pdf.py`.
- Mentre scorrono, le notizie sfumano ai due bordi della striscia invece di essere tagliate di netto.
- La striscia si ferma al passaggio del mouse, con il pulsante e con la tastiera; per chi ha chiesto al proprio dispositivo meno
  animazioni resta ferma e si scorre con il dito.
- Fermandosi sulla striscia con il mouse si apre sotto un riquadro con tutte le notizie del giorno (materia e titolo), il
  rimando alla pagina del giorno e quello al podcast: la puntata del giorno o, finché non arriva, la pagina `/podcast/` con
  l'ultima. Porta sempre dentro il sito: Spotify e Apple Podcast stanno nella pagina della notizia (titolare, 30 dicembre
  2026). Lo scrive `striscia()` in `modelli.mjs` e lo apre `risorse/sito.css` solo dove c'è un mouse, dopo un
  attimo di attesa, così non si apre a chi attraversa la striscia per andare al menu; Esc lo chiude. È un doppione delle notizie della striscia: per questo è muto per chi ascolta la pagina e fuori dal giro del tasto Tab.
- Se le notizie spariscono il sito non si pubblica e resta in linea quello di prima: lo controlla `strumenti/notizie/prova.mjs`,
  dopo che il 29 dicembre 2026 una modifica fatta su una copia vecchia dei file le aveva tolte. **Prima di modificare il sito si
  parte sempre da `origin/main` aggiornato**, senza ricopiare file interi da una versione precedente.
  La cartella `sito/` di STUDIO-EMVAS è solo una copia di questo archivio: si aggiorna da qui, mai il contrario.

## Cambiare un testo o un dato

| Che cosa | Dove |
| --- | --- |
| Telefono, orari, indirizzo, email, PEC, partita IVA, come si presenta lo studio (`qualifica`), testi della pagina iniziale | `contenuti/studio.json` |
| I quattro dati sotto l’apertura | `cifre` in `contenuti/studio.json`: numero, dicitura e, se serve, la pagina a cui portano; `cifreFonte` è la riga con la fonte. Oggi sono i dati Istat 2026 sull’intelligenza artificiale nelle imprese: vanno aggiornati a ogni nuova rilevazione (dicembre) |
| Servizi | `contenuti/pagine/servizi/`: `ordine` è il posto nel menu e nelle schede numerate, `breve` il testo della scheda, `forma: estesa` una pagina con sezioni libere (intelligenza artificiale): le sezioni con `data-voce` e `data-breve` compaiono anche nella pagina iniziale, nell’ordine in cui sono scritte |
| Professionisti | `contenuti/pagine/i-professionisti/`: `qualifica`, `area`, `iscrizione` (una riga per albo: `Albo \| numero`), `lingue`, poi presentazione e sezioni; i ritratti in `risorse/img/persone/`, con lo stesso nome della pagina |
| Lo studio (`la-societa.html`: l’indirizzo resta quello del vecchio sito), privacy e termini, cookie | `contenuti/pagine/` |
| Aspetto | `risorse/sito.css`; la struttura delle pagine in `modelli.mjs` |
| Immagini | `risorse/img/`: i ritratti sono dello studio; archi, portico, griglia e scala sono vedute disegnate apposta, senza fotografie di altri. Si rifanno con gli script in `strumenti/immagini/` |
| Bandi | Non si scrivono qui: `contenuti/bandi.json` lo riscrive il sito da solo ogni martedì mattina (vedi sotto, *I bandi*). L’indirizzo da cui si leggono è `bandi` in `contenuti/studio.json`; togliendo quella voce spariscono pagine e voce di menu |
| Rimando dal sito vecchio | `strumenti/rimando/htaccess-emvas-it.txt`: le righe da mettere in cima al file `.htaccess` di www.emvas.it perché ogni vecchio indirizzo porti alla pagina giusta di www.emvas.tax. Come usarle: `docs/PUBBLICARE-IL-SITO.md` nella piattaforma, passaggio 6. |

In `studio.json` i campi vuoti non compaiono. `areaClienti` è l'indirizzo dell'area riservata (la piattaforma dello studio,
`https://app.emvas.cloud/`): compare come «Area riservata», con il lucchetto, nella barra in alto e nel piede di ogni pagina; chi
non ha già una sessione aperta arriva alla pagina di accesso. Due servono alla piattaforma: `moduloAppuntamento` (dove arrivano le richieste di
appuntamento) e `moduloIscrizione` (la newsletter: vuoto, il modulo non si vede; lo accende la piattaforma).

**`"pubblicato": true`** dice ai motori di ricerca che il sito è quello buono. Finché manca, le pagine chiedono di non essere
indicizzate: si aggiunge quando `www.emvas.tax` porta qui, non prima, altrimenti Google vedrebbe due siti uguali.

## Il podcast

Le notizie del giorno, e quando c'è una circolare, da ascoltare. Una puntata è due file:

- l'audio, `file/podcast/2026/2026-12-29.mp3` (MP3 mono a 64 kbps, circa 6 MB per 13 minuti), che arriva nel sito con gli altri
  file di `file/`;
- la scheda, `contenuti/podcast/2026/2026-12-29.html`, con `titolo`, `data`, `audio`, `durata` (secondi) e `peso` (byte); con
  `circolare: 55` la puntata è quella della circolare n. 55 dell'anno (file `circolare-55.mp3` e `circolare-55.html`: li scrive
  `prepara.mjs … --circolare=55`, che vuole la circolare già nell'archivio e ne prende il titolo). Sotto l'intestazione si possono scrivere due righe di
  presentazione; senza, il sito usa i titoli delle notizie di quel giorno.

Li scrive tutti e due `strumenti/podcast/prepara.mjs` partendo dall'audio originale (serve `ffmpeg`): come e quando, è in
`strumenti/notizie/ISTRUZIONI.md`. Il sito mostra la puntata nella pagina del suo giorno (`/notizie/2026-12-29/#podcast`), in
cima a `/notizie/` se è dell'ultimo giorno, nella pagina della circolare, e tutte insieme in `/podcast/`. `podcast.xml` è il file
che leggono le app di podcast; la copertina è `risorse/img/podcast.jpg` (si rifà da `strumenti/podcast/copertina.html`).

- Il lettore (`risorse/sito.js`, `risorse/sito.css`) ha avvio e pausa, posizione, quindici secondi indietro e velocità; senza
  JavaScript restano i comandi del browser. L'audio si scarica solo quando si preme «Ascolta».
- Il podcast non entra in `circolari.json` né nel feed delle circolari: non fa partire avvisi ai clienti.
- **Apple Podcast e Spotify.** Per comparire nelle loro ricerche il podcast si iscrive una volta, con l'indirizzo di
  `podcast.xml`. Spotify manda un codice all'indirizzo scritto nel file: è `podcast.email` in `contenuti/studio.json`, che
  chiunque legga il file vede. Dopo la verifica si può lasciare vuoto (`"email": ""`) e dal file sparisce. Gli indirizzi
  del podcast sulle due piattaforme vanno in `podcast.spotify` e `podcast.apple`: la pagina `/podcast/` mostra un pulsante
  per ognuno («Ascolta su Spotify») e ogni notizia, con la pagina del suo giorno, li nomina accanto al podcast.
- **Lo spazio.** Il sito pubblicato non può superare 1 GB e ogni puntata ne occupa circa 6 MB, anche nella storia dell'archivio.
  Per qualche mese non è un problema; `strumenti/podcast/prova.mjs` avvisa quando gli audio superano 450 MB. A quel punto si
  spostano su uno spazio a parte, oppure si tolgono i più vecchi.

## L'anteprima dei collegamenti condivisi

Quando si incolla un collegamento in WhatsApp, LinkedIn o in un'email, l'anteprima prende il titolo da `og:title`. Per le pagine
che si condividono più spesso `genera.mjs` passa a `pagina()` la voce `condivisa`, diversa dal titolo della pagina:

- **notizie del giorno**: `/notizie/` diventa «Notizie del 29 dicembre 2026», con i titoli del giorno nella riga sotto; ogni
  notizia porta la stessa data davanti al suo titolo;
- **circolari** (le pubblicazioni con `numero`): «Circolare n. 55/2026 – titolo», con la data all'inizio della riga sotto;
- **altre pubblicazioni**: la data davanti al titolo.

Il titolo della pagina e quello che vede Google non cambiano.

Le stesse pagine hanno anche la **loro immagine** (1200×630, in `pubblico/anteprime/`), nello stile di quella dello studio: sopra
«Circolare n. 55/2026» o «Notizie del 29 dicembre 2026», poi il titolo, in basso la data e l'indirizzo del sito; per la pagina
delle notizie la data è scritta in grande. Tutte le altre pagine tengono l'immagine dello studio, `risorse/img/condivisione.jpg`.

- Le disegna `strumenti/anteprime/disegna.mjs` a ogni pubblicazione, con il solo Node: sceglie la misura del titolo secondo la
  lunghezza, va a capo, tronca con i puntini i titoli che non finiscono più. Il nome del file porta un'impronta del testo:
  se il titolo cambia, cambia anche l'indirizzo dell'immagine.
- Il fondo (blu, logo, la «V») e la forma delle lettere di Montserrat e Inter stanno in `strumenti/anteprime/disegno.bin`.
  Si rifà solo se cambiano logo, colori o caratteri: `node strumenti/anteprime/prepara.cjs` (serve Playwright; legge
  `prepara.html`). Una lettera che il carattere non ha perde l'accento o cade: la prova lo segnala senza fermare niente.
- Sul computer di chi prova le immagini già disegnate restano in `.anteprime/` (fuori dall'archivio) e non si rifanno.
- `strumenti/anteprime/prova.mjs` controlla il disegno e che ogni circolare e ogni notizia abbia la sua immagine.

## I bandi

Le pagine `/bandi/` mostrano le schede dei bandi curate da Next Generation Business (nextgenerationbusiness.it/bandi/). Non si
copiano a mano:

- **ogni martedì mattina**, verso le 5 (le 6 con l’ora legale), GitHub esegue `strumenti/bandi/importa.mjs`: legge il file dei bandi
  di quel sito, controlla ogni scheda campo per campo e riscrive `contenuti/bandi.json`. Il file letto non viene mai eseguito
  (`strumenti/bandi/leggi-dati.mjs` ne legge solo i valori) e i testi entrano nelle pagine come testo semplice;
- **ogni mattina** il sito si rigenera, perché lo stato di un bando (in apertura, aperto, in scadenza negli ultimi 15 giorni, chiuso)
  si calcola dalle date sul giorno di oggi. I bandi chiusi restano in fondo all’elenco e non si propongono ai motori di ricerca;
- se la lettura **non riesce** (sito irraggiungibile, file incompleto, elenco dimezzato di colpo) sul sito restano i bandi
  dell’ultima lettura buona e la corsa su GitHub finisce in rosso, con il motivo scritto nel passaggio «bandi»: GitHub avvisa per
  email. Per rileggere subito: *Actions → Pubblica il sito → Run workflow*, spuntando «Rileggere adesso i bandi»;
- `contenuti/bandi.json` lo scrive quindi l’archivio `emvas-sito`: chi lavora su una copia deve prima prendere quello aggiornato
  (`git pull`), non sovrascriverlo con uno vecchio.

Il modulo «Richiedere un appuntamento» chiede nome, telefono ed email (a chi scrive arriva una copia) e ha la casella «Non sono un
robot»: spuntandola, `risorse/sito.js` chiede alla piattaforma un calcolo, lo esegue nel browser e ne rimanda il risultato con la
richiesta. Niente servizi esterni e niente cookie. Se la piattaforma non risponde, la casella dice che la verifica non è riuscita.

Dalla scheda di un bando il modulo «Richiedere un appuntamento» arriva alla piattaforma con l’argomento «Bandi e agevolazioni» e
il nome del bando.

## Provarlo sul proprio computer

Serve solo Node 22, senza installare altro:

```bash
node genera.mjs && node prova.mjs          # le pagine finiscono in pubblico/
node prova-cerca.mjs                       # precisione della ricerca, sull'archivio vero
node strumenti/notizie/prova.mjs           # le notizie del giorno ci sono tutte
node strumenti/anteprime/prova.mjs         # le immagini di anteprima ci sono tutte e sono fatte bene
node strumenti/podcast/prova.mjs           # ogni puntata del podcast ha audio, lettore e voce nel file per le app
node genera.mjs --anteprima                # versione che si apre con un doppio clic, senza PDF
```

## Grafica

Titoli in Montserrat, testo in Inter. Le fasce in alto sono blu notte con la «V» del logo; in apertura ci sono i ritratti dei
soci e, sotto, le cifre dello studio. I servizi sono schede numerate, le circolari righe con il giorno in grande e il PDF a
destra. Nel titolo della pagina iniziale la parte in azzurro è `apertura.risalto` di `studio.json`; la riga sotto è
`apertura.motto`. Il testo è sempre giustificato e senza parole spezzate a fine riga; titoli, dati, menu e celle strette no.

Il menu ha sei voci: Lo studio, Professionisti, Servizi, Circolari, Bandi, Contatti. Sotto «Circolari» ci sono solo «Tutte le
circolari» e gli anni. Notizie e podcast non stanno nel menu: ci si arriva dalla striscia sotto la testata (la scritta
«Notizie» e, con il mouse, il riquadro con tutte le notizie del giorno e «Ascolta il podcast») e dal piede di ogni pagina.
Al computer le voci si distribuiscono a distanze uguali tra il logo e il pulsante, senza vuoti. Aggiungendo una voce al menu,
la testata va riprovata a tutte le larghezze: logo, voci e pulsante devono restare su una riga.

## Come è fatto

- `genera.mjs` legge i contenuti e scrive le pagine, gli elenchi per anno, i testi per la ricerca,
  `sitemap.xml`, `feed.xml` e `circolari.json` (le ultime circolari, da cui la piattaforma sa che cosa avvisare ai clienti).
  Si ferma se due pagine hanno lo stesso indirizzo o se manca un PDF.
- `risorse/cerca.js` è il motore di ricerca. Lavora nel browser di chi cerca, sul testo completo (`risorse/testi/`, un file per
  anno, circa 3 MB in tutto, caricati solo quando si cerca): nessuna domanda esce da quel computer. Tutte le parole sono
  obbligatorie; singolare e plurale valgono allo stesso modo; una norma, una data o un importo si riconoscono comunque siano
  scritti. I risultati vanno dal più al meno centrato: numero della circolare, titolo, sommario e titoli dei paragrafi, stesso
  paragrafo. Le sigle con lo stesso significato (`UGUALI`) si aggiungono lì. `prova-cerca.mjs` confronta il motore con un
  controllo indipendente su norme, date e parole.
- `file/` si copia così com'è: `file/wp-content/uploads/` sono i PDF e le immagini del sito precedente, `file/documenti/`
  quelli nuovi.
- Caratteri, immagini e script stanno tutti qui: aprendo il sito non si chiama nessun altro, quindi non ci sono cookie da
  accettare.
