#!/bin/bash
# Backup notturno di Studio EMVAS: copia coerente del database SQLite e specchio dei documenti.
# Uso: deploy/backup.sh [cartella-destinazione]
# Lo programmano deploy/prepara-server.sh (Linux, cron) e deploy/mac/prepara-mac.sh (macOS, launchd).
#
# Se qualcosa non va a buon fine lo script termina con un codice di errore, ma SOLO DOPO aver comunque
# eseguito la copia del database, la pulizia delle copie vecchie e il controllo dello spazio: un problema
# sui documenti non deve far accumulare copie del database fino a riempire il disco.
set -uo pipefail

APP_DIR="${APP_DIR:-$(cd "$(dirname "$0")/.." && pwd)}"
# shellcheck source=deploy/comune.sh
source "$(dirname "$0")/comune.sh"

DEST="${1:-$(cartella_backup)}"
GIORNI_DA_CONSERVARE="${GIORNI_DA_CONSERVARE:-30}"
DATA_DIR="$APP_DIR/data"
DB="$DATA_DIR/emvas.db"
STAMP="$(date +%Y%m%d-%H%M)"
ERRORI=0

errore_backup() {
  echo "[backup] ERRORE: $1" >&2
  ERRORI=$((ERRORI + 1))
}

for comando in sqlite3 rsync gzip; do
  if ! command -v "$comando" >/dev/null 2>&1; then
    if [ "$SISTEMA" = "Darwin" ]; then
      echo "[backup] manca il comando $comando: installa gli strumenti di Apple con  xcode-select --install" >&2
    else
      echo "[backup] manca il comando $comando: installalo con  apt-get install -y sqlite3 rsync" >&2
    fi
    exit 1
  fi
done

if [ ! -f "$DB" ]; then
  echo "[backup] database non trovato in $DB" >&2
  exit 1
fi
mkdir -p "$DEST/database" "$DEST/documenti"

# --- 1. Database ----------------------------------------------------------------------------------
# La copia deve essere integra anche mentre l'applicazione sta scrivendo: copiare il file con cp può
# salvare un database corrotto.
# - Linux: «sqlite3 .backup» dal server, che vede gli stessi blocchi dell'applicazione.
# - macOS: l'applicazione gira nella macchina virtuale di Docker e i suoi blocchi sul file NON sono
#   visibili al Mac. La copia la fa quindi l'applicazione stessa (scripts/copia-database.ts). Se
#   l'applicazione è ferma nessuno scrive, e la copia diretta torna sicura.
METODO_COPIA="${METODO_COPIA:-}"
if [ -z "$METODO_COPIA" ]; then
  if [ "$SISTEMA" = "Darwin" ]; then METODO_COPIA="applicazione"; else METODO_COPIA="sqlite"; fi
fi

copia_database() {
  local destinazione="$1" nome
  if [ "$METODO_COPIA" = "applicazione" ] && app_in_esecuzione; then
    nome="$(basename "$destinazione")"
    mkdir -p "$DATA_DIR/copie"
    rm -f "$DATA_DIR/copie/$nome"
    if (cd "$APP_DIR" && docker compose exec -T app npx tsx scripts/copia-database.ts "/app/data/copie/$nome") \
      && mv "$DATA_DIR/copie/$nome" "$destinazione"; then
      return 0
    fi
    rm -f "$DATA_DIR/copie/$nome"
    return 1
  fi
  sqlite3 "$DB" ".backup '$destinazione'"
}

COPIA="$DEST/database/emvas-$STAMP.db"
# I documenti si confrontano con l'elenco letto dalla copia appena fatta, che è ferma e integra;
# senza copia si ripiega sul database in uso.
DB_ELENCO="$DB"
COPIA_RIUSCITA=0
if copia_database "$COPIA"; then
  COPIA_RIUSCITA=1
  DB_ELENCO="$COPIA"
else
  rm -f "$COPIA"
  errore_backup "la copia del database non è riuscita"
fi

