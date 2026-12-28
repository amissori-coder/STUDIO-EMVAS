#!/bin/bash
# Verifica lo stato di un'installazione di Studio EMVAS.
# Uso, dal server o dal Mac che la ospita:  bash deploy/verifica.sh
# Non modifica nulla: esegue solo controlli e stampa un riepilogo.

# Volutamente senza "set -e": i controlli devono proseguire anche quando uno fallisce.
set -uo pipefail

APP_DIR="${APP_DIR:-$(cd "$(dirname "$0")/.." && pwd)}"

BUONI=0
PROBLEMI=0
AVVISI=0

ok()      { printf '  \033[32m✓\033[0m %s\n' "$1"; BUONI=$((BUONI + 1)); }
errore()  { printf '  \033[31m✗\033[0m %s\n' "$1"; PROBLEMI=$((PROBLEMI + 1)); }
avviso()  { printf '  \033[33m!\033[0m %s\n' "$1"; AVVISI=$((AVVISI + 1)); }
nota()    { printf '    %s\n' "$1"; }
titolo()  { printf '\n\033[1m%s\033[0m\n' "$1"; }

# leggi_env, cartella_documenti, plurale, durata
# shellcheck source=deploy/comune.sh
source "$(dirname "$0")/comune.sh"

BACKUP_DIR="$(cartella_backup)"
REGISTRO="$(registro_backup)"
# Con Cloudflare Tunnel (COMPOSE_FILE=docker-compose.tunnel.yml nel .env) non c'è Caddy: l'accesso da
# internet passa dal servizio «tunnel», senza porte aperte e con il certificato gestito da Cloudflare.
TUNNEL=0
case "$(leggi_env COMPOSE_FILE 2>/dev/null)" in *tunnel*) TUNNEL=1 ;; esac
SERVIZIO_PUBBLICO=proxy
[ "$TUNNEL" = "1" ] && SERVIZIO_PUBBLICO=tunnel

printf '\033[1mVerifica di Studio EMVAS\033[0m  (%s)\n' "$(date '+%d/%m/%Y %H:%M')"

# ---------------------------------------------------------------------------
titolo "1. Sistema"

if command -v docker >/dev/null 2>&1; then
  ok "Docker installato: $(docker --version | cut -d, -f1)"
  if docker compose version >/dev/null 2>&1; then
    ok "Docker Compose disponibile"
  else
    errore "Docker Compose non disponibile: aggiorna Docker"
  fi
  if docker info >/dev/null 2>&1; then
    ok "Docker in esecuzione"
  else
    errore "Docker non è in esecuzione: $(come_avviare_docker)"
  fi
elif [ "$SISTEMA" = "Darwin" ]; then
  errore "Docker non installato: scarica Docker Desktop per Mac e aprilo"
else
  errore "Docker non installato: esegui  bash $APP_DIR/deploy/prepara-server.sh"
fi

