#!/bin/bash
# Scrive il file di configurazione (.env) di Studio EMVAS su un Mac in studio, facendo poche domande.
# Le chiavi segrete le genera da solo; il token di Cloudflare lo prende dagli appunti; token e
# password non compaiono mai a schermo.
#
# Uso:   bash deploy/mac/configura.sh
#
# Si può rilanciare: propone i valori già scelti (basta Invio) e non cambia le chiavi già generate,
# perché cambiarle farebbe uscire tutti dall'applicazione e spegnerebbe le notifiche sui telefoni.
set -uo pipefail

APP_DIR="${APP_DIR:-$(cd "$(dirname "$0")/../.." && pwd)}"
# shellcheck source=deploy/comune.sh
source "$APP_DIR/deploy/comune.sh"

FILE="$APP_DIR/.env"
MODELLO="$APP_DIR/.env.example"

fatto()  { printf '  \033[32m✓\033[0m %s\n' "$1"; }
errore() { printf '  \033[31m✗\033[0m %s\n' "$1"; }
fermati() { errore "$1"; echo; echo "Non ho cambiato nulla."; exit 1; }

# leggi "testo" -> risposta in RISPOSTA. Se manca la tastiera (fine dell'input) si ferma.
RISPOSTA=""
leggi() { printf '%s' "$1"; IFS= read -r RISPOSTA || { echo; fermati "Interrotto."; }; }
leggi_nascosto() { printf '%s' "$1"; IFS= read -rs RISPOSTA || { echo; fermati "Interrotto."; }; echo; }

# Il token dentro il testo copiato da Cloudflare (di solito un comando intero). Stampa il token solo se
# è completo: a schermo Cloudflare lo mostra con degli asterischi, e copiato così non funziona.
estrai_token() {
  local candidato contenuto
  for candidato in $(grep -Eo 'eyJ[A-Za-z0-9+/_=-]+' 2>/dev/null); do
    contenuto="$(printf '%s' "$candidato" | openssl base64 -d -A 2>/dev/null | tr -d '\000')"
    case "$contenuto" in
      '{'*'"a"'*'"t"'*'}'|'{'*'"t"'*'"a"'*'}') printf '%s' "$candidato"; return 0 ;;
    esac
  done
  return 1
}

# A quale tunnel appartiene un token: è il «Tunnel ID» della pagina di Cloudflare, e non è un segreto.
tunnel_di() { printf '%s' "$1" | openssl base64 -d -A 2>/dev/null | sed -n 's/.*"t" *: *"\([^"]*\)".*/\1/p'; }

appunti() { if command -v pbpaste >/dev/null 2>&1; then pbpaste 2>/dev/null; fi; }

echo
echo "Configurazione di Studio EMVAS"
echo

[ -f "$MODELLO" ] || fermati "Non trovo $MODELLO: scarica di nuovo l'applicazione."
if ! docker info >/dev/null 2>&1; then
  fermati "Docker non è in esecuzione: apri Docker Desktop, aspetta che sia avviato e rilancia questo comando."
fi

# ---------------------------------------------------------------------------
echo "1/4  Indirizzo della piattaforma"
echo "     Quello che si scriverà nel browser, es. app.tuodominio.it"
ATTUALE="$(leggi_env DOMINIO 2>/dev/null || true)"
[ "$ATTUALE" = "studio.esempio.it" ] && ATTUALE=""
INDIRIZZO=""
while [ -z "$INDIRIZZO" ]; do
  leggi "     Indirizzo${ATTUALE:+ [$ATTUALE]}: "
  r="$(printf '%s' "${RISPOSTA:-$ATTUALE}" | tr 'A-Z' 'a-z' | tr -d '[:space:]' | sed -e 's#^https\{0,1\}://##' -e 's#/.*$##')"
  if ! printf '%s' "$r" | grep -Eq '^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*\.[a-z]{2,}$'; then
    errore "Non sembra un indirizzo: scrivilo come app.tuodominio.it"
    continue
  fi
  case "$r" in
    *.*.*) ;;
    *)
      # solo il dominio, senza la parte davanti: si propone «app.», come nella guida
      leggi "     Uso app.$r ? [Invio = sì, n = no] "
      case "$RISPOSTA" in n|N|no|NO|No) continue ;; esac
      r="app.$r"
      ;;
  esac
  INDIRIZZO="$r"
done
fatto "https://$INDIRIZZO"

