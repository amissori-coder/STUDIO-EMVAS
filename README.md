# Studio EMVAS – Area riservata

Piattaforma web privata per lo studio (accessibile anche da telefono, installabile come app):

- **Clienti**: anagrafica, regime fiscale, attività, contatti, referente di studio.
- **Adempimenti**: catalogo degli adempimenti fiscali italiani con regole di applicabilità
  (regime, tipo soggetto, periodicità IVA, dipendenti); pianificazione annuale per cliente
  con generazione automatica delle scadenze (già spostate al primo giorno lavorativo).
- **Pratiche a passaggi**: ogni adempimento ha le sue tappe (proposte dalla piattaforma e
  modificabili dallo studio); la tabella per adempimento mette i clienti in riga e i passaggi in
  colonna, con «Porta avanti» per più clienti insieme; la raccolta documenti prepara la richiesta
  al cliente e si chiude da sola alla consegna; percorsi su misura avviati a mano, a partire da
  «Avvio di una nuova SRL».
- **Attività e scadenzario**: assegnazione ai collaboratori, stati, priorità; aggiunta rapida
  («F24 per Rossi venerdì» e Invio); calendario con le viste Giorno, Settimana, Mese e Programma,
  con gli appuntamenti di Google Calendar accanto alle scadenze.
- **Posta (da Gmail)**: sincronizzazione delle caselle Google dei collaboratori, associazione
  automatica ai clienti (email/PEC/contatti), collegamento manuale a clienti e attività,
  allegati delle email dei clienti salvati da soli tra i loro documenti (cartella «Da smistare»,
  visibile solo allo studio); si usa come Gmail (viste, stella, selezione multipla, ricerca con
  `from:`, `has:attachment`…).
- **Documenti**: l'archivio di tutti i file dello studio, con ricerca, filtri e anteprima di PDF,
  immagini e testi senza scaricarli; «Da smistare» raccoglie i file arrivati da soli, da spostare
  nella cartella giusta.
- **Richieste di documenti**: lo studio chiede un documento al cliente con una scadenza; il
  cliente lo trova in cima al portale e lo carica lì; solleciti automatici dopo la scadenza,
  «manca ancora…» se non basta, e l'attività collegata che passa da sola ad «Aspettiamo il cliente».
- **Come in Google**: gli stessi tasti rapidi di Gmail, Calendar e Drive (`?` li elenca) e
  l'avviso con «Annulla» dopo ogni operazione che si può rimettere com'era.
- **Chat interna per cliente** con menzioni `@Nome`.
- **Team e assenze**: collaboratori, ferie/permessi/malattia con approvazione.
- **Notifiche**: in-app, push (anche su telefono) ed email; promemoria scadenze; allerta
  quando un collaboratore assente ha attività in scadenza.
- **Portale clienti**: i clienti accedono con le proprie credenziali, vedono che cosa lo studio
  sta aspettando da loro, caricano i documenti nelle cartelle predisposte dallo studio e li
  aprono in anteprima senza scaricarli.

## Avvio rapido (sviluppo)

```bash
cp .env.example .env        # poi imposta SESSION_SECRET (openssl rand -base64 32) e ADMIN_PASSWORD
npm install
npm run setup               # crea il database SQLite e carica admin + catalogo adempimenti
npm run db:seed:demo        # (facoltativo) clienti e attività dimostrativi
npm run dev                 # http://localhost:3000
```

Accedi con `ADMIN_EMAIL` / `ADMIN_PASSWORD` del file `.env`. Se `ADMIN_PASSWORD` non è impostata, il seed genera
una password casuale e la stampa una sola volta a console (non esiste una password predefinita).
Con i dati demo: collaboratore `collaboratore@studio.local` / `Collaboratore123!`,
utente portale `cliente@rossi-impianti.it` / `Cliente123!`.

## Configurazione

| Variabile | Descrizione |
| --- | --- |
| `APP_URL` | URL pubblico (es. `https://studio.emvas.tax`), usato nei link delle notifiche e nel callback Google |
| `SESSION_SECRET` | segreto per firmare le sessioni (`openssl rand -base64 32`, almeno 32 caratteri; in produzione il valore di esempio viene rifiutato) |
| `DATA_DIR`, `DATABASE_URL` | cartella dati (database + documenti caricati) |
| `GOOGLE_CLIENT_ID/SECRET` | credenziali OAuth per login staff e lettura Gmail (vedi sotto) |
| `GOOGLE_ALLOWED_DOMAIN` | se impostato, solo account Google di quel dominio possono accedere |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | chiavi per le notifiche push (`npm run vapid`) |
| `SMTP_*` | server SMTP per le notifiche via email (facoltativo) |
| `CIRCOLARI_SITO` | sito da cui leggere le circolari (facoltativo, predefinito `https://www.emvas.it`) |
| `SITO_ARCHIVIO` | archivio GitHub del sito, dove si pubblicano le circolari (facoltativo, predefinito `amissori-coder/emvas-sito`) |
| `EMAIL_AL_GIORNO` | quante email a gruppi e circolari al massimo in 24 ore (facoltativo, predefinito 1500; con una casella @gmail.com metti 400) |
| `CRON_SECRET` | per invocare i job da un cron esterno (`/api/cron/daily`, `/api/cron/gmail`, `/api/cron/circolari`, `/api/cron/comunicazioni`), solo via header `Authorization` |

