'use strict';
/* Climat : Bluetooth basse consommation sur Android (plugin simulé BluetoothLe, mêmes formes que @capacitor-community/bluetooth-le 7.3.2 : résultats de balayage
   {device:{deviceId}, rssi, manufacturerData:{'1177':'hex'}}), couche générique BLEADV, choix de la source (auto / Cerbo / Bluetooth, par capteur),
   assistant d'association, permission refusée, pause en arrière-plan, plateformes sans Bluetooth (grisé), traductions. Captures dans $SHOTS. */
const { chromium } = require('playwright'), assert = require('assert'), http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '..', 'www'), OUT = process.env.SHOTS || '/tmp/ble/shots'; fs.mkdirSync(OUT, { recursive: true });
const pause = ms => new Promise(r => setTimeout(r, ms)); let n = 0; const ok = m => { n++; console.log('  ✓ ' + m); };
const near = (a, b, e = 0.01) => assert(Math.abs(a - b) <= e, a + ' ≠ ' + b);
const hexT = (t, mac) => { const v = Math.round(t / 0.005) & 0xffff; return '05' + v.toString(16).padStart(4, '0') + '5394C37C0004FFFC040CAC364200CD' + mac; };   // format 5, 24 octets
const FRIDGE = hexT(4.2, '112233445566'), SALON = hexT(24.3, 'CBB8334C884F');
/* plugin BluetoothLe factice : enregistre les appels, rejoue des résultats de balayage au format natif */
const FAKE = `(()=>{const L={};const B=window.__bt={calls:[],mode:'ok',en:true,L,
  fire(mac,hex,rssi,company){const r={device:{deviceId:mac},rssi,txPower:127,manufacturerData:{},serviceData:{},uuids:[]};r.manufacturerData[String(company||1177)]=hex;(L.onScanResult||[]).forEach(f=>f(r))}};
 const rec=(m,o)=>{B.calls.push({m,o:o&&JSON.parse(JSON.stringify(o))})};
 const P={initialize:async o=>{rec('initialize',o);if(B.mode==='deny')throw new Error('Permission denied.');if(B.mode==='nole')throw new Error('BLE is not supported.')},
  isEnabled:async()=>({value:B.en}),addListener:async(ev,f)=>{rec('addListener',{ev});(L[ev]=L[ev]||[]).push(f);return{remove:async()=>{}}},
  requestLEScan:async o=>{rec('requestLEScan',o)},stopLEScan:async()=>{rec('stopLEScan')}};
 const NO=new Proxy({},{get:(_,k)=>k==='then'?undefined:(k==='addListener'?async()=>({remove(){}}):async()=>({}))});
 window.Capacitor={isNativePlatform:()=>true,isPluginAvailable:n=>n==='BluetoothLe',Plugins:{BluetoothLe:P,BoatLink:NO,Haptics:NO,Geolocation:NO,LocalNotifications:NO,Share:NO,Filesystem:NO}};})();`;
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(WWW, q.url === '/' ? 'index.html' : q.url.split('?')[0]); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('Content-Type', f.endsWith('.html') ? 'text/html' : 'application/octet-stream'); r.end(fs.readFileSync(f)); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const U = 'http://127.0.0.1:' + srv.address().port + '/';
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const errs = [];
  const mk = async (cfg, init, vp) => { const c = await b.newContext({ viewport: vp || { width: 390, height: 844 }, serviceWorkers: 'block', locale: 'fr-FR' });
    await c.addInitScript('localStorage.getItem("cfg")||localStorage.setItem("cfg",' + JSON.stringify(JSON.stringify(cfg)) + ');localStorage.setItem("ackResp","1");localStorage.setItem("piInit","1");' + (init || ''));
    const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(U); await pause(1500); return p; };
  const open = async P => { await P.evaluate(() => { go('set'); document.querySelector('[data-g=climat]').open = true }); await pause(400) };
  const calls = (P, m) => P.evaluate(m => window.__bt.calls.filter(c => c.m === m), m);
  const real = { src: 'signalk', host: '127.0.0.1:59999', lang: 'fr' };

  console.log('Android : activation, permissions, balayage');
  let P = await mk(real, FAKE); await open(P);
  assert.strictEqual(await P.evaluate(() => CLIMAT.bleInfo().k), 'android');
  assert.strictEqual(await P.evaluate(() => window.__bt.calls.length), 0); ok('rien n\'est demandé ni balayé tant que l\'utilisateur n\'a pas activé le Bluetooth');
  await P.click('#clBle'); await pause(600);
  const ini = await calls(P, 'initialize'); assert.strictEqual(ini.length, 1); assert.deepStrictEqual(ini[0].o, { androidNeverForLocation: true }); ok('« Écouter les Ruuvi » → initialize({androidNeverForLocation:true}) : c\'est là que le plugin demande les permissions');
  const sc = await calls(P, 'requestLEScan'); assert.strictEqual(sc.length, 1);
  assert.deepStrictEqual(sc[0].o, { allowDuplicates: true, scanMode: 0, manufacturerData: [{ companyIdentifier: 1177, dataPrefix: '05' }] });
  ok('requestLEScan : allowDuplicates (annonces successives), SCAN_MODE_LOW_POWER (0), filtre matériel fabricant 0x0499 + préfixe 05');
  assert.strictEqual(await P.evaluate(() => CLIMAT.C().bleOn), true);

  await P.evaluate(a => { window.__bt.fire('CB:B8:33:4C:88:4F', a, -63) }, SALON); await pause(100);
  await P.evaluate(a => { window.__bt.fire('CB:B8:33:4C:88:4F', a, -66) }, hexT(25.1, 'CBB8334C884F')); await pause(100);
  let o = await P.evaluate(() => { const o = CLIMAT.LIVE['ble:CB:B8:33:4C:88:4F']; return o && { tc: o.tc, rssi: o.rssi, n: CLIMAT.BLE.n } });
  near(o.tc, 25.1, 1e-6); assert.strictEqual(o.rssi, -66); assert.strictEqual(o.n, 2); ok('annonces successives du même capteur : 24,3 puis 25,1 °C reçus (la seconde met à jour la première), signal -66 dBm');
  await P.evaluate(() => { window.__bt.fire('11:11:11:11:11:11', '0512FC5394C37C0004FFFC040CAC364200CD111111111111', -50, 737); window.__bt.fire('22:22:22:22:22:22', 'ffff', -50, 76) });
  assert.strictEqual(await P.evaluate(() => Object.keys(CLIMAT.LIVE).filter(k => k.startsWith('ble:')).join()), 'ble:CB:B8:33:4C:88:4F'); assert.strictEqual(await P.evaluate(() => CLIMAT.BLE.n), 2);
  ok('filtrage par fabricant : 0x02E1 (Victron) et 0x004C (Apple) ignorés tant qu\'aucun décodeur n\'y est abonné');
  assert.deepStrictEqual(await P.evaluate(() => { const n0 = CLIMAT.BLE.n; CLIMAT.bleCap({ device: { deviceId: 'x' }, rssi: -70, manufacturerData: { '1177': '03ff' } }); CLIMAT.bleCap({}); CLIMAT.bleCap(null); CLIMAT.bleCap({ manufacturerData: { '1177': 'zz' } }); return CLIMAT.BLE.n - n0 }), 0);
  ok('données mal formées ou autre format Ruuvi : ignorées, sans exception');

  console.log('Aiguillage BLEADV');
  const AD = await P.evaluate(() => { const got = []; const off = BLEADV.subscribe(0x02E1, { name: 'Victron', prefix: '10', decode: (b, x) => { got.push([x.id, x.rssi, x.company, Array.from(b).join(',')]); return { ok: 1 } } });
    const f = BLEADV.filters(); const a = BLEADV.dispatch({ device: { deviceId: 'V1' }, rssi: -61, manufacturerData: { '737': '10020a' } }); const bad = BLEADV.dispatch({ device: { deviceId: 'V2' }, rssi: -61, manufacturerData: { '737': '20020a' } });
    const h = Object.keys(BLEADV.heard); off(); const after = BLEADV.dispatch({ device: { deviceId: 'V1' }, rssi: -61, manufacturerData: { '737': '10020a' } }); return { got, f, a, bad, h, after, c: BLEADV.companies() } });
  assert.deepStrictEqual(AD.got, [['V1', -61, 737, '16,2,10']]); assert.strictEqual(AD.a, 1); assert.strictEqual(AD.bad, 0); assert.strictEqual(AD.after, 0); assert(AD.h.includes('737:V1'));
  assert.deepStrictEqual(AD.f.slice().sort((a, b) => a.companyIdentifier - b.companyIdentifier), [{ companyIdentifier: 737, dataPrefix: '10' }, { companyIdentifier: 1177, dataPrefix: '05' }]); assert.deepStrictEqual(AD.c, [1177]);
  ok('BLEADV.subscribe(0x02E1, …) : décodeur appelé avec (octets, {id, rssi, company}), préfixe respecté, filtres du balayage étendus, désabonnement effectif ; Ruuvi reste branché sur 0x0499');

  console.log('Pause : arrière-plan, service de premier plan, aucun capteur en Bluetooth');
  await P.evaluate(() => { CLIMAT.sensors()[0].ble = 'CB:B8:33:4C:88:4F'; Object.defineProperty(document, 'hidden', { value: true, configurable: true }); return CLIMAT.bleSync() }); await pause(300);
  assert.strictEqual((await calls(P, 'stopLEScan')).length, 1); assert.strictEqual(await P.evaluate(() => CLIMAT.BLE.pause), 'bg'); ok('appli en arrière-plan sans service de premier plan : balayage arrêté (état « en pause »)');
  await P.evaluate(() => { Object.defineProperty(document, 'hidden', { value: false, configurable: true }); return CLIMAT.bleSync() }); await pause(300);
  assert.strictEqual((await calls(P, 'requestLEScan')).length, 2); ok('retour au premier plan : balayage relancé (sans nouvelle demande de permission : initialize appelé ' + (await calls(P, 'initialize')).length + ' fois)');
  await P.evaluate(() => { cfg.src = 'ydwg'; YDS.st = 'connected'; Object.defineProperty(document, 'hidden', { value: true, configurable: true }); return CLIMAT.bleSync() }); await pause(300);
  assert.strictEqual((await calls(P, 'stopLEScan')).length, 1); assert.strictEqual(await P.evaluate(() => CLIMAT.BLE.scanning), true);
  ok('arrière-plan MAIS liaison YDWG (service BoatService au premier plan) active : balayage maintenu');
  await P.evaluate(() => { cfg.src = 'signalk'; YDS.st = ''; Object.defineProperty(document, 'hidden', { value: false, configurable: true }); CLIMAT.C().src = 'cerbo'; return CLIMAT.bleSync() }); await pause(300);
  assert.strictEqual((await calls(P, 'stopLEScan')).length, 2); assert.strictEqual(await P.evaluate(() => CLIMAT.BLE.pause), 'cerbo'); ok('« Cerbo uniquement » partout : balayage arrêté (rien à écouter), reprise dès qu\'un capteur passe en Bluetooth');
  await P.evaluate(() => { CLIMAT.sensors()[0].src = 'ble'; return CLIMAT.bleSync() }); await pause(300);
  assert.strictEqual(await P.evaluate(() => CLIMAT.BLE.scanning), true); await P.evaluate(() => { CLIMAT.sensors()[0].src = ''; CLIMAT.C().src = 'auto' });
  await P.context().close();

  console.log('Permission refusée');
  P = await mk(real, FAKE); await open(P); await P.evaluate(() => { window.__bt.mode = 'deny' }); await P.click('#clBle'); await pause(600);
  const dn = await P.evaluate(() => ({ on: CLIMAT.BLE.on, err: CLIMAT.BLE.err, perm: CLIMAT.BLE.perm, txt: document.getElementById('clBleSt').textContent, saved: CLIMAT.C().bleOn, scans: window.__bt.calls.filter(c => c.m === 'requestLEScan').length }));
  assert(!dn.on && dn.perm === 'denied' && /Permission Bluetooth refusée/.test(dn.err) && /Appareils à proximité/.test(dn.txt) && !dn.saved && dn.scans === 0); ok('refus : message clair (« Appareils à proximité »), pas de balayage, réglage non mémorisé, pas de plantage');
  await P.evaluate(() => { window.__bt.mode = 'nole' }); await P.click('#clBle'); await pause(400); assert(/not supported/.test(await P.evaluate(() => CLIMAT.BLE.err))); ok('appareil sans BLE : erreur du plugin affichée telle quelle');
  await P.evaluate(() => { window.__bt.mode = 'ok'; window.__bt.en = false }); await P.click('#clBle'); await pause(500);
  assert(/éteint/.test(await P.evaluate(() => document.getElementById('clBleSt').textContent))); ok('Bluetooth du téléphone éteint : message dédié');
  assert.deepStrictEqual(errs, []); await P.context().close();

  console.log('Choix de la source');
  P = await mk(real, FAKE); await open(P);
  const SR = await P.evaluate(([hs, hf]) => {
    const s = CLIMAT.sensors().find(x => x.id === 'frigo'); s.cerbo = '21'; s.ble = '11:22:33:44:55:66';
    CLIMAT.feedBle('x', hf, -72); CLIMAT.LIVE['cerbo:21'] = { inst: '21', name: 'Frigo', tc: 7.7, h: 50, ts: Date.now() };
    const rd = () => { const r = CLIMAT.reading(s); return [r.src, r.tc == null ? null : +r.tc.toFixed(1), !!r.forced] };
    const out = {}; const C = CLIMAT.C();
    C.src = 'auto'; out.auto = rd();
    CLIMAT.LIVE['cerbo:21'].ts = Date.now() - 10 * 60000; out.autoCerboMute = rd(); CLIMAT.LIVE['cerbo:21'].ts = Date.now();
    C.src = 'cerbo'; out.cerbo = rd(); const bleTs = CLIMAT.LIVE['ble:11:22:33:44:55:66'].ts; CLIMAT.LIVE['cerbo:21'].ts = Date.now() - 10 * 60000; out.cerboMute = rd(); CLIMAT.LIVE['cerbo:21'].ts = Date.now();
    C.src = 'ble'; out.ble = rd(); delete CLIMAT.LIVE['ble:11:22:33:44:55:66']; out.bleMute = rd(); CLIMAT.feedBle('x', hf, -72);
    C.src = 'cerbo'; s.src = 'ble'; out.perSensorBle = rd(); C.src = 'ble'; s.src = 'cerbo'; out.perSensorCerbo = rd(); s.src = ''; C.src = 'auto';
    return out }, [SALON, FRIDGE]);
  assert.deepStrictEqual(SR.auto, ['cerbo', 7.7, false]); assert.deepStrictEqual(SR.autoCerboMute, ['ble', 4.2, false]);
  assert.deepStrictEqual(SR.cerbo, ['cerbo', 7.7, false]); assert.deepStrictEqual(SR.cerboMute, [ 'cerbo', null, false]); assert.deepStrictEqual(SR.ble, ['ble', 4.2, false]); assert.deepStrictEqual(SR.bleMute, ['ble', null, false]);
  assert.deepStrictEqual(SR.perSensorBle, ['ble', 4.2, true]); assert.deepStrictEqual(SR.perSensorCerbo, ['cerbo', 7.7, true]);
  ok('automatique : Cerbo (7,7) s\'il répond, sinon Bluetooth (4,2) ; Cerbo seul : jamais le Bluetooth même si le Cerbo est muet ; Bluetooth seul : jamais le Cerbo ; forçage par capteur prioritaire sur le réglage général');
  await P.selectOption('#clSrc', 'ble'); await pause(500);
  assert.strictEqual(await P.evaluate(() => CLIMAT.C().src), 'ble'); assert((await calls(P, 'initialize')).length === 1); ok('le sélecteur « Source des capteurs » mémorise le choix ; passer en « Bluetooth uniquement » active l\'écoute (demande de permission à ce moment-là)');
  await P.evaluate(a => { CLIMAT.feedBle('x', a, -72); CLIMAT.LIVE['ble:11:22:33:44:55:66'].rssi = -72; CLIMAT.C().sel = 'frigo'; go('climat') }, FRIDGE); await pause(900);
  const DT = await P.evaluate(() => document.querySelector('#clDet [data-f=ex]').textContent); assert(/Source\s*Bluetooth/.test(DT) && /Dernière annonce/.test(DT) && /Signal\s*-72 dBm/.test(DT), DT); ok('écran Climat, détail : « ' + DT.replace(/\s+/g, ' ').trim() + ' »');
  await P.screenshot({ path: OUT + '/clim-detail.png' });
  await P.evaluate(() => { go('set') }); await pause(300); await P.screenshot({ path: OUT + '/clim-reglages.png' });
  await P.evaluate(() => { CLIMAT.C().src = 'auto'; CLIMAT.editor('frigo') }); await pause(300);
  assert.strictEqual(await P.evaluate(() => document.getElementById('cdS').value), ''); await P.selectOption('#cdS', 'cerbo'); await P.click('#cdOk'); await pause(300);
  assert.strictEqual(await P.evaluate(() => CLIMAT.sensors().find(s => s.id === 'frigo').src), 'cerbo'); ok('éditeur de capteur : « Source de ce capteur » (comme le réglage général / Cerbo / Bluetooth) mémorisé par capteur');
  const bk = await P.evaluate(() => { const x = CLIMAT.exportBackup(); return x.cfg.sensors.find(s => s.id === 'frigo').src }); assert.strictEqual(bk, 'cerbo'); ok('le choix par capteur fait partie de la sauvegarde');
  await P.evaluate(() => { CLIMAT.sensors().find(s => s.id === 'frigo').src = '' }); await P.context().close();

  console.log('Assistant d\'association');
  P = await mk(real, FAKE, { width: 390, height: 844 }); await open(P);
  await P.click('#clScan'); await pause(700);
  assert.strictEqual((await calls(P, 'initialize')).length, 1); let scs = await calls(P, 'requestLEScan'); assert.strictEqual(scs.length, 2); assert.strictEqual(scs[1].o.scanMode, 1); ok('« Rechercher les capteurs » : permission demandée, balayage en mode équilibré (1) le temps de la recherche');
  assert(/Aucun Ruuvi entendu/.test(await P.evaluate(() => document.getElementById('clWz').textContent))); ok('liste vide : message explicite');
  await P.evaluate(([a, f]) => { window.__bt.fire('CB:B8:33:4C:88:4F', a, -80); window.__bt.fire('AA:BB:CC:DD:EE:FF', f, -55) }, [SALON, FRIDGE.replace('112233445566', 'AABBCCDDEEFF')]); await pause(1300);
  const rows = await P.evaluate(() => [...document.querySelectorAll('#clWz .cl-sr')].map(r => ({ mac: r.dataset.mac, t: r.querySelector('small').textContent, sel: r.querySelector('select').value, h: r.getBoundingClientRect().height })));
  assert(!/Aucun Ruuvi/.test(await P.evaluate(() => document.getElementById('clWz').textContent)), 'message vide encore affiché'); assert.strictEqual(rows.length, 2); assert.strictEqual(rows[0].mac, 'AA:BB:CC:DD:EE:FF'); assert(/4,2 °C/.test(rows[0].t) && /-55 dBm \(signal fort\)/.test(rows[0].t) && /dernière annonce/.test(rows[0].t), rows[0].t); assert(/24,3 °C/.test(rows[1].t) && /signal faible/.test(rows[1].t));
  ok('2 Ruuvi listés (signal le plus fort en tête) avec adresse, température, signal et âge : « ' + rows[0].t + ' »'); await P.screenshot({ path: OUT + '/clim-assistant.png' });
  await P.selectOption('#clWz [data-mac="AA:BB:CC:DD:EE:FF"] select', 's:frigo'); await pause(200);
  await P.selectOption('#clWz [data-mac="CB:B8:33:4C:88:4F"] select', 'z:salon'); await pause(300);
  const as = await P.evaluate(() => CLIMAT.sensors().map(s => s.id + '=' + s.ble + '|' + s.zone));
  assert(as.includes('frigo=AA:BB:CC:DD:EE:FF|fridge')); assert(as.some(x => /^x\w+=CB:B8:33:4C:88:4F\|salon$/.test(x))); ok('affectation : le plus froid → « Frigo » (capteur existant), l\'autre → nouveau capteur en zone « Carré »');
  await P.selectOption('#clWz [data-mac="CB:B8:33:4C:88:4F"] select', 's:car'); await pause(200);
  const as2 = await P.evaluate(() => CLIMAT.sensors().map(s => s.id + '=' + s.ble)); assert(as2.includes('car=CB:B8:33:4C:88:4F') && as2.filter(x => x.endsWith('CB:B8:33:4C:88:4F')).length === 1); ok('réaffecter un capteur à un autre emplacement le retire de l\'ancien (une adresse = un seul capteur)');
  await P.click('#clWzX'); await pause(1500);
  scs = await calls(P, 'requestLEScan'); assert.strictEqual(scs[scs.length - 1].o.scanMode, 0); assert.strictEqual(await P.evaluate(() => CLIMAT.BLE.wiz), false); ok('assistant fermé : retour au mode basse consommation (0)');
  await P.click('#clBleOff'); await pause(400); assert.strictEqual(await P.evaluate(() => CLIMAT.BLE.on), false); assert.strictEqual(await P.evaluate(() => CLIMAT.C().bleOn), false); assert((await calls(P, 'stopLEScan')).length >= 1); ok('« Arrêter l\'écoute » : balayage arrêté et réglage oublié');
  assert.deepStrictEqual(errs, []); await P.context().close();

  console.log('Plateformes sans Bluetooth exploitable');
  for (const [nom, init, re] of [['navigateur sans Web Bluetooth', '', /ne sait pas lire le Bluetooth/], ['Mac (Electron)', 'window.carnetMac={platform:"mac",connect:()=>Promise.resolve(),disconnect:()=>Promise.resolve(),keepAwake:()=>Promise.resolve(),http:()=>Promise.resolve({ok:true}),on(){},off(){}};Object.defineProperty(navigator,"bluetooth",{value:{requestDevice(){}},configurable:true});', /Mac : le Bluetooth direct n'est pas pris en charge/]]) {
    P = await mk(real, init); await open(P);
    const G = await P.evaluate(() => ({ k: CLIMAT.bleInfo().k, ble: document.querySelector('#clSrc option[value=ble]').disabled, txt: document.querySelector('#clSrc option[value=ble]').textContent, btn: document.getElementById('clBle').disabled, scan: document.getElementById('clScan').disabled, note: document.getElementById('clSrcNote').textContent }));
    assert.strictEqual(G.k, 'none'); assert(G.ble && G.btn && G.scan && /indisponible ici/.test(G.txt) && /Bluetooth indisponible sur cette plateforme/.test(G.note) && re.test(G.note), JSON.stringify(G)); ok(nom + ' : « Bluetooth uniquement » grisé avec explication, boutons désactivés');
    await P.context().close(); }
  P = await mk(real, ''); await open(P); await P.evaluate(() => { CLIMAT.C().src = 'ble' }); assert.strictEqual(await P.evaluate(() => CLIMAT.reading(CLIMAT.sensors()[0]).src), 'ble'); await P.context().close(); ok('un choix « Bluetooth » mémorisé mais impossible ici ne plante pas (aucune mesure)');

  console.log('Traductions');
  for (const [lg, re] of [['en', /Source of the sensors[\s\S]*Bluetooth only[\s\S]*Search for sensors/], ['nl', /Bron van de sensoren[\s\S]*Alleen Bluetooth[\s\S]*Sensoren zoeken/], ['de', /Quelle der Sensoren[\s\S]*Nur Bluetooth[\s\S]*Sensoren suchen/], ['es', /Fuente de los sensores[\s\S]*Solo Bluetooth[\s\S]*Buscar los sensores/]]) {
    P = await mk({ ...real, lang: lg }, FAKE); await open(P); const t = await P.evaluate(() => document.getElementById('clSet').innerHTML.replace(/<[^>]+>/g, ' ')); assert(re.test(t), lg + ' : ' + t.slice(0, 200));
    await P.evaluate(() => { CLIMAT.feedBle('x', '0512FC5394C37C0004FFFC040CAC364200CD112233445566', -60); return CLIMAT.bleWizard() }); await pause(1500);
    const w = await P.evaluate(() => document.querySelector('.cl-modal').textContent); assert(!/Capteurs Ruuvi entendus|Affecter à|Nouveau capteur|dernière annonce/.test(w), lg + ' assistant non traduit : ' + w.slice(0, 300)); ok(lg + ' : réglages et assistant traduits'); await P.context().close(); }
  assert.deepStrictEqual(errs, []); ok('aucune erreur JavaScript');
  await b.close(); srv.close(); console.log('\n' + n + ' vérifications réussies');
})().catch(e => { console.error(e); process.exit(1); });
