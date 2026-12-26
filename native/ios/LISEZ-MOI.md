# Portage iOS (en cours, branche `feature/ios-boatlink`)

Principe : le noyau (`www/index.html`) est inchangé ; seul le plugin natif `BoatLink` est réécrit en Swift.

| Fichier | Rôle |
|---|---|
| `BoatLinkPlugin.swift` | Équivalent de `native/java/BoatLinkPlugin.java` : TCP vers le YDWG-02 (Wi-Fi forcé), vibration (Core Haptics), écran allumé, notifications, maintien en vie par la localisation |
| `MainViewController.swift` | Enregistre le plugin (plugin local, hors npm) |
| `../../scripts/patch-ios.js` | Après `npx cap add ios` : fichiers Swift, storyboard, Info.plist (textes en anglais, réseau local, localisation en arrière-plan), identifiant `com.norohe.app`, version 4.0.0 et build dérivé de `APP_BUILD`, icône, écran de lancement |
| `../../scripts/add-ios-files.rb` | Ajoute les fichiers Swift et `PrivacyInfo.xcprivacy` à la cible Xcode |
| `../../scripts/ios-web.js` | Après `npx cap sync ios` : adapte la copie de l'appli (`PLAY_BUILD`, textes « Android », boutons Imprimer) |
| `assets/` | Icône 1024 px et écran de lancement (agrandis depuis `icone-512.png`) |
| `../../.github/workflows/build-ios.yml` | Compilation simulateur sur macOS (sans signature) |
| `../../.github/workflows/build-ios-testflight.yml` | Archive Release et envoi TestFlight (manuel ; secrets décrits en tête du fichier) |

## Pas encore fait
- **Rien n'a été essayé sur un vrai iPhone ou iPad.**
- `send` (écriture vers la passerelle, pilote automatique) et l'événement `stats` (console de diagnostic) n'existent pas dans le plugin Swift.
- Lecture du YDWG-02 écran verrouillé, permission « Réseau local », Bluetooth : à vérifier sur appareil.
- L'aide intégrée à l'appli cite encore Android (`www/index.html`, non modifié ici).