### Google / Gmail
1. Su [Google Cloud Console](https://console.cloud.google.com) crea un progetto e abilita la **Gmail API** (e, per i servizi di Google Workspace, **Google Calendar API**, **Google Drive API** e **People API**).
2. Configura la schermata di consenso OAuth (tipo *Interno* se usi Google Workspace, altrimenti *Esterno* con gli utenti di test).
3. Crea credenziali **OAuth 2.0 – Applicazione web** con URI di reindirizzamento `{APP_URL}/api/auth/google/callback`.
4. Inserisci `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET` nel `.env`.
5. Ogni collaboratore collega la propria casella da **Impostazioni → Gmail**. La sincronizzazione avviene ogni 10 minuti
   (e con il pulsante *Sincronizza*).

Le email non vengono mai inviate dall'app: si legge solo la posta (scope `gmail.readonly`).

Nota sulla riservatezza: si importa la posta degli ultimi `GMAIL_SYNC_DAYS` giorni e poi i nuovi messaggi. Le email
associate a un cliente (in automatico dall'indirizzo, o a mano) sono visibili a tutto lo staff; quelle non associate
sono visibili **solo al titolare della casella**, amministratori compresi. «Accedi con Google» chiede solo l'identità
e non collega mai la casella: la si collega esclusivamente da Impostazioni. Ogni casella può essere collegata da un
solo utente.

### Notifiche push
Genera le chiavi con `npm run vapid`, inseriscile nel `.env` e riavvia il server (in Docker: `docker compose up -d --build`,
così la chiave pubblica entra anche nel bundle client). Ogni utente attiva le notifiche su ciascun dispositivo da
**Impostazioni → Notifiche**. Su iPhone/iPad occorre prima aggiungere l'app alla schermata Home.

### Job pianificati
Il server esegue internamente (`node-cron`):
- ogni giorno alle 07:30: promemoria scadenze agli assegnatari e allerta agli amministratori per i collaboratori assenti con attività in scadenza;
- ogni 10 minuti: sincronizzazione Gmail;
- ogni 10 minuti: nuove circolari sul sito e avvisi ai clienti (solo se accesi dalla pagina Circolari);
- ogni 10 minuti: email programmate ai gruppi di contatti.

In alternativa (`ENABLE_CRON=false`) puoi chiamare `GET /api/cron/daily`, `GET /api/cron/gmail`, `GET /api/cron/circolari` e
`GET /api/cron/comunicazioni` con header
`Authorization: Bearer CRON_SECRET` da un cron esterno (il segreto non è accettato nella query string).
Un amministratore autenticato può eseguirli manualmente solo con `POST` (l'esecuzione viene registrata in audit).

## Produzione con Docker

Guida completa passo per passo, dall'acquisto del server al primo accesso:
[`docs/INSTALLAZIONE.md`](docs/INSTALLAZIONE.md). In sintesi:

```bash
cp .env.example .env   # imposta almeno DOMINIO, APP_URL, SESSION_SECRET e ADMIN_PASSWORD
docker compose up -d --build
```

`docker compose` avvia l'applicazione e un reverse proxy che richiede e rinnova da solo il
certificato HTTPS per il dominio indicato in `DOMINIO`. Impostando `UPLOADS_PATH` i documenti dei
clienti finiscono su un disco separato e ampliabile.

Verifica dell'installazione: `deploy/verifica.sh` (controlla servizi, certificato, spazio, backup).
Backup notturno del database e dei documenti: `deploy/backup.sh`, installato nel cron da
`deploy/prepara-server.sh`. Ripristino: `deploy/ripristina.sh <file-di-backup>`.
Il database e i documenti stanno nella cartella `./data`, oppure in `UPLOADS_PATH` per i documenti.

### Su un Mac in studio, senza porte aperte

Guida: [`docs/INSTALLAZIONE-MAC.md`](docs/INSTALLAZIONE-MAC.md). Con `COMPOSE_FILE=docker-compose.tunnel.yml`
e `TUNNEL_TOKEN` nel `.env`, al posto del reverse proxy parte un collegamento Cloudflare Tunnel: nessuna
porta da aprire sul router, certificato gestito da Cloudflare. Il Mac riparte da solo dopo un riavvio
(accesso automatico; in alternativa disco cifrato con password). `deploy/mac/prepara-mac.sh` programma il
backup notturno con launchd; `COPIA_NAS` aggiunge una seconda copia su un NAS. Gli script `backup.sh`,
`ripristina.sh` e `verifica.sh` sono gli stessi e riconoscono da soli Linux e macOS.

## Comandi utili

```bash
npm run typecheck   # controllo tipi
npm run lint        # eslint
npm run build       # build di produzione
npm run test:unit   # test unitari (calendario fiscale, regole adempimenti, parsing Gmail, sicurezza)
npm run test:e2e    # smoke test con browser su tutte le pagine (richiede server avviato e dati demo, BASE_URL)
npm run test:e2e:accesso # accesso protetto: «Non sono un robot» e verifica in due passaggi obbligatoria per lo studio
npm run test:e2e:flussi  # flussi chiave: filtri scadenze, pratiche a passaggi, invalidazione sessioni, upload/download dal portale
                         # entrambi entrano con ADMIN_EMAIL e ADMIN_PASSWORD letti dal file .env
npm run db:studio   # Prisma Studio per ispezionare i dati
```

Documentazione tecnica: [`docs/ARCHITETTURA.md`](docs/ARCHITETTURA.md).
