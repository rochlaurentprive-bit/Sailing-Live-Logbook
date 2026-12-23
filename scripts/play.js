// Compilation Google Play (voir .github/workflows/build-aab.yml). N'est jamais utilisé par l'APK du site.
//   node scripts/play.js deps      avant « npm install » : passe la copie de travail à Capacitor 8 (API 36)
//   node scripts/play.js android   après patch-android.js : identifiant, version et signature Play
//   node scripts/play.js version   affiche versionCode et versionName
// Les modifications ne sont faites que dans la copie de travail du serveur de compilation : rien n'est enregistré dans le dépôt.
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const APP_ID = 'com.norohe.app';
// Versions exactes : Capacitor 8 cible et compile avec l'API 36.
const DEPS = {
  dependencies: {
    '@capacitor-community/bluetooth-le': '8.4.0',
    '@capacitor/android': '8.7.1',
    '@capacitor/core': '8.7.1',
    '@capacitor/filesystem': '8.1.7',
    '@capacitor/share': '8.0.4',
    '@capacitor/geolocation': '8.2.7',
    '@capacitor/haptics': '8.0.3',
    '@capacitor/local-notifications': '8.3.2',
  },
  devDependencies: { '@capacitor/cli': '8.7.1' },
};

const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const write = (p, s) => fs.writeFileSync(path.join(root, p), s);
function fail(msg) { console.error('ERREUR : ' + msg); process.exit(1); }
// remplacement qui échoue si le texte attendu a disparu (modèle Android modifié)
function sub(s, re, by, what) { if (!re.test(s)) fail('introuvable : ' + what); return s.replace(re, by); }

// versionCode = (majeur*10000 + mineur*100 + lettre du build) * 10 + révision ; exemple : build 40.2-q, révision 0 → 4002170
function version() {
  const name = JSON.parse(read('package.json')).version;
  const m = read('www/index.html').match(/\bAPP_BUILD\s*=\s*'([^']+)'/);
  if (!m) fail('APP_BUILD introuvable dans www/index.html');
  const b = m[1].match(/^(\d+)(?:\.(\d+))?(?:-([a-z]))?$/);
  if (!b || +(b[2] || 0) > 99) fail('APP_BUILD « ' + m[1] + ' » : forme attendue 40, 40.2 ou 40.2-q');
  const rev = +(process.env.PLAY_REVISION || 0);
  if (!Number.isInteger(rev) || rev < 0 || rev > 9) fail('la révision doit être un chiffre de 0 à 9');
  const code = (b[1] * 10000 + (b[2] || 0) * 100 + (b[3] ? b[3].charCodeAt(0) - 96 : 0)) * 10 + rev;
  return { code, name: `${name} (${m[1]})` };
}

const mode = process.argv[2];
if (mode === 'version') {
  console.log(JSON.stringify(version()));
} else if (mode === 'deps') {
  const pkg = JSON.parse(read('package.json'));
  // toute dépendance ajoutée plus tard à l'APK doit aussi recevoir sa version Capacitor 8 ici
  for (const k of ['dependencies', 'devDependencies']) {
    const unknown = Object.keys(pkg[k] || {}).filter((d) => !DEPS[k][d]);
    if (unknown.length) fail('dépendance sans version Play dans scripts/play.js : ' + unknown.join(', '));
    for (const d of Object.keys(pkg[k] || {})) pkg[k][d] = DEPS[k][d];
  }
  write('package.json', JSON.stringify(pkg, null, 2) + '\n');
  const cfg = JSON.parse(read('capacitor.config.json'));
  if (cfg.android) delete cfg.android.adjustMarginsForEdgeToEdge;   // option supprimée en Capacitor 8 (marges gérées par SystemBars)
  write('capacitor.config.json', JSON.stringify(cfg, null, 2) + '\n');
  // Version Play : sans lien de soutien ni carte Windy (voir PLAY_BUILD dans www/index.html)
  write('www/index.html', sub(read('www/index.html'), /\bconst PLAY_BUILD=false;/, 'const PLAY_BUILD=true;', 'PLAY_BUILD dans www/index.html'));
  console.log('Capacitor 8 sélectionné pour cette compilation');
} else if (mode === 'android') {
  const v = version();
  const gp = 'android/app/build.gradle';
  let g = read(gp);
  // Seul l'identifiant d'installation change. Le « namespace » (paquet Java de native/java) reste com.carnetdebord.app.
  g = sub(g, /applicationId\s+"[^"]*"/, `applicationId "${APP_ID}"`, 'applicationId');
  g = sub(g, /versionCode\s+\d+/, `versionCode ${v.code}`, 'versionCode');
  g = sub(g, /versionName\s+"[^"]*"/, `versionName "${v.name}"`, 'versionName');
  // Clé de téléversement : lue dans l'environnement au moment de la compilation, jamais écrite dans un fichier.
  g = sub(g, /signingConfigs\s*\{/, `signingConfigs {
        play {
            storeFile file(System.getenv("PLAY_KEYSTORE_FILE") ?: "cle-play-absente")
            storePassword System.getenv("PLAY_KEYSTORE_PASSWORD")
            keyAlias System.getenv("PLAY_KEY_ALIAS")
            keyPassword System.getenv("PLAY_KEY_PASSWORD")
        }`, 'signingConfigs');
  g = sub(g, /release\s*\{/, 'release {\n            signingConfig signingConfigs.play', 'buildTypes release');
  write(gp, g);
  const sp = 'android/app/src/main/res/values/strings.xml';
  let s = read(sp);
  for (const k of ['package_name', 'custom_url_scheme']) s = sub(s, new RegExp(`(<string name="${k}">)[^<]*`), `$1${APP_ID}`, k);
  write(sp, s);
  const vars = read('android/variables.gradle');
  if (!/targetSdkVersion\s*=\s*36\b/.test(vars) || !/compileSdkVersion\s*=\s*36\b/.test(vars)) fail('le projet Android ne vise pas l\'API 36');
  console.log(`${APP_ID} versionCode ${v.code} versionName ${v.name}, API 36`);
} else fail('usage : node scripts/play.js deps|android|version');
