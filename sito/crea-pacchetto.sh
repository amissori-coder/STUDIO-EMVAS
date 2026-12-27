#!/bin/bash
# Crea sito/emvas.zip, da caricare in WordPress (Aspetto > Temi > Aggiungi nuovo > Carica tema).
set -euo pipefail
cd "$(dirname "$0")"
lavoro="$(mktemp -d)"
trap 'rm -rf "$lavoro"' EXIT
cp -R tema-emvas "$lavoro/emvas"
find "$lavoro" -name '.DS_Store' -delete
rm -f emvas.zip
(cd "$lavoro" && zip -qrX emvas.zip emvas)
mv "$lavoro/emvas.zip" emvas.zip
echo "Creato $(pwd)/emvas.zip"
