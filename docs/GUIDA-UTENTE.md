# Guida all'uso – Studio EMVAS

Questa guida descrive come lo studio e i clienti usano la piattaforma. Per l'installazione e la
configurazione tecnica vedi il [README](../README.md).

## 1. Accesso e installazione sul telefono

- Vai all'indirizzo dell'app (dal sito: **Area riservata**, in alto a destra) e accedi con email e password,
  oppure con **Accedi con Google** se abilitato per lo staff.
- Prima di premere *Accedi* spunta **Non sono un robot**: il browser esegue da solo un breve calcolo (meno di un
  secondo) e compare «Verifica riuscita». Serve a tenere fuori i programmi automatici che provano password a
  raffica; non usa Google né altri servizi. Dopo 10 password sbagliate l'account resta bloccato per 15 minuti.
- **Chi lavora nello studio entra con due passaggi**: la password e un codice dal telefono. È obbligatorio per
  amministratori e collaboratori; i clienti entrano con email e password.
  - *La prima volta*, dopo la password, la piattaforma chiede di collegare un'app di autenticazione (Google
    Authenticator, Microsoft Authenticator o simili): si inquadra il codice sullo schermo e si scrive il codice di
    6 cifre che l'app mostra. Subito dopo compaiono i **codici di recupero**: vanno salvati o stampati, perché non
    vengono mostrati di nuovo. Finché l'app non è collegata non si entra.
  - *Dalla volta dopo*, password e poi il codice a 6 cifre dell'app.
  - *Telefono nuovo*: **Impostazioni → Verifica in due passaggi → Cambia telefono o app**. Si esce dalla piattaforma
    e al rientro, dopo la password, si collega la nuova app.
  - *Telefono perso*: nella pagina del codice scegli «Usa un codice di recupero». Senza telefono né codici, un
    amministratore azzera la verifica da **Team** e al prossimo accesso la riconfiguri. Se a restare fuori è
    l'unico amministratore, la si azzera dal Mac dello studio (vedi la guida all'installazione).
- **Android (Chrome)**: menu ⋮ → *Installa app* / *Aggiungi a schermata Home*.
- **iPhone/iPad (Safari)**: pulsante *Condividi* → *Aggiungi alla schermata Home*. Le notifiche push su iOS
  funzionano solo se l'app è stata aggiunta alla schermata Home.
- Dopo l'installazione, da **Impostazioni → Notifiche** premi *Attiva notifiche su questo dispositivo*.

## 2. Ruoli

| Ruolo | Cosa può fare |
| --- | --- |
| Amministratore | tutto: gestione collaboratori, approvazione assenze, catalogo adempimenti, eliminazioni |
| Collaboratore | clienti, attività, email, chat, documenti, richiesta assenze, impostazioni personali |
| Cliente | solo il portale: vede le proprie cartelle e carica documenti |

## 2 bis. Come ci si muove

- A sinistra c'è la **colonna delle sezioni** (Home, Attività, Scadenze, Clienti, Posta, Documenti, Chat, Team,
  Adempimenti, Registro): un'icona e una parola per voce; il pallino con il numero dice quante cose aspettano.
  Sul telefono le stesse voci stanno nella barra in basso e in *Altro*.
- In alto: il **percorso** (dove sei), la **ricerca** su clienti, attività, documenti ed email (anche con Ctrl/⌘+K),
  il pulsante **Nuovo** e la campanella delle notifiche.
