# Installazione su un Mac in studio

Guida per ospitare Studio EMVAS su un Mac che resta acceso in studio (un Mac mini o un Mac Studio),
raggiungibile da computer e telefoni ovunque, **senza aprire porte sul router**: l'accesso da internet
passa da Cloudflare Tunnel, un servizio gratuito.

Serve circa un'ora e mezza la prima volta. Ogni comando va copiato e incollato nell'app **Terminale**
così com'è, sostituendo solo i valori indicati in **grassetto**.

Al termine avrai:

- l'applicazione su un indirizzo tipo `https://studio.tuodominio.it`, con HTTPS gestito da Cloudflare;
- i dati (archivio e documenti) solo sul disco del Mac;
- un Mac che dopo un riavvio o un blackout **riparte da solo**, senza che nessuno digiti la password;
- un backup ogni notte sul Mac, una seconda copia sul NAS e, da lì, una terza fuori dallo studio.

> **Che cosa è stato provato e che cosa no.** L'applicazione, la modalità con Cloudflare e gli script
> di backup sono stati provati su Linux, simulando i comandi del Mac. Le parti che dipendono da macOS
> (la programmazione notturna, i permessi, Docker Desktop, l'accesso automatico, il riavvio dopo un
> blackout) **non sono ancora state eseguite su un Mac vero**. I passi interessati sono segnati con «Da verificare sul Mac»,
> e il collaudo del punto 9 serve proprio a scoprire subito, il primo giorno, se qualcosa non torna.

Se preferisci un server a noleggio in un datacenter, la guida è [`INSTALLAZIONE.md`](INSTALLAZIONE.md).

---

## 1. Che cosa serve prima di iniziare

| Cosa | Note |
| --- | --- |
| Il Mac | Collegato al router **con il cavo di rete**, non in Wi-Fi |
| Un gruppo di continuità | Consigliato: evita gli spegnimenti per i piccoli sbalzi di corrente (vedi punto 2) |
| Un nome a dominio | Va gestito da Cloudflare: le due strade possibili sono al punto 4 |
| Un account Cloudflare | Gratuito, si crea al punto 4 |
| Accesso al repository su GitHub | Per scaricare il codice sul Mac |
| Un NAS | Per la seconda copia dei backup (punto 8). Si può aggiungere anche dopo |

---

## 2. Preparare il Mac

Il Mac fa da server: deve restare acceso, non andare in stop e ripartire da solo dopo un riavvio.

### Ripartire da solo, senza password

Questa guida è impostata perché dopo un riavvio (un blackout, un aggiornamento) il Mac torni in
servizio **senza che nessuno digiti la password**. Servono tre impostazioni; i nomi delle voci possono
cambiare un poco da una versione di macOS all'altra.

1. **FileVault spento.** Impostazioni di Sistema, Privacy e sicurezza, FileVault: deve risultare
   disattivato. Se è attivo, disattivalo e attendi che finisca. Con FileVault attivo macOS non
   permette l'accesso automatico.
2. **Accesso automatico.** Impostazioni di Sistema, Utenti e gruppi, **Accedi automaticamente come**:
   scegli l'utente con cui segui questa guida e digita la sua password. Se la voce non si può
   scegliere, FileVault è ancora attivo.
3. **Schermo che si blocca da solo.** Impostazioni di Sistema, Schermata di blocco:
   - *Avvia il salvaschermo quando non attivo*: dopo 1 minuto;
   - *Richiedi la password dopo l'avvio del salvaschermo o lo spegnimento del monitor*: Immediatamente.

   Così il Mac riparte, l'utente entra da solo, l'applicazione si avvia e un minuto dopo lo schermo è
   di nuovo bloccato: per usare il Mac serve la password, per usare l'applicazione dal browser no.

**Che cosa si perde, e come compensare.** Senza FileVault il disco non è più protetto dalla tua
password. Se il Mac viene rubato, tra chi lo ha in mano e i dati dei clienti resta la schermata di
blocco, che è una difesa più debole; su un Mac mini con processore Intel di vecchia generazione il
disco si può leggere collegandolo a un altro computer. Per questo:

