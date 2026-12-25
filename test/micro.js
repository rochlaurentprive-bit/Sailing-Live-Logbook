/* « Écouter autour de moi » : le détecteur écoute les sons que le lecteur synthétise (rendus hors ligne, aucun micro), avec et sans bruit */
const T = require('./_dh.js'); const { ok, pause } = T;
(async () => {
  const S = await T.start({ vp: { width: 390, height: 844 } }); const P = S.P;
  const r = await P.evaluate(async () => {
    const cartes = PB.snd.filter(f => f.q !== 0), graine = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
    async function un(f, gain, bruit, essai) {
      const suite = PBSON.suite(/data-pbson="([^"]*)"/.exec(f.html())[1]), id = f.id.split(':')[1], voix = PBSV[id] || 'moyen', sr = 44100;
      const off = new OfflineAudioContext(1, Math.ceil((suite.reduce((a, x) => a + x[1] + 1, 0) + 6) * sr), sr); PBSON.a = off; PBSON.out = PBSON.chaine(off);
      let at = 1.5; for (const [k, d] of suite) { if (k === 'c') PBSON.cloche(at, d); else if (k === 's') PBSON.coup(at); else if (k === 'g') PBSON.gong(at, d); else PBSON.corne(at, d, voix); at += d + 1; }
      const x = (await off.startRendering()).getChannelData(0), R = graine(1234 + essai * 77 + id.length);
      let crete = 0; for (const v of x) crete = Math.max(crete, Math.abs(v)); let e = 0, n = 0; for (const v of x) if (Math.abs(v) > crete * .1) { e += v * v; n++; } const rms = Math.sqrt(e / n);
      /* bruit : blanc et grondement de vent dans les basses, à un rapport signal sur bruit donné */
      let lp = 0; const y = new Float32Array(x.length); for (let i = 0; i < x.length; i++) { let v = x[i] * gain; if (bruit !== null) { const w = R() * 2 - 1; lp += (R() * 2 - 1 - lp) * .03; v += (w * .45 + lp * 5) * rms * gain * Math.pow(10, -bruit / 20) * 1.6; } y[i] = v; }
      const det = pbDetecteur(sr); for (let i = 0; i < y.length; i += 2048) det.pousser(y.subarray(i, i + 2048));
      const rc = pbReconnaitre(det.sons, det); return { ok: rc.ids.includes(f.id), faux: rc.ids.length > 0 && !rc.ids.includes(f.id) };
    }
    const out = [];
    for (const [nom, gain, bruit] of [['sans bruit', 1, null], ['loin (-20 dB)', .1, null], ['bruit à 20 dB', 1, 20], ['bruit à 10 dB', 1, 10], ['bruit à 0 dB', 1, 0]]) {
      const par = {}; for (const f of cartes) par[f.id.slice(4)] = await un(f, gain, bruit, 0); out.push({ nom, par });
    }
    return out;
  });
  const cloche = ['f4', 'f5', 'f7'];
  for (const { nom, par } of r) {
    const sifflets = Object.keys(par).filter(k => !cloche.includes(k)), n = sifflets.filter(k => par[k].ok).length, faux = Object.keys(par).filter(k => par[k].faux);
    console.log(`  ${nom} : ${n}/${sifflets.length} signaux au sifflet reconnus`);
    if (nom !== 'bruit à 0 dB') ok(n === sifflets.length, nom + ' : tous les signaux au sifflet reconnus');
    ok(!faux.length, nom + ' : aucune fausse reconnaissance ' + faux.join(', '));
  }
  /* ---- autorisation : écran d'explication, accord, refus, connexion non sécurisée, arrêt, aucun envoi, rien d'écrit ---- */
  const faux = () => {
    window.__gum = 0; window.__mode = 'oui'; window.__ecrits = []; window.__rec = 0;
    window.__faux = async () => { window.__gum++; if (window.__mode !== 'oui') throw new DOMException('x', window.__mode);
      const a = new AudioContext(), o = a.createOscillator(), d = a.createMediaStreamDestination(); o.frequency.value = 300; o.connect(d); o.start(); a.resume(); window.__pistes = d.stream.getTracks(); return d.stream; };
    navigator.mediaDevices.getUserMedia = window.__faux;
  };
  const fiche = () => P.evaluate(() => { openHelp('ref', 'snd'); pbShow(document.querySelector('.pbf[data-id="snd:ecoute"]')); });
  const res = () => P.textContent('.pbf.on .pbmic-res');
  await P.evaluate(faux); await fiche(); await pause(500);
  ok(await P.evaluate(() => window.__gum === 0 && !PBMIC.on), 'micro : rien sans appui');
  await P.click('.pbf.on [data-pbmic]'); await P.waitForSelector('#pbmicDlg[open]');
  ok(await P.evaluate(() => window.__gum === 0 && !PBMIC.on), 'écran d’explication avant toute demande au système');
  await P.click('#pbmicDlg [data-pbmicnon]');
  ok(await P.evaluate(() => !document.getElementById('pbmicDlg') && window.__gum === 0 && !PBMIC.on), '« Pas maintenant » : aucune demande, aucune écoute');
  await P.click('.pbf.on [data-pbmic]'); await P.keyboard.press('Escape'); await pause(200);
  ok(await P.evaluate(() => !document.getElementById('pbmicDlg') && window.__gum === 0), 'Échap : écran refermé, aucune demande');
  ok(await P.isVisible('.pbf.on [data-pbmic]'), 'Échap : la fiche reste ouverte');
  const accorde = async () => { await P.click('.pbf.on [data-pbmic]'); await P.click('#pbmicDlg [data-pbmicoui]'); await P.waitForFunction(() => PBMIC.on && PBMIC.flux); };
  const coupe = () => P.evaluate(() => !PBMIC.on && !PBMIC.flux && !PBMIC.ctx && !PBMIC.det && window.__pistes.every(t => t.readyState === 'ended'));
  /* aucun réseau, aucun enregistrement, aucune écriture pendant l'écoute */
  const reseau = [];
  await S.c.route('**/*', route => { reseau.push(route.request().url()); route.continue(); });
  P.on('request', q => reseau.push(q.url())); P.on('websocket', w => reseau.push(w.url()));
  await pause(300);
  await P.evaluate(() => {
    const set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { window.__ecrits.push('ls:' + k); return set.apply(this, arguments); };
    for (const m of ['put', 'add']) { const f = IDBObjectStore.prototype[m]; IDBObjectStore.prototype[m] = function () { const v = arguments[0]; window.__ecrits.push('idb:' + this.name); if (v instanceof Blob || ArrayBuffer.isView(v) || v instanceof ArrayBuffer || /"(audio|son|micro)"|data:audio/i.test(JSON.stringify(v) || '')) window.__ecrits.push('audio'); return f.apply(this, arguments); }; }
    window.MediaRecorder = class { constructor() { window.__rec++; } };
  });
  reseau.length = 0; await accorde(); await pause(6000);
  const pendant = await P.evaluate(() => ({ on: PBMIC.on, ecrits: window.__ecrits, rec: window.__rec }));
  ok(pendant.on, '« Écouter » : le micro écoute');
  ok(!reseau.length, 'aucune requête réseau pendant 6 s d’écoute ' + reseau.join(' '));
  /* le carnet du bateau (démo) continue de s'enregistrer : trajet et dernière position, rien d'autre et rien de sonore */
  const autres = pendant.ecrits.filter(k => !['idb:trips', 'ls:lastPos', 'ls:wlBaro'].includes(k));   // wlBaro : historique périodique du baromètre (veille météo)
  ok(!autres.length && !pendant.rec, 'pendant l’écoute : aucun enregistreur, aucune écriture hors du trajet et de la dernière position ' + autres.join(' '));
  const code = require('fs').readFileSync(require('path').join(__dirname, '..', 'www', 'index.html'), 'utf8');
  const bloc = code.slice(code.indexOf('function pbDetecteur('), code.indexOf('function pbMicFiche('));
  ok(bloc.length > 3000 && !/\b(fetch|XMLHttpRequest|WebSocket|sendBeacon|MediaRecorder|localStorage|sessionStorage|indexedDB|idbPut|saveCfg|CapacitorHttp|postMessage)\b/.test(bloc), 'le code du micro n’appelle ni réseau, ni enregistreur, ni stockage');
  /* arrêts */
  await P.click('.pbf.on [data-pbmic]'); ok(await coupe(), 'bouton « Arrêter » : pistes coupées');
  await accorde(); await P.click('.pbf.on .pbx'); ok(await coupe(), 'fiche fermée : pistes coupées');
  await fiche(); await accorde(); await P.evaluate(() => go('map')); await P.waitForFunction(() => !PBMIC.on); ok(await coupe(), 'changement d’écran sans clic (retour système) : pistes coupées');
  await fiche(); await accorde();
  const cache = v => P.evaluate(v => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => v }); document.dispatchEvent(new Event('visibilitychange')); }, v);
  await cache(true); ok(await coupe(), 'appli en arrière-plan : pistes coupées');
  await cache(false); await pause(400); ok(await P.evaluate(() => !PBMIC.on), 'au retour : pas de reprise automatique');
  await P.click('.pbf.on [data-pbmic]'); await cache(true);
  ok(await P.evaluate(() => !document.getElementById('pbmicDlg')), 'arrière-plan : écran d’explication refermé'); await cache(false);
  /* réponse du système arrivée après qu'on a quitté */
  await P.evaluate(() => { navigator.mediaDevices.getUserMedia = async () => { await new Promise(r => window.__repondre = r); return window.__faux(); }; });
  await P.click('.pbf.on [data-pbmic]'); await P.click('#pbmicDlg [data-pbmicoui]'); await P.click('.pbf.on .pbx');
  await P.evaluate(() => { window.__pistes = null; window.__repondre(); }); await P.waitForFunction(() => window.__pistes); await pause(200);
  ok(await coupe(), 'accord donné après avoir quitté la fiche : flux aussitôt coupé');
  await P.evaluate(() => { navigator.mediaDevices.getUserMedia = window.__faux; });
  /* refus, micro absent */
  await fiche();
  for (const [mode, attendu, nom] of [['NotAllowedError', /Micro non autorisé.*réglages/s, 'refus : message qui dit comment réautoriser'], ['NotFoundError', /Aucun micro utilisable/, 'aucun micro : message propre']]) {
    await P.evaluate(m => window.__mode = m, mode); await P.click('.pbf.on [data-pbmic]'); await P.click('#pbmicDlg [data-pbmicoui]'); await P.waitForFunction(() => !PBMIC.on);
    ok(attendu.test(await res()), nom);
  }
  await P.evaluate(() => window.__mode = 'oui');
  await P.click('.pbf.on .pbx'); ok(await P.evaluate(() => { go('map'); return document.getElementById('v-map').classList.contains('on'); }), 'après un refus l’appli reste utilisable');
  /* aide et réglages : le paragraphe sur le micro */
  ok(await P.evaluate(() => HELP.some(h => h[0][0] === 'Micro et confidentialité') && /jamais d’écoute en arrière-plan.*rien n’est enregistré ni envoyé/s.test(document.getElementById('micPriv').textContent)), 'aide et réglages : paragraphe sur le micro');
  /* cinq langues, trois thèmes, 390 et 360 px */
  for (const vp of [390, 360]) for (const l of ['fr', 'nl', 'en', 'de', 'es']) {
    await P.setViewportSize({ width: vp, height: 740 });
    await P.evaluate(l => I18N.setLang(l), l); await fiche(); await P.click('.pbf.on [data-pbmic]'); await P.waitForSelector('#pbmicDlg[open]');
    const r = await P.evaluate(() => { const d = document.getElementById('pbmicDlg'), x = d.getBoundingClientRect(); return { x: x.left >= 0 && x.right <= innerWidth && x.top >= 0 && x.bottom <= innerHeight, o: d.scrollWidth <= d.clientWidth && d.scrollHeight <= d.clientHeight + 1, b: [...d.querySelectorAll('button')].every(b => b.offsetHeight >= 44), t: d.textContent }; });
    ok(r.x && r.o && r.b && !/undefined/.test(r.t), `écran d’explication ${l} ${vp} px : tient sans débordement`);
    await P.click('#pbmicDlg [data-pbmicnon]');
  }
  /* page en http:// hors de la machine (Raspberry Pi ouvert par son adresse) */
  const c2 = await S.b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await c2.route('**/*', r => { const u = new URL(r.request().url()); if (u.host !== 'adresse-du-pi') return r.abort(); const f = require('path').join(__dirname, '..', 'www', u.pathname === '/' ? 'index.html' : u.pathname); require('fs').existsSync(f) ? r.fulfill({ path: f }) : r.fulfill({ status: 404, body: '' }); });
  await c2.addInitScript(() => { localStorage.setItem('cfg', JSON.stringify({ src: 'demo', lang: 'fr' })); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); });
  const Q = await c2.newPage(); Q.on('pageerror', e => S.errs.push(e.message)); await Q.goto('http://adresse-du-pi/'); await pause(2500);
  await Q.evaluate(() => { openHelp('ref', 'snd'); pbShow(document.querySelector('.pbf[data-id="snd:ecoute"]')); });
  await Q.click('.pbf.on [data-pbmic]'); await pause(200);
  const ns = await Q.evaluate(() => ({ s: isSecureContext, d: !!document.getElementById('pbmicDlg'), t: document.querySelector('.pbf.on .pbmic-res').textContent }));
  ok(!ns.s && !ns.d && /Indisponible sur cette connexion/.test(ns.t) && !/non autorisé/.test(ns.t), 'http://adresse-du-pi : « indisponible sur cette connexion », sans demande');
  await c2.close();
  /* Mac : la permission « media » n'est accordée qu'à la page de l'appli, en audio */
  {
    const Module = require('module'), load = Module._load, h = {}, wc = {}; let demandes = 0;
    const fake = { app: { getPath: () => '/nulle-part', setPath() {}, whenReady: () => ({ then: f => (h.pret = f) }), on() {} }, BrowserWindow: class { constructor() { this.webContents = Object.assign(wc, { setWindowOpenHandler() {} }); } loadURL() {} },
      Menu: { setApplicationMenu() {}, buildFromTemplate: x => x }, ipcMain: { handle() {} }, protocol: { registerSchemesAsPrivileged() {}, handle() {} }, net: {}, powerSaveBlocker: {}, shell: {},
      session: { defaultSession: { setPermissionRequestHandler: f => h.req = f, setPermissionCheckHandler: f => h.check = f } }, systemPreferences: { askForMediaAccess: async () => { demandes++; return true; } } };
    Module._load = function (n, ...a) { return n === 'electron' ? fake : load.call(this, n, ...a); };
    require('../mac/main.js'); h.pret(); Module._load = load;
    const ask = (permission, d, w = wc) => new Promise(r => h.req(w, permission, r, d)), app = { requestingUrl: 'carnet://app/index.html', isMainFrame: true, mediaTypes: ['audio'] };
    ok(await ask('media', app) === true && await ask('media', { ...app, mediaTypes: ['video'] }) === false && await ask('media', { ...app, mediaTypes: ['audio', 'video'] }) === false
      && await ask('media', { ...app, requestingUrl: 'https://embed.windy.com/' }) === false && await ask('media', app, {}) === false && await ask('geolocation', {}) === true, 'Mac : micro accordé à la page de l’appli seule, audio seul ; reste inchangé');
    ok(h.check(wc, 'media', 'carnet://app/', { mediaType: 'audio' }) && !h.check(wc, 'media', 'https://embed.windy.com', { mediaType: 'audio' }) && !h.check(wc, 'media', 'carnet://app/', { mediaType: 'video' }) && h.check(wc, 'geolocation', 'x', {}), 'Mac : contrôle des autorisations cohérent');
    ok(process.platform === 'darwin' || !demandes, 'Mac : demande système réservée à macOS');
    ok(/micro|sound/i.test(require('../mac/package.json').build.mac.extendInfo.NSMicrophoneUsageDescription), 'Mac : NSMicrophoneUsageDescription');
  }
  /* Android : manifeste produit par patch-android.js, sur un projet minimal */
  {
    const fs = require('fs'), path = require('path'), os = require('os'), root = path.join(__dirname, '..'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mic-android-'));
    for (const d of ['scripts', 'native', 'package.json']) fs.cpSync(path.join(root, d), path.join(tmp, d), { recursive: true });
    fs.mkdirSync(path.join(tmp, 'android/app/src/main'), { recursive: true });
    fs.writeFileSync(path.join(tmp, 'android/app/src/main/AndroidManifest.xml'), '<?xml version="1.0" encoding="utf-8"?>\n<manifest xmlns:android="http://schemas.android.com/apk/res/android">\n    <application>\n    </application>\n</manifest>\n');
    fs.writeFileSync(path.join(tmp, 'android/app/build.gradle'), 'android {\n    defaultConfig { versionCode 1\n versionName "1" }\n    buildTypes { release { } }\n}\n');
    const run = () => require('child_process').execFileSync(process.execPath, [path.join(tmp, 'scripts/patch-android.js')], { stdio: 'pipe' });
    run(); run(); const m = fs.readFileSync(path.join(tmp, 'android/app/src/main/AndroidManifest.xml'), 'utf8'), nb = x => m.split(x).length - 1;
    ok(nb('android.permission.RECORD_AUDIO') === 1 && nb('android.permission.MODIFY_AUDIO_SETTINGS') === 1 && /<uses-feature android:name="android.hardware.microphone" android:required="false" \/>/.test(m) && nb('android.hardware.microphone') === 1, 'Android : permissions et micro facultatif, une seule fois même relancé');
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  ok(!S.errs.length, 'aucune erreur JS : ' + S.errs.join(' | '));
  console.log(T.count() + ' vérifications OK'); await S.stop();
})().catch(e => { console.error(e.message); process.exit(1); });