if [ "$SISTEMA" = "Darwin" ]; then
  # Un Mac che fa da server: mai in stop, riaccensione da solo dopo un blackout. Dopo un riavvio può
  # ripartire in due modi (docs/INSTALLAZIONE-MAC.md, punto 2): con l'accesso automatico riparte da
  # solo ma il disco non è protetto dalla password; con il disco cifrato qualcuno deve digitarla.
  # Le due cose insieme non esistono: con FileVault attivo macOS non permette l'accesso automatico.
  ACCESSO_AUTOMATICO=""
  # (il percorso si può forzare, come SISTEMA, per provare questi controlli fuori da un Mac)
  PREFERENZE_ACCESSO="${PREFERENZE_ACCESSO:-/Library/Preferences/com.apple.loginwindow.plist}"
  if [ -r "$PREFERENZE_ACCESSO" ]; then
    ACCESSO_AUTOMATICO="$(defaults read "${PREFERENZE_ACCESSO%.plist}" autoLoginUser 2>/dev/null || true)"
  fi
  IO="$(id -un 2>/dev/null || true)"
  case "$(fdesetup status 2>/dev/null)" in
    *"FileVault is On"*)
      ok "Disco cifrato (FileVault attivo)"
      nota "Dopo un riavvio l'applicazione riparte solo quando qualcuno digita la password sul Mac"
      ;;
    *"FileVault is Off"*)
      if [ -n "$ACCESSO_AUTOMATICO" ] && [ "$ACCESSO_AUTOMATICO" = "$IO" ]; then
        ok "Riavvio senza password: accesso automatico dell'utente $ACCESSO_AUTOMATICO"
        nota "Il disco non è protetto dalla password: Mac sotto chiave e «Dov'è» attivo (guida, punto 2)"
        # Lo schermo deve bloccarsi da solo poco dopo l'accesso: altrimenti chi passa trova il Mac aperto.
        case "$(sysadminctl -screenLock status 2>&1 || true)" in
          *"screenLock is off"*) avviso "Lo schermo non chiede la password: Impostazioni di Sistema, Schermata di blocco, richiedila «Immediatamente»" ;;
          *"immediate"*) ok "Lo schermo bloccato chiede subito la password" ;;
        esac
      elif [ -n "$ACCESSO_AUTOMATICO" ]; then
        avviso "L'accesso automatico è dell'utente $ACCESSO_AUTOMATICO, ma l'applicazione riparte solo con l'utente $IO: cambialo in Utenti e gruppi"
      elif [ ! -r "$PREFERENZE_ACCESSO" ]; then
        avviso "Il disco non è cifrato e non riesco a leggere se l'accesso automatico è attivo: controlla in Utenti e gruppi (guida, punto 2)"
      else
        avviso "Né accesso automatico né disco cifrato: dopo un riavvio serve la password e il disco non è protetto. Scegli uno dei due modi (guida, punto 2)"
      fi
      ;;
    *) nota "Stato di FileVault non leggibile" ;;
  esac
  ENERGIA="$(pmset -g 2>/dev/null)"
  if [ -n "$ENERGIA" ]; then
    STOP="$(echo "$ENERGIA" | awk '$1 == "sleep" { print $2; exit }')"
    RIAVVIO="$(echo "$ENERGIA" | awk '$1 == "autorestart" { print $2; exit }')"
    if [ "$STOP" = "0" ]; then ok "Il Mac non va mai in stop"; else avviso "Il Mac può andare in stop: sudo pmset -a sleep 0"; fi
    if [ "$RIAVVIO" = "1" ]; then ok "Riaccensione automatica dopo un'interruzione di corrente"; else avviso "Dopo un blackout il Mac non si riaccende da solo: sudo pmset -a autorestart 1"; fi
  else
    nota "Impostazioni di risparmio energia non leggibili"
  fi
elif command -v ufw >/dev/null 2>&1 && ufw status 2>/dev/null | head -1 | grep -q "active"; then
  ok "Firewall attivo"
  if [ "$TUNNEL" != "1" ]; then
    for porta in 80 443; do
      ufw status 2>/dev/null | grep -q "^$porta" || avviso "La porta $porta non risulta aperta nel firewall"
    done
  fi
else
  avviso "Firewall non attivo: ufw allow OpenSSH && ufw allow 80/tcp && ufw allow 443/tcp && ufw enable"
fi

for comando in sqlite3 rsync git; do
  if ! command -v "$comando" >/dev/null 2>&1; then
    if [ "$SISTEMA" = "Darwin" ]; then avviso "Manca il comando $comando: xcode-select --install"; else avviso "Manca il comando $comando: apt-get install -y $comando"; fi
  fi
done

# ---------------------------------------------------------------------------
titolo "2. Configurazione"

