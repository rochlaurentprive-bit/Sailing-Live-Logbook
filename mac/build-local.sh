#!/usr/bin/env bash
# Compile l'appli Mac sur ton Mac (Apple Silicon). Usage, depuis la racine du dépôt :
#   bash mac/build-local.sh          → construit, installe dans /Applications et ouvre l'appli
#   bash mac/build-local.sh --run    → lance seulement en mode développement (sans installer)
#   bash mac/build-local.sh --package → construit puis crée les fichiers à publier (.dmg et .zip, puce Apple et Intel) dans mac/paquet/, sans rien installer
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
if [ "${1:-}" = "--package" ]; then
  # Les deux familles de Mac : puce Apple (arm64, déjà construite ci-dessus) et Intel (x64, construite ici depuis le même Mac).
  npx electron-builder --mac dir --x64 --publish never
  APPX="$(ls -d dist/mac/*.app | head -1)"
  codesign --force --deep --sign - "$APPX"
  rm -rf paquet && mkdir -p paquet
  for PAIR in "arm64|$APP" "intel|$APPX"; do
    ARCH="${PAIR%%|*}"; A="${PAIR#*|}"
    codesign --verify --deep --strict "$A"
    ditto -c -k --keepParent "$A" "paquet/NOROHE_Mac_${ARCH}_v$VER.zip"
    rm -rf dmgroot && mkdir dmgroot && cp -R "$A" dmgroot/ && ln -s /Applications dmgroot/Applications
    hdiutil create -volname "NOROHE" -srcfolder dmgroot -ov -format UDZO "paquet/NOROHE_Mac_${ARCH}_v$VER.dmg" >/dev/null
    rm -rf dmgroot
  done
  echo "Fichiers à publier (version $VER) :"; ls -lh paquet
  open paquet
  exit 0
fi
# v4.0 : l'appli s'appelle NOROHE ; les anciennes « Carnet de bord », « MyBoat360 » et « Sail360 » sont retirées (les données sont conservées).
rm -rf "/Applications/Carnet de bord.app" "/Applications/MyBoat360.app" "/Applications/Sail360.app" "/Applications/$NAME"
cp -R "$APP" /Applications/
xattr -cr "/Applications/$NAME"
echo "Installé : /Applications/$NAME (version $VER)"
open "/Applications/$NAME"
