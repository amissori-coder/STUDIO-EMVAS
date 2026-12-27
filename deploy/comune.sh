#!/bin/bash
# Funzioni condivise dagli script di deploy (backup, ripristino, verifica). Si include con
#   source "$(dirname "$0")/comune.sh"
# e richiede che APP_DIR sia già impostata.

# Legge una variabile dal file .env senza eseguirlo (toglie le virgolette).
leggi_env() {
  local chiave="$1"
  [ -f "$APP_DIR/.env" ] || return 1
  sed -n "s/^${chiave}=//p" "$APP_DIR/.env" | tail -1 | sed 's/^"//; s/"$//; s/^'"'"'//; s/'"'"'$//'
}

# imposta CHIAVE valore, nel file $NUOVO (la copia del .env che lo script sta preparando): sostituisce la riga CHIAVE=… (o #CHIAVE=…), oppure la aggiunge in fondo.
imposta() {
  CHIAVE="$1" VALORE="$2" awk '
    BEGIN { k = ENVIRON["CHIAVE"]; v = ENVIRON["VALORE"]; fatto = 0 }
    index($0, k "=") == 1 || index($0, "#" k "=") == 1 { if (!fatto) print k "=" v; fatto = 1; next }
    { print }
    END { if (!fatto) print k "=" v }
  ' "$NUOVO" > "$NUOVO.tmp" && mv "$NUOVO.tmp" "$NUOVO" || { rm -f "$NUOVO" "$NUOVO.tmp"; fermati "Non riesco a scrivere la configurazione."; }
}

# Cartella dei documenti dei clienti, la stessa che docker-compose.yml monta nell'applicazione:
# UPLOADS_PATH (dall'ambiente o dal .env) se impostata, altrimenti data/uploads.
cartella_documenti() {
  local percorso="${UPLOADS_PATH:-}"
  [ -n "$percorso" ] || percorso="$(leggi_env UPLOADS_PATH 2>/dev/null || true)"
  if [ -z "$percorso" ]; then
    echo "$APP_DIR/data/uploads"
  elif [ "${percorso#/}" != "$percorso" ]; then
    echo "$percorso"
  else
    # percorso relativo: in docker-compose è relativo alla cartella dell'applicazione
    echo "$APP_DIR/${percorso#./}"
  fi
}

# plurale 1 documento documenti -> "1 documento";  plurale 3 documento documenti -> "3 documenti"
plurale() {
  if [ "$1" = "1" ]; then echo "1 $2"; else echo "$1 $3"; fi
}

# Durata leggibile a partire da un numero di ore: "5 ore", "1 giorno", "3 settimane", "2 mesi".
durata() {
  local ore="$1"
  if [ "$ore" -lt 1 ]; then echo "meno di un'ora"
  elif [ "$ore" -lt 48 ]; then plurale "$ore" ora ore
  elif [ "$ore" -lt 336 ]; then plurale $((ore / 24)) giorno giorni
  elif [ "$ore" -lt 1440 ]; then plurale $((ore / 168)) settimana settimane
  else plurale $((ore / 720)) mese mesi
  fi
}

# ---------------------------------------------------------------------------------------------------
# Linux (server a noleggio) e macOS (Mac in studio): le differenze stanno tutte qui sotto.
# Gli script devono funzionare anche con il bash 3.2 di macOS: niente array associativi, mapfile, ${x,,}.

# Sistema su cui girano gli script. Si può forzare (SISTEMA=Darwin) per provare i percorsi del Mac.
SISTEMA="${SISTEMA:-$(uname -s 2>/dev/null || echo Linux)}"

# Cartella dei backup: BACKUP_DIR dall'ambiente o dal .env, altrimenti quella consueta del sistema.
cartella_backup() {
  local percorso="${BACKUP_DIR:-}"
  [ -n "$percorso" ] || percorso="$(leggi_env BACKUP_DIR 2>/dev/null || true)"
  if [ -n "$percorso" ]; then echo "$percorso"
  elif [ "$SISTEMA" = "Darwin" ]; then echo "$HOME/StudioEMVAS-backup"
  else echo "/var/backups/studio-emvas"
  fi
}

# File in cui il backup notturno scrive il suo esito.
registro_backup() {
  if [ "$SISTEMA" = "Darwin" ]; then echo "$HOME/Library/Logs/StudioEMVAS/backup.log"
  else echo "/var/log/studio-emvas-backup.log"
  fi
}

# Nome con cui launchd conosce il backup notturno su macOS.
ETICHETTA_BACKUP="tax.emvas.studio.backup"

# Come si avvia Docker, per i messaggi di errore.
come_avviare_docker() {
  if [ "$SISTEMA" = "Darwin" ]; then echo "apri l'applicazione Docker Desktop"; else echo "systemctl start docker"; fi
}

# Numero di righe lette dallo standard input, senza gli spazi che wc aggiunge su macOS.
conta_righe() { wc -l | tr -d ' '; }

# Istante dell'ultima modifica in secondi, e permessi in ottale: stat di Linux, poi quello di macOS.
modificato_il() { stat -c %Y "$1" 2>/dev/null || stat -f %m "$1" 2>/dev/null; }
permessi_di() { stat -c '%a' "$1" 2>/dev/null || stat -f '%Lp' "$1" 2>/dev/null; }

# Ore trascorse dall'ultima modifica di un file.
ore_da_modifica() {
  local quando
  quando="$(modificato_il "$1")"
  [ -n "$quando" ] || { echo 0; return 1; }
  echo $(( ( $(date +%s) - quando ) / 3600 ))
}

# Percentuale usata e spazio libero del disco che contiene un percorso. «df -P» è uguale su Linux e
# macOS; la colonna si cerca dal simbolo % perché il nome di una condivisione di rete può avere spazi.
disco_usato() {
  df -Pk "$1" 2>/dev/null | awk 'NR > 1 { for (i = 2; i <= NF; i++) if ($i ~ /^[0-9]+%$/) { sub("%", "", $i); print $i; exit } }'
}
disco_libero() {
  df -Pk "$1" 2>/dev/null | awk 'NR > 1 { for (i = 2; i <= NF; i++) if ($i ~ /^[0-9]+%$/) { kb = $(i - 1); if (kb >= 1048576) printf "%.0f GB", kb / 1048576; else printf "%.0f MB", kb / 1024; exit } }'
}

# Vero se il percorso è il punto in cui è montato un disco o una condivisione di rete.
e_montato() {
  local p="${1%/}"
  [ -n "$p" ] || p="/"
  [ -d "$p" ] || return 1
  if command -v mountpoint >/dev/null 2>&1; then
    mountpoint -q "$p"
    return $?
  fi
  [ "$(df -P "$p" 2>/dev/null | awk 'NR > 1 { for (i = 2; i <= NF; i++) if ($i ~ /^[0-9]+%$/) { s = $(i + 1); for (j = i + 2; j <= NF; j++) s = s " " $j; print s; exit } }')" = "$p" ]
}

# Vero se il servizio «app» di Docker Compose è in esecuzione.
app_in_esecuzione() {
  (cd "$APP_DIR" && docker compose ps --services --filter status=running 2>/dev/null | grep -qx app)
}
