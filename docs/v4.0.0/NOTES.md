# MyBoat360 4.0

L'application « Carnet de bord » s'appelle désormais **MyBoat360** (smartphone, tablette, Mac). Les trajets, notes, photos, check-lists, réglages et sauvegardes de la 3.0 sont conservés : l'APK s'installe par-dessus l'ancienne version.

## Nouveautés
- **Écrans personnalisés** : bibliothèque de 34 formes de cadrans, pages nommées, modèles, panneau d'édition ancré, graphiques dans le temps, outils de régate.
- **Cap vrai ou magnétique** : déclinaison lue sur le réseau ou calculée par un modèle intégré (WMM2025, hors ligne), option pour aligner l'affichage sur le traceur, assistant de contrôle, caps marqués °V ou °M.
- **Mouillage assisté** sur la carte (zoom automatique, vue 3D facultative, chaîne conseillée selon profondeur et marée).
- **Pilote Raymarine** : lecture de l'état, commandes sur geste avec test à quai, virement en mode Vent, assistants de barre en conseil, automatisme facultatif borné à ±1° avec arrêts de sécurité. Émission vers le YDWG-02 (Android) désactivée tant qu'on ne l'active pas.
- **Radar** (écran, couche de carte, zone de garde) : démonstration aujourd'hui ; la liaison réelle par un Raspberry Pi est **prévue, non livrée**.
- **Climat à bord** (sondes Ruuvi en Bluetooth, Android), **appareils Victron en Bluetooth**, synoptique des flux d'énergie, consommation de carburant par sortie.
- **Journal** : fiche de départ (champs obligatoires, météo et marée consignées), notes en journal illustré, photos géolocalisées.
- **Documents de bord** numérisés (recadrage, échéances, chiffrement par phrase secrète), identité du bateau et équipage, messages VHF personnalisés, formalités d'arrivée dans plusieurs pays européens (certaines règles « à vérifier »).
- **Calculs** : heure d'arrivée au choix (VMC ou vitesse fond), VMG calculé sur la vitesse surface, distance d'un trajet sans le bruit du GPS à l'arrêt, extensions des fichiers de polaires.
- **Réglages** regroupés en six familles ; occupation de l'écran revue sur Mac et tablette.
- **Audit des calculs** : 324 cas conformes et 15 écarts documentés sur le banc principal, 44 cas conformes pour le pilote ; erreurs corrigées (vent vrai sans vitesse, antiméridien, cible AIS sans route, échelle de Douglas, formats de position, directions de vagues GRIB, durées météo, profondeur Signal K, statistiques lors d'un changement d'heure, lever et coucher du soleil, horloge qui recule dans le pilote).

## Documentation
La documentation 4.0 est fournie en français, néerlandais, anglais et allemand : fiche produit recto verso, notes de version, manuel de référence, déploiement Android, déploiement Raspberry Pi, note détaillée des évolutions et guide d'installation Raspberry Pi. L'aide intégrée à l'appli est à jour.

## À savoir
- Le paquet Raspberry Pi garde le numéro 2.6.1 (plugin inchangé, nom affiché MyBoat360) ; les fichiers gardent « carnet-de-bord » dans leur nom (nom technique).
- La version Mac 4.0 est préparée à part : elle ne fait pas partie de ce package.

## Non vérifié en conditions réelles
Pilote Raymarine, écriture vers le YDWG-02, radar, capteurs Ruuvi, appareils Victron, mouillage assisté et carburant n'ont été essayés qu'en démonstration et par des tests automatiques, pas sur un bateau. Les services en ligne (prévisions, marées, profondeurs) n'ont pas été appelés pendant les essais. Rien n'a été testé sur iPhone. MyBoat360 est une aide à la décision, pas un système de sécurité.