if [ -f "$APP_DIR/.env" ]; then
  ok "File di configurazione presente"
  PERMESSI="$(permessi_di "$APP_DIR/.env")"
  if [ "$PERMESSI" = "600" ]; then
    ok "Permessi del file .env corretti"
  else
    avviso "Il file .env ha permessi $PERMESSI: proteggi i segreti con  chmod 600 $APP_DIR/.env"
  fi

  DOMINIO="$(leggi_env DOMINIO)"
  APP_URL="$(leggi_env APP_URL)"
  SEGRETO="$(leggi_env SESSION_SECRET)"
  UPLOADS="$(leggi_env UPLOADS_PATH)"

  [ -n "${DOMINIO:-}" ] && ok "Dominio: $DOMINIO" || errore "DOMINIO non impostato nel file .env"
  if [ "$TUNNEL" = "1" ]; then
    if [ -n "$(leggi_env TUNNEL_TOKEN)" ]; then
      ok "Tunnel Cloudflare configurato"
    else
      errore "TUNNEL_TOKEN non impostato nel file .env: lo fornisce Cloudflare alla creazione del tunnel"
    fi
    # Cloudflare (piano gratuito) rifiuta le richieste oltre i 100 MB e un file non si può spezzare:
    # l'applicazione applica comunque 90 MB, ma chi legge il .env deve saperlo.
    MAX_MB="$(leggi_env MAX_UPLOAD_MB)"
    case "${MAX_MB:-25}" in
      *[!0-9]*) ;;
      *) if [ "${MAX_MB:-25}" -gt 90 ]; then avviso "MAX_UPLOAD_MB=$MAX_MB, ma attraverso Cloudflare un file oltre i 90 MB non passa: il limite applicato è 90 MB"; fi ;;
    esac
  fi

  if [ -n "${APP_URL:-}" ]; then
    case "$APP_URL" in
      https://*) ok "Indirizzo pubblico: $APP_URL" ;;
      *) avviso "APP_URL non usa https: le notifiche push e i cookie sicuri non funzioneranno" ;;
    esac
    if [ -n "${DOMINIO:-}" ] && [ "$APP_URL" != "https://$DOMINIO" ]; then
      avviso "APP_URL e DOMINIO non coincidono: atteso https://$DOMINIO"
    fi
  else
    errore "APP_URL non impostato nel file .env"
  fi

  if [ -z "${SEGRETO:-}" ]; then
    errore "SESSION_SECRET non impostato: generane uno con  openssl rand -base64 32"
  elif [ "${#SEGRETO}" -lt 32 ]; then
    errore "SESSION_SECRET troppo corto (${#SEGRETO} caratteri, minimo 32)"
  else
    ok "Segreto delle sessioni impostato"
  fi

  # Ogni funzione facoltativa ha bisogno di DUE valori: con uno solo sembra configurata e non funziona.
  for coppia in "Collegamento a Gmail:GOOGLE_CLIENT_ID:GOOGLE_CLIENT_SECRET" \
                "Notifiche push:NEXT_PUBLIC_VAPID_PUBLIC_KEY:VAPID_PRIVATE_KEY" \
                "Notifiche via email:SMTP_HOST:SMTP_FROM"; do
    IFS=: read -r etichetta prima seconda <<< "$coppia"
    v1="$(leggi_env "$prima")"; v2="$(leggi_env "$seconda")"
    if [ -n "${v1:-}" ] && [ -n "${v2:-}" ]; then
      ok "$etichetta configurato"
    elif [ -n "${v1:-}" ] || [ -n "${v2:-}" ]; then
      errore "$etichetta configurato a metà: servono sia $prima sia $seconda nel file .env"
    else
      nota "$etichetta non configurato (facoltativo)"
    fi
  done
else
  errore "Manca $APP_DIR/.env: copialo da .env.example e compilalo"
  DOMINIO=""; UPLOADS=""
fi

# ---------------------------------------------------------------------------
titolo "3. Applicazione"

if [ -f "$APP_DIR/docker-compose.yml" ] && command -v docker >/dev/null 2>&1; then
  ATTIVI="$(cd "$APP_DIR" && docker compose ps --services --filter status=running 2>/dev/null)"
  for servizio in app "$SERVIZIO_PUBBLICO"; do
    if echo "$ATTIVI" | grep -qx "$servizio"; then
      ok "Servizio $servizio in esecuzione"
    else
      errore "Servizio $servizio non in esecuzione: cd $APP_DIR && docker compose up -d"
    fi
  done

  RISPOSTA="$(curl -s --max-time 10 http://127.0.0.1:3000/api/health 2>/dev/null)"
  if echo "$RISPOSTA" | grep -q '"ok":true'; then
    ok "L'applicazione risponde correttamente sul server"
  else
    errore "L'applicazione non risponde: cd $APP_DIR && docker compose logs app --tail 50"
  fi
else
  errore "Progetto non trovato in $APP_DIR"
fi

# ---------------------------------------------------------------------------
titolo "4. Accesso da internet"