- **Come in Google.** Chi usa Gmail, Calendar e Drive ritrova gli stessi gesti:
  - dopo un'operazione compare in basso un avviso con **Annulla** (per esempio dopo aver archiviato un'email o
    completato un'attività): basta premerlo per rimettere tutto com'era;
  - i **tasti rapidi** sono quelli di Google. Premi `?` per vederli tutti. I più usati: `/` cerca, `c` crea (un'attività;
    in Posta scrive un'email; in Documenti carica), `j` e `k` scorrono le righe, `o` o Invio apre, `x` seleziona,
    `g` poi una lettera cambia sezione (`g` `i` Posta, `g` `a` Attività, `g` `s` Scadenzario, `g` `d` Documenti);
    in Documenti `v` sposta il file della riga in un'altra cartella; nella scheda di un'attività e nella tabella
    di un adempimento `f` segna fatto il passaggio in corso.
    Lo stesso elenco si apre dall'icona della tastiera in alto.
- La **Home** si legge dall'alto:
  - **Il punto di oggi**: poche frasi con i numeri del giorno (attività scadute, in scadenza, colleghi assenti con
    lavori scoperti, attività ferme dal cliente). Ogni numero sottolineato apre l'elenco di cui parla. Le frasi sono
    costruite dai dati della piattaforma, non sono stime.
  - **La prima cosa da fare**: la più urgente fra le attività che toccano a te, con *Apri* e *Segna come fatta*.
  - **In arrivo**: l'arretrato (*Indietro*) e i prossimi sette giorni di tutto lo studio, giorno per giorno; il pallino
    pieno segna le attività tue. Toccando il giorno si apre l'elenco di quel giorno.
  - Sotto: le tue attività, le ultime email e gli ultimi documenti dei clienti; a destra **Da smistare** (email da
    associare, chat nuove, documenti da mettere in cartella, richieste di documenti da controllare o scadute, attività
    senza assegnatario), l'agenda Google e le assenze.

## 3. Clienti

1. **Clienti → Nuovo cliente**: inserisci denominazione, tipo di soggetto (ditta individuale, S.r.l., professionista…),
   regime fiscale (ordinario, semplificato, forfettario, privato), periodicità IVA, se ha dipendenti, P.IVA/CF, codice
   ATECO, recapiti (email e PEC servono per associare automaticamente le email), referente di studio.
2. Alla creazione vengono predisposte le **cartelle documenti** standard (fatture di vendita/acquisto, corrispettivi,
   estratti conto, F24, buste paga, documenti societari, dichiarazioni, contratti, altro).
3. Nella scheda cliente trovi le sezioni **Anagrafica**, **Attività**, **Email**, **Chat**, **Documenti** e, in alto,
   le azioni più usate: *Nuova attività* (già intestata al cliente), *Scrivi email*, *Appuntamento*, *Modifica*.
4. In *Anagrafica → Accesso al portale clienti* crei le credenziali con cui il cliente entra nel portale.
   Comunica al cliente email e password iniziale.

## 4. Adempimenti e pianificazione

- **Adempimenti** contiene il catalogo delle scadenze fiscali (IVA, LIPE, dichiarazioni, CU/770, contributi INPS,
  bilancio, diritto camerale, IMU…) con le regole di applicabilità: regime, tipo di soggetto, periodicità IVA,
  presenza di dipendenti. Gli amministratori possono modificare date, regole e preavvisi o aggiungere nuovi adempimenti.
- Alcuni adempimenti sono **"solo su richiesta"** (es. IMU, Intrastat): vengono generati per un cliente solo se li
  attivi nella sua scheda.
- **Pianificare un cliente**: scheda cliente → *Attività* → *Pianificazione adempimenti*: scegli l'anno, controlla
  l'anteprima (quali adempimenti verranno generati, con quante scadenze), attiva/disattiva singoli adempimenti per quel
  cliente e premi *Genera attività*. Le scadenze che cadono di sabato, domenica o festivo sono spostate al primo giorno
  lavorativo. La generazione è sicura da ripetere: non crea doppioni.
- **Pianificazione massiva**: da *Adempimenti* puoi generare l'intero anno per tutti i clienti attivi in un colpo solo.
- Le attività generate sono assegnate al referente del cliente e possono essere riassegnate.
- In cima alla pagina **In scadenza** elenca gli adempimenti con pratiche aperte nei prossimi 30 giorni: un clic apre
  la tabella dei clienti di quel periodo (vedi sotto).

## 4 bis. Pratiche a passaggi

Un'attività non è più solo «da fare» o «fatta»: segue i **passaggi** del suo adempimento, cioè le tappe del lavoro
nell'ordine in cui si fanno. Per l'F24 delle ritenute, ad esempio: *Ritenute e contributi del mese*, *F24 al cliente*,
*Quietanza di pagamento*.

- **Da dove vengono i passaggi.** La piattaforma ne propone di iniziali per gli adempimenti principali. Un
  amministratore li cambia da *Adempimenti* → *Modifica* → **Passaggi**: nome, ordine, chi lo fa (*Lavoro dello
  studio* oppure *Raccolta documenti dal cliente*, con l'elenco di che cosa chiedere). Le modifiche valgono per le
  attività non ancora iniziate: quelle con un passaggio già fatto tengono i loro. *Riprendi quelli proposti* torna
  all'elenco iniziale; togliendoli tutti l'adempimento torna a completarsi in un colpo solo.
- **Nella scheda dell'attività** il riquadro *Passaggi* dice a che punto è e **che cosa fare adesso**, con il pulsante
  *Fatto* (tasto `f`). Il primo passaggio fatto mette l'attività *In corso*, l'ultimo la completa. Ogni spunta ha
  *Annulla* nell'avviso in basso, e un passaggio fatto si riapre con un clic. Se una pratica è particolare puoi
  *aggiungere* un passaggio o *toglierne* uno con la crocetta: vale solo per quella pratica.
- **Raccolta documenti.** Quando tocca a un passaggio di raccolta, la scheda propone **Prepara la richiesta**: si
  apre una finestra con i documenti già elencati, da sfoltire o completare, più la data entro cui servono e i dettagli
  per il cliente. **Non parte nulla finché non confermi.** Il cliente riceve un solo avviso con l'elenco e trova una
  richiesta per documento in cima alla sua area clienti. Da lì in poi la scheda mostra, per esempio, «2 di 4 documenti
  arrivati» e **il passaggio si chiude da solo quando sono arrivati tutti** (l'attività torna allo studio, e chi ha
  fatto la richiesta viene avvisato). Se con *Manca ancora…* rimandi indietro un documento, il passaggio si riapre da
  solo. *Li ho già* lo segna fatto senza chiedere nulla; *Chiedi altro* aggiunge una richiesta a quelle già fatte.
- **La tabella dell'adempimento** mette un cliente per riga e un passaggio per colonna, con il conto di quanti
  l'hanno fatto. Ci arrivi da *Adempimenti* (*In scadenza*, oppure «3 passaggi: tabella dei clienti» sotto ogni
  adempimento) o dalla scheda di un'attività (*Tabella di tutti i clienti*). Scegli le righe e premi **Porta avanti**
  (tasto `f`): il passaggio in corso di ognuna viene segnato come fatto, tutte insieme, con *Annulla* subito dopo.
  Il pulsante *da fare* dentro una cella porta avanti solo quella riga. In alto: le frecce per cambiare periodo,
  *Solo le mie*, e un filtro per ogni passaggio che mostra solo le pratiche ferme lì. La raccolta documenti non si
  spunta dalla tabella: *da chiedere* porta alla scheda, la clessidra dice quanti documenti sono arrivati.
  Tasti: `j` e `k` scorrono le righe, `x` sceglie, `f` porta avanti.
- **Percorsi su misura.** Sono pratiche a passaggi senza una scadenza di legge, che si avviano a mano per un cliente.
  Il primo è **Avvio di una nuova SRL**: documenti e dati dei soci (raccolta dal cliente), incarico e adeguata verifica
  antiriciclaggio, statuto e atto costitutivo con il notaio, PEC e firma digitale, versamento del capitale e firma
  dell'atto, Registro Imprese e partita IVA, posizioni INPS e INAIL, libri sociali e tassa di concessione, eventuale
  SCIA, conto corrente e impianto contabile, scheda cliente e adempimenti pianificati. Si avvia da *Adempimenti* →
  *Percorsi su misura* → *Avvia per un cliente*, oppure dalla scheda del cliente → *Attività* → *Avvia un percorso*:
  nasce un'attività con quei passaggi, con la scadenza proposta a 30 giorni. Un amministratore può cambiarne i
  passaggi o crearne altri con *Nuovo percorso*.
- Nell'elenco delle attività una pratica iniziata mostra a che punto è («2 di 4 · adesso: F24 al cliente»).
  Passaggi fatti, riaperti, aggiunti e tolti restano nel **Registro**; le chiusure e riaperture automatiche della
  raccolta documenti sono segnate come fatte dalla piattaforma.

## 5. Attività e scadenzario

- **Attività** elenca le scadenze (generate o create a mano). In alto ci sono i **filtri rapidi** con il conteggio:
  di chi (*Tutto lo studio*, *Le mie*, *Non assegnate*) e quando (*Tutte le aperte*, *Scadute*, *Oggi*, *7 giorni*,
  *30 giorni*); sotto, i filtri per stato, assegnatario, cliente e categoria.
  Da ogni riga puoi *Completare* (con *Annulla* subito dopo, se hai sbagliato riga), *Prendere in carico* o aprire
  il dettaglio.
- **Aggiunta rapida**: nella riga in cima all'elenco scrivi l'attività come la diresti e premi Invio, per esempio
  «F24 per Rossi venerdì», «Chiamare Verdi domani urgente», «Bilancio Alfa entro il 20 @Giulia». La piattaforma
  riconosce la data, il cliente, la persona (con `@`) e l'urgenza, e te lo mostra prima che tu prema Invio: ogni pezzo
  si può togliere con la sua crocetta. Se un nome corrisponde a più clienti non sceglie: lo indichi tu con
  *Tutti i campi*. Senza data vale oggi.
- **Chi ha la palla**: nella scheda di un'attività aperta scegli fra *Tocca a noi*, *Aspettiamo il cliente* e
  *Aspettiamo l'ente*. Un'attività in attesa mostra nell'elenco da quanti giorni è ferma; i filtri rapidi
  *Aspettiamo il cliente* / *Aspettiamo l'ente* le raccolgono, e la Home ricorda quelle ferme da più tempo.
  Chiudendo l'attività l'attesa si azzera.
- **Nuova attività** per compiti non a catalogo (es. "Predisporre contratto di locazione").
- Nel dettaglio: stato, priorità, scadenza, assegnatario, **passaggi** (vedi *Pratiche a passaggi*), note interne,
  email e documenti collegati.
- **Scadenzario** è il calendario dello studio e funziona come Google Calendar: in alto *Oggi*, le frecce e le viste
  **Giorno**, **Settimana**, **Mese** e **Programma** (l'elenco dei prossimi giorni che hanno qualcosa). Oltre alle
  scadenze mostra le assenze del team e, se hai attivato *Calendar e Meet*, i tuoi appuntamenti di Google Calendar
  (con il pulsante *Meet* per entrare nella videochiamata); *Assenze* e *Google Calendar* si accendono e spengono.
  La riga *Aggiungi un'attività* la crea nel giorno che stai guardando. Tasti: `t` oggi, `j` e `k` avanti e indietro,
  `d` `w` `m` `a` per le quattro viste.
- **Promemoria automatici**: ogni mattina l'assegnatario riceve una notifica quando una scadenza si avvicina
  (secondo i giorni di preavviso), il giorno prima, il giorno stesso e quando è scaduta.

## 6. Email da Gmail

1. Ogni collaboratore collega la propria casella da **Impostazioni → Gmail → Collega Gmail** (autorizzazione Google in
   sola lettura). La posta viene sincronizzata ogni 10 minuti e con il pulsante *Sincronizza ora*.
2. In **Posta** compaiono i messaggi di tutte le caselle collegate. Quelli provenienti da (o inviati a) un indirizzo
   email/PEC del cliente o di un suo contatto vengono **associati automaticamente** al cliente e il referente riceve una
   notifica.
3. Per gli altri: apri il messaggio e usa *Associa a cliente* (e, se vuoi, a un'attività). Da un'email puoi anche
   *Creare un'attività* già compilata e *Salvare gli allegati* nella cartella documenti del cliente.
   - Gli **allegati si salvano da soli**: quando arriva un'email di un cliente, i suoi allegati finiscono tra i
     documenti del cliente, nella cartella **Da smistare**, che vede solo lo studio. Da lì li sposti nella cartella
     giusta (vedi *Documenti*). Succede lo stesso quando associ a mano un'email a un cliente; se poi togli
     l'associazione, gli allegati ancora in «Da smistare» vengono tolti, quelli che avevi già messo in cartella restano.
   - Non vengono salvati i loghi delle firme, le immagini minuscole e i file tecnici (firme digitali `smime.p7s`,
     inviti di calendario, ricevute della PEC `daticert.xml`): nella pagina dell'email, accanto a ogni allegato, è
     scritto se è stato salvato e dove, oppure perché no. La posta inviata, e quella che era già nella casella
     quando l'hai collegata ed era già associata a un cliente, non salvano nulla da sole (non si riversa un mese di
     allegati tra i documenti): lì resta il pulsante *Salva tra i documenti*.
4. *Archivia* le email che non richiedono azione. *Apri in Gmail* porta al messaggio originale.
   La Posta si usa **come Gmail**:
   - a sinistra le viste: *Posta in arrivo* (con quante sono da leggere), *Da associare*, *Speciali*, *Inviate*,
     *Archiviate*, *Tutta la posta*;
   - ogni riga mostra mittente, cliente, oggetto e inizio del testo; passandoci sopra compaiono *Archivia*,
     *Segna come letta / da leggere* e *Crea attività*. Con le caselle a sinistra selezioni più email e le archivi,
     le segni o le **associ a un cliente** tutte insieme;
   - la **stella** segna le email da tenere d'occhio: le ritrovi in *Speciali*;
   - la **ricerca** accetta le stesse scritture di Gmail: `from:rossi`, `to:`, `subject:F24`, `has:attachment`,
     `is:unread`, `after:2026/11/01`, `before:`, le virgolette per una frase esatta, `-parola` per escludere
     (valgono anche in italiano: `da:`, `oggetto:`, `con:allegato`). *Opzioni di ricerca* le compila per te;
   - le email della stessa conversazione si leggono una sotto l'altra;
   - i tasti sono quelli di Gmail: `e` archivia, `s` stella, `Maiusc`+`i` letta, `Maiusc`+`u` da leggere, `r` rispondi,
     `u` torna all'elenco, `t` crea un'attività.

   Stella e «da leggere» valgono solo nella piattaforma: in Gmail non cambia nulla, perché lo studio legge la posta
   senza modificarla.
5. Con **Gmail · invio** attivo (Impostazioni → Google Workspace) puoi *Rispondere* a un'email e *Scrivere* a un cliente
   dalla sua scheda senza uscire dalla piattaforma: l'email parte dalla tua casella e resta nella tua Posta inviata.

### Google Workspace: Calendar, Meet, Contatti, Drive

Da **Impostazioni → Google Workspace** ognuno attiva i servizi che vuole; ogni servizio chiede a Google solo il suo permesso.

- **Calendar e Meet**: le tue scadenze compaiono nel calendario «Studio EMVAS · Scadenze» del tuo Google Calendar (anche sul
  telefono); la Home mostra l'agenda di oggi e domani; dalla scheda di un cliente il pulsante *Appuntamento* crea
  l'incontro nel tuo calendario, con la videochiamata Meet e l'invito al cliente.
- **Contatti**: clienti e referenti finiscono nella tua rubrica Google, sotto l'etichetta «Clienti Studio EMVAS»: il telefono
  mostra il nome di chi chiama.
- **Drive** (solo amministratori): una copia dei documenti dei clienti in Google Drive, una cartella per cliente. Nella
  scheda del cliente, tab Documenti, compare *Apri la cartella in Drive*. Gli originali restano sul server dello studio.

Calendario e contatti sono a senso unico: comanda la piattaforma, le modifiche fatte su Google vengono sovrascritte.

## 6 bis. Documenti

- **Documenti** è l'archivio di tutti i file dello studio, e si usa come Drive. Le viste a sinistra: *Recenti*,
  *Da smistare*, *Dai clienti* (con quanti ne sono arrivati negli ultimi sette giorni), *Caricati da me* e
  *Per cliente*, dove ogni cliente è una cartella.
- **Da smistare** raccoglie i file arrivati da soli e non ancora messi in cartella: gli allegati delle email dei
  clienti e le risposte alle richieste senza una cartella d'arrivo. Su ogni riga c'è *Sposta in…* (tasto `v`): si apre
  l'elenco delle cartelle del cliente e accanto a ciascuna è scritto se **la vede il cliente** o se è **solo studio**,
  perché spostare un file in una cartella visibile vuol dire mostrarglielo. Dopo lo spostamento compare l'avviso con
  *Annulla*. Il numero accanto alla vista (e la riga in Home) dice quanti ne restano.
- **Cerca** per nome del file, cliente, cartella o nota; filtra per tipo (*PDF*, *Immagini*, *Fogli di calcolo*,
  *Testi*, *Altro*), per periodo e per cliente.
- Un clic sul nome apre l'**anteprima** a tutto schermo senza scaricare nulla: PDF, immagini e file di testo (anche
  le fatture elettroniche in XML) si guardano subito; con le frecce passi al file prima e dopo, `Esc` chiude. In alto
  ci sono *Scarica*, *Nuova scheda* e *Cartella*, che porta ai documenti del cliente. Per i file di Word ed Excel
  l'anteprima non c'è: si scaricano. L'anteprima funziona allo stesso modo nella scheda del cliente.
- **Carica** (tasto `c`): scegli il cliente e la cartella, poi trascini i file. Un documento sta sempre nella cartella
  di un cliente; cartelle, spostamenti e note si gestiscono dalla scheda del cliente, sezione *Documenti*.
- Anche la ricerca in alto trova i documenti: scegliendone uno si apre direttamente la sua anteprima.

### Chiedere un documento a un cliente

- Dalla scheda del cliente, sezione *Documenti*, in alto c'è **Richieste al cliente** con il pulsante
  *Chiedi un documento*: scrivi che cosa serve, se vuoi i dettagli e la data entro cui serve, scegli dove devono
  arrivare i file (una cartella in cui il cliente può caricare, oppure «Da smistare») e, se la richiesta serve a
  un'attività, quale. Il cliente la trova **in cima al portale** e carica lì i file, senza dover scegliere una cartella.
- Dopo l'invio la piattaforma dice chi è stato avvisato davvero: per email se la posta in uscita è configurata,
  altrimenti il cliente la vede entrando nel portale. Se il cliente non ha ancora un accesso, te lo dice subito.
- L'attività collegata passa ad **Aspettiamo il cliente** e torna allo studio quando il cliente consegna.
  Se l'attività ha un passaggio di *raccolta documenti* ancora aperto, la richiesta entra in quel passaggio e conta
  per la sua chiusura automatica.
- Quando il cliente carica, la richiesta diventa **consegnata: da controllare** e chi l'ha fatta (con il referente)
  riceve una notifica. A quel punto: *A posto, chiudi*, oppure *Manca ancora…* e scrivi che cosa manca (il cliente lo
  legge sotto la richiesta e viene avvisato di nuovo).
- **Solleciti**: passata la scadenza il cliente riceve da solo fino a due promemoria, a tre giorni l'uno dall'altro;
  con *Sollecita* ne mandi uno quando vuoi (non più di uno al giorno). Senza scadenza non parte nessun sollecito
  automatico, e nemmeno se il cliente non ha ancora un accesso al portale (non ci sarebbe nessuno da avvisare).
- *Già arrivata, chiudi* serve quando i documenti sono arrivati per altra via; *Annulla richiesta* quando non servono
  più. Dopo ogni operazione c'è *Annulla* nell'avviso in basso.
- **Documenti → Richieste ai clienti** elenca tutte le richieste aperte dello studio: prima le consegne da
  controllare, poi quelle in attesa (le scadute in alto). La Home conta le consegne da controllare e le richieste scadute.

## 7. Chat interna per cliente

- **Chat** apre la conversazione interna dello studio relativa a un cliente (i clienti non la vedono).
- Scrivi `@Nome` per menzionare un collaboratore: riceve una notifica. Il referente del cliente viene sempre avvisato
  dei nuovi messaggi.
- La chat è disponibile anche dentro la scheda cliente, sezione *Chat*.

## 8. Team, assenze e allerte

- **Team** mostra i collaboratori; gli amministratori invitano nuovi collaboratori (link di invito) e gestiscono
  ruoli e disattivazioni.
- **Team → Assenze**: ogni collaboratore richiede ferie, permessi o malattia; l'amministratore approva o rifiuta
  (con notifica). Il calendario mostra chi è assente.
- **Allerta assenze**: quando un collaboratore è assente e ha attività in scadenza, la Home lo evidenzia e ogni
  mattina gli amministratori ricevono una notifica con l'elenco delle attività da riassegnare (link diretto al filtro
  "attività di X").

