# Déploiement du site Sail360 sur Cloudflare Pages (sail360.org)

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

## 4. Domaine sail360.org
1. Le domaine doit utiliser les serveurs de noms de Cloudflare (ajouter le site sail360.org dans Cloudflare et changer les serveurs de noms chez le bureau d'enregistrement), ou, à défaut, un enregistrement CNAME.
2. Projet Pages > Custom domains > Set up a custom domain : `sail360.org`, puis ajouter aussi `www.sail360.org`.
3. Redirection de `www` vers l'apex : Rules > Redirect Rules > Create rule. Condition : Hostname égal à `www.sail360.org`. Action : Dynamic, expression `concat("https://sail360.org", http.request.uri.path)`, code 301, conserver la chaîne de requête. L'enregistrement DNS `www` doit être « Proxied ».
4. SSL/TLS > mode Full (strict) ; activer « Always Use HTTPS ».
5. Les balises canonical, og:url, og:image, `sitemap.xml` et `robots.txt` pointent déjà sur `https://sail360.org/`.

## 5. Vérifications après déploiement
- `https://sail360.org/api/health` répond `{"ok":true}`.
- Le bloc « Être prévenu des nouvelles versions » apparaît sur la page.
- Un clic sur un bouton de téléchargement passe par `api/dl` (redirection 302) et `api/stats` s'incrémente.
- `https://sail360.org/ETAT.md`, `/DEPLOIEMENT-CLOUDFLARE.md` et `/functions/api/dl.js` répondent 404.
- Export : `curl -H "Authorization: Bearer VOTRE_ADMIN_TOKEN" https://sail360.org/api/export -o inscrits.csv`

## 6. Turnstile (facultatif, anti-robot)
1. Cloudflare > Turnstile > Add site pour `sail360.org` : récupérer la clé de site et la clé secrète.
2. Secret `TURNSTILE_SECRET` = clé secrète (étape 3).
3. Dans `js/site.js`, renseigner `TURNSTILE_SITEKEY = '…'` (clé de site).
4. Dans `_headers`, remplacer dans la politique CSP : `script-src 'self'` par `script-src 'self' https://challenges.cloudflare.com` ; `style-src 'self'` par `style-src 'self' 'unsafe-inline'` ; ajouter `frame-src https://challenges.cloudflare.com`. Déployer.
Sans cette étape, tout fonctionne sans captcha (champ leurre + limite de débit).

## 7. Envoi des annonces
Aucun service d'envoi d'e-mail n'est configuré : le site ne fait que collecter les adresses (consentement explicite). Pour annoncer une version, exportez le CSV (étape 5) et écrivez vous-même, ou branchez plus tard un service d'envoi. Chaque inscrit a un code de désinscription (`api/unsubscribe?t=…`) mais aucun e-mail ne le contient tant qu'aucun envoi n'existe : en cas de demande de retrait, supprimez l'entrée dans le KV (clé `sub:…` et `tok:…`).

## 8. Données conservées (pour la page « mentions »)
Compteurs anonymes `dl:android`, `dl:mac`, `dl:<plateforme>:<date>` ; inscrits `sub:<sha256>` (adresse, langue, date, code) et `tok:<code>` ; `rl:<empreinte salée>` (limite de débit, expire en 1 h).

## Variante réellement utilisée : Worker avec fichiers statiques (décembre 2026)

Le projet Cloudflare `sail360` est un Worker relié au dépôt GitHub (branche de production `gh-pages`, commande `npx wrangler deploy`). La configuration est dans `wrangler.jsonc` ; `worker.js` sert les routes `/api/*` avec les mêmes fonctions que `functions/api/`. Les fichiers listés dans `.assetsignore` ne sont jamais servis. Les secrets (`RATE_SALT`, `ADMIN_TOKEN`) se saisissent dans Settings › Variables and Secrets ; l'espace KV se déclare dans `wrangler.jsonc` (`kv_namespaces`, liaison `SAIL360_KV`, avec son identifiant).
