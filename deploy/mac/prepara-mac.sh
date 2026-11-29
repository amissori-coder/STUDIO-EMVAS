#!/bin/bash
# Prepara un Mac a ospitare Studio EMVAS: controlla gli strumenti, crea le cartelle e programma il
# backup notturno. Non usa sudo e non cambia impostazioni di sistema.
#
# Uso:   bash deploy/mac/prepara-mac.sh            prepara e programma il backup (ogni notte alle 2:30)
#        bash deploy/mac/prepara-mac.sh --prova    in più esegue subito un backup, come farà di notte
#
# Si può rilanciare quando si vuole: riscrive la programmazione con i percorsi correnti.
set -uo pipefail

APP_DIR="${APP_DIR:-$(cd "$(dirname "$0")/../.." && pwd)}"
# shellcheck source=deploy/comune.sh
source "$APP_DIR/deploy/comune.sh"

if [ "$SISTEMA" != "Darwin" ]; then
  echo "Questo script è per macOS. Su un server Linux usa deploy/prepara-server.sh" >&2
  exit 1
fi

PROBLEMI=0
problema() { printf '  \033[31m✗\033[0m %s\n' "$1"; PROBLEMI=$((PROBLEMI + 1)); }
fatto() { printf '  \033[32m✓\033[0m %s\n' "$1"; }

echo "== 1/3 Strumenti"
if ! command -v docker >/dev/null 2>&1; then
  problema "Docker non trovato: installa Docker Desktop per Mac, aprilo e attendi che sia avviato"
elif ! docker info >/dev/null 2>&1; then
  problema "Docker è installato ma non è in esecuzione: apri l'applicazione Docker Desktop"
else
  fatto "Docker in esecuzione"
fi
for comando in git sqlite3 rsync gzip; do
  if command -v "$comando" >/dev/null 2>&1; then fatto "$comando presente"; else problema "manca $comando: esegui  xcode-select --install"; fi
done

# Le cartelle Documenti, Scrivania e Scaricati sono protette da macOS: un'operazione notturna non può
# leggerle senza un permesso esplicito, e il backup fallirebbe in silenzio.
case "$APP_DIR/" in
  "$HOME/Documents/"*|"$HOME/Desktop/"*|"$HOME/Downloads/"*)
    problema "Studio EMVAS si trova in $APP_DIR, una cartella protetta da macOS: spostalo in $HOME/StudioEMVAS" ;;
esac

if [ "$PROBLEMI" -gt 0 ]; then
  echo
  echo "Risolvi i punti segnati con la croce rossa e rilancia questo script."
  exit 1
fi

echo "== 2/3 Cartelle"
BACKUP="$(cartella_backup)"
REGISTRO="$(registro_backup)"
mkdir -p "$BACKUP" "$(dirname "$REGISTRO")" "$HOME/Library/LaunchAgents"
fatto "Backup in $BACKUP"
fatto "Esito di ogni notte in $REGISTRO"

echo "== 3/3 Backup notturno"
PIANO="$HOME/Library/LaunchAgents/$ETICHETTA_BACKUP.plist"
ORA="${ORA_BACKUP:-2}"
MINUTO="${MINUTO_BACKUP:-30}"
# i percorsi finiscono in un file XML: i caratteri speciali vanno scritti in forma sicura
xml() { printf '%s' "$1" | sed -e 's/&/\&amp;/g' -e 's/</\&lt;/g' -e 's/>/\&gt;/g'; }
cat > "$PIANO" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>$ETICHETTA_BACKUP</string>
  <key>ProgramArguments</key>
  <array>
    <string>/bin/bash</string>
    <string>$(xml "$APP_DIR/deploy/backup.sh")</string>
  </array>
  <key>EnvironmentVariables</key>
  <dict>
    <key>PATH</key>
    <string>/usr/local/bin:/opt/homebrew/bin:$(xml "$HOME/.docker/bin"):/usr/bin:/bin:/usr/sbin:/sbin</string>
    <key>APP_DIR</key>
    <string>$(xml "$APP_DIR")</string>
  </dict>
  <key>StartCalendarInterval</key>
  <dict>
    <key>Hour</key>
    <integer>$ORA</integer>
    <key>Minute</key>
    <integer>$MINUTO</integer>
  </dict>
  <key>StandardOutPath</key>
  <string>$(xml "$REGISTRO")</string>
  <key>StandardErrorPath</key>
  <string>$(xml "$REGISTRO")</string>
</dict>
</plist>
PLIST

DOMINIO_UTENTE="gui/$(id -u)"
launchctl bootout "$DOMINIO_UTENTE/$ETICHETTA_BACKUP" >/dev/null 2>&1 || true
if launchctl bootstrap "$DOMINIO_UTENTE" "$PIANO" 2>/dev/null || launchctl load -w "$PIANO" 2>/dev/null; then
  fatto "Backup programmato ogni notte alle $ORA:$(printf '%02d' "$MINUTO")"
else
  problema "Non sono riuscito ad attivare la programmazione: riprova dopo aver riavviato il Mac"
  exit 1
fi

if [ "${1:-}" = "--prova" ]; then
  echo
  echo "Eseguo subito un backup, nello stesso modo in cui partirà di notte..."
  : > "$REGISTRO"
  launchctl kickstart -k "$DOMINIO_UTENTE/$ETICHETTA_BACKUP" >/dev/null 2>&1 || launchctl start "$ETICHETTA_BACKUP"
  # attende la riga finale del backup (al massimo due minuti)
  for _ in $(seq 1 60); do
    grep -Eq "completato in|TERMINATO CON|non trovato|manca il comando" "$REGISTRO" 2>/dev/null && break
    sleep 2
  done
  echo "----- $REGISTRO"
  cat "$REGISTRO"
  echo "-----"
  if grep -q "completato in" "$REGISTRO"; then
    fatto "Backup di prova riuscito"
  else
    problema "Il backup di prova non è riuscito: leggi le righe qui sopra. Se compare «Operation not permitted», consenti l'accesso a bash in Impostazioni di Sistema, Privacy e sicurezza"
    exit 1
  fi
fi

echo
echo "Fatto. Controlla tutto quando vuoi con:  bash $APP_DIR/deploy/verifica.sh"