## 9. Notifiche

- Campanella in alto: contatore delle notifiche non lette; **Notifiche** elenca tutto (attività assegnate, scadenze,
  chat, email da clienti, documenti caricati, risposte alle richieste di documenti, assenze).
- Canali: in-app, push sul telefono/computer (da attivare per ogni dispositivo) e, se configurato, email per gli avvisi
  più importanti. Le preferenze sono in **Impostazioni → Notifiche**.

## 9 bis. Circolari

Quando pubblichi una circolare sul sito dello studio, la piattaforma avvisa i clienti. La pubblichi da qui,
partendo dal PDF.

### Pubblicare una circolare dal PDF

1. **Circolari** → *Nuova circolare dal PDF*, e scegli il file. In pochi secondi la piattaforma ne ricava titolo, numero e
   testo, con titoli, elenchi e tabelle.
2. **Controlla** il testo: su uno schermo grande il PDF è lì accanto. Se qualche parola del PDF non si ritrova nel testo,
   un avviso dice quali. I PDF fatti con lo scanner non si possono leggere: contengono solo immagini.
3. **Riscrivi l'introduzione** con parole tue: a chi serve, che cosa cambia, entro quando. È la descrizione che si legge su
   Google e il riassunto nell'email. Se il testo della circolare è uguale a quello di altri studi, è questa parte (con il
   titolo) a distinguerti.
