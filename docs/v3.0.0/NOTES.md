# Carnet de bord 3.0

Nouvelle version majeure : nouvelle apparence « Relief », AIS plus complet, veille au mouillage, marées et courants, routage plus prudent, journal et assistant de quart, énergie par élément, polaires apprises, et **application macOS** (Apple Silicon).

**Disponible sur Android et macOS** (Raspberry Pi en option).

## Nouveautés
- Apparence **Relief** par défaut (retour possible au thème Classique dans Réglages), six tableaux de bord, réglage de fluidité.
- **AIS** : alarmes CPA/TCPA réglables, proximité, cible perdue, balises de détresse, pictogrammes par type de navire (source YDWG-02 en direct).
- **Veille au mouillage** : cercle d'évitage, bascule du vent, profondeur, perte GPS.
- **Marées et courants** (modèle Open-Meteo), eau sous la quille et alarme facultative.
- **Routage** avec tirant d'eau + marge, vérification du tracé, recalcul proposé en navigation, masque terre / mer.
- **Journal** étendu, assistant de quart, relecture d'un trajet sur la carte.
- **Énergie** par batterie et par réservoir, **polaires apprises** de vos navigations.
- **macOS** : appli Mac avec liaison TCP directe au YDWG-02.

## À savoir avant de mettre à jour
- Vos réglages sont conservés. L'intervalle du journal passe à 60 min pour les nouvelles installations ; une valeur déjà enregistrée (15 min) est conservée.
- Le thème Relief devient l'apparence par défaut ; Réglages > Apparence permet de revenir au Classique.
- Sur Android, l'APK s'installe par-dessus la version précédente ; pas de retour arrière sans désinstaller.
- Sur Raspberry Pi : plugin inchangé depuis la 2.6.1. L'AIS n'est pas lu depuis Signal K.

## Mises en garde
Aide à la navigation : ne remplace ni les cartes officielles ni la veille. Les marées sont des données de modèle (maille d'environ 8 km, niveau moyen de la mer), non adaptées à la navigation côtière. Les services en ligne (Open-Meteo, EMODnet) n'ont pas été appelés en conditions réelles pendant le développement. Rien n'a été testé sur iPhone. L'appli Mac n'est pas signée par Apple (premier lancement : clic droit > Ouvrir).

## Fichiers
Android : `Carnet-de-bord_Android_v3.0.0.zip` ; Raspberry Pi : `Carnet-de-bord_RaspberryPi_v3.0.0.zip` ; Mac : workflow « Construire l'appli Mac » (DMG et ZIP). Documentation en français, néerlandais, anglais et allemand dans `docs/v3.0.0/`.
