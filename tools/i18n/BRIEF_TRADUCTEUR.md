# Brief du traducteur NOROHE (une langue par traducteur)

Tu traduis l'application NOROHE dans **une seule langue**, celle qu'on t'a attribuée : `it` (italien), `pt` (portugais du Portugal), `el` (grec), `sv` (suédois), `da` (danois), `nb` (norvégien bokmål) ou `fi` (finnois). Dans ce document, `<langue>` désigne ce code. Tout ce dont tu as besoin est ici ; tu n'as pas à lire le code de l'appli.

## 1. Ce qu'est NOROHE et à qui tu parles

NOROHE est une application de navigation à la voile (téléphone, tablette, ordinateur) : instruments en direct (vent, vitesse, profondeur, cap), carte, journal de bord automatique, énergie du bord (batteries, panneaux solaires), routage météo, marées, mouillage, pilote automatique, et un « pense-bête » du marin (feux, balisage, signaux sonores, règles de barre, homme à la mer, messages radio VHF, manœuvres de port).

Le lecteur est un **plaisancier à la voile**, souvent chef de bord d'un voilier de 8 à 15 m, qui lit l'écran en mer, parfois dans l'urgence. Le texte français est direct, concret, sans jargon informatique, et **tutoie** le lecteur. L'appli est une *aide à la décision* : elle ne donne jamais d'ordre (« à envisager », « vérifie », jamais « tu dois »). Garde ce ton.

Forme d'adresse et style, par langue :

| Langue | Adresse | Boutons et commandes | Guillemets |
|---|---|---|---|
| `it` | **tu** (« Tocca », « Scegli ») | impératif à la 2e personne : « Salva », « Chiudi », « Annulla » | “…” |
| `pt` | **tu**, portugais du Portugal (« Toca », « Escolhe ») ; jamais « você », jamais de tournure brésilienne (« ecrã », « ficheiro », « definições », « telemóvel », « guardar ») | infinitif : « Guardar », « Fechar », « Cancelar » | “…” |
| `el` | **εσύ**, deuxième personne du singulier (« Πάτησε », « Διάλεξε ») | nom d'action ou impératif court : « Αποθήκευση », « Κλείσιμο », « Ακύρωση » | “…” |
| `sv` | **du** | impératif : « Spara », « Stäng », « Avbryt » | ”…” |
| `da` | **du** | impératif : « Gem », « Luk », « Annuller » | “…” |
| `nb` | **du** | impératif : « Lagre », « Lukk », « Avbryt » | “…” |
| `fi` | **sinä** (2e personne du singulier ; le passif quand il est plus naturel) | impératif : « Tallenna », « Sulje », « Peruuta » | ”…” |

N'utilise pas les guillemets « … » dans ta traduction (l'appli les transforme en “…” dans une partie des textes seulement, ce qui donnerait un résultat inégal).

## 2. Où sont les fichiers

Répertoire de travail : `/home/claude/wt/langues`.

- **À traduire** : `tools/i18n/lots/<langue>/NNN-module.jsonl` (environ 120 lots, 7 100 chaînes, 360 000 caractères de français). Les lots sont groupés par module de l'appli, pour garder un vocabulaire constant : fais-les dans l'ordre des numéros.
- **Ta sortie** : `tools/i18n/lots/<langue>/traduit/NNN-module.jsonl`, **même nom de fichier que le lot**.
- **Glossaire de ta langue** : `tools/i18n/glossaire/<langue>.tsv` (à lire avant de commencer, à compléter au fil du travail).
- **Tes doutes** : `tools/i18n/lots/<langue>/doutes.tsv` (à créer).

Tu n'écris **rien d'autre**. En particulier :
- tu ne modifies jamais `www/index.html`, ni `tools/i18n/traductions/`, ni les lots d'origine, ni les fichiers d'une autre langue ;
- tu n'exécutes jamais `injecter` ni `construire` (six autres traducteurs travaillent en même temps sur le même dépôt) ;
- tu ne fais aucune commande `git` (ni commit, ni add, ni checkout).