4. *Pubblica sul sito* (solo un amministratore). In un paio di minuti sul sito compaiono l'articolo, tra
   le circolari dell'anno e nella ricerca, e il PDF da scaricare.

Dopo la pubblicazione puoi correggere il testo e premere *Aggiorna l'articolo sul sito*. Se nel frattempo qualcuno l'ha
modificato a mano nei file del sito, la piattaforma lo dice prima di scriverci sopra. La prima volta serve il collegamento con il sito:
**Contatti → Collegamenti**.

### Gli avvisi

- **Accendere gli avvisi**: pagina **Circolari** → *Accendi gli avvisi* (solo un amministratore). Le circolari già
  pubblicate entrano nell'elenco ma non avvisano nessuno: vale da quel momento in poi. Prima di accendere puoi usare
  *Prova su di me*: manda l'ultima circolare soltanto a te, com'è vista da un cliente.
- **Che cosa succede quando pubblichi**: la piattaforma se ne accorge entro dieci minuti e aspetta un quarto d'ora, così
  puoi ancora correggere l'articolo o toglierlo. Poi avvisa i clienti, solo fra le 8 e le 20: una circolare pubblicata la
  sera parte il mattino dopo.
- **Chi viene avvisato**: ogni persona con un accesso all'area clienti, una volta sola anche se segue più aziende. Con la
  casella *Scrivi anche ai clienti che non hanno un accesso* l'email arriva pure a chi è soltanto in anagrafica, se c'è il
  suo indirizzo. Con *Scrivi anche agli iscritti che non sono clienti* arriva anche a chi si è iscritto dal
  sito. Per escludere un cliente togli *Avvisa delle nuove circolari dello studio* dalla sua anagrafica.
