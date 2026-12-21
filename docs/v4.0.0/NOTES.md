# Sail360 4.0

L'application « Carnet de bord » s'appelle désormais **Sail360** (site : **sail360.org**) sur smartphone, tablette et Mac. Les trajets, notes, photos, check-lists, réglages et sauvegardes de la 3.0 sont conservés : l'APK s'installe par-dessus l'ancienne version (le fichier garde le nom technique `carnet-de-bord-4.0.0.apk`).

## Nouveautés
- **Écrans personnalisés** : bibliothèque de 34 formes de cadrans, pages nommées, modèles, panneau d'édition ancré, graphiques dans le temps, outils de régate.
- **Cap vrai ou magnétique** : déclinaison lue sur le réseau ou calculée par un modèle intégré (WMM2025, hors ligne), option pour aligner l'affichage sur le traceur, assistant de contrôle, caps marqués °V ou °M.
- **Mouillage assisté** sur la carte (zoom automatique, vue 3D facultative, chaîne conseillée selon profondeur et marée).
- **Pilote Raymarine** : lecture de l'état, commandes sur geste avec test à quai, virement en mode Vent, assistants de barre en conseil, automatisme facultatif borné à ±1° avec arrêts de sécurité. Commandes vers le réseau désactivées tant qu'on ne les active pas ; test à quai obligatoire ; pas de consigne d'angle de vent.
- **Radar** (écran, couche de carte, zone de garde) : démonstration aujourd'hui ; la liaison réelle par un Raspberry Pi est **prévue, non livrée**.
- **Climat à bord** (sondes Ruuvi en Bluetooth, Android), **appareils Victron en Bluetooth**, synoptique des flux d'énergie, consommation de carburant par sortie.
- **Journal** : fiche de départ (champs obligatoires, météo et marée consignées), notes en journal illustré, photos géolocalisées.
- **Documents de bord** numérisés (recadrage, échéances, chiffrement par phrase secrète), identité du bateau et équipage, messages VHF personnalisés, formalités d'arrivée dans plusieurs pays européens (certaines règles « à vérifier »).
- **Calculs** : heure d'arrivée au choix (VMC ou vitesse fond), VMG calculé sur la vitesse surface, distance d'un trajet sans le bruit du GPS à l'arrêt, extensions des fichiers de polaires.
- **Laylines plus lisibles** : chaque layline est étiquetée (tribord, bâbord), la marque visée est repérée, l'état « marque dépassée » indique la route directe, option « bords possibles depuis le bateau ».
- **Météo Open-Meteo par défaut** : gratuite, sans clé, usage non commercial (mention « Weather data by Open-Meteo.com »), couche de vent animée sur la carte (vent, rafales, vagues, houle, courant, pression), routage sur les mêmes données, repli annoncé quand un modèle ne couvre pas l'horizon. Windy reste possible en option avec vos propres clés.
- **Balises de sécurité** : plusieurs PLB, balises AIS-MOB et EPIRB dans l'identité du bateau, attribuées à une personne ou au bateau, avec échéances.
- **Pièces d'identité de l'équipage** numérisées, toujours chiffrées (AES-256-GCM).
- **Langues** : traductions complétées en anglais, néerlandais et allemand, onglet Pilote traduit.
- **Cap, radar, calculs** : cap affiché vrai ou magnétique et calculs qui le suivent, radar sans cap (route fond en haut), méthodes d'heure d'arrivée, VMG sur la vitesse surface, filtre du bruit GPS pour la distance.
- **Réglages** regroupés en six familles ; occupation de l'écran revue sur Mac et tablette.
- **Audit des calculs** : 324 cas conformes et 15 écarts documentés sur le banc principal, 44 cas conformes pour le pilote ; erreurs corrigées (vent vrai sans vitesse, antiméridien, cible AIS sans route, échelle de Douglas, formats de position, directions de vagues GRIB, durées météo, profondeur Signal K, statistiques lors d'un changement d'heure, lever et coucher du soleil, horloge qui recule dans le pilote).

## Documentation
La documentation 4.0 est fournie en français, néerlandais, anglais et allemand : fiche produit recto verso (avec sail360.org), notes de version, manuel de référence, déploiement Android, déploiement Raspberry Pi, note détaillée des évolutions et guide d'installation Raspberry Pi. L'aide intégrée à l'appli est à jour.

## À savoir
- Le paquet Raspberry Pi garde le numéro 2.6.1 (plugin inchangé, nom affiché Sail360). Noms techniques conservés : identifiant du plugin `carnet-de-bord`, paquet npm `signalk-carnet-de-bord`, fichier `signalk-carnet-de-bord-2.6.1.tgz`.
- Les deux packages s'appellent `Sail360_Android_v4.0.0.zip` et `Sail360_RaspberryPi_v4.0.0.zip` ; la version Mac 4.0 (`Sail360.app`) est préparée à part et ne fait pas partie de ces packages.

## Honnêteté : ce qui a été essayé, ce qui ne l'a pas été
La lecture des données du réseau NMEA 2000 par une passerelle Yacht Devices YDWG-02 en Wi-Fi a été essayée à bord par l'auteur et fonctionne.

Le reste n'a pas été essayé en conditions réelles : envoi de commandes vers le réseau (pilote), Bluetooth (capteurs Ruuvi, appareils Victron), veille au mouillage, prévisions Open-Meteo, appareil photo, chiffrement sur Android et Mac, version Mac. Le radar reste une démonstration tant que le boîtier de liaison n'est pas installé.

Sail360 est une aide à la navigation : elle ne remplace ni les cartes officielles à jour, ni les instruments certifiés, ni la veille, ni le jugement du skipper. Non affiliée aux marques citées (Raymarine, Yacht Devices, Victron, Ruuvi, Open-Meteo, Windy).
