# Studio EMVAS – Architettura e convenzioni

Piattaforma gestionale per studio commercialista: area riservata staff (clienti, adempimenti,
attività, email Gmail, chat interna, team/assenze, notifiche) e portale clienti (upload documenti).

## Stack
- **Next.js 16** (App Router, Turbopack, React 19, Server Components + Server Actions), TypeScript strict.
- **Tailwind CSS v4** (`@import "tailwindcss"` in `src/app/globals.css`), icone `lucide-react`.
- **Prisma 6 + SQLite** (`prisma/schema.prisma`, file DB in `data/emvas.db`). Nessun enum nativo:
  i valori ammessi e le etichette italiane sono in `src/lib/constants.ts`.
- **Migrazioni versionate** in `prisma/migrations`. Lo schema si applica con `prisma migrate deploy`,
  mai con `prisma db push`: db push confronta schema e database e adatta le tabelle da sé, quindi su un
  aggiornamento che rinomina o rimuove una colonna può cancellare dati senza chiedere nulla.
  `20260101000000_init` è la baseline (lo schema in uso fino all'introduzione delle migrazioni, marcata
  come applicata senza toccare i dati). Un database preesistente creato con db push si allinea una volta
  sola con `npx prisma migrate resolve --applied 20260101000000_init`.
  `docker-entrypoint.sh` esegue `migrate deploy` all'avvio e **non avvia l'applicazione** se falla:
  meglio non partire che partire su uno schema incerto.
- Autenticazione propria: cookie JWT (`jose`) + password `bcryptjs`; OAuth Google per login staff, Gmail e gli altri servizi di Google Workspace (Calendar, Meet, Contatti, Drive).
- `swr` per polling client (chat, notifiche), `zod` v4 per validazione, `date-fns` v4 (locale `it`).
- Notifiche: in-app (tabella `Notification`) + Web Push (`web-push`, VAPID) + email SMTP opzionale.
- Cron interno con `node-cron` avviato da `src/instrumentation.ts` (`src/lib/cron/scheduler.ts`).
  Ogni esecuzione è tracciata nella tabella `JobRun` (nome, inizio, fine, esito, origine), che fa anche da
  lucchetto contro due esecuzioni sovrapposte dello stesso job: senza di essa un'esecuzione mancata brucia
  in silenzio i promemoria del giorno e il pannello Impostazioni continua a dichiarare "Attivo".
- 2FA facoltativa per utente con codice a tempo (TOTP, RFC 6238, implementato con `node:crypto`):
  campi `User.totpSecret` / `totpAttivo` / `totpRecupero` / `totpConfermato`.

## Regole Next.js 16 (IMPORTANTI)
- `params` e `searchParams` sono **Promise**: `const { id } = await props.params`. Usa i tipi globali
  `PageProps<"/clienti/[id]">`, `LayoutProps<"/...">`, `RouteContext<"/api/...">` (generati da `next typegen`;
  in alternativa tipizza a mano `{ params: Promise<{ id: string }> }`).
- `cookies()` / `headers()` sono async.
- Il file `src/proxy.ts` (ex middleware) protegge le rotte: staff → tutto tranne `/portale`; CLIENTE → solo
  `/portale`, `/api/portale`, `/api/documenti`, `/api/notifiche`, `/api/push`.
- Server Actions: file con `"use server"` in cima; in ogni action chiama **sempre** un guard
  (`requireStaffAction`, `requireAdminAction`, `requireClientAccessAction(clientId)`) prima di toccare il DB.
- Per invalidare i dati dopo una mutazione usa `revalidatePath("/percorso")` da `next/cache` (le pagine sono dinamiche).
- Non usare `next lint`: il comando è `npm run lint` (eslint). Typecheck: `npm run typecheck`.

