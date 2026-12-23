// Version de TEST Android (voir .github/workflows/build-test.yml). N'est jamais utilisée par l'APK du site ni par Google Play.
//   node scripts/test-build.js   après patch-android.js
// Donne à l'appli un autre identifiant d'installation et un autre nom : « NOROHE Test » s'installe à côté de NOROHE,
// avec ses propres données. Rien n'est enregistré dans le dépôt : seule la copie de travail du serveur est modifiée.
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const APP_ID = 'com.norohe.test';
const APP_NAME = 'NOROHE Test';

const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const write = (p, s) => fs.writeFileSync(path.join(root, p), s);
function fail(msg) { console.error('ERREUR : ' + msg); process.exit(1); }
// remplacement qui échoue si le texte attendu a disparu (modèle Android modifié)
function sub(s, re, by, what) { if (!re.test(s)) fail('introuvable : ' + what); return s.replace(re, by); }

const gp = 'android/app/build.gradle';
let g = read(gp);
// Seul l'identifiant d'installation change. Le « namespace » (paquet Java de native/java) reste com.carnetdebord.app.
g = sub(g, /applicationId\s+"[^"]*"/, `applicationId "${APP_ID}"`, 'applicationId');
write(gp, g);

const sp = 'android/app/src/main/res/values/strings.xml';
let s = read(sp);
for (const k of ['app_name', 'title_activity_main']) s = sub(s, new RegExp(`(<string name="${k}">)[^<]*`), `$1${APP_NAME}`, k);
for (const k of ['package_name', 'custom_url_scheme']) s = sub(s, new RegExp(`(<string name="${k}">)[^<]*`), `$1${APP_ID}`, k);
write(sp, s);

const build = (read('www/index.html').match(/APP_BUILD='([^']*)'/) || [])[1] || '?';
console.log(`${APP_NAME} (${APP_ID}), build ${build}`);
