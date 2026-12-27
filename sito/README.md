# Sito emvas.it

Il sito pubblico dello studio: pagine semplici, senza WordPress, senza database e senza niente da aggiornare. I testi sono
file nella cartella `contenuti/`; a ogni modifica un programma (`genera.mjs`) ne ricava le pagine, un altro (`prova.mjs`)
controlla che tutti i collegamenti funzionino e il sito si pubblica da solo su GitHub Pages in un paio di minuti. Se un
controllo fallisce, resta in linea la versione di prima.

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

L'indirizzo è la parte del nome dopo la data (`/titolo-breve/`). Facoltativi: `numero`, `modificato`, `riassunto` (altrimenti
si usa il sommario) ed `etichette`. Le categorie sono in `contenuti/categorie.json`.

Una figura (un modello compilato, uno schema) si mette in `risorse/figure/` e si richiama nel testo così, con una descrizione
per chi non può vederla e per i motori di ricerca:
`<figure><img src="/risorse/figure/nome.webp" alt="Che cosa mostra" width="1030" height="650" loading="lazy"></figure>`.

## Cambiare un testo o un dato

| Che cosa | Dove |
| --- | --- |
| Telefono, orari, indirizzo, email, PEC, partita IVA, cifre e testi della pagina iniziale | `contenuti/studio.json` |
| Servizi | `contenuti/pagine/servizi/` |
| Professionisti | `contenuti/pagine/i-professionisti/`; i ritratti in `risorse/img/persone/`, con lo stesso nome della pagina |
| La società, privacy e termini, cookie | `contenuti/pagine/` |
| Aspetto | `risorse/sito.css`; la struttura delle pagine in `modelli.mjs` |

In `studio.json` i campi vuoti non compaiono. Due servono alla piattaforma: `moduloAppuntamento` (dove arrivano le richieste di
appuntamento) e `moduloIscrizione` (la newsletter: vuoto, il modulo non si vede; lo accende la piattaforma).

**`"pubblicato": true`** dice ai motori di ricerca che il sito è quello buono. Finché manca, le pagine chiedono di non essere
indicizzate: si aggiunge quando `www.emvas.it` porta qui, non prima, altrimenti Google vedrebbe due siti uguali.

## Provarlo sul proprio computer

Serve solo Node 22, senza installare altro:

```bash
node genera.mjs && node prova.mjs          # le pagine finiscono in pubblico/
node genera.mjs --anteprima                # versione che si apre con un doppio clic, senza PDF
```

## Come è fatto

- `genera.mjs` legge i contenuti e scrive le pagine, gli elenchi per anno e per categoria, l'indice della ricerca,
  `sitemap.xml`, `feed.xml` e `circolari.json` (le ultime circolari, da cui la piattaforma sa che cosa avvisare ai clienti).
  Si ferma se due pagine hanno lo stesso indirizzo o se manca un PDF.
- `file/` si copia così com'è: `file/wp-content/uploads/` sono i PDF e le immagini del sito precedente, `file/documenti/`
  quelli nuovi.
- Caratteri, immagini e script stanno tutti qui: aprendo il sito non si chiama nessun altro, quindi non ci sono cookie da
  accettare.
