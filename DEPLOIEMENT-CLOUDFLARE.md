# Déploiement du site NOROHE sur Cloudflare Pages (norohe.com)

Ce fichier ne contient aucun secret. Il est refusé (404) par le site sur Cloudflare ; sur GitHub Pages il serait en revanche lisible, donc ne le laissez pas dans la branche publiée sur GitHub Pages si cela vous gêne.
Le même dépôt (branche `gh-pages`) fonctionne aussi en site purement statique : sans les fonctions, le bloc d'inscription, le compteur et les liens comptés restent masqués.

## 1. Créer le projet Pages
1. Tableau de bord Cloudflare > Workers & Pages > Create > Pages > Connect to Git.
2. Autoriser GitHub et choisir le dépôt `rochlaurentprive-bit/Sailing-Live-Logbook`.
3. Production branch : `gh-pages`.
4. Framework preset : None. Build command : laisser vide. Build output directory : `/` (la racine ; ou `.`).
5. Save and Deploy. Le dossier `functions/` à la racine est détecté automatiquement.

## 2. Espace KV
1. Workers & Pages > KV > Create a namespace, nom au choix (ex. `sail360`).
2. Projet Pages > Settings > Bindings (ou Functions > KV namespace bindings) > Add > KV namespace : variable name **`SAIL360_KV`**, choisir l'espace créé. À faire pour Production (et Preview si vous testez).

## 3. Variables et secrets (Settings > Variables and Secrets, Production)
| Nom | Type | Rôle |
|---|---|---|
| `DL_ANDROID_URL` | texte | adresse https du fichier Android (ex. lien de la release GitHub). Vide : repli sur la page releases/latest |
| `DL_MAC_URL` | texte | idem pour macOS |
| `ADMIN_TOKEN` | secret | longue chaîne aléatoire ; active l'export CSV. Absent : la route `api/export` répond 404 |
| `RATE_SALT` | secret | chaîne aléatoire pour le hachage de l'IP (limite de débit) |
| `TURNSTILE_SECRET` | secret | facultatif, voir étape 6 |

Après chaque changement de variable ou de liaison KV : Deployments > Retry deployment (ou nouveau commit).