- **Come**: per email dal Gmail scelto in **Contatti → Collegamenti**, con una notifica sul telefono a chi l'ha attivata, e nella
  sezione *Circolari* dell'area clienti. Ogni email è indirizzata a una persona sola e dice come non riceverne più.
- **Decidere volta per volta**: scegli *Chiedi prima conferma agli amministratori*. Ti arriva una notifica e nell'elenco
  trovi *Avvisa adesso* e *Non avvisare*. *Avvisa adesso* parte subito, a qualunque ora, e va bene anche per una vecchia
  circolare; un avviso partito non si può richiamare.
- Accanto a ogni circolare c'è **com'è andata**: quanti l'hanno ricevuta e come. Se qualche email non è partita compare
  *Riprova le email non partite*, che non riscrive a chi l'ha già avuta.

## 9 ter. Contatti ed email a gruppi

**Contatti** raccoglie in un elenco solo i clienti, i loro referenti, chi si è iscritto dal sito e le persone che aggiungi a
mano. Chi compare in più posti con la stessa email è una persona sola.

- **Filtrare**: clienti, iscritti o altri; per i clienti anche tipo, regime, IVA, referente e dipendenti; per tutti la
  ricerca e le categorie.
- **Categorie**: gruppi tuoi («Ristoratori», «Medici»). Scegli le persone nell'elenco e *Aggiungi a una categoria*, oppure
  fallo dalla scheda.
