# Carnet de bord pour Mac (Apple Silicon)

## Installer
1. Télécharger `Carnet-de-bord_Mac_arm64_vX.Y.dmg` (version GitHub, ou artefact de l'exécution « Construire l'appli Mac »).
2. Ouvrir le .dmg, glisser « Carnet de bord » dans Applications.
3. Premier lancement : l'appli n'est pas signée par Apple, macOS la bloque. Deux solutions :
   - clic droit sur l'appli > Ouvrir > Ouvrir ;
   - ou dans le Terminal : `xattr -cr "/Applications/Carnet de bord.app"`.

## Utiliser
- Source « YDWG-02 direct » : le Mac doit être sur le Wi-Fi du boîtier (ou le même réseau). Aucune autre appli ne doit être connectée au port.
- Sources Signal K / Raspberry Pi / Cerbo / démo : comme sur le téléphone.
- Réglages > Tests de connexion et Console de diagnostic YDWG : disponibles aussi sur Mac.
- Pas de GPS du Mac (les positions viennent du bateau). Pas de notifications système pour l'instant.

## Bluetooth (capteurs Ruuvi) sur Mac
Pas pris en charge dans cette version : l'option « Bluetooth » du réglage Climat est grisée. Raison : la voie Web Bluetooth du code web a besoin de `BluetoothDevice.watchAdvertisements()`, que l'équipe Chromium indique ne pas prévoir de livrer (blink-dev, octobre 2023), et Electron exige en plus un gestionnaire `select-bluetooth-device` dans `main.js` pour toute sélection d'appareil (documentation Electron, « Device access »), ce que cette appli n'a pas. Sur Mac, utilise le Cerbo ou Signal K pour les Ruuvi.

## Sans installer
Safari (macOS 14 ou plus) : ouvrir l'adresse de l'appli > Fichier > Ajouter au Dock. Les sources réseau directes (YDWG) ne fonctionnent pas dans cette version, seulement Signal K, Cerbo et démo.

## Compiler soi-même sur le Mac
```
git clone https://github.com/rochlaurentprive-bit/sailing-live-logbook.git
cd sailing-live-logbook
bash mac/build-local.sh          # construit, installe dans Applications et ouvre
bash mac/build-local.sh --run    # ou : lancer sans installer (test rapide)
```
Prérequis : Node.js 20 ou plus (`brew install node`). Pour mettre à jour : `git pull` puis relancer le script.