## 4. Domaine norohe.com
1. Le domaine doit utiliser les serveurs de noms de Cloudflare (ajouter le site norohe.com dans Cloudflare et changer les serveurs de noms chez le bureau d'enregistrement), ou, à défaut, un enregistrement CNAME.
2. Projet Pages > Custom domains > Set up a custom domain : `norohe.com`, puis ajouter aussi `www.norohe.com`.
3. Redirection de `www` vers l'apex : Rules > Redirect Rules > Create rule. Condition : Hostname égal à `www.norohe.com`. Action : Dynamic, expression `concat("https://norohe.com", http.request.uri.path)`, code 301, conserver la chaîne de requête. L'enregistrement DNS `www` doit être « Proxied ».
4. SSL/TLS > mode Full (strict) ; activer « Always Use HTTPS ».
5. Les balises canonical, og:url, og:image, `sitemap.xml` et `robots.txt` pointent déjà sur `https://norohe.com/`.

## 5. Vérifications après déploiement
- `https://norohe.com/api/health` répond `{"ok":true}`.
- Le bloc « Être prévenu des nouvelles versions » apparaît sur la page.
- Un clic sur un bouton de téléchargement passe par `api/dl` (redirection 302) et `api/stats` s'incrémente.
- `https://norohe.com/ETAT.md`, `/DEPLOIEMENT-CLOUDFLARE.md` et `/functions/api/dl.js` répondent 404.
- Export : `curl -H "Authorization: Bearer VOTRE_ADMIN_TOKEN" https://norohe.com/api/export -o inscrits.csv`

## 6. Turnstile (facultatif, anti-robot)
1. Cloudflare > Turnstile > Add site pour `norohe.com` : récupérer la clé de site et la clé secrète.
2. Secret `TURNSTILE_SECRET` = clé secrète (étape 3).
3. Dans `js/site.js`, renseigner `TURNSTILE_SITEKEY = '…'` (clé de site).
4. Dans `_headers`, remplacer dans la politique CSP : `script-src 'self'` par `script-src 'self' https://challenges.cloudflare.com` ; `style-src 'self'` par `style-src 'self' 'unsafe-inline'` ; ajouter `frame-src https://challenges.cloudflare.com`. Déployer.
Sans cette étape, tout fonctionne sans captcha (champ leurre + limite de débit).

## 7. Envoi des annonces
Aucun service d'envoi d'e-mail n'est configuré : le site ne fait que collecter les adresses (consentement explicite). Pour annoncer une version, exportez le CSV (étape 5) et écrivez vous-même, ou branchez plus tard un service d'envoi. Chaque inscrit a un code de désinscription (`api/unsubscribe?t=…`) mais aucun e-mail ne le contient tant qu'aucun envoi n'existe : en cas de demande de retrait, supprimez l'entrée dans le KV (clé `sub:…` et `tok:…`).

## 8. Données conservées (pour la page « mentions »)
Compteurs anonymes `dl:android`, `dl:mac`, `dl:day:<date>` (plafond quotidien) ; `dls:<empreinte salée>` (un comptage par visiteur et par jour, expire en 25 h) ; inscrits `sub:<sha256>` (adresse, langue, date, code) et `tok:<code>` ; `rl:<empreinte salée>` (limite de débit, expire en 1 h).

## Variante réellement utilisée : Worker avec fichiers statiques (décembre 2026)

Le projet Cloudflare `sail360` est un Worker relié au dépôt GitHub (branche de production `gh-pages`, commande `npx wrangler deploy`). La configuration est dans `wrangler.jsonc` ; `worker.js` sert les routes `/api/*` avec les mêmes fonctions que `functions/api/`. Les fichiers listés dans `.assetsignore` ne sont jamais servis. Les secrets (`RATE_SALT`, `ADMIN_TOKEN`) se saisissent dans Settings › Variables and Secrets ; l'espace KV se déclare dans `wrangler.jsonc` (`kv_namespaces`, liaison `SAIL360_KV`, avec son identifiant).

## Démo sur une origine séparée : `demo.norohe.com`

- `wrangler.jsonc` déclare `demo.norohe.com` en `custom_domain` : `npx wrangler deploy` crée l'enregistrement DNS et le certificat. S'il existe déjà un enregistrement DNS `demo`, le supprimer avant (sinon le déploiement échoue et l'ancienne version reste en ligne).
- `run_worker_first: true` : toutes les requêtes passent par `worker.js`, qui choisit selon le nom d'hôte. Sur `demo.norohe.com` : seulement `/app/` (et `/` qui y redirige). Ailleurs : `/app/*` redirige (302) vers `https://norohe.com/demo`. Chaque fichier servi compte donc comme une requête Worker (offre gratuite : 100 000 par jour, au-delà réponse 429 pour tout le site).
- La règle Cloudflare de redirection `www` vers l'apex, si elle existe, ne doit pas toucher `demo`.
- Après déploiement, vérifier :
  - `curl -sI https://demo.norohe.com/app/` : 200, `frame-ancestors https://norohe.com https://www.norohe.com`, `x-robots-tag: noindex`, pas de `x-frame-options` ;
  - `curl -sI https://norohe.com/app/` : 302 vers `https://norohe.com/demo` ;
  - `curl -sI https://demo.norohe.com/api/health` et `https://demo.norohe.com/index.html` : 404 ;
  - `https://norohe.com/demo` : la démo se lance, les raccourcis, la langue et la réinitialisation répondent.
- L'adresse `*.workers.dev` se comporte comme `norohe.com` : la démo ne s'y affiche pas (cadre refusé), c'est voulu.
