# Mettere in linea il sito nuovo

Il sito nuovo si pubblica su GitHub Pages, come quello di Revilaw: niente WordPress, niente canone, certificato di sicurezza
compreso. Finché non si fa il passaggio 4, www.emvas.it resta quello di adesso.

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

## 4. Portarci www.emvas.it

Meglio di sera: per un'ora o poco più qualcuno può vedere un avviso di sicurezza, finché il certificato non è pronto.

1. In `emvas-sito`, **Settings → Pages → Custom domain**: `www.emvas.it`, *Save*.
2. Nel pannello di Aruba, **Gestione DNS** di emvas.it. Prima fai una foto dei record che ci sono: servono per tornare indietro.

   | Nome | Tipo | Che cosa mettere |
   | --- | --- | --- |
   | `www` | CNAME | `amissori-coder.github.io` (al posto del record che c'è) |
   | `emvas.it` (senza www) | A | `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153` (al posto di quello che c'è) |
   | `emvas.it` e `www` | AAAA | se ce ne sono, toglierli |

   **Non toccare** i record MX, TXT, SPF, DKIM e quelli che riguardano la posta: le email non c'entrano con il sito.
3. In `contenuti/studio.json` aggiungere `"pubblicato": true`: da lì in poi Google può leggere il sito.
4. Quando GitHub lo permette, spuntare **Enforce HTTPS** nella stessa pagina.

**Tornare indietro**: rimettere in Aruba i record di prima. Il vecchio WordPress resta dov'è, spento solo alla vista.

## 5. Dopo

- **Piattaforma → Contatti → Collegamenti**: collegare il sito con la chiave di GitHub. Da lì in poi le circolari si pubblicano dalla
  piattaforma e gli avvisi ai clienti continuano da soli.
- **Google Search Console**: inviare `https://www.emvas.it/sitemap.xml`.
- Dopo qualche settimana si può togliere WordPress da Aruba. **Non disdire il dominio né la posta**, e prima scaricare una copia del
  vecchio sito.