ELENCO="$(mktemp "${TMPDIR:-/tmp}/emvas-backup.XXXXXX")"
trap 'rm -f "$ELENCO"' EXIT
REGISTRATI="$(sqlite3 "$DB_ELENCO" 'SELECT COUNT(*) FROM Document;' 2>/dev/null || echo "?")"
sqlite3 "$DB_ELENCO" 'SELECT storagePath FROM Document;' > "$ELENCO" 2>/dev/null || REGISTRATI="?"

if [ "$COPIA_RIUSCITA" = "1" ]; then
  if gzip -f "$COPIA" && gzip -t "$COPIA.gz"; then
    echo "[backup] database copiato in $(basename "$COPIA").gz"
  else
    rm -f "$COPIA" "$COPIA.gz"
    COPIA_RIUSCITA=0
    errore_backup "la copia del database non è riuscita"
  fi
fi

# --- 2. Documenti ---------------------------------------------------------------------------------
# L'origine è la stessa cartella che l'applicazione usa (UPLOADS_PATH quando i documenti stanno su un
# disco separato). Prima di sincronizzare si confronta con i documenti registrati nel database:
# uno specchio sincronizzato con "--delete" da una cartella sbagliata o da un disco non montato
# verrebbe svuotato proprio nella notte in cui serve.
ORIGINE="$(cartella_documenti)"
STATO="$DEST/stato-documenti.txt"
ESITO_DOC="errore"
MANCANTI="?"

if [ "$REGISTRATI" = "?" ]; then
  errore_backup "non è stato possibile leggere l'elenco dei documenti dal database: specchio non aggiornato"
elif [ ! -d "$ORIGINE" ]; then
  if [ "$REGISTRATI" -gt 0 ]; then
    errore_backup "la cartella dei documenti $ORIGINE non esiste (disco non montato o UPLOADS_PATH sbagliato). Lo specchio è rimasto com'era all'ultimo backup riuscito."
  else
    echo "[backup] nessun documento registrato: niente da copiare"
    ESITO_DOC="completo"; MANCANTI=0
  fi
else
  MANCANTI=0
  while IFS= read -r percorso; do
    [ -z "$percorso" ] && continue
    [ -f "$ORIGINE/$percorso" ] || MANCANTI=$((MANCANTI + 1))
  done < "$ELENCO"

  if [ "$REGISTRATI" -gt 0 ] && [ "$MANCANTI" -eq "$REGISTRATI" ]; then
    errore_backup "nessuno dei $(plurale "$REGISTRATI" "documento registrato" "documenti registrati") si trova in $ORIGINE (disco non montato o UPLOADS_PATH sbagliato). Lo specchio è rimasto com'era all'ultimo backup riuscito."
  elif [ "$MANCANTI" -gt 0 ]; then
    # Si copia quello che c'è, ma senza cancellare nulla dallo specchio: i file che mancano
    # nell'origine potrebbero esistere solo lì.
    rsync -a "$ORIGINE/" "$DEST/documenti/" && ESITO_DOC="parziale"
    errore_backup "$(plurale "$MANCANTI" "documento registrato non si trova" "documenti registrati non si trovano") in $ORIGINE. Lo specchio è stato aggiornato senza cancellare nulla."
  elif rsync -a --delete "$ORIGINE/" "$DEST/documenti/"; then
    ESITO_DOC="completo"
    echo "[backup] $(plurale "$REGISTRATI" "documento copiato" "documenti copiati") da $ORIGINE"
  else
    errore_backup "la copia dei documenti da $ORIGINE non è riuscita"
  fi
fi

# L'esito di OGNI notte, anche di quelle andate male: verifica.sh lo legge, così un disco smontato
# si vede la mattina dopo e non quando l'ultima notte riuscita è ormai vecchia.
ULTIMO_COMPLETO="$(sed -n 's/^ultimo_completo=//p' "$STATO" 2>/dev/null)"
[ "$ESITO_DOC" = "completo" ] && ULTIMO_COMPLETO="$STAMP"
printf 'data=%s\nesito=%s\nregistrati=%s\nmancanti=%s\norigine=%s\nultimo_completo=%s\n' \
  "$STAMP" "$ESITO_DOC" "$REGISTRATI" "$MANCANTI" "$ORIGINE" "${ULTIMO_COMPLETO:-mai}" > "$STATO"