## Struttura cartelle
```
prisma/schema.prisma, prisma/seed.ts        schema + seed (admin, catalogo adempimenti, dati demo con SEED_DEMO=1)
src/proxy.ts                                 protezione rotte
src/instrumentation.ts                       avvio cron
src/lib/
  db.ts                prisma client singleton
  constants.ts         enum/etichette (RUOLI, TIPI_SOGGETTO, REGIMI_FISCALI, STATI_TASK, TIPI_NOTIFICA, CARTELLE_DEFAULT…)
  utils.ts             cn, formatDate, formatDateTime, formatDataBreve (ora / giorno / data, come negli elenchi di Gmail),
                       formatRelative, describeDeadline, daysUntil, formatBytes,
                       initials, safeJsonParse, toDateInputValue, parseDateInput, startOfDayLocal, addDays, normalizeEmail, truncate
  auth/session.ts      getSession, createSession, destroySession (cookie)
  auth/guards.ts       getCurrentUser (memoizzato), requireStaff/requireAdmin/requireClientUser (pagine: redirect),
                       requireStaffAction/requireAdminAction/requireUserAction/requireClientAccessAction (actions: throw AuthError),
                       isStaff, isAdmin, canAccessClient, tipo CurrentUser {id,email,nome,ruolo,colore,hasGoogle,clientIds,…}
  auth/password.ts     hashPassword, verifyPassword, validatePasswordStrength
  auth/jwt.ts          signSession/verifySessionToken (claim `sv` = User.sessionVersion: incrementalo al reset password per
                       invalidare le sessioni esistenti; getCurrentUser rifiuta i token con versione diversa)
  auth/redirect.ts     isSafeInternalPath/safeInternalPath: validazione del parametro `next` (niente //host, backslash, schemi);
                       destinazioneDopoAccesso(next, ruolo)
  auth/accesso.ts      apriSessione(user): UNICO punto in cui un accesso si completa (lastLoginAt + sessione), dopo tutti i
                       passaggi; richiedeCodice(user)
  auth/protezioni.ts   (puro) le due protezioni dell'accesso che si spengono dal .env e la regola dell'obbligo:
                       duePassaggiObbligatori (DUE_PASSAGGI_STAFF=facoltativi la toglie), antirobotAttivo
                       (ACCESSO_ANTIROBOT=spento la toglie), deveAttivareDuePassaggi(user): staff senza verifica attiva.
                       Per lo studio la verifica in due passaggi è OBBLIGATORIA: password (o Google, o invito) giusta →
                       preparaAttivazione (chiave nuova a ogni tentativo) + cookie del passaggio intermedio → /login/attiva;
                       la sessione si apre solo in POST /api/auth/attiva, dopo il primo codice giusto. Chi disattiva la
                       verifica (per cambiare telefono) o viene azzerato da un amministratore esce da ogni dispositivo e
                       al rientro la riconfigura. La migrazione 20261229160000 ha chiuso le sessioni dello staff senza verifica.
  auth/totp.ts         (puro) codici a tempo RFC 6238 e codici di recupero (solo impronte SHA-256 nel DB)
  auth/secondo-passo.ts cookie del passaggio intermedio password→codice: firmato con una chiave diversa dalla sessione,
                       quindi non apre nessuna pagina. Password, Google e invito passano tutti da /login/codice se la
                       verifica in due passaggi è attiva
  auth/verifica-codice.ts verificaCodiceUtente: codice dell'app (rifiuta i passi già usati, totpUltimoPasso) o di recupero,
                       consumati in modo atomico
  auth/rate-limit.ts   checkRateLimit/recordAttempt/resetRateLimit (login: 10 tentativi per email, 50 per IP ogni 15 minuti);
                       clientIpFromHeaders: X-Forwarded-For, oppure CF-Connecting-IP solo con PROXY_FIDATO=cloudflare
  caricamento.ts       (puro, anche lato browser) MAX_BYTES_PER_REQUEST e limitePerFileMb: dietro Cloudflare un file
                       non supera i 90 MB, qualunque sia MAX_UPLOAD_MB
  html-sanitize.ts     sanitizeHtml a tokenizer (allowlist tag/attributi/schemi) usato per l'HTML delle email
  auth/google.ts       OAuth Google (buildGoogleAuthUrl, exchangeCodeForTokens, refreshAccessToken, isGoogleConfigured)
  google/servizi.ts    (puro) servizi Google attivabili (gmail, invio, calendario, contatti, drive) e i loro permessi:
                       serviziDaScope, haServizio, scopePerServizi, leggiServizi, scopeSenzaServizi
  google/indirizzi.ts  indirizzi delle API Google; GOOGLE_API_BASE li sposta sul server finto (solo test)
  google/api.ts        googleFetch(account, api, path), accountConServizio(userId, servizio), GoogleApiError, nonTrovato
  google/riconcilia.ts (puro) pianoRiconciliazione, voce/improntaDati, eventoScadenza, personaGoogle - testabile
  google/calendario.ts sincronizzaCalendario(userId) (calendario dedicato, a senso unico), agendaGoogle, appuntamentiCliente,
                       eventiNelPeriodo (gli appuntamenti del calendario principale nello Scadenzario),
                       creaAppuntamento (Meet e inviti); le letture hanno cache breve e non lanciano mai
  google/contatti.ts   sincronizzaContatti(userId): clienti e referenti nella rubrica, sotto un'etichetta dedicata
  google/drive.ts      archivio dello studio: attivaArchivio, sincronizzaArchivio, cestinaSuDrive, condividiArchivio, statoArchivio
  google/invio.ts      inviaEmail(userId, nome, {a, cc, oggetto, testo, rispostaA}) dalla casella dell'utente; inviaAutomatica per la posta della
                       piattaforma (solo da mailer.ts)
  google/periodico.ts  sincronizzaWorkspace(): calendari, contatti e archivio dopo l'importazione della posta
  gmail-parse.ts       parsing puro dei messaggi Gmail (parseAddress, parseGmailMessage, sanitizeEmailHtml) - testabile
  gmail.ts             (ri-esporta gmail-parse) syncGoogleAccount(accountId), syncAllGoogleAccounts(), fetchGmailAttachment(accountId, gmailId, attachmentId),
                       findClientByEmails(addresses), sanitizeEmailHtml(html), gmailWebUrl(googleEmail, gmailId), parseAddress
  allegati-filtro.ts   (puro) quali allegati non si salvano da soli (motivoEsclusione: firme, loghi, file tecnici, troppo
                       grandi) e daSalvareAncora (niente doppioni); nomi e stati: DA_SMISTARE, ALLEGATI
  allegati-posta.ts    salvataggio automatico degli allegati: cartellaDaSmistare(clientId), archiviaAllegati(emailId),
                       ritiraAllegati, allegatiDopoAssociazione(emailId, {da, a}, autore), archiviaAllegatiInSospeso
  richieste-stato.ts   (puro) stati delle richieste di documenti e regole dei solleciti (daSollecitareDaSola, sollecitabileAMano)
  richieste.ts         richieste di documenti, la parte usata da API e job: avvisaCliente e avvisaClienteElenco (più
                       richieste, un solo avviso; con l'esito vero: persone ed email), fraseAvviso, consegnaRichiesta
                       (chiamata dal caricamento), allineaAttivitaRichieste (attesa CLIENTE ↔ STUDIO), sollecitaRichiesteScadute
  circolari-regole.ts  (puro) circolari del sito: lettura di una voce di circolari.json (leggiCircolareDelSito) o di un articolo del
                       vecchio WordPress (leggiArticolo, titoloLeggibile con circolari-parole.json), stati, statoIniziale,
                       partenza/oraDiAvvisare, emailCircolare
  circolari.ts         lettura dal sito e avvisi ai clienti: leggiImpostazioni, attivaCircolari, destinatariCircolari,
                       controllaCircolari (il job), esitiInvio/fraseEsito, riprovaEmail, provaCircolare, circolariPerPortale
  sito.ts              il sito dello studio: circolariDelSito (circolari.json; finché non c'è, chiediAlSito legge il vecchio
                       WordPress) e scrittura nel suo archivio GitHub (collegaSito, scriviNelSito, mostraNewsletter);
                       spiegaErroreSito traduce i rifiuti
  richieste-sito.ts    riceviRichiesta: le richieste di appuntamento dal sito (limiti, attività «Richiamare …», avviso)
  leggi-pdf.ts, trascrizione.ts (pura)   PDF → pezzi di testo e linee (unpdf) → HTML con titoli, elenchi e tabelle, più le
                       parole del PDF che nel testo non si ritrovano (`mancanti`). Le figure (F24 di esempio, moduli) non si
                       trascrivono: restano nel PDF. Le 406 circolari uscite prima della piattaforma sono state trascritte con
                       questo stesso modulo; le loro figure stanno in `sito/risorse/figure/`
  circolari-testo.ts   (puro) pulisciTesto (elenco chiuso di elementi HTML, senza attributi), introduzione, indirizzo, fileArticolo (il file che il sito
                       sa leggere)
  bozze-circolari.ts   nuovaBozza, mandaSulSito (si ferma se il file è stato cambiato nell'archivio del sito), eliminaBozza
  contatti-regole.ts   (puro) rubrica unica per email (unisciRubrica), filtri, chi si può scrivere (perCuiNo), testo dell'email
  contatti.ts          rubrica(), iscrivi, disiscrivi, indirizziDisiscrizione, postaDisponibile (tetto giornaliero comune alle circolari)
  comunicazioni.ts     email a gruppi: dividi, mandaComunicazione, lavoraComunicazioni (il job), riprovaComunicazione
  contatti-importa.ts  (puro, gira nel browser) elenco di contatti da un CSV: leggiElenco, tipoDalNome
  iscrizioni.ts        chiediIscrizione: il modulo pubblico del sito (limiti, email di conferma)
  segreti.ts           cifra/decifra (AES-GCM) e codici firmati di disiscrizione e di conferma dell'iscrizione (scade dopo 7
                       giorni), con chiavi derivate da SESSION_SECRET
  passaggi.ts          passaggi di una pratica, la parte usata anche fuori dal modulo: creaPassaggi (copia il modello nei
                       TaskStep, una volta sola), trovaPassaggio (rif = id oppure "modello:<chiave>"),
                       passaggioRaccoltaAperto, allineaPassaggioDocumenti (chiusura/riapertura automatica), rinfrescaPratica
  notifications.ts     notify({userId,tipo,titolo,corpo?,link?,push?,email?}), notifyMany(ids, …), notifyAdmins(…, excludeUserId?),
                       sendPushToUser, countUnreadNotifications, isPushConfigured, appUrl
  mailer.ts            sendEmail({to,subject,text,html?}): UNICO punto da cui parte la posta automatica. postaInUscita dice da dove
                       (il Gmail scelto in Collegamenti, Setting `posta.gmail`, altrimenti SMTP), postaConfigurata se funziona
  storage.ts           saveUpload({clientId, originalName, data}) -> storagePath; readUpload, streamUpload, deleteUpload,
                       resolveUploadPath, isAllowedFilename, getMaxUploadBytes
  audit.ts             audit({userId, azione, entita, entitaId, dettagli})
  adempimenti/catalogo.ts   catalogo predefinito (usato dal seed)
  adempimenti/calendario.ts festività italiane, primoGiornoLavorativo, prorogaAgosto (1-20 agosto -> 20), scadenzaEffettiva, MESI
  adempimenti/regole.ts     regole pure: isApplicabile, deveGenerare, calcolaScadenze(template, anno), chiaveTask, sostituisciAnno
                            (segnaposto {anno} {annoPrec} {annoPrec2}); idx stabile: mese per le mensili, mese*100+giorno per le voci fisse
  adempimenti/passaggi.ts   (puro) pratiche a passaggi: PassaggioModello, validaPassaggi (modulo del catalogo: gli id
                            restano stabili), leggiPassaggi, passaggiDelModello (null = proposti, "[]" = nessuno),
                            passaggiEffettivi (pratica: i suoi TaskStep oppure il modello), avanzamento, contaRichieste,
                            esitoRaccolta («chiudi» | «riapri» | null: la regola della raccolta documenti)
  adempimenti/passaggi-proposti.ts  PASSAGGI_PROPOSTI: i passaggi iniziali per codice di adempimento, compreso il
                            percorso AVVIO_SRL (gli id non vanno cambiati: sono le colonne della tabella)
  adempimenti/engine.ts     (ri-esporta regole) anteprimaPianificazione(clientId, anno),
                            pianificaAnno({clientId, anno, createdById, templateIds?, assigneeId?, saltaPassate?})
  cron/jobs.ts         jobPromemoriaScadenze, jobAllertaAssenze (deduplicata: stessa allerta non ripetuta), jobSincronizzaGmail,
                       eseguiJobGiornalieri (anche i solleciti delle richieste di documenti scadute), circolariRegistrate, comunicazioniRegistrate
  cron/auth.ts         authorizeCron(request, job): Bearer CRON_SECRET (solo header) oppure sessione admin solo su POST
src/components/ui/     kit UI: Button (variant primary|secondary|outline|ghost|danger, size sm|md|lg|icon, prop href → Link),
                       SubmitButton (pending), Input/Textarea/Select/Label/Field/Checkbox, Card/CardHeader/CardBody,
                       Pillole (filtri rapidi con conteggio: collegamenti in fila, quello scelto in grigio scuro),
                       Badge (+ STATO_TASK_COLOR, PRIORITA_COLOR, STATO_ASSENZA_COLOR, TIPO_ASSENZA_COLOR, REGIME_COLOR),
                       PageHeader, EmptyState, Alert, Avatar, Modal (client), Tabs (client, link-based), ConfirmButton, Spinner,
                       Logo/BrandLockup (marchio),
                       Avvisi + avvisi.ts: `avvisa(testo, { annulla?, collegamento? })`, l'avviso in basso con «Annulla»
src/components/layout/ AppShell, Sidebar (colonna stretta: icona e nome corto per voce, con contatori), Briciole (percorso in alto:
                       STUDIO EMVAS / Sezione / Scheda), TopBar (percorso, ricerca al centro, «Nuovo», notifiche), MobileNav,
                       NotificationBell, RicercaGlobale (Ctrl/⌘+K), MenuNuovo, AuthShell (pagine di accesso),
                       Scorciatoie (tasti rapidi come in Google e finestra «?»: vedi Convenzioni),
                       nav.ts (NAV_ITEMS con `label` e `breve`, MOBILE_PRIMARY, voceDelPercorso)
src/components/push/PushManager.tsx   bottone attiva/disattiva push (da usare in Impostazioni)
src/modules/<modulo>/  componenti e actions riutilizzabili di ciascun modulo:
  clienti/       ClientForm, AnagraficaTab, ContactsCard, PortalAccessCard, actions (crea/modifica/archivia/elimina, contatti,
                 utenti portale: solo admin o referente, vedi permessi.ts), queries (getClientOrNotFound, listClients), validation
  attivita/      TaskForm, TaskRow, TaskFilters, TaskEditModal, TaskDetailForms (stato, «chi ha la palla», note, riassegna),
                 ClientTasksTab (+ PianificazioneCard), CalendarioFiltri,
                 AggiuntaRapida (una riga: si scrive e si preme Invio) + interpreta.ts (puro: capisce data, cliente,
                 @assegnatario e urgenza da una frase), CompletaAttivita (Completa/Riapri con «Annulla»),
                 actions (crea/aggiorna/stato/attesa/riassegna/elimina con notifiche; creaAttivitaRapida,
                 annullaAttivitaRapida, cambiaStatoRapido), queries (elenco paginato), pianificazione,
                 lib (filtri in URL: stato, assegnatario, cliente, periodo, attesa…; daQuanto)
  adempimenti/   TemplateForm (editor scadenze e, con EditorPassaggi, dei passaggi), PianificazioneMassivaForm, ClientePicker,
                 descrivi (scadenze in forma leggibile), actions
  passaggi/      pratiche a passaggi: service (passaggiDellaPratica per la scheda; tabellaAvanzamento = matrice clienti ×
                 passaggi di un adempimento; adempimentiInScadenza; percorsiSuMisura), actions (segna/riapri con «Annulla»,
                 portaAvanti e annullaPortaAvanti su più pratiche, aggiungi/togli, chiediDocumenti), indirizzi (hrefTabella,
                 chiavePeriodo), PassaggiPratica (riquadro nella scheda attività, con «Cosa fare adesso» e la finestra
                 «Prepara la richiesta»), TabellaAvanzamento (righe selezionabili e «Porta avanti»), EditorPassaggi
  email/         ElencoPosta (righe con selezione, stella, azioni rapide e in blocco), RicercaPosta + ricerca.ts (puro:
                 operatori di ricerca come Gmail), AzioniEmail (barra dell'email aperta), EmailRow (scheda cliente),
                 EmailBody (iframe sandbox), AssociationForm, AttachmentSaveForm, SyncButton, ClientEmailsTab,
                 actions (aggiornaEmailAction: archivia/letta/stella su più email; associaEmailAction; scollega,
                 salva allegato, sync), queries (VISTE_EMAIL, buildEmailWhere, contatoriPosta, conversazioni)
  chat/          ChatLayout, ConversationList, ChatConversation (polling SWR), ClientChatPanel, service (non letti, menzioni), actions, text
  team/          StaffList, TeamTabs, InviteForm, assenze (AbsenceCard/Calendar/Filters/RequestButton/Actions),
                 dashboard.ts (loadDashboard: dati della Home, compresa la striscia «In arrivo» di arretrato + 7 giorni),
                 queries, actions (collaboratori, inviti, password temporanee, assenze con notifiche)
  notifiche/     NotificationIcon, actions (segna letta/tutte, pulizia)
  impostazioni/  ProfileForm, PasswordForm, NotificationPrefsForm, GmailCard, SystemCard, actions
  google/        GoogleWorkspaceCard (Impostazioni), AgendaGoogle (Home), AppuntamentoButton, ScriviEmailButton,
                 ProssimiAppuntamenti (scheda cliente), actions (attiva/disattiva servizi, sincronizza, archivio, appuntamento, invio)
  documenti/     ClientDocumentsTab (lato studio), DocumentsManager, UploadDropzone, FolderFormModal, DocumentRow, service (albero cartelle), actions;
                 archivio di tutto lo studio (pagina /documenti): elenco.ts (viste, filtri, righe), ElencoDocumenti,
                 RicercaDocumenti, CaricaDocumenti, Anteprima (PDF, immagini e testi a tutto schermo, anche nella scheda
                 cliente e nel portale; su telefono i PDF si aprono fuori: useTocco, siApreFuori),
                 SpostaDocumento («Sposta in…»: le cartelle del cliente, con scritto chi le vede)
  richieste/     richieste di documenti al cliente: service (elenchi per scheda cliente, pagina di tutte le richieste e
                 portale), actions (crea, sollecita, chiudi, «manca ancora…», annulla, ripristina), RichiesteCliente
                 (card nella sezione Documenti della scheda), ChiediDocumento (modulo), ElencoRichieste (righe e azioni)
  circolari/     pagina /circolari dello studio: queries (elenco, chi verrebbe avvisato), actions (accendi, scelte, prova su di
                 me, avvisa adesso, non avvisare, riprova le email; bozze dal PDF), AvvisiCard, AzioniCircolare,
                 CaricaCircolare, EditorCircolare
  contatti/      rubrica, categorie, comunicazioni e collegamenti (/contatti…): queries, actions, componenti; disiscrizione.ts è
                 la sola azione pubblica
  portale/       service (cliente corrente, cartelle visibili) e componenti del portale clienti; PortalRichieste
                 («Lo studio ti chiede», con il caricamento dentro ogni richiesta), PortalDocumentList (con anteprima),
                 PortalNav (sezioni), PortalCircolari, PortalAvvisiForm (che cosa vuole ricevere il cliente)
src/app/(auth)/login   login (password + Google) con la casella «Non sono un robot»: LoginForm chiede la prova a
                       /api/contatto/sfida?per=accesso (limite a parte da quello del modulo del sito) e la risolve con lib/sfida-browser.ts (SHA-256 scritto a mano: crypto.subtle è
                       asincrono, troppo lento per centinaia di migliaia di tentativi); loginAction la pretende prima di
                       guardare la password (segreti.ts sfidaSuperata: una prova, un tentativo) e il modulo ne prepara
                       subito un'altra dopo ogni risposta. /login/codice: il codice; /login/attiva: collegare l'app
                       (AttivaForm chiama /api/auth/attiva con fetch, non con una Server Action: una action che apre la
                       sessione fa ridisegnare la pagina, che rimanda dentro prima che si vedano i codici di recupero)
src/app/(studio)/...   area staff (layout con AppShell, richiede staff)
src/app/(portale)/portale/...  portale clienti (richiede ruolo CLIENTE)
src/app/circolare/[id]  pubblico: segna letto l'avviso (se c'è una sessione) e rimanda all'articolo sul sito
src/app/disiscrizione/[codice]  pubblico: «non voglio più email» (con conferma); api/disiscrizione/[codice] è il POST con un clic
sito/                  il sito pubblico dello studio (www.emvas.tax), indipendente dalla piattaforma (sito/README.md, docs/PUBBLICARE-IL-SITO.md);
                       ricerca nel testo completo in risorse/cerca.js, provata da prova-cerca.mjs
src/app/api/...        route handler:
  auth/google, auth/google/callback, auth/logout [solo POST]     accesso Google e uscita
  auth/attiva [solo POST, JSON + intestazione X-Emvas-Richiesta]  primo codice dell'app durante l'accesso: attiva la
                       verifica in due passaggi, apre la sessione e rende i codici di recupero (una volta sola)
  cron/daily, cron/gmail, cron/circolari, cron/comunicazioni    job (Bearer CRON_SECRET o admin via POST)
  push/subscribe, push/config                                   sottoscrizioni push e chiave VAPID
  notifiche, notifiche/unread, notifiche/[id]/apri              elenco/contatore/apertura notifiche (solo proprie)
  chat/[clientId]/messages                                      polling e invio messaggi (staff)
  email/tasks                                                   attività aperte di un cliente per il form di associazione (staff)
  documenti/upload, documenti/[id]                              caricamento (multipart; con `requestId` risponde a una richiesta
                                                                dello studio) e download/eliminazione con controllo accessi
  nav/contatori                                                 contatori della barra laterale (staff)
  cerca                                                         ricerca globale: clienti, attività, documenti, email visibili (staff)
  health                                                        stato del server
```

