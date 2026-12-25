# Cartes marines MBTiles (Bretagne → nord de l'Allemagne)

Fabriquées par `.github/workflows/build-cartes.yml`, publiées dans la release **cartes-marines-v2**, en deux styles : suffixe `_standard` ou `_moderne`.
Licences : [LICENCE-CARTES.md](LICENCE-CARTES.md).

| Fichier | Contenu | Zooms |
|---|---|---|
| `<région>_profondeurs.mbtiles` | fond bathymétrique EMODnet (LAT), isobathes, sondes | 6–12 |
| `7-eaux-interieures-nl_profondeurs-NAP.mbtiles` | fonds Rijkswaterstaat des eaux néerlandaises, **réf. NAP** (pas LAT) | 8–14 |
| `<région>_balises.mbtiles` | bouées, balises, feux, ports, écluses, ponts | 9–15 |
| `<région>_dangers.mbtiles` | épaves, roches, obstructions | 9–15 |
| `<région>_zones.mbtiles` | chenaux, DST, zones réglementées, câbles, conduites | 9–15 |

Les fichiers balises, dangers et zones contiennent aussi la table `objets(id, lat, lon, type, nom, tags, geometrie)` : tous les objets dessinés, pour les fiches.
Pictogrammes IALA région A et symboles INT1, identiques dans les deux styles.
Images PNG 256 px ; les trois derniers calques sont transparents et se superposent au premier.
**Indicatif seulement : ne remplace pas les cartes marines officielles.**