- tieni il Mac in una stanza o in un armadio **chiusi a chiave**, non in vista;
- attiva **Dov'è** (Impostazioni di Sistema, il tuo nome, iCloud): se il Mac rubato torna in rete puoi
  bloccarlo o cancellarlo da lontano;
- dai all'utente del Mac una password lunga, diversa da tutte le altre;
- dillo a chi ti segue per la privacy: è una misura di sicurezza in meno sui dati dei clienti, da
  compensare con le precedenti e da annotare.

I backup non cambiano: la terza copia, quella fuori dallo studio, resta cifrata (punto 8).

> **Da verificare sul Mac.** L'accesso automatico e il blocco dello schermo sono impostazioni di
> macOS, non dell'applicazione: si provano al punto 9, voci 4 e 6.

### In alternativa: disco cifrato, con la password a ogni riavvio

Se preferisci la protezione piena in caso di furto, attiva FileVault al posto dell'accesso automatico
(attivandolo, macOS spegne da solo l'accesso automatico). Ti viene mostrata una **chiave di
recupero**: conservala fuori dal Mac, stampata in cassaforte o in un gestore di password; senza
password e senza chiave i dati non si recuperano più. Il prezzo è che dopo ogni riavvio il Mac si
ferma alla schermata della password e **l'applicazione non riparte finché qualcuno non la digita**
sulla tastiera del Mac. `verifica.sh` riconosce da solo quale dei due modi è in uso.

### Mai in stop, riaccensione dopo un blackout

```bash
sudo pmset -a sleep 0 disksleep 0 autorestart 1
```

Chiede la password del Mac (mentre scrivi non compare nulla: è normale). Da questo momento il Mac non
va più in stop e, se manca la corrente, si riaccende da solo quando torna. Lo schermo può spegnersi
normalmente.

### Tre abitudini

1. **Non uscire mai dall'utente** («Esci» nel menu Apple): Docker e il backup notturno funzionano solo
   finché l'utente è collegato. Per proteggere il Mac quando ti allontani **blocca lo schermo**
   (`Control + Comando + Q`).
2. **Aggiornamenti di macOS a mano.** In Impostazioni di Sistema, Generali, Aggiornamento Software,
   Aggiornamenti automatici, disattiva l'installazione automatica degli aggiornamenti di macOS:
   un aggiornamento riavvia il Mac di notte e, se dopo qualcosa non riparte, nessuno se ne accorge
   fino al mattino. Installali tu una volta al mese, quando sei davanti al Mac.
3. **Usa sempre lo stesso utente del Mac** per tutti i passi di questa guida.

### Strumenti di Apple

```bash
xcode-select --install
```

Si apre una finestra: conferma e attendi qualche minuto. Installa `git` e gli altri comandi che
servono agli script. Se risponde che sono già installati, va bene così.

### Docker Desktop

1. Scarica **Docker Desktop per Mac** da `https://www.docker.com/products/docker-desktop/`, versione
   **Apple silicon**, e trascinalo in Applicazioni.
2. Aprilo, accetta le condizioni e attendi che l'icona della balena nella barra dei menu smetta di
   muoversi.
3. Nelle impostazioni di Docker (icona a ingranaggio), sezione General, attiva **Start Docker Desktop
   when you sign in to your computer**.

Docker Desktop è gratuito per le piccole imprese (alla data di questa guida: meno di 250 dipendenti e
meno di 10 milioni di dollari di fatturato). Le condizioni aggiornate sono sul sito di Docker.

---

## 3. Scaricare l'applicazione

```bash
git clone -b claude/client-compliance-platform-k8wnao https://github.com/amissori-coder/STUDIO-EMVAS.git ~/StudioEMVAS
cd ~/StudioEMVAS
```

Il codice si trova sul ramo `claude/client-compliance-platform-k8wnao`, indicato dopo l'opzione `-b`.
Se in seguito lo unisci nel ramo principale, sostituisci quella parte con `-b main`.

**Non spostare la cartella in Documenti, Scrivania o Scaricati**: macOS protegge quelle cartelle e il
backup notturno non riuscirebbe a leggerle.

Se il repository è privato, GitHub chiede utente e password: usa il tuo nome utente e un token
personale creato in GitHub alla voce Settings, Developer settings, Personal access tokens, con il
solo permesso di lettura sul repository. Il Mac lo ricorda per gli aggiornamenti successivi.

---

## 4. Il nome a dominio su Cloudflare

Cloudflare Tunnel funziona solo con un dominio i cui record DNS siano **gestiti da Cloudflare**.
Ci sono due strade.

| | Strada A: un dominio dedicato | Strada B: un sottodominio di quello dello studio |
| --- | --- | --- |
| Indirizzo | ad esempio `https://app.studioemvas.it` | ad esempio `https://studio.emvas.tax` |
| Che cosa comporta | Comprare un secondo dominio, circa 10 euro l'anno | Spostare su Cloudflare la gestione dei record di **tutto** `emvas.tax` |
| Rischio | Nessuno per posta e sito attuali, che non vengono toccati | Posta e sito dipendono da quei record: se uno non viene ricopiato, smettono di funzionare |

La strada A è la più tranquilla. La strada B dà un indirizzo più bello ed è gratuita, ma va fatta con
chi oggi gestisce il dominio dello studio, controllando uno per uno i record della posta (MX, SPF,
DKIM) prima del passaggio.

**Scegli adesso l'indirizzo definitivo.** Cambiarlo in seguito costringe a reinstallare l'app sui
telefoni, a riattivare le notifiche su ogni dispositivo e a rifare il collegamento con Google.

Procedura (le voci del pannello di Cloudflare possono cambiare nome nel tempo):

**Con la strada A la via più corta è comprare il dominio da Cloudflare stesso.** Crea l'account su
`https://dash.cloudflare.com`, apri la sezione di registrazione dei domini (*Domain Registration*,
*Register Domains*), cerca il nome e acquistalo: nasce già gestito da Cloudflare e **i passi qui sotto
non servono**, puoi andare al punto 5. Cloudflare non vende tutte le estensioni: se quella che vuoi
non compare tra i risultati (per i `.it` può succedere), comprala da un rivenditore italiano e segui
i passi qui sotto.

1. Crea un account su `https://dash.cloudflare.com`.
2. Scegli di aggiungere un dominio, scrivi il nome e seleziona il piano **Free**.
3. Cloudflare mostra i record che ha trovato: con la strada B confrontali con quelli attuali.
4. Cloudflare indica due **nameserver**. Nel pannello del rivenditore da cui hai comprato il dominio,
   sostituisci i nameserver attuali con quei due.
5. Attendi l'email di Cloudflare che conferma l'attivazione: da pochi minuti a qualche ora.

---

## 5. Creare il tunnel

1. Nel pannello di Cloudflare (`https://dash.cloudflare.com`), menu a sinistra: **Networking**,
   **Tunnels**, poi **Create Tunnel**. Nome: `studio-emvas`.
2. Cloudflare mostra dei comandi di installazione. **Non eseguirli**: il programma di Cloudflare è già
   compreso nell'applicazione. Ti serve solo il **token** che contengono: premi il pulsante di copia
   (due quadratini) accanto a uno dei comandi. A schermo il token appare con degli asterischi: per
   averlo intero va usato il pulsante, non la selezione del testo.
3. **Lascia aperta questa pagina: non ricaricarla e non premere Cancel.** Ricaricandola Cloudflare crea un
   altro tunnel, con un altro token, e quello copiato prima non vale più per questa pagina. In fondo c'è scritto *No connection detected
   yet* e il pulsante **Continue** è spento: si accende quando l'applicazione parte, al punto 7.

Il token vale quanto una password: chi lo possiede può ricevere il traffico del tuo indirizzo. Non
inviarlo per email e non incollarlo in chat. Se lo perdi si rilegge aprendo il tunnel e scegliendo
**Add a replica**.

---

## 6. Configurazione dell'applicazione

```bash
bash ~/StudioEMVAS/deploy/mac/configura.sh
```

Fa quattro domande:

1. l'**indirizzo** della piattaforma, ad esempio `app.tuodominio.it`. È quello definitivo (punto 4);
2. il **token**: lo prende dagli appunti, basta averlo copiato dalla pagina di Cloudflare. Mostra a quale
   tunnel appartiene: deve essere lo stesso **Tunnel ID** scritto nella pagina;
3. **email e nome** dell'amministratore;
4. la **password** per il primo accesso, da cambiare dopo essere entrato.

Il resto (segreto delle sessioni, chiavi delle notifiche) lo genera da solo e scrive tutto nel file
`~/StudioEMVAS/.env`, leggibile solo dal tuo utente. Token e password non compaiono a schermo. Si può
rilanciare per correggere una risposta: propone i valori già scelti e non cambia le chiavi generate.

La **posta in uscita** (le email ai clienti) ha il suo comando, vedi il punto 10. Le altre voci del file
(Google, copia sul NAS) si aggiungono dopo, con
`nano ~/StudioEMVAS/.env`. Non usare TextEdit: trasforma le virgolette e rende il file illeggibile.

---

## 7. Avvio

```bash
cd ~/StudioEMVAS
docker compose up -d --build
```

La prima compilazione richiede qualche minuto. Al termine controlla lo stato:

```bash
docker compose ps
docker compose logs app --tail 30
```

Devi vedere due servizi avviati, `app` e `tunnel`, e nel registro dell'applicazione la parola
`Ready`.

### Collegare l'indirizzo al tunnel

Torna alla pagina di Cloudflare lasciata aperta al punto 5: ora il tunnel risulta collegato.

1. Premi **Continue**. Se avevi chiuso la pagina: **Networking**, **Tunnels**, apri `studio-emvas`,
   scheda **Routes**, **Add route**.
2. Scegli **Published application** (nei pannelli più vecchi si chiama **Public Hostname**) e compila:
   - Subdomain: `app` (la prima parte dell'indirizzo dato al punto 6), Domain: il tuo dominio, Path:
     vuoto;
   - Service URL: `http://app:3000`, scritto esattamente così: è il nome interno dell'applicazione, non
     va sostituito con `localhost`. Se il pannello chiede tipo e indirizzo separati: `HTTP` e `app:3000`.
3. Salva. Il tunnel deve risultare **Healthy**.

Apri il browser sul tuo indirizzo, ad esempio `https://app.tuodominio.it`, e accedi con l'email e la
password scelte al punto 6.

---

## 8. Backup

### Il backup notturno sul Mac

```bash
bash ~/StudioEMVAS/deploy/mac/prepara-mac.sh --prova
```

Lo script controlla gli strumenti, crea le cartelle, programma il backup **ogni notte alle 2:30** ed
esegue subito un backup di prova nello stesso modo in cui partirà di notte, mostrandone l'esito.
In fondo deve comparire `Backup di prova riuscito`. Non chiede la password e non cambia impostazioni
di sistema; si può rilanciare quando si vuole.

> **Da verificare sul Mac.** La prima volta macOS può mostrare una finestra che chiede di consentire
> a `bash` l'accesso a una cartella o a un volume di rete: scegli **Consenti**. Per questo la prova va
> fatta stando davanti al Mac, non da remoto.

Il backup scrive in `~/StudioEMVAS-backup`:

- una copia integra del database per notte, conservata trenta giorni;
- uno specchio aggiornato di tutti i documenti.

L'esito di ogni notte è nel file `~/Library/Logs/StudioEMVAS/backup.log`.

Su Mac la copia del database la esegue l'applicazione stessa, dall'interno: è l'unico modo per
ottenere una copia integra anche mentre qualcuno sta lavorando. Se l'applicazione è ferma, lo script
copia il file direttamente.

### Seconda copia sul NAS

Un backup che sta sullo stesso Mac non protegge da un guasto del disco o da un furto.

1. Sul NAS crea una cartella condivisa, ad esempio `BackupStudio`, e un utente dedicato che possa
   scriverci.
2. Sul Mac, nel Finder: menu **Vai**, **Connessione al server**, scrivi `smb://INDIRIZZO-DEL-NAS/BackupStudio`,
   accedi con quell'utente e fai ricordare la password al portachiavi. La cartella compare come
   `/Volumes/BackupStudio`.
3. Perché si ricolleghi a ogni accesso: Impostazioni di Sistema, Generali, **Elementi login**, aggiungi
   il volume `BackupStudio`.
4. Crea il contrassegno che permette allo script di riconoscere il NAS:

   ```bash
   touch /Volumes/BackupStudio/.studio-emvas-nas
   ```

5. Nel file `.env` (con `nano ~/StudioEMVAS/.env`) imposta:

   ```
   COPIA_NAS=/Volumes/BackupStudio
   ```

6. Riprova: `bash ~/StudioEMVAS/deploy/mac/prepara-mac.sh --prova`. Tra le righe deve comparire
   `seconda copia aggiornata`.

Il contrassegno serve a non farsi ingannare: se il NAS è spento o scollegato, la cartella
`/Volumes/BackupStudio` non contiene quel file, lo script **se ne accorge**, segnala l'errore e non
scrive sul disco del Mac credendo di scrivere sul NAS. La copia sul Mac viene fatta comunque. Sul NAS
le copie vecchie si cancellano solo dopo una notte senza errori.

### Terza copia fuori dallo studio

Un incendio, un furto o un virus che cifra i file colpirebbero insieme il Mac e il NAS. Dal NAS,
con il suo programma di backup (Hyper Backup su Synology, HBS su QNAP), programma una copia
settimanale della cartella `BackupStudio` verso uno spazio cloud, **cifrata con una password che
conosci solo tu**. Conserva quella password fuori dallo studio (se usi FileVault, insieme alla sua
chiave di recupero).

### Ripristino

Senza argomenti lo script elenca le copie disponibili:

```bash
bash ~/StudioEMVAS/deploy/ripristina.sh
bash ~/StudioEMVAS/deploy/ripristina.sh ~/StudioEMVAS-backup/database/emvas-AAAAMMGG-HHMM.db.gz
```

Controlla che la copia scelta sia leggibile, ferma l'applicazione, conserva il database attuale con un
nome che riporta la data, rimette al suo posto la copia, riporta i documenti senza cancellare quelli
presenti e riavvia.

---

## 9. Collaudo

Da fare **prima di inserire i dati veri**. Ogni voce verifica una cosa che su un Mac vero non è
ancora stata provata.

1. **Controllo generale.** Deve terminare senza croci rosse:

   ```bash
   bash ~/StudioEMVAS/deploy/verifica.sh
   ```

2. **Accesso da fuori.** Dal telefono, con il **Wi-Fi spento**, apri l'indirizzo, accedi e carica una
   foto nella scheda di un cliente di prova.
3. **File grandi.** Carica insieme cinque o sei file da una ventina di MB ciascuno: devono risultare
   tutti salvati.
4. **Riavvio.** Riavvia il Mac dal menu Apple e non toccare nulla: non deve chiedere la password.
   Entro due o tre minuti l'applicazione deve tornare raggiungibile dal telefono, e poco dopo lo
   schermo del Mac deve essere bloccato (muovi il mouse: deve chiedere la password).
5. **Ripristino.** Crea un cliente di prova, esegui `bash ~/StudioEMVAS/deploy/backup.sh`, elimina il
   cliente, ripristina la copia appena fatta e controlla che il cliente sia tornato.
6. **Blackout.** A studio chiuso e dopo un backup riuscito, togli corrente al Mac per un minuto. Quando
   la rimetti deve riaccendersi da solo e, senza che nessuno lo tocchi, l'applicazione deve tornare
   raggiungibile dal telefono. Controlla poi che `verifica.sh` dica ancora «Database integro». È la
   prova più severa per l'archivio: per questo si fa adesso, senza dati veri.
7. **La mattina dopo.** Rilancia `verifica.sh`: alla voce Backup deve indicare una copia di poche ore
   prima, e la seconda copia sul NAS aggiornata.

Se hai scelto il disco cifrato, alle voci 4 e 6 il Mac si ferma alla schermata della password:
digitala e prosegui.

Se un punto non riesce, annota il messaggio esatto: è l'informazione che serve per correggere.

---

## 10. Prime cose da fare nell'applicazione

Sono le stesse di un'installazione su server: vedi [`INSTALLAZIONE.md`](INSTALLAZIONE.md), punti 7
(prime operazioni), 8 (collegare Gmail) e 9 (notifiche via email).

Per far partire le email **dal tuo Gmail** sul Mac non serve modificare file né configurare Google Cloud: esegui

```bash
bash ~/StudioEMVAS/deploy/mac/configura-posta.sh
```

Chiede da quale casella partono le email e la password, prova l'accesso, salva e riavvia la piattaforma.
Con una casella di Google (anche Workspace) serve una **password per le app** di 16 lettere, da creare su
<https://myaccount.google.com/apppasswords> entrando con quella casella: la password normale viene
rifiutata. Non mandarla in chat né per email. I clienti vedono quell'indirizzo e rispondono lì, e le email
mandate restano nella Posta inviata. Per controllare: **Contatti → Collegamenti** → *Mandami una prova*.

In più, dato che l'applicazione è raggiungibile da internet, **attiva subito la verifica in due
passaggi** da Impostazioni, e chiedi di farlo a ogni collaboratore.

---

## 11. Aggiornamenti

Prima un backup, poi l'aggiornamento:

```bash
cd ~/StudioEMVAS
bash deploy/backup.sh
git pull
docker compose up -d --build
```

Se dopo l'aggiornamento l'applicazione non riparte, i casi e i rimedi sono descritti in
[`INSTALLAZIONE.md`](INSTALLAZIONE.md), punto 11: valgono anche qui, con la cartella `~/StudioEMVAS`
al posto di `/opt/studio-emvas`.

Dopo un aggiornamento di macOS o di Docker Desktop rilancia `bash ~/StudioEMVAS/deploy/verifica.sh`.

---

## 12. Se qualcosa non va

Il primo comando da provare è sempre questo:

```bash
bash ~/StudioEMVAS/deploy/verifica.sh
```

| Sintomo | Che cosa controllare |
| --- | --- |
| Dopo un riavvio non funziona nulla | Guarda lo schermo del Mac. Se è fermo alla richiesta di password dell'avvio, l'accesso automatico non è attivo (punto 2): digitala e riattivalo. Se l'utente è entrato, l'icona della balena deve comparire nella barra dei menu: se manca, apri Docker Desktop |
| Il sito non si apre da fuori, ma `curl -s localhost:3000/api/health` sul Mac risponde `{"ok":true}` | Il tunnel: `cd ~/StudioEMVAS && docker compose logs tunnel --tail 30`. Controlla il token nel `.env` e lo stato del tunnel nel pannello di Cloudflare |
| Al punto 7 il pulsante **Continue** resta spento | Il token è di un altro tunnel: rilancia `configura.sh`, alla domanda sul token rispondi `n`, copialo dalla pagina aperta, poi `docker compose up -d` |
| Pagina di errore di Cloudflare (502 o 1033) | L'applicazione è ferma (`docker compose ps`) oppure la route del tunnel non punta a `http://app:3000` |
| Pagina di errore dell'applicazione | `docker compose logs app --tail 100`: il messaggio in fondo indica la causa |
| Il backup notturno non è partito | Il Mac era in stop o l'utente era uscito. Leggi `~/Library/Logs/StudioEMVAS/backup.log` e rilancia `prepara-mac.sh --prova` |
| Nel registro del backup compare «Operation not permitted» | macOS ha negato un permesso: Impostazioni di Sistema, Privacy e sicurezza, File e cartelle, e consenti a `bash` la voce indicata |
| La seconda copia sul NAS è in errore | Il NAS è acceso? Nel Finder la cartella `BackupStudio` si apre? Se no, ricollegala (punto 8) |
| Un file non si carica | Attraverso Cloudflare ogni file può pesare al massimo 90 MB; il limite normale è 25 MB (`MAX_UPLOAD_MB`) |

### Telefono perso con la verifica in due passaggi attiva

Per lo studio la verifica in due passaggi è obbligatoria: chi perde il telefono entra con un codice di recupero, oppure
un amministratore gliela azzera da **Team** e al prossimo accesso la riconfigura. Vale quanto scritto in
[`INSTALLAZIONE.md`](INSTALLAZIONE.md), punto 12. Se a non poter entrare è l'unico amministratore, dal Mac:

```bash
cd ~/StudioEMVAS && docker compose exec app npx tsx scripts/azzera-2fa.ts nome@studio.it
```

Dopo l'azzeramento si entra con la password e si collega di nuovo l'app. Le due protezioni dell'accesso si possono
spegnere dal file `.env` (poi `docker compose up -d`): `DUE_PASSAGGI_STAFF=facoltativi` toglie l'obbligo,
`ACCESSO_ANTIROBOT=spento` toglie la casella «Non sono un robot». Senza quelle righe sono attive tutte e due.

---

## Limiti da conoscere

- **Cloudflare vede passare il traffico.** I dati restano sul tuo Mac, ma quando qualcuno usa
  l'applicazione da fuori le pagine attraversano i server di Cloudflare, che gestisce il collegamento
  HTTPS. È un fornitore da valutare con chi ti segue per la privacy (di norma va indicato tra i
  responsabili del trattamento). L'alternativa senza intermediari richiede un indirizzo IP pubblico
  fisso e l'apertura di due porte sul router.
- **Se cade la linea internet dello studio** l'applicazione non è raggiungibile da nessuno finché non
  torna, nemmeno dai computer dello studio. I dati non corrono rischi.
- **Il disco non è protetto dalla password.** È il prezzo del riavvio senza nessuno alla tastiera
  (punto 2): in caso di furto la protezione è affidata alla stanza chiusa a chiave, a «Dov'è» e alla
  schermata di blocco. Chi preferisce la protezione piena sceglie il disco cifrato, e allora dopo ogni
  riavvio serve una persona che digiti la password.
- **Uno spegnimento brusco può, raramente, rovinare l'archivio.** Il gruppo di continuità serve a
  evitarlo e il backup notturno a rimediare: nel caso peggiore si perde il lavoro della giornata.
- **File singoli fino a 90 MB.** È il limite di Cloudflare nel piano gratuito; più file scelti
  insieme vengono inviati a gruppi e non hanno questo problema.

---

## Riepilogo dei percorsi

| Cosa | Dove |
| --- | --- |
| Applicazione | `~/StudioEMVAS` |
| Configurazione e segreti | `~/StudioEMVAS/.env` |
| Database | `~/StudioEMVAS/data/emvas.db` |
| Documenti dei clienti | `~/StudioEMVAS/data/uploads` |
| Backup sul Mac | `~/StudioEMVAS-backup` |
| Registro dei backup | `~/Library/Logs/StudioEMVAS/backup.log` |
| Programmazione del backup | `~/Library/LaunchAgents/tax.emvas.studio.backup.plist` |
| Seconda copia | `/Volumes/BackupStudio/studio-emvas` sul NAS |