## Contratti tra moduli
La scheda cliente `src/app/(studio)/clienti/[id]/page.tsx` mostra tab (`?tab=`) e importa componenti
server async con firma `({ clientId, user }: { clientId: string; user: CurrentUser })`:
- `@/modules/attivita/ClientTasksTab` (export `ClientTasksTab`)
- `@/modules/email/ClientEmailsTab` (export `ClientEmailsTab`)
- `@/modules/chat/ClientChatPanel` (export `ClientChatPanel`)
- `@/modules/documenti/ClientDocumentsTab` (export `ClientDocumentsTab`)

Link canonici: `/clienti/[id]`, `/clienti/[id]?tab=attivita|email|chat|documenti`, `/attivita/[id]`, `/attivita/nuova?cliente=&titolo=`,
`/attivita/nuova?email=<id>` (attività da un'email, che le resta collegata), `/email?vista=&q=` , `/email/[id]`,
`/scadenzario?vista=giorno|settimana|mese|programma&giorno=yyyy-MM-dd` (`mese=yyyy-MM` per il mese),
`/documenti?vista=&q=&tipo=&periodo=&cliente=`, `/documenti?apri=<id>` (apre subito l'anteprima del file),
`/documenti?vista=da-smistare`, `/documenti/richieste` (tutte le richieste di documenti aperte), `/chat/[clientId]`, `/team`, `/team/assenze`, `/adempimenti`, `/adempimenti/[id]` (solo admin; `#passaggi` porta all'editor),
`/adempimenti/[id]/avanzamento?p=<anno>.<periodo-in-minuscolo>&fase=<id passaggio>|altro|finite&chi=me` (tabella dei clienti, tutto lo staff),
`/adempimenti#percorsi`, `/adempimenti/nuovo?percorso`, `/attivita/nuova?template=<id>&cliente=<id>` (avvia un percorso su misura), `/circolari`, `/circolari/nuova`, `/circolari/bozze/[id]`, `/contatti` (`?chi&q&categoria…`, gli stessi parametri del filtro),
`/contatti/scheda?email=`, `/contatti/comunicazioni[/nuova|/[id]]`, `/contatti/categorie`, `/contatti/collegamenti`, `/notifiche`, `/impostazioni`,
`/invito/[token]` (pubblico), `/portale`, `/portale/cartelle/[id]`, `/portale/circolari`, `/portale/avvisi`, `/circolare/[id]` (pubblico).
Le notifiche create dai job usano questi link (`/attivita/[id]`, `/email/[id]`, `/attivita?assegnatario=…&stato=aperte`).

## Convenzioni
- Lingua UI: **italiano**. Date in formato `dd/MM/yyyy` tramite `formatDate`.
- Mobile-first: layout responsive (tabelle → card su schermi piccoli o `overflow-x-auto`), target touch ≥ 40px.
- Server Component di default; `"use client"` solo dove serve interattività.
- Le date "solo giorno" (scadenze, assenze) si salvano a mezzogiorno locale (`parseDateInput`) per evitare slittamenti di fuso.
- Date: tutto si calcola nell'ora del server, che è sempre Europe/Rome (Docker e .env impostano TZ;
  `instrumentation.ts` lo impone se manca). Non usare UTC esplicito per «oggi» o per l'anno.
- Elenchi a pagine o ordinati per data: aggiungere sempre `{ id }` come spareggio nell'orderBy.
- Parametri negli indirizzi: dove la pagina ha collegamenti a sé stessa (pillole, filtri) usare valori che non
  richiedono codifica (lettere, cifre, `.`, `-`, `_`). Osservato con Next 16.3 in produzione: il precaricamento di un
  collegamento identico all'indirizzo corrente, se contiene caratteri codificati (`%7E`, `+`), non si chiude mai e la
  pagina non risulta mai «a riposo» (lo smoke test va in timeout). Per questo `chiavePeriodo` riduce il periodo a
  `2026.novembre-2026`.
- Aspetto (sobrio, da gestionale, con i due colori del logo di www.emvas.it: blu `#0355a3` e grigio `#666666`): fondo
  grigio chiaro, pannelli bianchi con bordo sottile e **senza ombra**, azioni principali **blu** a pillola (`Button`
  primary), una sola per pagina; le altre sono `outline` o `ghost`. Le azioni distruttive hanno testo rosso, mai il
  pulsante pieno. Il blu `brand-600` vale per azione principale, voce di menu attiva, collegamenti, contatori e segnali
  di «nuovo»; i filtri scelti sono nel grigio `slate-600`; «fatto» resta verde. I toni si prendono da `globals.css`:
  `slate-*` (grigi, il 500 è quello del logo), `brand-*` (50–300 quasi grigi, 400–950 blu), `accent-*`, `red-*` per
  scaduto/errore; mai `blue-*`.
- Marchio: `Logo` e `BrandLockup` in `components/ui/BrandMark.tsx` usano `logo-emvas.png`, il logo del sito ridotto; ha
  le lettere trasparenti, quindi va solo su fondo bianco. Le icone (scheda del browser, telefono) partono da
  `public/icons/icona.svg`, la «E» ricavata dal logo: dopo averla cambiata si rigenerano con `npm run icons`.
- Niente riquadri con numeri grandi, icone su fondo colorato o bordi colorati a lato delle righe: i numeri stanno nelle
  `Pillole` di filtro, nelle righe di un elenco (nome a sinistra, conteggio a destra) o dentro una frase con rimando.
- Classi condivise in `globals.css`: `.titolo-pagina` (titoli, stesso carattere del testo), `.etichetta` (piccole
  intestazioni maiuscole di campi, colonne e gruppi), `.rimando` (collegamento nel testo: blu, sottolineato sottile),
  `.tabular` (cifre allineate). Carattere: Hanken Grotesk, servito dall'applicazione (`@fontsource-variable`), nessuna
  richiesta a servizi esterni.
- Negli elenchi lo stato e la priorità si scrivono solo quando dicono qualcosa («Da fare» e «Media» sono sottintesi).
- Attività, «chi ha la palla»: `Task.attesa` vale `STUDIO`, `CLIENTE` o `ENTE` (`ATTESE_TASK` in constants) e
  `Task.attesaDal` dice da quando è ferma. Si cambia solo con l'azione `impostaAttesa`; chiudere l'attività la riporta a `STUDIO`.
- Google Workspace: ogni servizio ha il proprio permesso e si attiva solo da Impostazioni (`/api/auth/google?mode=connect&servizi=…`);
  l'accesso con Google resta di sola identità. Prima di usare un servizio si controlla `haServizio(account.scope, …)`:
  l'esistenza di un `GoogleAccount` non significa più «Gmail collegato». Le chiamate a Google non devono mai rompere una
  pagina (letture con cache breve e risultato vuoto in caso di errore) né bloccare l'importazione della posta.
  Calendario e contatti sono a senso unico e toccano solo ciò che la piattaforma ha creato (tabella `GoogleLink`).
- **Come in Google** (chi arriva da Gmail, Calendar e Drive deve ritrovarsi):
  - *Annulla al posto della conferma*: un'operazione che si può rimettere com'era (archiviare, completare, aggiungere al
    volo) si esegue subito e mostra `avvisa("…", { annulla })`; la conferma resta solo per ciò che non torna indietro.
    L'azione restituisce ciò che ha davvero cambiato (`cambiate`), così «Annulla» rimette a posto solo quello.
  - *Tasti rapidi* (`components/layout/Scorciatoie.tsx`): la pagina non registra tasti, li dichiara. Un pulsante o un
    collegamento con `data-tasto="e"` risponde al tasto `e` (prima quello della riga evidenziata, poi quello fuori dagli
    elenchi); le righe hanno `data-riga`, l'elemento da evidenziare `data-riga-fuoco`, la casella `data-riga-seleziona`;
    il campo di ricerca della pagina ha `data-cerca` (tasto `/`). Ogni nuovo tasto va scritto nella `GUIDA` dello stesso
    file (finestra «?»). I tasti non scattano mentre si scrive né con una finestra aperta.
  - *Posta*: le viste sono in `VISTE_EMAIL`; la ricerca capisce gli operatori di Gmail (`from:`, `to:`, `subject:`,
    `has:attachment`, `is:unread`, `after:`…, anche in italiano) con `interpretaRicerca`, che è pura e ha i suoi test.
    Stella (`speciale`) e «da leggere» vivono solo nella piattaforma: i permessi Gmail sono di sola lettura e
    l'importazione crea le righe senza più aggiornarle.
  - *Aggiunta rapida*: `interpretaAttivita` è pura e ha i suoi test; nel dubbio non indovina (un nome che corrisponde a
    due clienti non sceglie nessuno) e ciò che ha capito si vede e si può togliere prima di premere Invio.
  - *Scadenzario*: una pagina sola con `?vista=`; gli appuntamenti Google sono quelli del calendario principale di chi
    guarda (le scadenze stanno in un calendario a parte, quindi non compaiono due volte).
  - *Documenti*: l'archivio non sposta nulla, un documento resta del suo cliente e nella sua cartella. L'anteprima mostra
    solo ciò che `/api/documenti/[id]` serve in linea (PDF, immagini raster); i testi si leggono con `fetch` e si
    scrivono come testo, mai come HTML.
  - *Allegati salvati da soli*: `EmailMessage.allegatiStato` (null = niente da fare, `DA_SALVARE`, `SALVATI`, `ERRORE`
    dopo tre tentativi). L'importazione segna `DA_SALVARE` solo la posta nuova in arrivo con allegati; `archiviaAllegati`
    lavora solo se l'email ha un cliente, sotto il lucchetto `allegati`, e crea documenti `automatico: true` (senza
    autore) nella cartella di sistema `DocumentFolder.sistema = "DA_SMISTARE"` (una per cliente, mai visibile al
    cliente, non modificabile). Ogni punto che cambia il cliente di un'email deve chiamare
    `allegatiDopoAssociazione(emailId, { da, a }, autore)`: ritira gli allegati non ancora smistati del vecchio
    cliente e salva per il nuovo. Che cosa si salva lo decide `motivoEsclusione` (puro, con i suoi test).
  - *Richieste di documenti* (`DocumentRequest`): `APERTA` → `CONSEGNATA` (il cliente ha caricato) → `CHIUSA`, oppure
    `ANNULLATA`; `consegnataAt` è valorizzato solo se c'è una consegna dall'ultima apertura (serve al ripristino). La
    scadenza si salva a **fine giornata**. Il caricamento con `requestId` decide da sé la cartella (quella della
    richiesta, altrimenti «Da smistare») e vale come permesso: non passa dai controlli sulle cartelle. L'attività
    collegata segue la richiesta (`attesa` CLIENTE ↔ STUDIO), ma non torna allo studio finché un'altra sua richiesta è
    aperta. Il portale non ha la campanella: il cliente è raggiunto dall'email (se SMTP è configurato) e dal telefono (se
    ha attivato le notifiche in `/portale/avvisi`), quindi
    ogni azione restituisce `fraseAvviso(esito)` e l'interfaccia la mostra com'è, senza promettere avvisi non partiti.
  - *Pratiche a passaggi*. Il **modello** sta nell'adempimento (`AdempimentoTemplate.passaggi`, JSON: `null` = mai
    toccato, valgono i `PASSAGGI_PROPOSTI` del suo codice; `"[]"` = nessuno per scelta). Una pratica (`Task`) segue il
    modello finché `passaggiCreati` è falso; alla prima modifica `creaPassaggi` lo copia in righe `TaskStep` e da lì
    la pratica tiene i suoi (cambiare il modello non tocca le pratiche iniziate). `TaskStep.chiave` = id del passaggio
    nel modello = colonna della tabella; un passaggio aggiunto a mano ha `chiave` null. Nelle azioni un passaggio si
    indica con `rif`: l'id del `TaskStep`, oppure `modello:<chiave>` se non esiste ancora. Il primo passaggio fatto
    porta l'attività a IN_CORSO, l'ultimo a COMPLETATA; «Annulla» riceve dall'azione lo stato di prima
    (`prima {stato, attesa, attesaDal}`) e lo rimette com'era. `portaAvantiAction` segna solo se il passaggio in corso
    è ancora quello che la persona aveva davanti, e salta le raccolte con richieste aperte.
    Un passaggio `DOCUMENTI` porta l'elenco di che cosa chiedere; `DocumentRequest.stepId` lega le richieste al
    passaggio (anche quelle create dalla scheda cliente, se l'attività ha una raccolta aperta: `passaggioRaccoltaAperto`).
    Ogni punto che cambia lo stato di una richiesta chiama `allineaPassaggioDocumenti(stepId)`: il passaggio si chiude
    da solo (`automatico: true`, senza autore) quando ha almeno una richiesta e nessuna è `APERTA`, e si riapre da
    solo, soltanto se era stato chiuso da solo, quando una torna `APERTA`. La chiusura automatica non completa mai
    l'attività. I percorsi su misura sono adempimenti `UNA_TANTUM` con passaggi: non hanno periodi, la tabella mostra
    le pratiche aperte e quelle finite negli ultimi 90 giorni.
  - *Circolari* (`Circolare`, `CircolareInvio`). La fonte è il sito (`CIRCOLARI_SITO`, categoria `circolari-di-studio`, il
    suo `circolari.json`; se risponde 404 è ancora in linea quello vecchio e si legge l'API di WordPress): i suoi testi sono dati non fidati, quindi diventano testo semplice e si
    accettano solo indirizzi dello stesso sito. Gli avvisi sono spenti finché un amministratore non li accende
    (`Setting` `circolari.dal`): quello che c'è già entra come `ARCHIVIO` e non avvisa nessuno. Poi: `IN_ATTESA` (un quarto
    d'ora per correggere, e solo fra le 8 e le 20) oppure `DA_CONFERMARE` (per scelta, o scoperta dopo più di 7 giorni) →
    `IN_INVIO` → `INVIATA`; `RITIRATA` se sparisce dal sito. Prima di spedire si rilegge l'articolo. **Nessuno riceve due
    volte la stessa circolare**: la riga di `CircolareInvio` (chiave unica circolare + destinatario) si crea prima
    dell'invio, quindi un invio interrotto riprende da chi manca. Le email partono una alla volta sulla stessa
    connessione; dopo 5 errori di fila le altre si segnano `ERRORE` senza provarci e si riprovano a mano.
    Le scelte sono tre: `Client.circolari` (lo studio), `User.avvisoCircolari` ed email/telefono (il cliente, da
    `/portale/avvisi`). Con `circolari.iscritti` si scrive anche agli iscritti che non sono clienti. Il tetto giornaliero
    lascia la circolare in `IN_INVIO`: riprende al giro dopo.
  - *Circolari dal PDF* (`BozzaCircolare`). Il testo dell'editor passa sempre da `pulisciTesto` sul server. Si scrive nell'archivio GitHub del
    sito (`SITO_ARCHIVIO`) prima il PDF, senza far ripartire la pubblicazione (`[skip ci]`), poi l'articolo. Tutti e due si creano una
    volta sola (`wpId`, `wpPdf`); se la versione del file (`wpModificata`, lo sha di git) non è quella dell'ultimo invio qualcuno l'ha
    corretto a mano, e per scriverci sopra serve una conferma. Pubblica solo un amministratore. I nomi `wp…` nel database sono
    rimasti dal sito di prima.
  - *Richieste dal sito* (`POST /api/contatto`, pubblico, con limiti per telefono, indirizzo e giorno): diventano un'attività per oggi e
    una notifica agli amministratori. Oltre a nome, telefono, email e argomento il sito può mandare `riferimento`, una riga che finisce
    nell'attività così com'è (dalla scheda di un bando: «Bando: …»). Chi lascia un'email riceve una copia (`emailRichiestaRicevuta` in
    contatti-regole.ts): nome e riferimento con dentro un collegamento o un indirizzo non vi entrano, e allo stesso indirizzo non ne
    partono più di due al giorno, perché chi compila può scrivere l'email di un altro. L'email è obbligatoria. Prima di accettare
    la richiesta la piattaforma vuole la prova «Non sono un robot»: `GET /api/contatto/sfida` dà un calcolo firmato (`nuovaSfida` e
    `sfidaSuperata` in segreti.ts: trovare il numero che con il sale dà quell'impronta SHA-256; dieci minuti, una volta sola), il sito
    lo risolve in `risorse/sito.js` e lo rimanda nei campi `sfida` e `sfida_numero`. Nessun servizio esterno e nessun cookie. Non entrano nella rubrica: chi chiede un appuntamento non ha chiesto le circolari.
  - *Contatti* (`Contatto`, `Categoria`). La rubrica **non è una copia**: `rubrica()` unisce al volo clienti, referenti, accessi
    al portale e `Contatto`, e la chiave è l'email in minuscolo. `Contatto` esiste solo per chi ha qualcosa di suo: viene dal
    sito, è stato aggiunto a mano, ha una categoria o ha detto basta. `iscrizione`: `null`, `ISCRITTO`,
    `DISISCRITTO`, `ERRATA`. Dal sito (`POST /api/iscrizione`, pubblico) non si scrive nulla: parte un'email con un codice firmato, e
    solo la conferma da lì (`/iscriviti/[codice]`) crea l'iscritto. Un file importato non riporta fra gli iscritti chi si è cancellato;
    la persona invece può sempre iscriversi di nuovo.
  - *Posta in uscita*. Un amministratore può scegliere solo il proprio Gmail. Se la casella scelta non è più collegata le comunicazioni
    restano `IN_INVIO` con la spiegazione: nessun ripiego su SMTP, cambierebbe il mittente. Le email della piattaforma hanno la
    testata `X-Studio-Emvas`, e l'importazione di Gmail le salta se vengono da un indirizzo dello studio.
  - *Comunicazioni* (`Comunicazione`, `ComunicazioneInvio`). Si salva **il filtro, non l'elenco**: i destinatari si calcolano
    quando l'email parte. `BOZZA` → `PROGRAMMATA` → `IN_INVIO` → `INVIATA`, oppure
    `ANNULLATA`. Con `aggiungiDopo` una comunicazione inviata resta aperta e raggiunge chi entra nel gruppo dopo (solo di
    giorno). La riga di `ComunicazioneInvio` (chiave unica comunicazione + email) si crea prima di spedire. `INFORMATIVA`: clienti
    e iscritti che non hanno detto basta, con collegamento di cancellazione e testata `List-Unsubscribe`; `SERVIZIO`: solo
    clienti, anche a chi non vuole le informative. Dopo 5 rifiuti di fila si ferma, avvisa una volta e riprova da sola.
- Testi con numeri: concordare singolare e plurale (`conta(n, "documento", "documenti")` in utils).
- Ricerche testuali (`contains`): su SQLite ignorano maiuscole e minuscole; con PostgreSQL servirà
  `mode: "insensitive"` (vedi i commenti in clienti/queries.ts ed email/queries.ts).
- Ogni mutazione rilevante registra un `audit(...)` con l'autore (`userId`): solo i tentativi di accesso
  (`AZIONI_SENZA_AUTORE`) e le operazioni che la piattaforma fa da sola (`AZIONI_AUTOMATICHE`: allegati salvati
  dall'importazione, solleciti automatici, passaggi di raccolta chiusi o riaperti da soli) si registrano senza. Ogni nuova `azione` va aggiunta con la sua etichetta
  italiana in `src/modules/registro/etichette.ts` (il test `tests/unit/registro.test.ts` lo verifica
  leggendo il codice). Gli amministratori consultano il registro in `/registro`.
- Notifiche: alla creazione/assegnazione di un'attività notifica l'assegnatario (`ATTIVITA_ASSEGNATA`);
  nuovo messaggio chat → referente cliente + utenti menzionati (`@Nome`); documento caricato dal cliente → referente;
  risposta a una richiesta di documenti → chi l'ha fatta e il referente (`RICHIESTA_DOCUMENTI`, al posto dell'avviso
  generico di caricamento); richiesta assenza → admin; esito assenza → richiedente.
- Non modificare `prisma/schema.prisma` senza coordinamento: se serve un campo, segnalalo. Ogni modifica
  dello schema richiede una migrazione (`npm run db:migrate:nuova -- --name <descrizione>`) committata
  insieme al codice: lo schema non si applica più con db push.
- Elenchi paginati: l'`orderBy` deve avere un criterio di spareggio stabile (`{ id: "desc" }` in coda),
  altrimenti fra una pagina e l'altra le righe si duplicano o scompaiono.
- Le scritture "leggi-poi-scrivi" (calcolo di un `ordine`, generazione di attività) vanno in
  `prisma.$transaction`: due operazioni contemporanee producono altrimenti dati incoerenti.
- Una notifica non recapitata non va contata come recapitata: `notify()` scarta l'utente non attivo, quindi
  chi segna "già avvisato" deve verificare che qualcuno sia stato davvero raggiunto, e ricadere sul
  referente del cliente e poi sugli amministratori.
- Cartelle documenti: alla creazione di un cliente si creano le `CARTELLE_DEFAULT`.
- Caricamento documenti: il browser divide i file scelti in più richieste, ognuna entro
  `MAX_BYTES_PER_REQUEST` (`suddividiInLotti`). Non tornare a un'unica richiesta: un proxy davanti
  all'applicazione può rifiutarla (Cloudflare oltre i 100 MB).

## Deploy
Due varianti, stesso `Dockerfile` e stessi script in `deploy/`:
- **Server Linux** (`docker-compose.yml`): applicazione + Caddy, che gestisce HTTPS e le intestazioni di
  sicurezza. Guida: `docs/INSTALLAZIONE.md`. `deploy/prepara-server.sh` programma il backup con cron.
- **Mac in studio** (`docker-compose.tunnel.yml`, attivato da `COMPOSE_FILE` nel `.env`): applicazione +
  `cloudflared`, senza porte aperte. Guida: `docs/INSTALLAZIONE-MAC.md`. `deploy/mac/configura.sh`
  scrive il `.env` con poche domande (token dagli appunti, chiavi generate), `deploy/mac/prepara-mac.sh`
  programma il backup con launchd. Il file compose imposta `PROXY_FIDATO=cloudflare`, e con quello
  l'applicazione legge l'indirizzo del visitatore da `CF-Connecting-IP`, aggiunge da sé le intestazioni
  di sicurezza in `src/proxy.ts` (non c'è Caddy) e limita ogni file a 90 MB. Non impostare
  `PROXY_FIDATO` se davanti non c'è davvero Cloudflare: quell'intestazione sarebbe falsificabile.
  Docker Desktop parte solo con l'utente collegato, quindi il Mac deve arrivare da solo alla
  scrivania: la guida prevede l'accesso automatico con FileVault spento (riparte senza password; il
  disco non è protetto dalla password) e, in alternativa, FileVault con la password a ogni riavvio.
  `verifica.sh` riconosce i due modi e avvisa solo se non c'è né l'uno né l'altro.

Gli script di `deploy/` devono funzionare sia su Linux sia su macOS (bash 3.2, strumenti BSD): le
differenze stanno in `deploy/comune.sh`. Su macOS `backup.sh` non legge il database dal Mac mentre
l'applicazione scrive (i blocchi di SQLite non attraversano la macchina virtuale di Docker): la copia
la fa l'applicazione con `scripts/copia-database.ts` (`VACUUM INTO`). `COPIA_NAS` aggiunge una seconda
copia, su una cartella che deve contenere il contrassegno `.studio-emvas-nas`.

## Comandi
```
npm run setup          # prisma generate + migrate deploy + seed
npm run db:migrate:stato  # stato delle migrazioni applicate
npm run db:migrate:nuova -- --name <descrizione>   # nuova migrazione (sviluppo)
npm run db:seed:demo   # dati dimostrativi
npm run dev            # http://localhost:3000
npm run typecheck && npm run lint && npm run build
npm run test:unit      # test unitari (node:test via tsx) in tests/unit
BASE_URL=http://localhost:3000 npm run test:e2e   # smoke test Playwright (server avviato, dati demo)
# Tutte le prove nel browser entrano con scripts/accesso-e2e.ts, che spunta «Non sono un robot» e, se serve, collega
# «l'app» leggendo la chiave dalla pagina. Con la verifica obbligatoria ogni accesso dello studio chiede un codice, e
# un codice vale una volta ogni 30 secondi: per le prove che non riguardano l'accesso il server si avvia con
# DUE_PASSAGGI_STAFF=facoltativi. Quella dell'accesso protetto vuole invece le impostazioni predefinite:
BASE_URL=http://localhost:3000 npm run test:e2e:accesso
# Integrazione Google contro un server finto locale (nessun account Google necessario):
PORTA=4010 npm run google:finto                  # in un terminale
# la piattaforma va avviata con GOOGLE_CLIENT_ID=finto GOOGLE_CLIENT_SECRET=finto GOOGLE_API_BASE=http://127.0.0.1:4010
# il server finto ha anche una casella di posta: POST /__posta { da, oggetto, testo, allegati: [{ nome, tipo, base64 }] }
# consegna un'email che la sincronizzazione successiva importa (serve a provare gli allegati salvati da soli)
BASE_URL=http://localhost:3000 GOOGLE_FINTO=http://127.0.0.1:4010 npm run test:e2e:google
# Avvisi per le circolari contro un sito e un server di posta finti (dentro lo script; come avviare la piattaforma è
# scritto in testa a scripts/e2e-circolari.ts). Mai con la configurazione vera: scriverebbe ai clienti.
BASE_URL=http://localhost:3000 CRON_SECRET=prova npm run test:e2e:circolari
# Contatti, email a gruppi e circolari dal PDF contro il sito generato da una copia di sito/, un GitHub e un
# Gmail finti: stesse cautele (l'avvio è scritto in testa a scripts/e2e-contatti.ts).
BASE_URL=http://localhost:3000 CRON_SECRET=prova npm run test:e2e:contatti
```

## Regole ESLint da rispettare (eslint-config-next 16 + React Compiler rules)
- `react-hooks/set-state-in-effect`: **non chiamare setState in modo sincrono dentro `useEffect`**. Calcola lo stato
  iniziale nello `useState`, oppure fai il setState dentro un callback/async (dopo un `await`) o in un handler.
- Niente `any`; tipizza i dati Prisma con `Prisma.XGetPayload<…>` o tipi inferiti.
- Usa `<Link>` di `next/link` per la navigazione interna, non `<a>`.
