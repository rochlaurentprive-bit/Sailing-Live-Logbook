# Publier NOROHE sur Google Play

Identifiant Play : `com.norohe.app`. L'APK du site garde `com.carnetdebord.app` et `build-apk.yml` n'est pas modifié.

**État : la compilation de l'AAB n'a encore jamais été lancée.** La préparation du projet Android (Capacitor 8, identifiant, version, permissions) a été rejouée en local, mais pas Gradle. Rien n'a été essayé sur un appareil.

## 1. Ce que fait la compilation Play

Workflow `.github/workflows/build-aab.yml` (« Compiler l'AAB (Google Play) »), manuel. Le bouton « Run workflow » n'apparaît dans l'onglet Actions qu'une fois ce fichier présent sur la branche `main`.

| | APK du site | AAB Google Play |
|---|---|---|
| Identifiant | `com.carnetdebord.app` | `com.norohe.app` |
| Capacitor | 7 | 8 |
| API compilée et visée | 35 | 36 |
| Android minimum | 6 (API 23) | 7 (API 24) |
| Signature | clé du dépôt (`signing/`) | clé de téléversement (secrets GitHub) |

- **Pourquoi Capacitor 8** : Google Play exige l'API 36 pour les nouvelles applis depuis le 31 août 2026 ([règle](https://developer.android.com/google/play/requirements/target-sdk)). Capacitor 7 vise l'API 35 ; Capacitor 8 vise l'API 36 ([guide](https://capacitorjs.com/docs/updating/8-0)). Forcer le 36 dans Capacitor 7 serait un bricolage. Capacitor 9 (API 37, Node 24) est un saut plus grand, inutile aujourd'hui.
- Le passage à Capacitor 8 est fait par `scripts/play.js` dans la seule copie de travail du serveur. Les versions y sont fixées une par une.
- Le paquet Java reste `com.carnetdebord.app` (invisible pour l'utilisateur). Le FileProvider suit `${applicationId}`, donc `com.norohe.app.fileprovider` ; le canal de notification `boatlink` est propre à chaque appli. Les deux applis peuvent être installées côte à côte.
- `versionCode` = (majeur × 10000 + mineur × 100 + lettre du build) × 10 + révision. Build 40.2-q, révision 0 : `4002170`. `versionName` : `4.0.0 (40.2-q)`. Google Play refuse un `versionCode` déjà envoyé : pour renvoyer le même build, mettre la révision à 1, 2, etc.

**Migration des utilisateurs** : la version Play est une autre appli pour Android. Elle démarre vide. Pour reprendre ses données : exporter la sauvegarde dans l'ancienne appli, puis l'importer dans la nouvelle (à essayer sur appareil, et à vérifier : ce qui n'est pas dans la sauvegarde).

## 2. Créer la clé de téléversement (à faire par toi)

Sur ton ordinateur, hors du dossier du dépôt (`keytool` est fourni avec Java ou Android Studio) :

```
keytool -genkeypair -v -storetype PKCS12 -keystore norohe-upload.jks -alias norohe-upload -keyalg RSA -keysize 4096 -validity 10000
```

Choisis un mot de passe long et unique. Avec ce format, le mot de passe de la clé est le même que celui du fichier. Garde le fichier et le mot de passe en deux endroits sûrs. Ne les envoie à personne et ne les ajoute jamais au dépôt.

Accepte « Play App Signing » dans la console : Google garde la clé de signature finale, et une clé de téléversement perdue peut être remplacée.

## 3. Créer les 4 secrets GitHub

Transformer le fichier en texte :

- macOS : `base64 -i norohe-upload.jks | pbcopy`
- Linux : `base64 -w0 norohe-upload.jks`
- Windows (PowerShell) : `[Convert]::ToBase64String([IO.File]::ReadAllBytes("$PWD\norohe-upload.jks")) | Set-Clipboard`

Puis sur GitHub : le dépôt > Settings > Secrets and variables > Actions > New repository secret.

| Nom | Valeur |
|---|---|
| `PLAY_KEYSTORE_B64` | le texte base64 |
| `PLAY_KEYSTORE_PASSWORD` | le mot de passe |
| `PLAY_KEY_ALIAS` | `norohe-upload` |
| `PLAY_KEY_PASSWORD` | le même mot de passe |

Ensuite : Actions > Compiler l'AAB (Google Play) > Run workflow. Le fichier `.aab` est dans les « Artifacts » de l'exécution. S'il manque un secret, l'exécution s'arrête tout de suite en disant lequel.

## 4. Autorisations et justifications (à coller dans la console, en anglais)

| Autorisation | Justification |
|---|---|
| `ACCESS_FINE_LOCATION` | NOROHE uses the phone's GPS to show the boat on the chart, record trips and run the anchor and man-overboard alarms. |
| `ACCESS_COARSE_LOCATION` | Required together with precise location so the user can choose approximate location for weather at their position. |
| `BLUETOOTH_SCAN` (neverForLocation) | NOROHE scans for the user's own onboard Bluetooth sensors and energy monitors; scan results are never used to derive location. |
| `BLUETOOTH_CONNECT` (and legacy `BLUETOOTH`, `BLUETOOTH_ADMIN` up to Android 11) | Used to connect to the onboard Bluetooth devices the user selects and read their values. |
| `CAMERA` | Lets the user take photos to attach to logbook entries. |
| `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_CONNECTED_DEVICE` | While the user is connected to the boat's NMEA 2000 gateway, a visible notification keeps the connection and trip recording running with the screen off. |
| `POST_NOTIFICATIONS` | Shows the boat-connection notification, safety alarms and reminders set by the user. |
| `INTERNET` | Loads weather, chart tiles and nautical points of interest, and talks to the boat's gateway over the local network. |
| `ACCESS_NETWORK_STATE`, `CHANGE_NETWORK_STATE`, `CHANGE_WIFI_STATE` | Keeps using the boat's Wi-Fi gateway even when that network has no internet access, while mobile data serves online features. |
| `WAKE_LOCK` | Keeps the processor awake while the boat connection is active so that no data is lost. |
| `VIBRATE` | Vibrates for alarms and gives haptic feedback. |
| `RECEIVE_BOOT_COMPLETED` (added by the notifications plugin) | Restores reminders scheduled by the user after the phone restarts. |
| `SCHEDULE_EXACT_ALARM` (added by the notifications plugin) | Delivers user-set reminders at the chosen time. |

La liste exacte est à relire dans la console après le premier envoi (elle vient aussi des plugins).

**Service de premier plan** : la console demande, pour « Connected device », une description et une courte vidéo montrant la connexion au boîtier, puis la notification, écran éteint.

**Localisation en arrière-plan** : `ACCESS_BACKGROUND_LOCATION` n'est pas demandée. Ne pas la déclarer, et ne pas promettre dans la fiche un suivi GPS écran éteint sans boîtier : cela n'a pas été vérifié.

## 5. Formulaire « Sécurité des données »

Ce que fait le code (build 40.2-s) : pas de compte, pas de publicité, pas d'outil de mesure d'audience, pas de serveur NOROHE qui reçoit les données de navigation. Le carnet, les traces et les photos restent sur l'appareil, sauf partage ou export demandé par l'utilisateur. **Mais des données quittent l'appareil vers des services tiers** :

| Service | Ce qui est envoyé | Quand |
|---|---|---|
| Open-Meteo (météo, mer, marées) | position ou zone affichée (environ 100 m ; environ 10 m pour les marées) | météo, routage, marées |
| Fond OpenStreetMap et balises OpenSeaMap (en ligne seulement) | zone affichée, adresse IP | affichage de la carte |
| Couches officielles (geo.rijkswaterstaat.nl, via.bund.de, inspire.afdelingkust.be) et couches de profondeur EMODnet | zone affichée, adresse IP | couche activée, ou enregistrement d'une zone pour le hors ligne |
| EMODnet (profondeurs) | zone ou points de la route | routage, profondeurs |
| Serveurs Overpass (données OpenStreetMap) | zone rectangulaire | points d'intérêt nautiques |
| Nominatim (OpenStreetMap) | texte cherché, langue | recherche d'un lieu |
| Windy (seulement avec la clé de l'utilisateur) | position (environ 1 km) et clé ; la carte Windy charge aussi des scripts de unpkg.com et windy.com | si activé |
| norohe.com (ouvert dans le navigateur) | type de message, langue, version, plateforme, largeur d'écran | quand l'utilisateur touche « Envoyer » (Suggestions) |

La liaison avec le boîtier du bateau (et le Raspberry Pi) reste sur le réseau local.

Réponses proposées, volontairement prudentes :

- Collecte ou partage de données : **Oui**.
- **Position précise et approximative** : collectée et partagée ; finalité « Fonctionnalité de l'appli » ; facultative.
- **Activité dans l'appli > historique de recherche dans l'appli** (recherche de lieu) : collectée et partagée ; fonctionnalité ; facultative.
- Ne pas cocher « traitement éphémère » : la conservation par ces services n'est pas maîtrisée.
- Photos, fichiers, contacts, identifiants, données financières, diagnostics : **non collectés**.
- Chiffrement en transit : **Oui** pour les services Internet (HTTPS). La liaison locale avec le bateau n'est pas chiffrée.
- Suppression des données : aucun compte ; les données sont sur l'appareil et disparaissent avec l'appli.

Google admet des exceptions au « partage » (prestataire, action demandée par l'utilisateur) : c'est toi qui signes la déclaration.

## 6. À régler avant l'envoi

1. **Règles de confidentialité** : la console demande une adresse, et Google attend aussi un lien dans l'appli (présent depuis la 40.2-q, écran Suggestions, vers https://norohe.com/privacy-app : à vérifier sur l'appareil). `https://norohe.com/mentions` parle surtout du site et dit que l'appli n'a besoin « ni compte ni cloud » : ajouter un paragraphe sur l'appli. Proposition :
   > The NOROHE app has no account, no advertising and no analytics. Your logbook, tracks and photos stay on your device. To show weather, tides, charts, depths, points of interest and search results, the app sends your position or the area you are viewing, and your search text, to third-party services (Open-Meteo, OpenStreetMap and Nominatim, Overpass, OpenSeaMap, EMODnet, the official chart services of the Netherlands, Germany and the Belgian coast and, only if you enter your own key, Windy). These services also see your IP address. If you open the suggestion form, the app passes your language, app version, platform and screen width to norohe.com.
2. **Lien « Soutenir le projet »** (écran Suggestions, vers norohe.com/support et Ko-fi). La [règle des paiements](https://support.google.com/googleplay/android-developer/answer/10281818) tolère un don reversé en totalité au créateur et sans contrepartie, mais encadre les liens vers un paiement externe. Risque de refus : si cela arrive, retirer le lien de la version Play.
3. **Carte Windy** : elle charge du code distant dans l'appli. Si Google le relève, la désactiver dans la version Play.
4. **Compte développeur** : un compte personnel créé après novembre 2023 doit faire un [test fermé avec au moins 12 testeurs pendant 14 jours](https://support.google.com/googleplay/android-developer/answer/14151465) avant la mise en production. Prévoir ce délai.
5. Fiche : icône 512 × 512, image de présentation 1024 × 500, captures, descriptions, classification du contenu, public visé, « pas de publicité ».

## 7. À vérifier sur un vrai appareil (piste de test interne)

Capacitor 8 et l'API 36 changent le comportement : affichage bord à bord (haut et bas d'écran, couleur des icônes système), Bluetooth (plugin passé de 7 à 8), notifications et alarmes, liaison YDWG écran éteint, export et partage de fichiers, prise de photo, géolocalisation, retour arrière, tablette.


## Différences de la version Play

La compilation Play met `PLAY_BUILD` à `true` (dans la copie de compilation seulement). Deux éléments disparaissent alors de l'appli :

- le lien « Soutenir le projet » (règles de paiement de Google Play) ;
- la carte météo Windy et sa clé « Map Forecast » (elle chargeait du code depuis un autre site). Les prévisions Open-Meteo, les GRIB et la clé Windy « Point Forecast » (simples données) restent.

L'APK du site n'est pas concerné.