if [ -n "${DOMINIO:-}" ]; then
  if [ "$TUNNEL" = "1" ]; then
    nota "Accesso attraverso Cloudflare Tunnel: nessuna porta aperta, certificato gestito da Cloudflare"
  elif command -v getent >/dev/null 2>&1; then
    IP_DOMINIO="$(getent hosts "$DOMINIO" 2>/dev/null | awk '{print $1}' | head -1)"
    IP_SERVER="$(curl -s --max-time 10 https://api.ipify.org 2>/dev/null)"
    if [ -z "$IP_DOMINIO" ]; then
      errore "Il nome $DOMINIO non si risolve: controlla il record DNS di tipo A"
    elif [ -n "$IP_SERVER" ] && [ "$IP_DOMINIO" != "$IP_SERVER" ]; then
      avviso "Il nome $DOMINIO punta a $IP_DOMINIO ma il server è $IP_SERVER"
    else
      ok "Il nome $DOMINIO punta a questo server"
    fi
  fi

  CODICE="$(curl -s -o /dev/null -w '%{http_code}' --max-time 15 "https://$DOMINIO/api/health" 2>/dev/null)"
  if [ "$CODICE" = "200" ]; then
    ok "Il sito risponde in HTTPS"
  else
    errore "Il sito in HTTPS risponde $CODICE: cd $APP_DIR && docker compose logs $SERVIZIO_PUBBLICO --tail 50"
  fi

  if [ "$TUNNEL" != "1" ]; then
    LIMITE=""
    command -v timeout >/dev/null 2>&1 && LIMITE="timeout 12"
    SCADENZA="$(echo | $LIMITE openssl s_client -servername "$DOMINIO" -connect "$DOMINIO:443" 2>/dev/null | openssl x509 -noout -enddate 2>/dev/null | cut -d= -f2)"
    if [ -n "$SCADENZA" ]; then
      # date di Linux, poi quello di macOS
      FINE="$(date -d "$SCADENZA" +%s 2>/dev/null || date -j -f '%b %e %T %Y %Z' "$SCADENZA" +%s 2>/dev/null || echo 0)"
      GIORNI=$(( ( FINE - $(date +%s) ) / 86400 ))
      if [ "$GIORNI" -gt 20 ]; then
        ok "Certificato HTTPS valido ancora $GIORNI giorni"
      elif [ "$GIORNI" -gt 0 ]; then
        avviso "Certificato HTTPS in scadenza tra $GIORNI giorni: il rinnovo è automatico, ricontrolla domani"
      else
        errore "Certificato HTTPS scaduto o non leggibile"
      fi
    else
      avviso "Non sono riuscito a leggere il certificato HTTPS"
    fi
  fi
else
  nota "Nessun dominio configurato: controllo saltato"
fi

# ---------------------------------------------------------------------------
titolo "5. Spazio e dati"

CARTELLA_DOCUMENTI="$(cartella_documenti)"
DOCUMENTI_REGISTRATI=""
if [ -f "$APP_DIR/data/emvas.db" ] && command -v sqlite3 >/dev/null 2>&1; then
  DOCUMENTI_REGISTRATI="$(sqlite3 "$APP_DIR/data/emvas.db" 'SELECT count(*) FROM Document;' 2>/dev/null)"
fi

if [ -n "${UPLOADS:-}" ]; then
  if e_montato "$UPLOADS"; then
    ok "Disco dei documenti montato su $UPLOADS"
  else
    errore "$UPLOADS non è un disco montato: i documenti finirebbero sul disco di sistema"
  fi
else
  nota "Documenti sul disco di sistema (UPLOADS_PATH non impostato)"
fi

if [ -d "$CARTELLA_DOCUMENTI" ]; then
  FILE_DOCUMENTI="$(find "$CARTELLA_DOCUMENTI" -type f 2>/dev/null | conta_righe)"
  if [ -n "$DOCUMENTI_REGISTRATI" ] && [ "$DOCUMENTI_REGISTRATI" -gt 0 ] && [ "$FILE_DOCUMENTI" -eq 0 ]; then
    errore "La cartella dei documenti $CARTELLA_DOCUMENTI è vuota ma l'archivio ne registra $DOCUMENTI_REGISTRATI: il disco è montato?"
  else
    ok "Cartella dei documenti: $(plurale "$FILE_DOCUMENTI" file file) in $CARTELLA_DOCUMENTI"
  fi