- **La scheda** di un contatto mostra tutto quello che vi siete scritti: comunicazioni, circolari e posta collegata.
- **Scrivere a un gruppo**: filtra e premi *Scrivi a questi contatti*. Vedi subito quante persone la ricevono, chi è escluso
  e perché, e come arriva l'email. *Prova su di me* la manda solo a te. `{nome}` diventa il nome di chi riceve.
- **Programmare**: scegli *In un giorno preciso*. Si salva il gruppo, non l'elenco: chi ci entra prima di quel giorno la
  riceve. Con *Mandala anche a chi entra nel gruppo dopo l'invio* la riceve pure chi si aggiunge più tardi, finché non la
  chiudi (utile, per esempio, come benvenuto).
- **Informativa o di servizio**: le informative (novità, inviti) hanno in fondo il collegamento per non riceverne più, e chi
  lo usa non ne riceve altre. Quelle di servizio (chiusure, documenti da portare) vanno solo ai clienti, anche a chi non
  vuole le informative: usale solo per il rapporto con lo studio.
- **Chi può fare che cosa**: tutti vedono la rubrica e preparano bozze; mandare e programmare spetta a un amministratore.
- Un contatto aggiunto a mano riceve le informative solo se confermi che le ha chieste.
- Se la posta si blocca a metà, l'invio si ferma, ti avvisa e riprende da chi manca. Google accetta 2.000 email al giorno da
  una casella dello studio e 500 da una @gmail.com: la piattaforma si ferma prima (1.500 e 400) e manda le altre il giorno dopo.