# ---------------------------------------------------------------------------
echo
echo "2/4  Token del tunnel di Cloudflare"
TOKEN="$(leggi_env TUNNEL_TOKEN 2>/dev/null | estrai_token || true)"
if [ -n "$TOKEN" ]; then
  echo "     C'è già un token salvato, per il tunnel $(tunnel_di "$TOKEN")"
  leggi "     Lo tengo? [Invio = sì, n = no] "
  case "$RISPOSTA" in n|N|no|NO|No) TOKEN="" ;; esac
fi
if [ -z "$TOKEN" ]; then
  echo "     Nella pagina di Cloudflare premi il pulsante di copia (due quadratini) accanto a uno"
  echo "     dei comandi, poi torna qui. Non serve incollare: lo leggo dagli appunti."
fi
while [ -z "$TOKEN" ]; do
  leggi "     Quando l'hai copiato premi Invio: "
  # se qualcuno incolla lo stesso, va bene anche quello
  TOKEN="$(printf '%s\n' "$RISPOSTA" | estrai_token || true)"
  [ -n "$TOKEN" ] || TOKEN="$(appunti | estrai_token || true)"
  [ -n "$TOKEN" ] || errore "Negli appunti non c'è un token completo: usa il pulsante di copia, non selezionare il testo a mano."
done
fatto "Token del tunnel $(tunnel_di "$TOKEN")"
echo "     Deve essere uguale al «Tunnel ID» scritto nella pagina di Cloudflare. Se è diverso, rilancia"
echo "     questo comando e alla domanda sul token rispondi n: ricaricando la pagina il tunnel cambia."

# ---------------------------------------------------------------------------
echo
echo "3/4  Amministratore"
EMAIL_ATTUALE="$(leggi_env ADMIN_EMAIL 2>/dev/null || sed -n 's/^ADMIN_EMAIL=//p' "$MODELLO" | tail -1)"
EMAIL=""
while [ -z "$EMAIL" ]; do
  leggi "     Email${EMAIL_ATTUALE:+ [$EMAIL_ATTUALE]}: "
  r="$(printf '%s' "${RISPOSTA:-$EMAIL_ATTUALE}" | tr 'A-Z' 'a-z' | tr -d '[:space:]')"
  if printf '%s' "$r" | grep -Eq '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$'; then EMAIL="$r"; else errore "Non sembra un indirizzo email."; fi