else
  errore "La cartella dei documenti $CARTELLA_DOCUMENTI non esiste: i clienti non possono caricare nulla"
fi

for percorso in "$APP_DIR/data" "$CARTELLA_DOCUMENTI" "$BACKUP_DIR"; do
  [ -d "$percorso" ] || continue
  USATO="$(disco_usato "$percorso")"
  LIBERO="$(disco_libero "$percorso")"
  [ -n "$USATO" ] || continue
  if [ "$USATO" -ge 90 ]; then
    errore "Disco di $percorso pieno al $USATO% (liberi $LIBERO): amplia subito lo spazio"
  elif [ "$USATO" -ge 80 ]; then
    avviso "Disco di $percorso pieno al $USATO% (liberi $LIBERO): pianifica un ampliamento"
  else
    ok "Spazio su $percorso: $USATO% usato, $LIBERO liberi"
  fi
done

if [ -f "$APP_DIR/data/emvas.db" ]; then
  DIM="$(du -h "$APP_DIR/data/emvas.db" | cut -f1)"
  if command -v sqlite3 >/dev/null 2>&1 && [ "$(sqlite3 "$APP_DIR/data/emvas.db" 'PRAGMA quick_check;' 2>/dev/null)" = "ok" ]; then
    CLIENTI="$(sqlite3 "$APP_DIR/data/emvas.db" 'SELECT count(*) FROM Client;' 2>/dev/null)"
    UTENTI="$(sqlite3 "$APP_DIR/data/emvas.db" 'SELECT count(*) FROM User;' 2>/dev/null)"
    ok "Database integro ($DIM, ${CLIENTI:-0} clienti, ${UTENTI:-0} utenti)"
  else
    avviso "Database presente ($DIM) ma non verificabile"
  fi
else
  errore "Database non trovato in $APP_DIR/data/emvas.db"
fi

# ---------------------------------------------------------------------------
titolo "6. Backup"

if [ "$SISTEMA" = "Darwin" ]; then
  PIANO="$HOME/Library/LaunchAgents/$ETICHETTA_BACKUP.plist"
  # si chiede a macOS dell'attività per nome. Scorrere l'elenco intero con «grep -q» non va: trovata la riga grep
  # smette di leggere, launchctl viene interrotto e, con pipefail, il controllo risulta fallito anche se il backup è attivo
  if [ -f "$PIANO" ] && { launchctl print "gui/$(id -u)/$ETICHETTA_BACKUP" >/dev/null 2>&1 || launchctl list "$ETICHETTA_BACKUP" >/dev/null 2>&1; }; then
    ok "Backup notturno programmato"
  elif [ -f "$PIANO" ]; then
    avviso "Backup notturno programmato ma non attivo: esegui  bash $APP_DIR/deploy/mac/prepara-mac.sh"
  else
    errore "Backup notturno non programmato: esegui  bash $APP_DIR/deploy/mac/prepara-mac.sh"
  fi
elif [ -f /etc/cron.d/studio-emvas-backup ]; then
  ok "Backup notturno programmato"
else
  errore "Backup notturno non programmato: esegui  bash $APP_DIR/deploy/prepara-server.sh"
fi

ULTIMO="$(ls -1t "$BACKUP_DIR"/database/*.db.gz 2>/dev/null | head -1)"
if [ -n "$ULTIMO" ]; then
  ETA="$(ore_da_modifica "$ULTIMO")"
  if ! gzip -t "$ULTIMO" 2>/dev/null; then
    errore "L'ultima copia del database ($(basename "$ULTIMO")) è danneggiata: controlla $REGISTRO"
  elif [ "$ETA" -le 30 ]; then
    ok "Ultimo backup del database: $(durata "$ETA") fa ($(basename "$ULTIMO"))"
  elif [ "$ETA" -le 48 ]; then
    avviso "Ultimo backup del database: $(durata "$ETA") fa. Stanotte non è partito? Controlla $REGISTRO"
  else
    errore "Il backup del database è fermo da $(durata "$ETA"): controlla $REGISTRO"
  fi
  NUMERO="$(ls -1 "$BACKUP_DIR"/database/*.db.gz 2>/dev/null | conta_righe)"
  nota "Copie del database conservate: $NUMERO"
