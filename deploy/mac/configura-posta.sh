#!/bin/bash
# Configura la posta in uscita di Studio EMVAS su un Mac in studio: con questa la piattaforma manda le
# email ai clienti (circolari, richieste di documenti) e ai collaboratori. Prova l'accesso prima di
# salvare, poi riavvia la piattaforma. La password non compare mai a schermo.
#
# Uso:   bash deploy/mac/configura-posta.sh
#
# Si può rilanciare in qualunque momento, per esempio dopo aver cambiato la password.
set -uo pipefail

APP_DIR="${APP_DIR:-$(cd "$(dirname "$0")/../.." && pwd)}"
# shellcheck source=deploy/comune.sh
source "$APP_DIR/deploy/comune.sh"
FILE="$APP_DIR/.env"

fatto()  { printf '  \033[32m✓\033[0m %s\n' "$1"; }
errore() { printf '  \033[31m✗\033[0m %s\n' "$1"; }
fermati() { errore "$1"; echo; echo "Non ho cambiato nulla."; exit 1; }
RISPOSTA=""
leggi() { printf '%s' "$1"; IFS= read -r RISPOSTA || { echo; fermati "Interrotto."; }; }
leggi_nascosto() { printf '%s' "$1"; IFS= read -rs RISPOSTA || { echo; fermati "Interrotto."; }; echo; }

[ -f "$FILE" ] || fermati "Manca la configurazione: esegui prima bash deploy/mac/configura.sh"

echo
echo "Posta in uscita di Studio EMVAS"
echo

# ---------------------------------------------------------------------------
ATTUALE="$(leggi_env SMTP_USER 2>/dev/null || true)"
INDIRIZZO=""
while [ -z "$INDIRIZZO" ]; do
  echo "1/3  Da quale casella partono le email? I clienti vedono questo indirizzo e rispondono qui."
  leggi "     Indirizzo${ATTUALE:+ [$ATTUALE]}: "
  r="$(printf '%s' "${RISPOSTA:-$ATTUALE}" | tr 'A-Z' 'a-z' | tr -d '[:space:]')"
  if printf '%s' "$r" | grep -Eq '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$'; then INDIRIZZO="$r"; else errore "Non sembra un indirizzo email."; fi
done

# Chi gestisce la casella: lo dice il dominio (record MX).
MX="$(dig +short +time=3 +tries=1 MX "${INDIRIZZO#*@}" 2>/dev/null | tr 'A-Z' 'a-z' || true)"
SERVER=""; PORTA="$(leggi_env SMTP_PORT 2>/dev/null || true)"; PORTA="${PORTA:-587}"
case "$MX" in
  *google*)  SERVER="smtp.gmail.com"; PORTA=587 ;;
  *outlook*) SERVER="smtp.office365.com"; PORTA=587 ;;
  *aruba*)   SERVER="smtps.aruba.it"; PORTA=465 ;;
esac
echo
echo "2/3  Server di posta in uscita"
if [ "$SERVER" = "smtp.gmail.com" ]; then
  fatto "È una casella di Google: uso $SERVER"
else
  PROPOSTO="${SERVER:-$(leggi_env SMTP_HOST 2>/dev/null || true)}"
  leggi "     Server${PROPOSTO:+ [$PROPOSTO]}: "
  SERVER="$(printf '%s' "${RISPOSTA:-$PROPOSTO}" | tr -d '[:space:]')"
  [ -n "$SERVER" ] || fermati "Serve il nome del server: lo trovi nella guida del tuo fornitore di posta, alla voce «SMTP»."
  leggi "     Porta [$PORTA]: "
  PORTA="$(printf '%s' "${RISPOSTA:-$PORTA}" | tr -d '[:space:]')"
  case "$PORTA" in 465|587) ;; *) fermati "La porta può essere 587 o 465." ;; esac
fi

# ---------------------------------------------------------------------------
echo
echo "3/3  Password"
if [ "$SERVER" = "smtp.gmail.com" ]; then
  echo "     Google non accetta qui la password normale: serve una «password per le app» di 16 lettere."
  echo "     Si crea entrando con $INDIRIZZO su https://myaccount.google.com/apppasswords"
  echo "     (se la pagina dice che non è disponibile, attiva prima la verifica in due passaggi)."
fi
PROVATA=""
while [ -z "$PROVATA" ]; do
  leggi_nascosto "     Password (non si vede mentre la scrivi o la incolli): "
  PASSWORD="$RISPOSTA"
  # Google la mostra a gruppi di quattro lettere: gli spazi non fanno parte della password
  [ "$SERVER" = "smtp.gmail.com" ] && PASSWORD="$(printf '%s' "$PASSWORD" | tr -d '[:space:]')"
  [ -n "$PASSWORD" ] || { errore "La password è vuota."; continue; }
  case "$PASSWORD" in *"'"*) fermati "La password contiene un apostrofo, che la configurazione non può contenere: scegline un'altra." ;; esac

  if [ "$PORTA" = 465 ]; then URL="smtps://$SERVER:465"; else URL="smtp://$SERVER:587"; fi
  # le credenziali passano dallo standard input: negli argomenti le vedrebbe chiunque elenchi i programmi
  P="$(printf '%s' "$PASSWORD" | sed 's/\\/\\\\/g; s/"/\\"/g')"
  printf 'user = "%s:%s"\n' "$INDIRIZZO" "$P" | curl -sS --config - --ssl-reqd --max-time 25 --url "$URL" --request NOOP >/dev/null 2>&1
  case "$?" in
    0)  fatto "Accesso riuscito"; PROVATA=1 ;;
    67) errore "Il server ha rifiutato indirizzo o password. Riprova (Ctrl+C per uscire)." ;;
    *)  fermati "Non riesco a parlare con $SERVER sulla porta $PORTA: controlla la connessione e il nome del server." ;;
  esac
done

# ---------------------------------------------------------------------------
umask 077
NUOVO="$APP_DIR/.env.nuovo"
cat "$FILE" > "$NUOVO" || fermati "Non riesco a scrivere in $APP_DIR."
imposta SMTP_HOST "$SERVER"
imposta SMTP_PORT "$PORTA"
imposta SMTP_USER "$INDIRIZZO"
imposta SMTP_PASS "'$PASSWORD'"
imposta SMTP_FROM "\"Studio EMVAS <$INDIRIZZO>\""
mv "$NUOVO" "$FILE" || fermati "Non riesco a scrivere $FILE."
chmod 600 "$FILE"
echo
fatto "Configurazione salvata"

echo "  Riavvio la piattaforma: resta ferma per circa mezzo minuto…"
if (cd "$APP_DIR" && docker compose up -d >/dev/null 2>&1); then
  fatto "Fatto. Per controllare: nella piattaforma, Contatti > Collegamenti, pulsante «Mandami una prova»."
else
  errore "La configurazione è salvata ma il riavvio non è riuscito: apri Docker Desktop, poi esegui"
  echo "    cd $APP_DIR && docker compose up -d"
  exit 1
fi
