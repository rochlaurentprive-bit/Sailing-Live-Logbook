# NOROHE 4.0

L'application « Carnet de bord » s'appelle désormais **NOROHE** (site : **norohe.com**) sur smartphone, tablette, Mac et PC Windows. Les trajets, notes, photos, check-lists, réglages et sauvegardes de la 3.0 sont conservés : l'APK s'installe par-dessus l'ancienne version (le fichier APK s'appelle `norohe.apk`).

## Nouveautés
- **Écrans personnalisés** : bibliothèque de 34 formes de cadrans, pages nommées, modèles, panneau d'édition ancré, graphiques dans le temps, outils de régate.
- **Cap vrai ou magnétique** : déclinaison lue sur le réseau ou calculée par un modèle intégré (WMM2025, hors ligne), option pour aligner l'affichage sur le traceur, assistant de contrôle, caps marqués °V ou °M.
- **Mouillage assisté** sur la carte (zoom automatique, vue 3D facultative, chaîne conseillée selon profondeur et marée).
- **Pilote Raymarine** : lecture de l'état, commandes sur geste avec test à quai, virement en mode Vent, assistants de barre en conseil, automatisme facultatif borné à ±1° avec arrêts de sécurité. Commandes vers le réseau désactivées tant qu'on ne les active pas ; test à quai obligatoire ; pas de consigne d'angle de vent.
- **Radar** (écran, couche de carte, zone de garde) : démonstration aujourd'hui ; la liaison réelle par un Raspberry Pi est **prévue, non livrée**.
- **Climat à bord** (sondes Ruuvi en Bluetooth, Android), **appareils Victron Energy en Bluetooth**, synoptique des flux d'énergie, consommation de carburant par sortie.
- **Pression atmosphérique** (capteurs Ruuvi) : sur chaque tuile (grand écran) et dans le détail du capteur avec la tendance sur 3 h, bouton « hPa » qui trace la courbe (échelle à droite), historique et export CSV (3 colonnes hPa). Pression mesurée à l'endroit du capteur, non ramenée au niveau de la mer, non étalonnée ; essayée à bord par l’auteur, via le Cerbo GX et en Bluetooth direct.
- **Journal** : fiche de départ (champs obligatoires, météo et marée consignées), notes en journal illustré, photos géolocalisées.
- **Documents de bord** numérisés (recadrage, échéances, chiffrement par phrase secrète), identité du bateau et équipage, messages VHF personnalisés, formalités d'arrivée dans plusieurs pays européens (certaines règles « à vérifier »).
- **Calculs** : heure d'arrivée au choix (VMC ou vitesse fond), VMG calculé sur la vitesse surface, distance d'un trajet sans le bruit du GPS à l'arrêt, extensions des fichiers de polaires.
- **Laylines plus lisibles** : chaque layline est étiquetée (tribord, bâbord), la marque visée est repérée, l'état « marque dépassée » indique la route directe, option « bords possibles depuis le bateau ».
- **Météo Open-Meteo par défaut** : gratuite, sans clé, usage non commercial (mention « Weather data by Open-Meteo.com »), couche de vent animée sur la carte (vent, rafales, vagues, houle, courant, pression), routage sur les mêmes données, repli annoncé quand un modèle ne couvre pas l'horizon. Windy reste possible en option avec vos propres clés.
- **Balises de sécurité** : plusieurs PLB, balises AIS-MOB et EPIRB dans l'identité du bateau, attribuées à une personne ou au bateau, avec échéances.
- **Pièces d'identité de l'équipage** numérisées, toujours chiffrées (AES-256-GCM).
- **Suggestions** : écran pour signaler un problème, proposer une idée ou poser une question (menu Plus ; brouillon gardé sur l'appareil, envoi par le formulaire de norohe.com), et lien « Soutenir le projet ».
- **Langues** : appli en français, néerlandais, anglais, allemand et espagnol ; onglet Pilote traduit.
- **Cap, radar, calculs** : cap affiché vrai ou magnétique et calculs qui le suivent, radar sans cap (route fond en haut), méthodes d'heure d'arrivée, VMG sur la vitesse surface, filtre du bruit GPS pour la distance.
- **Réglages** regroupés en six familles ; occupation de l'écran revue sur Mac et tablette.
- **Audit des calculs** : 324 cas conformes et 15 écarts documentés sur le banc principal, 44 cas conformes pour le pilote ; erreurs corrigées (vent vrai sans vitesse, antiméridien, cible AIS sans route, échelle de Douglas, formats de position, directions de vagues GRIB, durées météo, profondeur Signal K, statistiques lors d'un changement d'heure, lever et coucher du soleil, horloge qui recule dans le pilote).

## Corrections du build 40.2-q
- **Météo sur la carte, smartphone** : panneau compact en bas de carte (grandeur, lecture, curseur de temps) ; les autres réglages sont derrière « ⋯ » ; légende réduite en haut à gauche, avec l'attribution Open-Meteo. Tablette et ordinateur inchangés.
- **Date de la météo animée** : « départ +N h » est traduit dans les cinq langues.
- **Cadran du vent, néerlandais** : l'aiguille du vent apparent affiche « S » (schijnbaar) et non plus « Z ».
- **Traductions** : bandeau d'alarme (AIS, batteries, réservoirs, températures), « décharge » de la batterie, ligne « Prévisions » du diagnostic, libellé « Renommer la page ».
- **Nom du bateau** : sur smartphone, il passe sur deux lignes au lieu d'être coupé dans l'en-tête.
- **Identification auprès d'OpenStreetMap** : l'appli se présente désormais sous le nom NOROHE.
- Interfaces néerlandaise, anglaise, allemande et espagnole : textes restés en français désormais traduits (résultat du routage et planificateur de départ, avertissements, pastille « Routages prévus » sur la carte, statistiques, console de diagnostic YDWG, messages d'erreur météo, mot « navigateur » de l'écran Suggestions). Le rapport YDWG copié ou exporté reste en partie en français : il est destiné au développeur.
- Statistiques : la phrase de comparaison ne dit plus « par rapport à au mois précédent ».
- Nom de bateau proposé par défaut (« Mon voilier ») affiché dans la langue choisie ; un nom saisi n'est jamais modifié.
- Téléphone, veille au mouillage : la carte de veille et la question « Tu as levé l'ancre ? » ne sont plus écrasées ni superposées sur l'écran Direct.

## Corrections du build 40.2-s
- Cartes : les fonds « Carte claire » (CARTO) et satellite (Esri) sont retirés ; un réglage qui les utilisait revient à OpenStreetMap.
- Hors ligne : seules les cartes marines officielles (Pays-Bas, Belgique, Allemagne), les profondeurs et les isobathes EMODnet s'enregistrent ; plus le fond OpenStreetMap ni les balises OpenSeaMap. Les tuiles OpenStreetMap, CARTO et Esri enregistrées auparavant sont supprimées au premier lancement.

## Corrections du build 40.2-r

- La marque est écrite en entier, « Victron Energy », dans les textes de l'appli, dans les 5 langues (les noms de produits Cerbo GX, SmartShunt, SmartSolar, VE.Direct, VRM, Instant readout ne changent pas).
- Exemple du champ « Nom du bateau » : « ex. Mon voilier », traduit dans chaque langue.
- Écran Pilote sur téléphone : le libellé d'état (STANDBY, AUTO…) n'est plus recouvert par les boutons, qui passent à la ligne quand ils ne tiennent pas à côté. Le cadran est un peu plus petit dans ce cas.
- Recherche de lieux : le serveur OpenStreetMap hébergé par maps.mail.ru n'est plus utilisé ; les autres serveurs publics restent.
- Traductions : unité « nds » des tuiles et du courant, « Croisière » en néerlandais (Toerzeilen).
- Téléphone : noms d'onglets entiers (rangée défilante), onglets Notes / Check-lists / Entretien sans chevauchement, nom par défaut du bateau sur une ligne.
- Console de la passerelle : le message cite aussi l'appli Windows.
- Carte : les crédits du fond actif (OpenStreetMap, OpenSeaMap, CARTO, Esri, EMODnet…) sont affichés en bas de la carte ; échelle sur fond opaque, lisible sur tous les fonds.
- Routage : « évité » traduit, ponctuation de « Critère » ; lettres cardinales et ouest (W ou O) selon la langue.
- Direct, téléphones hauts : la hauteur libre est répartie (ruban de cap et boutons plus grands, marges) ; tablettes et petits écrans inchangés.

## Documentation
La documentation 4.0 est fournie en français, néerlandais, anglais, allemand et espagnol : fiche produit recto verso (avec norohe.com), notes de version, manuel de référence, déploiement Android, déploiement Raspberry Pi, note détaillée des évolutions et guide d'installation Raspberry Pi. L'aide intégrée à l'appli est à jour.

## À savoir
- Le paquet Raspberry Pi garde le numéro 2.6.1 (plugin inchangé, nom affiché NOROHE). Noms techniques conservés : identifiant du plugin `carnet-de-bord`, paquet npm `signalk-carnet-de-bord`, fichier `signalk-carnet-de-bord-2.6.1.tgz`.
- Les deux packages s'appellent `NOROHE_Android_v4.0.0.zip` et `NOROHE_RaspberryPi_v4.0.0.zip` (appli ou plugin, plus la documentation).
- Mac : `NOROHE_Mac_arm64_v4.0.0.dmg` pour les Mac à puce Apple (M1 et suivants), essayée à bord par l'auteur ; `NOROHE_Mac_intel_v4.0.0.dmg` pour les Mac Intel, non essayée sur un Mac Intel. L'appli n'est pas signée avec un compte développeur Apple : au premier lancement, l'autoriser dans Réglages Système › Confidentialité et sécurité › « Ouvrir quand même ».
- Windows (PC 64 bits) : `NOROHE_Windows_x64_v4.0.0_Installation.exe` (installateur) ou `NOROHE_Windows_x64_v4.0.0.zip` (sans installation). Version construite automatiquement, pas encore essayée sur un PC. Elle n'est pas signée : Windows affiche « Windows a protégé votre ordinateur » ; choisir « Informations complémentaires », puis « Exécuter quand même ».

## Honnêteté : ce qui a été essayé, ce qui ne l'a pas été
Essayé à bord par l'auteur et fonctionnel : la lecture des données du bateau par la passerelle Yacht Devices YDWG-02 (Wi-Fi) ; l'AIS (réception et affichage des cibles) ; le matériel Victron Energy (un Cerbo GX, un régulateur solaire SmartSolar MPPT 75/15 et deux moniteurs de batterie SmartShunt 500A), via le Cerbo GX ; les capteurs Ruuvi (température, humidité et pression), via le Cerbo GX et en Bluetooth direct. De même pour le niveau du réservoir de gasoil, mesuré par un capteur radar Simarine STR2 sur le réseau NMEA 2000 et lu à travers la passerelle YDWG-02. L'application Mac (puce Apple) a elle aussi été essayée à bord : elle lit les données du bateau par la passerelle YDWG-02.

Pas encore essayé : le radar et le pilote automatique (à tester) ; les appareils Victron Energy en Bluetooth direct (Instant Readout) ; le Raspberry Pi et Signal K ; l'écriture vers le réseau ; l'application Mac sur un Mac Intel ; l'application Windows sur un PC ; et tout le reste. Le radar reste une démonstration tant que le boîtier de liaison n'est pas installé.

Une version iOS est prévue à l'avenir, sans date.

NOROHE est une aide à la navigation : elle ne remplace ni les cartes officielles à jour, ni les instruments certifiés, ni la veille, ni le jugement du skipper. Non affiliée aux marques citées (Raymarine, Yacht Devices, Victron Energy, Ruuvi, Simarine, Open-Meteo, Windy).