else
  avviso "Nessun backup ancora eseguito: provalo ora con  $APP_DIR/deploy/backup.sh"
fi

# Documenti: lo stato lo scrive backup.sh dopo aver confrontato la cartella con l'archivio.
STATO_DOCUMENTI="$BACKUP_DIR/stato-documenti.txt"
NELLO_SPECCHIO="$(find "$BACKUP_DIR/documenti" -type f 2>/dev/null | conta_righe)"
if [ -f "$STATO_DOCUMENTI" ]; then
  ESITO="$(sed -n 's/^esito=//p' "$STATO_DOCUMENTI")"
  MANCANTI="$(sed -n 's/^mancanti=//p' "$STATO_DOCUMENTI")"
  ETA_DOC="$(ore_da_modifica "$STATO_DOCUMENTI")"
  ULTIMO_COMPLETO="$(sed -n 's/^ultimo_completo=//p' "$STATO_DOCUMENTI")"
  if [ "$ESITO" = "errore" ]; then
    errore "L'ultimo backup dei documenti NON è riuscito (ultimo completo: ${ULTIMO_COMPLETO:-mai}): controlla $REGISTRO"
  elif [ "$ESITO" != "completo" ]; then
    errore "L'ultimo backup dei documenti è incompleto: $(plurale "${MANCANTI:-?}" "documento registrato mancava" "documenti registrati mancavano") nella cartella"
  elif [ "$ETA_DOC" -gt 48 ]; then
    errore "Il backup dei documenti è fermo da $(durata "$ETA_DOC"): controlla $REGISTRO"
  else
    ok "Backup dei documenti completo: $(plurale "$NELLO_SPECCHIO" file file) nello specchio, $(durata "$ETA_DOC") fa"
  fi
elif [ -n "$DOCUMENTI_REGISTRATI" ] && [ "$DOCUMENTI_REGISTRATI" -gt 0 ]; then
  errore "Nessun backup dei documenti risulta riuscito, ma l'archivio ne registra $DOCUMENTI_REGISTRATI: esegui  $APP_DIR/deploy/backup.sh  e leggi l'esito"
fi

# Seconda copia sul NAS: lo stato lo scrive backup.sh quando COPIA_NAS è impostato.
STATO_NAS="$BACKUP_DIR/stato-nas.txt"
if [ -f "$STATO_NAS" ]; then
  ESITO_NAS="$(sed -n 's/^esito=//p' "$STATO_NAS")"
  ETA_NAS="$(ore_da_modifica "$STATO_NAS")"
  if [ "$ESITO_NAS" != "completo" ]; then
    errore "La seconda copia sul NAS NON è riuscita (ultima completa: $(sed -n 's/^ultimo_completo=//p' "$STATO_NAS")): il NAS è acceso e collegato? Controlla $REGISTRO"
  elif [ "$ETA_NAS" -gt 48 ]; then
    errore "La seconda copia sul NAS è ferma da $(durata "$ETA_NAS"): controlla $REGISTRO"
  else
    ok "Seconda copia sul NAS aggiornata $(durata "$ETA_NAS") fa"
  fi
elif [ -n "$(leggi_env COPIA_NAS 2>/dev/null)" ]; then
  avviso "Seconda copia sul NAS configurata ma mai eseguita: provala ora con  $APP_DIR/deploy/backup.sh"
elif [ "$SISTEMA" = "Darwin" ]; then
  avviso "Nessuna seconda copia sul NAS: i backup stanno solo su questo Mac. Imposta COPIA_NAS nel file .env"
fi

# ---------------------------------------------------------------------------
printf '\n\033[1mRiepilogo\033[0m\n'
printf '  %s, %s, %s\n' "$(plurale "$BUONI" "controllo superato" "controlli superati")" "$(plurale "$AVVISI" avviso avvisi)" "$(plurale "$PROBLEMI" problema problemi)"
if [ "$PROBLEMI" -gt 0 ]; then
  printf '\n  Risolvi prima i punti contrassegnati con la croce rossa.\n'
  exit 1
fi
if [ "$AVVISI" -gt 0 ]; then
  printf '\n  Tutto funziona. Gli avvisi non bloccano nulla ma conviene sistemarli.\n'
  exit 0
fi
printf '\n  Installazione completa e in salute.\n'
exit 0