done
NOME_ATTUALE="$(leggi_env ADMIN_NOME 2>/dev/null || true)"
[ "$NOME_ATTUALE" = "Amministratore" ] && NOME_ATTUALE=""
NOME=""
while [ -z "$NOME" ]; do
  leggi "     Nome e cognome${NOME_ATTUALE:+ [$NOME_ATTUALE]}: "
  # il nome va tra virgolette doppie: si tolgono i caratteri che lì avrebbero un significato
  NOME="$(printf '%s' "${RISPOSTA:-$NOME_ATTUALE}" | tr -d '"\\$`' | sed -e 's/^ *//' -e 's/ *$//')"
done
fatto "$NOME, $EMAIL"

# ---------------------------------------------------------------------------
echo
echo "4/4  Password per il primo accesso"
PASSWORD="$(leggi_env ADMIN_PASSWORD 2>/dev/null || true)"
if [ -n "$PASSWORD" ]; then
  leggi "     C'è già una password salvata. La tengo? [Invio = sì, n = no] "
  case "$RISPOSTA" in n|N|no|NO|No) PASSWORD="" ;; esac
fi
[ -n "$PASSWORD" ] || echo "     Almeno 12 caratteri, con lettere e numeri. Mentre scrivi non compare nulla: è normale."
while [ -z "$PASSWORD" ]; do
  leggi_nascosto "     Password: "
  PRIMA="$RISPOSTA"
  if [ "${#PRIMA}" -lt 12 ]; then errore "Troppo corta: servono almeno 12 caratteri."; continue; fi
  case "$PRIMA" in *[A-Za-z]*) ;; *) errore "Deve contenere anche delle lettere."; continue ;; esac
  case "$PRIMA" in *[0-9]*) ;; *) errore "Deve contenere anche dei numeri."; continue ;; esac
  case "$PRIMA" in
    " "*|*" ") errore "Non può iniziare o finire con uno spazio."; continue ;;
    *"'"*|*'\'*|*'"'*) errore "Non usare apostrofi, virgolette o barre rovesciate."; continue ;;
  esac
  leggi_nascosto "     Ripetila: "
  if [ "$RISPOSTA" != "$PRIMA" ]; then errore "Le due password sono diverse: riprova."; continue; fi
  PASSWORD="$PRIMA"
done
PRIMA=""
RISPOSTA=""
fatto "Password scelta"

# ---------------------------------------------------------------------------
echo
echo "Preparo le chiavi segrete (la prima volta può volerci un minuto)..."
SEGRETO="$(leggi_env SESSION_SECRET 2>/dev/null || true)"
[ "${#SEGRETO}" -ge 32 ] || SEGRETO="$(openssl rand -base64 32)"
[ "${#SEGRETO}" -ge 32 ] || fermati "Non sono riuscito a generare il segreto delle sessioni."

VAPID_PUBBLICA="$(leggi_env NEXT_PUBLIC_VAPID_PUBLIC_KEY 2>/dev/null || true)"
VAPID_PRIVATA="$(leggi_env VAPID_PRIVATE_KEY 2>/dev/null || true)"
if [ -z "$VAPID_PUBBLICA" ] || [ -z "$VAPID_PRIVATA" ]; then
  # È la stessa immagine che serve per compilare l'applicazione: scaricarla adesso non è tempo perso.
  CHIAVI="$(docker run --rm node:22-bookworm-slim node -e '
    const e = require("crypto").createECDH("prime256v1");
    e.generateKeys();
    const privata = Buffer.concat([Buffer.alloc(32), e.getPrivateKey()]).subarray(-32);
    console.log(e.getPublicKey().toString("base64url") + " " + privata.toString("base64url"));
  ' 2>/dev/null | tail -1)"
  VAPID_PUBBLICA="${CHIAVI%% *}"
  VAPID_PRIVATA="${CHIAVI##* }"
  if [ "${#VAPID_PUBBLICA}" -ne 87 ] || [ "${#VAPID_PRIVATA}" -ne 43 ]; then
    fermati "Non sono riuscito a generare le chiavi delle notifiche: controlla la connessione a internet e rilancia questo comando."
  fi
fi
fatto "Chiavi pronte"

# ---------------------------------------------------------------------------
# Scrittura: si parte dal .env esistente, o dal modello, e si cambiano solo queste voci. Il file nuovo
# prende il posto del vecchio tutto insieme, e lo legge solo l'utente del Mac.
umask 077
NUOVO="$APP_DIR/.env.nuovo"
if [ -f "$FILE" ]; then cat "$FILE" > "$NUOVO"; else cat "$MODELLO" > "$NUOVO"; fi || fermati "Non riesco a scrivere in $APP_DIR."

# imposta CHIAVE valore: sostituisce la riga CHIAVE=… (o #CHIAVE=…), oppure la aggiunge in fondo.
imposta() {
  CHIAVE="$1" VALORE="$2" awk '
    BEGIN { k = ENVIRON["CHIAVE"]; v = ENVIRON["VALORE"]; fatto = 0 }
    index($0, k "=") == 1 || index($0, "#" k "=") == 1 { if (!fatto) print k "=" v; fatto = 1; next }
    { print }
    END { if (!fatto) print k "=" v }
  ' "$NUOVO" > "$NUOVO.tmp" && mv "$NUOVO.tmp" "$NUOVO" || { rm -f "$NUOVO" "$NUOVO.tmp"; fermati "Non riesco a scrivere la configurazione."; }
}
imposta DOMINIO "$INDIRIZZO"
imposta COMPOSE_FILE "docker-compose.tunnel.yml"
imposta TUNNEL_TOKEN "$TOKEN"
imposta APP_URL "https://$INDIRIZZO"
imposta SESSION_SECRET "$SEGRETO"
imposta ADMIN_EMAIL "$EMAIL"
imposta ADMIN_NOME "\"$NOME\""
# tra apici singoli Docker Compose prende la password alla lettera, anche se contiene $ o #
imposta ADMIN_PASSWORD "'$PASSWORD'"
imposta NEXT_PUBLIC_VAPID_PUBLIC_KEY "$VAPID_PUBBLICA"
imposta VAPID_PRIVATE_KEY "$VAPID_PRIVATA"
imposta VAPID_SUBJECT "mailto:$EMAIL"

mv "$NUOVO" "$FILE" || fermati "Non riesco a scrivere $FILE."
chmod 600 "$FILE"
if ! (cd "$APP_DIR" && docker compose config -q); then
  errore "Il file è stato scritto ma Docker lo rifiuta: manda la schermata di questo messaggio."
  exit 1
fi

echo
fatto "Configurazione salvata in $FILE"
echo
echo "Ora avvia la piattaforma:"
echo "  cd $APP_DIR && docker compose up -d --build"
