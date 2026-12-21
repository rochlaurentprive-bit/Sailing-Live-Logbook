# Documentation par version (Sail360 · sail360.org)

Chaque version a un dossier `docs/v<version>/<langue>/` (fr, nl, en, de ; es si demandé), avec les mêmes noms de fichiers :

| Fichier | Contenu | Dans quel package |
|---|---|---|
| `0-Fiche-produit.pdf` | fiche produit recto verso | Android et Raspberry Pi |
| `1-Notes-de-version.pdf` | notes de version | Android et Raspberry Pi |
| `2-Manuel.pdf` | manuel de référence | Android et Raspberry Pi |
| `3-Deploiement-Android.pdf` | note de déploiement Android | Android |
| `3-Deploiement-RaspberryPi.pdf` | note de déploiement Pi | Raspberry Pi |
| `4-Note-detaillee-evolution.pdf` | quoi, comment, pourquoi, impacts | Android et Raspberry Pi |
| `5-Guide-Installation-RaspberryPi.pdf` | guide d'installation illustré du Pi (à mettre à jour à chaque version) | Raspberry Pi |

Facultatif : `docs/v<version>/NOTES.md` = texte de la publication GitHub.

## Process pour chaque nouvelle version
1. Changer la version dans `package.json` (et `APP_VERSION` dans `www/index.html`).
2. Générer les documents dans la langue (ou les 5 langues) choisie, les déposer dans `docs/v<version>/<langue>/`.
3. Pousser, puis lancer **Actions > Publier les 2 packages** (ou pousser le tag `v<version>`).
4. Récupérer, dans l'onglet **Releases**, les deux fichiers :
   `Sail360_Android_v<version>.zip` et `Sail360_RaspberryPi_v<version>.zip`.

Le workflow compile l'APK, empaquette le plugin Pi, lance les tests (non-régression sans Pi + plugin + InfluxDB) et refuse de publier si l'un échoue ou si la documentation manque.

À chaque version, les documents citent le site **sail360.org** et rappellent ce qui a été essayé ou non (voir `docs/v<version>/NOTES.md`). Noms techniques conservés : plugin Signal K `carnet-de-bord`, paquet npm `signalk-carnet-de-bord`, fichier APK `carnet-de-bord-<version>.apk`.
