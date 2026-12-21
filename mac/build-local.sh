#!/usr/bin/env bash
# Compile l'appli Mac sur ton Mac (Apple Silicon). Usage, depuis la racine du dépôt :
#   bash mac/build-local.sh          → construit, installe dans /Applications et ouvre l'appli
#   bash mac/build-local.sh --run    → lance seulement en mode développement (sans installer)
set -euo pipefail
cd "$(dirname "$0")/.."
command -v node >/dev/null || { echo "Node.js manquant : installe-le avec « brew install node » (ou nodejs.org)."; exit 1; }
VER="$(node -p "require('./package.json').version")"
rm -rf mac/www && cp -R www mac/www && rm -f mac/www/sw.js
mkdir -p mac/build && cp icone-512.png mac/build/icon.png
cd mac
npm version "$VER" --no-git-tag-version --allow-same-version >/dev/null
npm install
if [ "${1:-}" = "--run" ]; then exec npx electron .; fi
npx electron-builder --mac dir --arm64 --publish never
APP="$(ls -d dist/mac-arm64/*.app | head -1)"
codesign --force --deep --sign - "$APP"
NAME="$(basename "$APP")"
# v4.0 : l'appli s'appelle NOROHE ; les anciennes « Carnet de bord », « MyBoat360 » et « Sail360 » sont retirées (les données sont conservées).
rm -rf "/Applications/Carnet de bord.app" "/Applications/MyBoat360.app" "/Applications/Sail360.app" "/Applications/$NAME"
cp -R "$APP" /Applications/
xattr -cr "/Applications/$NAME"
echo "Installé : /Applications/$NAME (version $VER)"
open "/Applications/$NAME"
