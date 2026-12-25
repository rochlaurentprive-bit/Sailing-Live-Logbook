// Exécuté après « npx cap add ios » : ajoute le plugin natif Swift, les permissions et les exceptions réseau local.
// Équivalent iOS de patch-android.js. N'est jamais appelé par la compilation Android.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
const appDir = path.join(root, 'ios', 'App', 'App');
const srcDir = path.join(root, 'native', 'ios');

// 1) fichiers Swift (le plugin BoatLink et le contrôleur qui l'enregistre)
for (const f of fs.readdirSync(srcDir).filter((x) => x.endsWith('.swift'))) {
  fs.copyFileSync(path.join(srcDir, f), path.join(appDir, f));
  console.log('copié', f);
}

// 2) Main.storyboard : utiliser notre contrôleur au lieu de CAPBridgeViewController
const sbPath = path.join(appDir, 'Base.lproj', 'Main.storyboard');
let sb = fs.readFileSync(sbPath, 'utf8');
if (!sb.includes('customClass="MainViewController"')) {
  const re = /customClass="CAPBridgeViewController"\s+customModule="Capacitor"(\s+customModuleProvider="target")?/;
  if (!re.test(sb)) throw new Error('Main.storyboard : CAPBridgeViewController introuvable (modèle Capacitor changé ?)');
  sb = sb.replace(re, 'customClass="MainViewController" customModule="App" customModuleProvider="target"');
  fs.writeFileSync(sbPath, sb);
}
console.log('Main.storyboard mis à jour');

// 3) Info.plist : permissions (en anglais, langue de base de la fiche Apple), réseau local, localisation en arrière-plan
const plPath = path.join(appDir, 'Info.plist');
let pl = fs.readFileSync(plPath, 'utf8');
const str = (k, v) => `\t<key>${k}</key>\n\t<string>${v}</string>\n`;
const add = [];
const want = {
  NSLocalNetworkUsageDescription: 'NOROHE connects over your boat’s Wi-Fi to the instruments gateway, Signal K server or Victron Energy device whose address you enter, to read the boat’s data.',
  NSLocationWhenInUseUsageDescription: 'NOROHE uses your position to show the boat on the chart, record your trips and fetch the weather for where you are.',
  NSLocationAlwaysAndWhenInUseUsageDescription: 'NOROHE keeps using your position while you are connected to the boat, so that the trip keeps being recorded when the screen is locked.',
  NSBluetoothAlwaysUsageDescription: 'NOROHE listens to the Bluetooth broadcasts of your own sensors (Ruuvi, Victron Energy) to show temperature, humidity and battery values.',
  NSMicrophoneUsageDescription: 'NOROHE listens to the sound around you to recognise a vessel’s sound signal (fog horn, whistle blasts). The sound is analysed on the device; it is neither recorded nor sent.',
  NSCameraUsageDescription: 'NOROHE uses the camera when you choose to add a photo to your logbook, notes or documents.',
  NSPhotoLibraryUsageDescription: 'NOROHE reads the photos you choose, to add them to your logbook, notes or documents.',
  NSPhotoLibraryAddUsageDescription: 'NOROHE saves a photo to your library when you ask it to.',
};
for (const [k, v] of Object.entries(want)) if (!pl.includes(`<key>${k}</key>`)) add.push(str(k, v));
if (!pl.includes('<key>UIBackgroundModes</key>')) {
  add.push('\t<key>UIBackgroundModes</key>\n\t<array>\n\t\t<string>location</string>\n\t</array>\n');
}
// HTTP / WebSocket en clair : réseau local uniquement (adresses IP, noms en .local ou sans domaine). Pas d'exception générale.
if (!pl.includes('<key>NSAppTransportSecurity</key>')) {
  add.push('\t<key>NSAppTransportSecurity</key>\n\t<dict>\n\t\t<key>NSAllowsLocalNetworking</key>\n\t\t<true/>\n\t</dict>\n');
}
if (!pl.includes('<key>CFBundleLocalizations</key>')) {
  add.push('\t<key>CFBundleLocalizations</key>\n\t<array>\n' + ['en', 'fr', 'nl', 'de', 'es'].map((l) => `\t\t<string>${l}</string>\n`).join('') + '\t</array>\n');
}
if (add.length) {
  if (!/<\/dict>\s*<\/plist>\s*$/.test(pl)) throw new Error('Info.plist : fin inattendue');
  pl = pl.replace(/<\/dict>\s*<\/plist>\s*$/, add.join('') + '</dict>\n</plist>\n');
  fs.writeFileSync(plPath, pl);
}
console.log('Info.plist mis à jour');

// 4) identifiant et version. Le numéro de build suit la règle Android de scripts/play.js (40.2-q, révision 0 -> 4002170) :
//    IOS_REVISION (0 à 9) permet de renvoyer le même build à Apple, qui refuse deux envois avec le même numéro.
const APP_ID = 'com.norohe.app';
const VER = require(path.join(root, 'package.json')).version;
const BUILD = JSON.parse(execFileSync(process.execPath, [path.join(__dirname, 'play.js'), 'version'],
  { env: { ...process.env, PLAY_REVISION: process.env.IOS_REVISION || '0' } })).code;
const pbx = path.join(root, 'ios', 'App', 'App.xcodeproj', 'project.pbxproj');
let p = fs.readFileSync(pbx, 'utf8');
for (const [k, v] of [['PRODUCT_BUNDLE_IDENTIFIER', APP_ID], ['MARKETING_VERSION', VER], ['CURRENT_PROJECT_VERSION', BUILD]]) {
  const re = new RegExp(`${k} = [^;]+;`, 'g');
  if (!re.test(p)) throw new Error('project.pbxproj : ' + k + ' introuvable');
  p = p.replace(re, `${k} = ${v};`);
}
fs.writeFileSync(pbx, p);
console.log('iOS', APP_ID, VER, '(' + BUILD + ')');

// 5) icône et écran de lancement (on remplace les images du modèle Capacitor)
const assets = path.join(appDir, 'Assets.xcassets');
for (const [dir, file] of [['AppIcon.appiconset', 'AppIcon-1024.png'], ['Splash.imageset', 'splash-2732.png']]) {
  const images = fs.readdirSync(path.join(assets, dir)).filter((f) => f.endsWith('.png'));
  if (!images.length) throw new Error(dir + ' : aucune image (modèle Capacitor changé ?)');
  for (const f of images) fs.copyFileSync(path.join(srcDir, 'assets', file), path.join(assets, dir, f));
  console.log(dir, ':', images.length, 'image(s) remplacée(s)');
}

// 6) manifeste de confidentialité (ajouté au projet Xcode par add-ios-files.rb)
fs.copyFileSync(path.join(srcDir, 'PrivacyInfo.xcprivacy'), path.join(appDir, 'PrivacyInfo.xcprivacy'));