## 3. Format d'entrée et de sortie

Un lot est un fichier JSONL : **un objet JSON par ligne**.

Entrée (exemple) :

```
{"id":"uwpNIv","fr":"Démarrer un trajet","en":"Start a trip","ctx":"écran v-live","max":26}
{"id":"Xk3_aB","fr":"Route modifiée : {1} points, {2} milles","en":"Route changed: {1} points, {2} miles","ctx":"Routage","max":64}
{"id":"q9ZrT1","fr":"• Tiens-toi <b>au vent</b> de l’homme à la mer.","en":"• Stay <b>upwind</b> of the person in the water.","ctx":"HOMME-A-LA-MER","max":82}
```

- `id` : identifiant de la chaîne, à recopier tel quel.
- `fr` : texte source. **C'est lui qui fait foi.**
- `en` : traduction anglaise existante, en appui (elle précise souvent le sens, voir § 8).
- `ctx` : module ou écran où le texte apparaît (indicatif : c'est le premier endroit où le texte a été trouvé, il peut être approximatif).
- `max` : longueur maximale conseillée de ta traduction, en caractères.
- `regle` (parfois) : `"procedure"` = le texte contient des mots de procédure radio à garder tels quels (§ 6).

Sortie attendue, pour ces trois lignes en italien :

```
{"id":"uwpNIv","t":"Avvia un viaggio"}
{"id":"Xk3_aB","t":"Rotta modificata: {1} punti, {2} miglia"}
{"id":"q9ZrT1","t":"• Tieniti <b>sopravvento</b> rispetto all’uomo in mare."}
```

- Une ligne par chaîne du lot, **toutes** les chaînes du lot, dans le même ordre, rien d'autre (pas de commentaire, pas de ligne vide au milieu, pas de bloc Markdown).
- Seulement les champs `id` et `t`. Le champ `src` (source officielle) ne sert que pour le vocabulaire réglementaire (§ 6).
- JSON valide : les guillemets droits `"` dans le texte s'écrivent `\"`, un retour à la ligne s'écrit `\n`. Écris le fichier en UTF-8.

## 4. Ce qui doit rester intact (le contrôle refuse le lot sinon)

- **Variables** `{1}`, `{2}`, `{n}`, `%s`, `${…}` : toutes présentes, chacune une fois ; tu peux changer leur ordre si la grammaire le demande. N'ajoute pas d'espace à l'intérieur.
- **Balises HTML** `<b>`, `</b>`, `<br>`, `<span class="…">`… : mêmes balises, écrites à l'identique, autour des mots correspondants.
- **Entités** `&nbsp;`, `&amp;`, `&lt;`… : conservées.
- **Puce ou symbole de début** (`•`, `●`, `▬`, `→`, `★`, `✓`, `⚠`…) : conservé au début.
- **Espaces de début et de fin** : identiques à ceux du français (certains textes sont collés à une valeur).
- **Retours à la ligne** : même nombre.
- **Majuscules** : même casse que la source (un texte tout en capitales reste en capitales ; un libellé sans majuscule initiale, comme « repos » ou « dans », n'en prend pas : il est inséré au milieu d'une ligne).
- Interdits dans `t` : `</script`, `<!--`, le caractère `¤`, les caractères de contrôle.

## 5. Longueurs

L'appli tient sur un téléphone de 360 px de large. `max` est calculé sur la plus longue des cinq langues existantes : jusqu'à 40 caractères de français, `max` = 1,25 × cette longueur + 3 ; au-delà, 1,5 × + 10.

- **Libellés courts** (boutons, onglets, tuiles, titres de colonnes : `max` ≤ 40) : respecte `max`. Si le mot juste est trop long, cherche plus court (abréviation courante des marins, mot plus simple) plutôt qu'une coupure. Les onglets du bas de l'écran font au plus 8 à 10 caractères.
- **Phrases et paragraphes** : `max` est un repère ; un dépassement donne un avertissement, pas un refus. Reste concis.
- Finnois et grec sont les langues qui dépassent le plus : surveille-les.

## 6. Ce qui ne se traduit PAS

1. **Mots de procédure radio** : MAYDAY, PAN PAN, SÉCURITÉ (prononcé « sécurité », mot international), MAYDAY RELAY, SILENCE MAYDAY, SILENCE FINI, PRUDONCE, THIS IS, OVER, OUT, RECEIVED, ROGER, SAY AGAIN, ALL STATIONS. Toujours tels quels, en capitales. Les chaînes marquées `"regle":"procedure"` sont refusées si un de ces mots manque.
2. **Alphabet d'épellation UIT et chiffres radio** : ALFA, BRAVO… ZULU ; WUN, TOO, TREE, FOWER, FIFE, NINER.
3. **Le vocabulaire des messages VHF** n'est pas dans tes lots : le message radio reste dans l'une des cinq langues existantes (anglais d'office). Si une phrase de ton lot cite un exemple de message radio, laisse l'exemple en anglais.
4. **Termes réglementaires** (catégories de navires, feux, marques et signaux du Règlement international pour prévenir les abordages en mer, COLREG / RIPAM ; marques du balisage AISM ; noms des degrés de l'échelle de Beaufort ; points cardinaux abrégés) : n'emploie **que** le terme officiel de ta langue, tel qu'il figure dans le glossaire avec le statut `sourcé`, ou tel que tu l'as lu toi-même dans le texte officiel cité en tête du glossaire. Sinon, **laisse le terme anglais** de la colonne `en` dans ta phrase et note-le dans `doutes.tsv`. N'invente jamais un terme réglementaire.
5. **Abréviations et sigles internationaux** : caractères des feux (Fl, LFl, Oc, Iso, Q, VQ, Mo, F, Al), couleurs des feux sur les cartes (R, G, W, Y), unités (kn, NM, m, hPa, °C, V, A, Ah, W, Wh, L), sigles (GPS, AIS, MMSI, DSC / ASN, EPIRB, PLB, MOB, COG, SOG, STW, TWA, TWS, TWD, AWA, AWS, VMG, VMC, CPA, TCPA, ETA, UTC, GRIB, NMEA 2000, Signal K, Bluetooth, Wi-Fi). Suis ce que fait la colonne `en`.
6. **Noms propres et marques** : NOROHE, « Victron Energy » (toujours en entier), Raymarine, B&G, Garmin, ORCA, YachtSense, Yacht Devices, Ruuvi, Windy, Open-Meteo, Squid, Saildocs, Raspberry Pi, Android, Mac, Windows, Google Play ; organismes et sources cités (SHOM, UKHO, RNLI, KNRM, US Sailing, RYA, FFVoile, Météo-France, Rijkswaterstaat, NWS…) et **titres d'ouvrages, de pages ou de formulaires étrangers** (« Safe boating », « Float to Live », « Submit a Pleasure Craft Report », GC27…) : laissés dans leur langue d'origine. Tu peux ajouter une courte glose entre parenthèses, comme le fait la colonne `en`.
7. **Noms de fichiers, de champs techniques, exemples de saisie** (« ex. OT1234 », « +32 … », adresses, noms de réglages techniques) : recopie les valeurs, traduis seulement « ex. ».
8. **Chiffres, valeurs, seuils, numéros de règles, canaux VHF** : jamais modifiés. Ne « corrige » aucune donnée, même si elle te semble fausse : note-la dans `doutes.tsv`.

## 7. Vocabulaire marin et glossaire

- Emploie le **vocabulaire réel des marins** de ta langue (bâbord / tribord, allures, voiles, feux, marques, marées, mouillage), pas une traduction mot à mot. Exemple : « près » est une allure (close-hauled), pas « proche » ; « mouillage » est l'ancrage ; « quart » est le tour de veille (watch) ; « bout » est un cordage ; « taquet », « winch », « drisse », « écoute » ont un nom précis dans chaque langue.
- **Lis d'abord** `tools/i18n/glossaire/<langue>.tsv`. Colonnes (tabulations) : terme français, anglais, terme retenu, source, statut. Statuts : `sourcé` (lu dans la source citée), `usage courant, à confirmer` (vocabulaire courant, pas encore vérifié), `à sourcer` (rien de retenu). Emploie les termes du glossaire de façon constante.
- **Ajoute au glossaire** chaque terme marin que tu choisis et qui n'y est pas (une ligne par terme, mêmes colonnes). Statut `usage courant, à confirmer`, sauf si tu as réellement lu le terme dans une source : alors `sourcé`, avec la référence précise (titre, article ou adresse). N'écris jamais `sourcé` de mémoire. Ne modifie pas le statut des lignes existantes sans source lue.
- **En cas de doute sur un terme marin, ne l'invente pas** : garde le terme anglais dans ta phrase et note-le dans `doutes.tsv`.
- **Constance** : le même terme français se traduit toujours de la même façon dans un même sens. Quand un texte cite entre guillemets le nom d'un écran, d'un onglet ou d'un bouton (« Réglages › Langue et apparence », « Démarrer un trajet »), emploie **exactement** la traduction déjà donnée à ce libellé. Pour la retrouver :
  `NODE_PATH=$(npm root -g) node tools/i18n/i18n.js chercher <langue> "Démarrer un trajet"`
  (cherche dans le français et l'anglais ; affiche la traduction déjà retenue, dans les traductions enregistrées et dans tes lots déjà traduits).

Fichier `tools/i18n/lots/<langue>/doutes.tsv` : une ligne par doute, colonnes séparées par des tabulations : `id`, texte français, ce que tu as écrit, raison du doute (terme sans équivalent sûr, terme réglementaire sans source, donnée qui semble fausse, sens ambigu…).

## 8. Pièges connus

- **Textes à double sens** : 107 textes français identiques ont deux sens, départagés par l'anglais. Ils apparaissent comme deux chaînes distinctes, avec le même `fr` et un `en` différent. Traduis **le sens de l'anglais**. Exemples : « Cap » = Heading (cap du bateau) ou Course (route à suivre), et parfois un cap géographique ; « Annuler » = Cancel ou Undo ; « Départ » = Start (ligne de départ, début) ou Departure ; « Moteur » = Engine ou Power-driven (navire à propulsion mécanique) ; « manœuvre » = manoeuvre ou « gives way » ; « en cours » = in progress ou ongoing ; « Barre » = Helm ou Steering ; « Vent apparent » = Apparent wind ou Apparent.
- **Quand le français et l'anglais divergent**, le français fait foi pour le sens, l'anglais pour lever une ambiguïté. Si l'anglais contient une erreur manifeste, traduis le français et note-le dans `doutes.tsv`.
- **Mots très courts** (« De », « dans », « reste », « long », « sur ») : ce sont des morceaux de phrases assemblées par l'appli (« De 14:00 », « dans 3 h », « reste 2 M »). Regarde l'anglais (« From », « in », « remaining ») et garde un mot qui fonctionne placé devant ou derrière une valeur.
- **Phrases à valeurs** : « {1} sur {2} », « dans {1} h {2} min » : la valeur est insérée telle quelle ; vérifie que l'accord fonctionne au singulier comme au pluriel (préfère une tournure neutre, comme la source : « {1} balise(s) »).
- **Unités** : le français écrit « nds » pour les nœuds ; dans ta langue écris `kn`. Les milles nautiques : comme dans la colonne `en`. Garde l'espace entre le nombre et l'unité.
- **Nombres** : virgule décimale dans les sept langues, donc garde les nombres du français (« 1,5 ») et non ceux de l'anglais (« 1.5 »). Heures : `14:30` (pas « 14 h 30 »).
- **Typographie française à ne pas reproduire** : pas d'espace avant `:` `;` `!` `?` dans ta langue ; les « › » des chemins de menu (« Réglages › Langue ») se gardent tels quels.
- **Apostrophe** : utilise l'apostrophe typographique `’` comme la source.
- **Grec** : sigma final `ς` en fin de mot ; pas d'accent tonique sur un texte tout en capitales ; point d'interrogation `;` ; garde en lettres latines les sigles, unités, marques et mots de procédure du § 6 ; écris les points cardinaux et autres termes du § 6.4 en anglais tant qu'ils ne sont pas `sourcé`.
- **Portugais** : norme du Portugal, accord orthographique de 1990.
- **Norvégien** : bokmål, formes modérées et courantes.
- **Finnois** : attention aux cas quand une valeur `{1}` est insérée ; préfère une tournure où la valeur reste au nominatif (« Syvyys: {1} m »).
- **Sécurité** : dans les fiches « homme à la mer », « détresse », « feux », « sons », « règles de route », chaque mot compte. Traduis fidèlement, sans rien ajouter, sans rien adoucir, sans rien omettre ; les formules « aide à la décision », « à envisager », « estimation » restent.
- Le nom de bateau d'exemple est « Mon voilier » : traduis-le simplement, sans inventer de nom propre.

## 9. Contrôle (obligatoire avant de passer au lot suivant)

```
cd /home/claude/wt/langues
NODE_PATH=$(npm root -g) node tools/i18n/i18n.js controler <langue> tools/i18n/lots/<langue>/traduit/NNN-module.jsonl
```

Cette commande **n'écrit rien**. Elle applique exactement les refus et avertissements de l'injection finale :

- `REFUS` : à corriger, toujours (variable, balise, entité ou puce perdue ; espace de début ou de fin ; traduction vide ; JSON illisible ; identifiant inconnu ou en double ; mot de procédure absent ; lettres d'un autre alphabet).
- `avert.` longueur : à corriger pour les libellés courts (`max` ≤ 40) ; toléré pour une phrase si tu ne peux pas faire plus court sans perdre le sens.
- `avert.` « identique au français » : à vérifier (acceptable pour un nom propre ou un mot international).
- `avert.` « aucune lettre grecque » (grec seulement) : à vérifier.
- « chaînes du lot sans traduction acceptée » : il manque des lignes ; le lot n'est pas fini.
- « recopiées de l'anglais » : normal pour quelques sigles ou termes laissés en anglais selon le § 6 ; au-delà de 30 % du lot, le lot est à revoir.

Un lot est terminé quand sa ligne commence par `OK`.

État d'ensemble de ta langue (lots complets, à revoir, à faire, et nom du prochain lot) :

```
NODE_PATH=$(npm root -g) node tools/i18n/i18n.js controler <langue>
```

## 10. Reprise après une interruption

Lance la commande d'état d'ensemble ci-dessus. **Un lot déjà présent dans `traduit/` et marqué `OK` n'est pas refait.** Corrige les lots `À REVOIR`, puis continue avec « prochain ». Écris chaque lot traduit dans son fichier dès qu'il est fini (ne garde pas plusieurs lots en mémoire). Si les lots d'origine ont disparu du disque, préviens le coordinateur : ne les régénère pas toi-même.

## 11. Ton rapport final (court)

Nombre de lots `OK` sur le total, nombre d'avertissements restants et pourquoi, nombre de lignes ajoutées au glossaire (dont `sourcé`, avec quelles sources lues), nombre de doutes et les trois plus importants, et ce que tu n'as pas pu vérifier. Rappelle que la traduction n'a été relue par aucune personne dont c'est la langue.
