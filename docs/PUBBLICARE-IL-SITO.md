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

## 6. E www.emvas.it?

Finché resta acceso il vecchio WordPress, Google vede le stesse circolari su due indirizzi. Quando il sito nuovo è a posto conviene
rimandare emvas.it a emvas.tax: nel pannello di Aruba, **inoltro del dominio** (redirect 301) verso `https://www.emvas.tax`,
mantenendo il percorso della pagina. Gli indirizzi delle pagine sono gli stessi, quindi i collegamenti salvati e i risultati di
Google continuano a funzionare. **Non disdire il dominio emvas.it né la sua posta**, e prima di togliere WordPress scaricarne una
copia.