### Collegamenti (solo amministratori)

- **Da dove partono le email.** Tutto quello che la piattaforma manda (circolari, email ai gruppi, inviti, avvisi) parte dal
  Gmail che scegli qui: chi riceve vede il tuo indirizzo e risponde a te. Le email restano nella Posta inviata di Gmail, ma non
  nella sezione *Posta* della piattaforma: la loro storia è nella pagina della comunicazione e nella scheda del contatto. Con
  *Mandami una prova* controlli che funzioni. Puoi mettere a disposizione soltanto il tuo Gmail, non quello di un collega.
- **Il sito**, per pubblicare le circolari e mostrare la newsletter. Serve una chiave di GitHub, dove stanno i file del sito: la pagina
  spiega come crearla in tre passaggi. Resta sul tuo server, cifrata, e vale solo per il sito.
- **Iscrizioni dal sito.** Con *Mostra il modulo sul sito* il campo per iscriversi compare in fondo a ogni pagina. Chi scrive il suo
  indirizzo riceve un'email e diventa iscritto quando conferma da lì; chi non conferma non viene salvato. Puoi anche mandare a qualcuno
  l'indirizzo della pagina di iscrizione.

### Richieste di appuntamento dal sito

Chi compila *Richiedi un appuntamento* sul sito dello studio fa nascere un'attività **Richiamare …** per oggi, con telefono, argomento ed
eventuale email. Gli amministratori ricevono una notifica. Finisce in **Attività**: si assegna e si chiude come le altre.
Se la richiesta parte dalla scheda di un bando, nella pagina *Bandi e agevolazioni* del sito, l'argomento è «Bandi e agevolazioni» e
nell'attività c'è una riga in più, **Riferimento**, con il nome del bando.