# --- 3. Pulizia delle copie vecchie (sempre, anche dopo un errore) --------------------------------
find "$DEST/database" -name 'emvas-*.db.gz' -mtime +"$GIORNI_DA_CONSERVARE" -delete
# copie rimaste a metà nella cartella dell'applicazione (vedi copia_database)
[ -d "$DATA_DIR/copie" ] && find "$DATA_DIR/copie" -name 'emvas-*.db' -mtime +1 -delete

# --- 4. Seconda copia sul NAS (facoltativa) -------------------------------------------------------
# COPIA_NAS è una cartella (la condivisione del NAS collegata al computer) oppure una destinazione
# rsync via ssh (utente@nas:/percorso). Per una cartella si pretende il file «.studio-emvas-nas» nella
# sua radice: se il NAS non è collegato la cartella è vuota o non esiste, e si finirebbe per scrivere
# sul disco del computer credendo di avere una seconda copia.
NAS="${COPIA_NAS:-$(leggi_env COPIA_NAS 2>/dev/null || true)}"
if [ -n "$NAS" ]; then
  ESITO_NAS="errore"
  # Si cancellano dal NAS le copie non più presenti qui solo dopo una notte senza errori: una cartella
  # di backup sbagliata o vuota non deve svuotare anche la seconda copia.
  OPZIONI="-rt"
  if [ "$ERRORI" -eq 0 ] && ls "$DEST"/database/emvas-*.db.gz >/dev/null 2>&1; then OPZIONI="-rt --delete"; fi
  case "$NAS" in
    /*)
      if [ ! -f "$NAS/.studio-emvas-nas" ]; then
        errore_backup "il NAS non è collegato: in $NAS manca il file .studio-emvas-nas. La seconda copia non è stata aggiornata."
      elif mkdir -p "$NAS/studio-emvas" && rsync $OPZIONI "$DEST/" "$NAS/studio-emvas/"; then
        ESITO_NAS="completo"
        echo "[backup] seconda copia aggiornata in $NAS/studio-emvas"
      else
        errore_backup "la seconda copia in $NAS non è riuscita"
      fi
      ;;
    *)
      if rsync $OPZIONI -e ssh "$DEST/" "$NAS/"; then
        ESITO_NAS="completo"
        echo "[backup] seconda copia aggiornata in $NAS"
      else
        errore_backup "la seconda copia in $NAS non è riuscita"
      fi
      ;;
  esac
  ULTIMA_NAS="$(sed -n 's/^ultimo_completo=//p' "$DEST/stato-nas.txt" 2>/dev/null)"
  [ "$ESITO_NAS" = "completo" ] && ULTIMA_NAS="$STAMP"
  printf 'data=%s\nesito=%s\ndestinazione=%s\nultimo_completo=%s\n' "$STAMP" "$ESITO_NAS" "$NAS" "${ULTIMA_NAS:-mai}" > "$DEST/stato-nas.txt"
fi

# --- 5. Spazio sui dischi (sempre) ----------------------------------------------------------------
for percorso in "$DATA_DIR" "$ORIGINE" "$DEST"; do
  [ -e "$percorso" ] || continue
  USATO="$(disco_usato "$percorso")"
  if [ -n "$USATO" ] && [ "$USATO" -ge 80 ]; then
    echo "[backup] ATTENZIONE: il disco di $percorso è pieno al $USATO% (liberi $(disco_libero "$percorso")). Libera o amplia lo spazio." >&2
  fi
done

DIM="$(du -sh "$DEST" 2>/dev/null | cut -f1)"
if [ "$ERRORI" -gt 0 ]; then
  echo "[backup] $STAMP TERMINATO CON $(plurale "$ERRORI" ERRORE ERRORI) (totale $DIM in $DEST)" >&2
  exit 1
fi
echo "[backup] $STAMP completato in $DEST (totale $DIM)"