Le email partono solo se la posta in uscita è collegata (*Contatti → Collegamenti*): agli amministratori arriva la richiesta, e
**chi scrive riceve una copia** con argomento, bando e telefono (l'email nel modulo è obbligatoria). Il sito glielo dice solo se la
copia è partita davvero. Allo stesso indirizzo non ne arrivano più di due al giorno.

Per tenere fuori i programmi automatici il modulo ha la casella **Non sono un robot**: spuntandola, il browser di chi scrive
esegue un breve calcolo dato dalla piattaforma, senza Google né altri servizi e senza cookie. Una prova superata vale dieci
minuti e una richiesta sola.

### Portare qui gli iscritti raccolti finora

**Contatti → Importa** (solo amministratori) legge un file CSV: quello scaricato da Mailchimp o un foglio di Excel. In
Mailchimp: *Audience → All contacts → Export Audience*; arriva un file .zip con dentro un elenco per tipo. Importa quello che inizia
con *subscribed* come iscritti, e quelli che iniziano con *unsubscribed* e *cleaned* come cancellati: così chi aveva detto basta non riceve
nulla. Importare due volte non crea doppioni, e chi si è cancellato non torna mai iscritto con un file.

## 10. Portale clienti

- Il cliente accede con le credenziali fornite dallo studio e vede solo le cartelle a lui visibili.
- Dentro una cartella può caricare file (anche fotografando un documento dal telefono) e scaricare quelli già presenti.
  Lo studio riceve una notifica a ogni caricamento.
- **Lo studio ti chiede**: i documenti che lo studio aspetta compaiono in cima alla pagina, ognuno con la sua
  scadenza e il suo pulsante per caricare. Dopo il caricamento la richiesta diventa «Consegnato: lo studio sta
  controllando»; se manca qualcosa, lo studio lo scrive lì sotto.
- Un tocco sul nome di un file lo apre in **anteprima** a tutto schermo (immagini, PDF, testi), con le frecce per
  passare al file prima e dopo. Su telefono e tablet i PDF si aprono nel lettore del dispositivo, dove si leggono meglio.
- **Circolari**: le circolari dello studio, con il segno *Nuova* su quelle ancora da aprire.
- **Avvisi**: il cliente attiva le notifiche sul suo telefono e sceglie che cosa ricevere (circolari, email, telefono).
  Su iPhone le notifiche funzionano solo dopo aver aggiunto l'app alla schermata Home.
- Lo studio, dalla scheda cliente → *Documenti*, gestisce le cartelle (crea, rinomina, nasconde al cliente, blocca il
  caricamento), carica e scarica file, collega documenti a email e attività.

## 11. Consigli operativi

- A inizio anno esegui la **pianificazione massiva** e poi controlla i clienti particolari (IMU, Intrastat…).
- Prima di usare i passaggi con tutto lo studio, un amministratore dia un'occhiata a quelli proposti per gli
  adempimenti più frequenti (*Adempimenti* → *Modifica* → *Passaggi*) e li adatti a come lavorate davvero.
- Per le scadenze di massa (F24, liquidazioni IVA) conviene lavorare dalla **tabella dell'adempimento**: si vede in
  un colpo chi è indietro e si portano avanti più clienti insieme.
- Tieni aggiornati email/PEC dei clienti e dei loro contatti: è ciò che permette l'associazione automatica delle email.
- Fai il backup periodico della cartella `data/` (database e documenti).
