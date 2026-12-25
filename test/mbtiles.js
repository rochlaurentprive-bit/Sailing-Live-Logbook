'use strict';
/* Cartes MBTiles de l'utilisateur : lecteur SQLite à accès aléatoire, axe Y, refus du vectoriel, gros fichier, réglages, carte.
   Les fichiers d'essai sont fabriqués ici (Node 22 : node:sqlite), rien n'est téléchargé. */
const { chromium } = require('playwright'), assert = require('assert'), http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite'), { execSync } = require('child_process');
const WWW = path.join(__dirname, '..', 'www'), pause = ms => new Promise(r => setTimeout(r, ms));
let n = 0; const ok = m => { n++; console.log('  ✓ ' + m); };
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mbt-'));

/* ----- petites images PNG : la couleur dit quelle tuile c'est ; du bruit pour dépasser une page SQLite ----- */
const CRC = Array.from({ length: 256 }, (_, i) => { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]); let c = ~0 >>> 0; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); const o = Buffer.alloc(d.length + 12); o.writeUInt32BE(d.length, 0); b.copy(o, 4); o.writeUInt32BE(~c >>> 0, d.length + 8); return o; };
function png(rgb, noise = 0, size = 64) {
  const raw = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) raw.set(rgb, y * (size * 3 + 1) + 1 + x * 3);
  if (noise) crypto.createHash('shake256', { outputLength: noise }).update(rgb.join()).digest().copy(raw, (size * 3 + 1) * (size - 20) + 1, 0, Math.min(noise, (size * 3 + 1) * 20 - 1));
  for (let y = 0; y < size; y++) raw[y * (size * 3 + 1)] = 0;
  const h = Buffer.alloc(13); h.writeUInt32BE(size, 0); h.writeUInt32BE(size, 4); h[8] = 8; h[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', h), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const BE = [2.3, 51.0, 3.5, 51.5];   // côte belge
const tx = (lon, z) => Math.floor((lon + 180) / 360 * 2 ** z), ty = (lat, z) => Math.floor((1 - Math.log(Math.tan(lat * Math.PI / 180) + 1 / Math.cos(lat * Math.PI / 180)) / Math.PI) / 2 * 2 ** z);
const coast = () => { const l = []; for (let z = 6; z <= 10; z++) for (let x = tx(BE[0], z); x <= tx(BE[2], z); x++) for (let y = ty(BE[3], z); y <= ty(BE[1], z); y++) l.push({ z, x, y }); return l; };   // y : découpage du web (vers le sud)
const color = t => [250, 10 + (t.x * 37) % 40, 200 + (t.y * 53) % 50];   // magenta : absent des couleurs de l'appli
const many = () => { const l = []; for (let x = 0; x < 120; x++) for (let y = 0; y < 100; y++) l.push({ z: 12, x: 2000 + x, y: 1300 + y }); return l; };

function make(name, kind, { tiles = coast(), pageSize = 4096, meta = {}, blob = t => png(color(t), 9000), filler = 0 } = {}) {
  const f = path.join(DIR, name), db = new DatabaseSync(f);
  db.exec(`PRAGMA page_size=${pageSize}; PRAGMA journal_mode=OFF; PRAGMA synchronous=OFF; CREATE TABLE metadata (name text, value text)`);
  const m = db.prepare('INSERT INTO metadata VALUES (?,?)');
  for (const [k, v] of Object.entries({ name: 'Côte belge (essai)', format: 'png', bounds: BE.join(','), minzoom: '6', maxzoom: '10', attribution: '<a href="x">© Essai &amp; Co</a>', ...meta })) if (v !== null) m.run(k, v);
  if (filler) { db.exec('CREATE TABLE filler (b blob)'); for (let i = 0; i < filler; i++) db.exec('INSERT INTO filler VALUES (zeroblob(450000000))'); }
  db.exec('BEGIN');
  const tms = t => 2 ** t.z - 1 - t.y;
  if (kind === 'view') {
    db.exec('CREATE TABLE map (zoom_level INTEGER, tile_column INTEGER, tile_row INTEGER, tile_id TEXT); CREATE TABLE images (tile_data blob, tile_id text); CREATE UNIQUE INDEX map_index ON map (zoom_level, tile_column, tile_row); CREATE UNIQUE INDEX images_id ON images (tile_id); CREATE VIEW tiles AS SELECT map.zoom_level AS zoom_level, map.tile_column AS tile_column, map.tile_row AS tile_row, images.tile_data AS tile_data FROM map JOIN images ON images.tile_id = map.tile_id');
    const a = db.prepare('INSERT INTO map VALUES (?,?,?,?)'), b = db.prepare('INSERT INTO images VALUES (?,?)');
    for (const t of tiles) { const id = crypto.createHash('md5').update(`${t.z}/${t.x}/${t.y}`).digest('hex'); a.run(t.z, t.x, tms(t), id); b.run(blob(t), id); }
  } else {
    const cols = 'zoom_level integer, tile_column integer, tile_row integer, tile_data blob';
    db.exec(kind === 'without' ? `CREATE TABLE tiles (${cols}, PRIMARY KEY (zoom_level, tile_column, tile_row)) WITHOUT ROWID` : kind === 'pk' ? `CREATE TABLE tiles (${cols}, UNIQUE (zoom_level, tile_column, tile_row))` : `CREATE TABLE tiles (${cols})`);
    const a = db.prepare('INSERT INTO tiles VALUES (?,?,?,?)'); for (const t of tiles) a.run(t.z, t.x, tms(t), blob(t));
    if (kind === 'table') db.exec('CREATE UNIQUE INDEX tile_index ON tiles (zoom_level, tile_column, tile_row)');
  }
  db.exec('COMMIT'); db.close(); return f;
}

(async () => {
  const F = {
    table: make('table.mbtiles', 'table'), view: make('view.mbtiles', 'view'), without: make('without.mbtiles', 'without'), pk: make('pk.mbtiles', 'pk'), noindex: make('noindex.mbtiles', 'noindex'),
    deep: make('deep.mbtiles', 'table', { tiles: many(), pageSize: 512, meta: { minzoom: null, maxzoom: null }, blob: t => Buffer.from([137, 80, 78, 71, t.x & 255, t.y & 255, ...Buffer.alloc((t.x + t.y) % 90)]) }),
    pbf: make('vecteur.mbtiles', 'table', { meta: { format: 'pbf' }, blob: () => zlib.gzipSync('x') }),
    sneaky: make('vecteur2.mbtiles', 'table', { meta: { format: null }, blob: () => zlib.gzipSync('x') }),
  };
  fs.writeFileSync(path.join(DIR, 'texte.mbtiles'), 'ceci n’est pas une base'.repeat(20));
  // gros fichier : 2,25 Go de remplissage avant les tuiles (elles sont donc au-delà de 2 Go), puis trous pour ne pas occuper le disque
  F.big = make('gros.mbtiles', 'table', { filler: 5, pageSize: 65536, meta: { name: 'Gros fichier (essai)' } });
  execSync(`fallocate -d "${F.big}"`);
  const bigSize = fs.statSync(F.big).size; assert(bigSize > 2 ** 31, String(bigSize)); ok(`fichiers d'essai fabriqués (gros fichier : ${(bigSize / 2 ** 30).toFixed(2)} Gio, ${(fs.statSync(F.big).blocks * 512 / 1048576).toFixed(1)} Mio sur le disque)`);

  const srv = http.createServer((q, r) => { const f = path.join(WWW, q.url === '/' ? 'index.html' : q.url.split('?')[0]); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('Content-Type', f.endsWith('.html') ? 'text/html' : 'text/plain'); r.end(fs.readFileSync(f)); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const U = 'http://127.0.0.1:' + srv.address().port + '/';
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const open = async (w = 390, h = 844, { lang = 'fr', ls = {}, net = [], init } = {}) => {
    const c = await b.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block', hasTouch: w < 1000 });
    await c.addInitScript(([l, ls]) => { window.showOpenFilePicker = undefined; if (sessionStorage.getItem('init')) return; sessionStorage.setItem('init', '1'); localStorage.setItem('cfg', JSON.stringify({ src: 'demo', demoSpeed: 1, lang: l })); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); for (const k in ls) localStorage.setItem(k, ls[k]); }, [lang, ls]);
    await c.route(u => /^https?:/.test(u.href) && !/^127\./.test(u.hostname), r => { net.push(r.request().url()); return r.abort(); });
    const p = await c.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); if (init) await init(c, p); await p.goto(U); await pause(1500);
    return { c, p, errs };
  };
  const settings = async p => { await p.evaluate(() => { go('set'); const d = document.querySelector('details[data-g="map"]'); d.open = true; }); await pause(300); };
  const add = async (p, f) => { await p.evaluate(() => { $('#mbtMsg').textContent = ''; }); await p.setInputFiles('#mbtFile', f); await p.waitForFunction(() => { const t = $('#mbtMsg').textContent; return t && !/…$/.test(t); }, null, { timeout: 120000 }); return p.textContent('#mbtMsg'); };

  /* ----- lecteur : mêmes octets que ce qui a été écrit, pour chaque forme de fichier ----- */
  {
    const { c, p, errs } = await open();
    await p.evaluate(() => { const i = document.createElement('input'); i.type = 'file'; i.id = 'probe'; document.body.appendChild(i); });
    const read = async (file, list) => { await p.setInputFiles('#probe', file); return p.evaluate(async list => {
      const f = $('#probe').files[0]; let max = 0; const m = await mbtOpen({ size: f.size, read: async (o, l) => { max = Math.max(max, l); return new Uint8Array(await f.slice(o, o + l).arrayBuffer()); } });
      const out = [];
      for (const t of list) { const bl = await m.tile(t.z, t.x, t.y); out.push(bl ? Array.from(new Uint8Array(await crypto.subtle.digest('SHA-1', await bl.arrayBuffer()))).map(x => x.toString(16).padStart(2, '0')).join('') : null); }
      return { out, max, meta: { name: m.name, attribution: m.attribution, bounds: m.bounds, minz: m.minz, maxz: m.maxz }, stats: m.stats, size: f.size };
    }, list); };
    const sha = d => crypto.createHash('sha1').update(d).digest('hex');
    const T = coast();
    for (const [k, label] of [['table', 'table « tiles » avec index'], ['view', 'vue « tiles » sur map + images'], ['without', 'table WITHOUT ROWID'], ['pk', 'contrainte UNIQUE (index automatique)'], ['noindex', 'table sans index']]) {
      const r = await read(F[k], T.concat({ z: 10, x: 0, y: 0 }));
      assert.deepStrictEqual(r.out, T.map(t => sha(png(color(t), 9000))).concat(null)); ok(`${label} : ${T.length} tuiles identiques à l'octet, tuile absente signalée absente`);
      assert.deepStrictEqual(r.meta, { name: 'Côte belge (essai)', attribution: '© Essai & Co', bounds: BE, minz: 6, maxz: 10 }, JSON.stringify(r.meta));
    }
    ok('métadonnées : nom, crédits (balises retirées), zone, niveaux de zoom');
    // axe Y : la tuile écrite au rang TMS 2^z-1-y est relue à y ; le rang non inversé ne doit rien donner
    const t = T.find(t => t.z === 10), r = await read(F.table, [t, { z: 10, x: t.x, y: 1023 - t.y }]); assert(r.out[0] && r.out[1] === null); ok('axe Y : rangs TMS inversés correctement');
    const D = many(), pick = D.filter((_, i) => i % 97 === 0).concat(D[0], D[D.length - 1]);
    const d = await read(F.deep, pick.concat({ z: 12, x: 1999, y: 1300 }, { z: 12, x: 2000, y: 1400 }, { z: 11, x: 2000, y: 1300 }));
    assert.deepStrictEqual(d.out, pick.map(t => sha(Buffer.from([137, 80, 78, 71, t.x & 255, t.y & 255, ...Buffer.alloc((t.x + t.y) % 90)]))).concat(null, null, null)); assert.deepStrictEqual([d.meta.minz, d.meta.maxz], [12, 12]);
    ok(`arbre profond (12 000 tuiles, pages de 512 o) : ${pick.length} recherches justes, zooms déduits de l'index`);
    const g = await read(F.big, T);
    assert.deepStrictEqual(g.out, T.map(t => sha(png(color(t), 9000)))); assert(g.max <= 65536 && g.stats.bytes < 8 * 1048576, JSON.stringify(g.stats));
    ok(`fichier de ${(g.size / 1e9).toFixed(2)} Go : ${T.length} tuiles justes en lisant ${(g.stats.bytes / 1048576).toFixed(2)} Mio (morceaux de 64 Kio au plus)`);
    assert.deepStrictEqual(errs, []); await c.close();
  }

  /* ----- réglages, refus, carte, mémorisation ----- */
  const red = p => p.evaluate(() => { const c = $('#map'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let k = 0; for (let i = 0; i < d.length; i += 4) if (d[i] === 250 && d[i + 1] < 60 && d[i + 2] >= 200) k++; return k / (d.length / 4); });
  const look = async (p, z = 9) => { await p.evaluate(() => go('map')); await pause(600); await p.evaluate(z => { MV.auto = false; MV.lat = 51.25; MV.lon = 2.9; MV.z = z; scheduleDraw(); }, z); await pause(1800); };
  {
    const net = []; const { c, p, errs } = await open(390, 844, { net });
    await look(p); assert(await red(p) < .001); const before = await p.evaluate(() => $('#mapAttr').textContent); assert(!/Essai/.test(before));
    await settings(p); assert(/Aucune carte ajoutée/.test(await p.textContent('#mbtList'))); assert(await p.evaluate(() => $('#mbtModeRow').classList.contains('hide'))); ok('sans fichier : liste vide, carte et crédits inchangés');
    for (const [f, re] of [[F.pbf, /vectorielle/], [F.sneaky, /vectorielle/], [path.join(DIR, 'texte.mbtiles'), /pas une base MBTiles/]]) { const m = await add(p, f); assert(/Fichier refusé/.test(m) && re.test(m), m); }
    assert.strictEqual(await p.evaluate(() => MBT.list.length), 0); ok('refus clairs : carte vectorielle (annoncée ou non), fichier qui n’est pas une base');
    assert(/Carte ajoutée/.test(await add(p, F.table)));
    const row = await p.textContent('#mbtList'); assert(/Côte belge/.test(row) && /zoom 6–10/.test(row) && /(Ko|Mo)/.test(row) && /1\.2° × 0\.5°/.test(row), row); ok('liste : nom, zone couverte, niveaux de zoom, taille');
    await look(p); assert(await red(p) > .15, String(await red(p))); assert(/© Essai & Co/.test(await p.evaluate(() => $('#mapAttr').textContent))); ok('la carte s’affiche hors connexion, crédits du fichier avec les autres');
    assert(!/Fond de carte indisponible/.test(await p.textContent('#mapInfo'))); ok('pas d’alerte « fond indisponible » quand la carte fournie est là');
    await look(p, 13); assert(await red(p) > .2, String(await red(p))); ok('sur-zoom au-delà du zoom maximal du fichier');
    await look(p, 3); assert(await red(p) < .001); ok('très loin sous le zoom minimal : rien à dessiner');
    await look(p, 9);
    await p.reload(); await pause(1800); await look(p); await p.waitForFunction(() => MBT.list.length === 1); await pause(800); assert(await red(p) > .15); ok('petit fichier gardé par le navigateur : toujours là après rechargement');
    // veille au mouillage et relecture : même dessin de carte
    await p.evaluate(async () => { const t0 = Date.now() - 3600000, pts = []; for (let i = 0; i <= 20; i++) pts.push({ t: t0 + i * 60000, lat: 51.23 + i * .002, lon: 2.85 + i * .004, sog: 5 });
      await db.put('trips', { id: 's', name: 'S', auto: false, open: false, start: t0, end: t0 + 1200000, points: pts, log: [], demo: true }); await RP.open('s'); }).catch(() => {});
    await pause(1800); if (await p.evaluate(() => typeof RP !== 'undefined' && RP.st.on)) { assert(await red(p) > .15); ok('relecture d’une navigation sur la carte fournie'); }
    await settings(p); await p.click('.mbtVis'); await look(p); assert(await red(p) < .001 && !/Essai/.test(await p.evaluate(() => $('#mapAttr').textContent))); ok('case décochée : couche et crédits masqués');
    await settings(p); await p.click('.mbtVis');
    p.once('dialog', d => d.accept()); await p.click('.mbtDel'); await pause(500); assert.strictEqual(await p.evaluate(() => MBT.list.length), 0); await look(p); assert(await red(p) < .001); ok('suppression : plus de couche');
    assert.deepStrictEqual(errs, []); await c.close();
  }
  /* ----- par-dessus OpenStreetMap ou à sa place ----- */
  for (const mode of ['over', 'replace']) {
    const net = []; const { c, p, errs } = await open(390, 844, { net, ls: { mbtMode: mode } });
    await settings(p); await add(p, F.table); await look(p, 10); net.length = 0; await p.evaluate(() => { for (const k in tileCache) delete tileCache[k]; $('#mapDepth').checked = true; MV.lat = 51.251; MV.z = 11; scheduleDraw(); }); await pause(1500);
    const osm = net.filter(u => u.includes('tile.openstreetmap.org')).map(u => u.match(/(\d+)\/(\d+)\/(\d+)\.png/).slice(1).map(Number));
    const insideBE = osm.filter(([z, x, y]) => x >= (BE[0] + 180) / 360 * 2 ** z && x + 1 <= (BE[2] + 180) / 360 * 2 ** z && y >= ty(BE[3], z) + 1 && y <= ty(BE[1], z) - 1);
    if (mode === 'over') assert(osm.length && insideBE.length, JSON.stringify(osm)); else assert.strictEqual(insideBE.length, 0, JSON.stringify(insideBE));
    ok(mode === 'over' ? 'par-dessus : OpenStreetMap reste demandé sous la carte fournie' : 'à la place : aucune tuile OpenStreetMap demandée dans la zone couverte');
    const dep = net.filter(u => u.includes('tiles.emodnet-bathymetry.eu')).map(u => u.match(/(\d+)\/(\d+)\/(\d+)\.png/).slice(1).map(Number));
    const depIn = dep.filter(([z, x, y]) => x >= (BE[0] + 180) / 360 * 2 ** z && x + 1 <= (BE[2] + 180) / 360 * 2 ** z && y >= ty(BE[3], z) + 1 && y <= ty(BE[1], z) - 1);
    assert.strictEqual(depIn.length, 0, JSON.stringify(depIn));
    net.length = 0; await p.evaluate(() => { for (const k in tileCache) delete tileCache[k]; MBT.list[0].visible = false; scheduleDraw(); }); await pause(1500);
    assert(net.some(u => u.includes('tiles.emodnet-bathymetry.eu')), 'carte masquée : le relief devrait revenir');
    ok('relief des fonds : jamais par-dessus la carte fournie, de retour quand elle est masquée (' + mode + ')');
    assert.deepStrictEqual(errs, []); await c.close();
  }
  /* ----- gros fichier dans les réglages : rien n'est recopié ----- */
  {
    const { c, p, errs } = await open(); await settings(p); assert(/Carte ajoutée/.test(await add(p, F.big)));
    assert(/ne garde pas un si gros fichier/.test(await p.textContent('#mbtList'))); await look(p); assert(await red(p) > .15);
    const s = await p.evaluate(async () => ({ kind: MBT.list[0].kind, bytes: MBT.state(MBT.list[0].key).map.stats.bytes, used: (await navigator.storage.estimate()).usage, heap: performance.memory.usedJSHeapSize }));
    assert(s.kind === 'session' && s.bytes < 16 * 1048576 && s.used < 50 * 1048576 && s.heap < 300 * 1048576, JSON.stringify(s));
    ok(`2,25 Go affichés : ${(s.bytes / 1048576).toFixed(1)} Mio lus, tas JavaScript ${(s.heap / 1048576).toFixed(0)} Mio, rien recopié ; le navigateur prévient qu'il faudra le rajouter`);
    await p.reload(); await pause(1500); await settings(p); await pause(500); assert(/ajoute-le à nouveau/.test(await p.textContent('#mbtList'))); ok('après rechargement : la ligne dit d’ajouter le fichier à nouveau');
    assert.deepStrictEqual(errs, []); await c.close();
  }
  /* ----- Mac et Windows : le module d'Electron, appelé par l'appli (sélecteur simulé) ----- */
  {
    const mk = require('../mac/mbtiles.js'), ud = fs.mkdtempSync(path.join(DIR, 'ud-'));
    let api = mk(ud, async () => ({ canceled: false, filePaths: [F.big] }));
    const { c, p, errs } = await open(1280, 800, { init: async (c, p) => {
      await p.exposeFunction('tstMbtPick', () => api.pick()); await p.exposeFunction('tstMbtStat', id => api.stat(id)); await p.exposeFunction('tstMbtRead', async (id, o, l) => (await api.read(id, o, l)).toString('base64')); await p.exposeFunction('tstMbtRel', id => api.release(id));
      await c.addInitScript(() => { window.carnetMac = { platform: 'mac', on() {}, off() {}, connect: async () => {}, disconnect: async () => {}, keepAwake: async () => {}, http: async () => ({}), send: async () => {},
        mbt: { pick: () => tstMbtPick(), stat: id => tstMbtStat(id), read: async (id, o, l) => Uint8Array.from(atob(await tstMbtRead(id, o, l)), x => x.charCodeAt(0)), release: id => tstMbtRel(id) } }; }); } });
    await settings(p); await p.click('#mbtAdd'); await p.waitForFunction(() => /Carte ajoutée/.test($('#mbtMsg').textContent), null, { timeout: 60000 });
    api = mk(ud, async () => ({ canceled: true, filePaths: [] })); await p.reload(); await pause(1500); await look(p); await p.waitForFunction(() => MBT.state(MBT.list[0].key)?.map); await pause(800); assert(await red(p) > .05, String(await red(p)));
    ok('bureau : gros fichier choisi une fois, relu après redémarrage sans recopie');
    await assert.rejects(api.stat('inconnu')); await assert.rejects(api.read((await p.evaluate(() => MBT.list[0].id)), 0, 5e6)); ok('bureau : seuls les fichiers choisis sont lisibles, taille de lecture bornée');
    await settings(p); p.once('dialog', d => d.accept()); await p.click('.mbtDel'); await pause(600); assert.deepStrictEqual(JSON.parse(fs.readFileSync(path.join(ud, 'mbtiles-fichiers.json'))), {}); ok('bureau : suppression qui retire aussi l’accès (le fichier reste)'); assert(fs.existsSync(F.big));
    assert.deepStrictEqual(errs, []); await c.close();
  }
  /* ----- Android : l'appli appelle le plugin BoatLink (simulé ici ; le code Java n'est pas exécuté) ----- */
  {
    const fd = fs.openSync(F.big, 'r'), released = [], uri = 'content://essai/document/1';
    const { c, p, errs } = await open(390, 844, { init: async (c, p) => {
      await p.exposeFunction('tstRead', (o, l) => { const b = Buffer.alloc(l), k = fs.readSync(fd, b, 0, l, o); return b.subarray(0, k).toString('base64'); });
      await p.exposeFunction('tstRelease', id => { released.push(id); });
      await c.addInitScript(([uri, size]) => { window.Capacitor = { PluginHeaders: [{ name: 'BoatLink', methods: [{ name: 'mbtRead' }] }], Plugins: { BoatLink: {
        mbtPick: async () => ({ id: uri, name: 'gros.mbtiles' }), mbtStat: async () => ({ size }), mbtRead: async o => ({ data: await tstRead(o.offset, o.length) }), mbtRelease: async o => tstRelease(o.id) } } }; }, [uri, bigSize]); } });
    await settings(p); await p.click('#mbtAdd'); await p.waitForFunction(() => /Carte ajoutée/.test($('#mbtMsg').textContent), null, { timeout: 60000 });
    await p.reload(); await pause(1500); await look(p); await p.waitForFunction(() => MBT.state(MBT.list[0].key)?.map); await pause(800); assert(await red(p) > .15); assert.deepStrictEqual(released, []);
    await settings(p); p.once('dialog', d => d.accept()); await p.click('.mbtDel'); await pause(600); assert.deepStrictEqual(released, [uri]);
    ok('Android (plugin simulé) : adresse du fichier gardée, relue après redémarrage, accès rendu à la suppression'); fs.closeSync(fd);
    assert.deepStrictEqual(errs, []); await c.close();
  }
  /* ----- Raspberry Pi : les routes du plugin servent les morceaux ----- */
  {
    const data = fs.mkdtempSync(path.join(DIR, 'pi-')); fs.mkdirSync(path.join(data, 'mbtiles')); fs.copyFileSync(F.table, path.join(data, 'mbtiles', 'essai.mbtiles'));
    const src = fs.readFileSync(path.join(__dirname, '..', 'pi', 'plugin', 'index.js'), 'utf8'), a = src.indexOf('    /* cartes MBTiles'), z = src.indexOf("    router.get('/kv'"), R = {};
    new Function('router', 'wrap', 'app', 'path', 'fs', 'Buffer', src.slice(a, z))({ get: (u, f) => { R[u] = f; } }, f => f, { getDataDirPath: () => data }, path, fs, Buffer);
    const call = (u, params = {}, headers = {}) => { const res = { code: 200, h: {}, status(c) { this.code = c; return this; }, set(k, v) { this.h[k] = v; }, json(o) { this.body = o; }, end(d) { this.body = d; } }; R[u]({ params, headers }, res); return res; };
    const l = call('/mbtiles').body.files; assert.deepStrictEqual(l, [{ name: 'essai.mbtiles', size: fs.statSync(F.table).size }]);
    const g = call('/mbtiles/:name', { name: 'essai.mbtiles' }, { range: 'bytes=0-15' }); assert(g.code === 206 && g.body.toString().startsWith('SQLite format 3'));
    assert.strictEqual(call('/mbtiles/:name', { name: '../../etc/passwd' }, { range: 'bytes=0-15' }).code, 404); assert.strictEqual(call('/mbtiles/:name', { name: 'essai.mbtiles' }).code, 416); ok('Pi : liste, lecture par morceaux, chemins extérieurs et lecture entière refusés');
  }
  /* ----- langues ----- */
  const overflow = p => p.evaluate(() => [...document.querySelectorAll('#mbtBox, #mbtBox *')].filter(e => e.getClientRects().length && e.tagName !== 'SELECT' && (e.getBoundingClientRect().right > innerWidth + 1 || e.getBoundingClientRect().left < -1)).map(e => e.id || e.className || e.tagName)
    .concat(document.documentElement.scrollWidth > innerWidth ? ['page'] : []));
  for (const w of [360, 390]) { const { c, p, errs } = await open(w, 844); await settings(p); await add(p, F.table); await pause(300); assert.deepStrictEqual(await overflow(p), []);
    const h = await p.evaluate(() => [...document.querySelectorAll('#mbtBox button, #mbtBox .ckrow')].filter(e => e.getClientRects().length).map(e => Math.round(e.getBoundingClientRect().height))); assert(h.length >= 4 && h.every(x => x >= 44), String(h)); assert.deepStrictEqual(errs, []); ok(`fr : aucun débordement à ${w} px, cibles de 44 px au moins`); await c.close(); }
  for (const [lang, a, bb] of [['nl', 'Bestand toevoegen', 'vectorkaart'], ['en', 'Add a file', 'vector map'], ['de', 'Datei hinzufügen', 'Vektorkarte'], ['es', 'Añadir un archivo', 'mapa vectorial']]) {
    const { c, p, errs } = await open(360, 740, { lang }); await settings(p); await pause(300);
    assert.strictEqual((await p.textContent('#mbtAdd')).trim(), a); const m = await add(p, F.pbf); assert(m.includes(bb), m);
    const box = await p.textContent('#mbtBox'); assert(!/fournit pas ces cartes|Affichage de mes cartes|Aucune carte/.test(box), box);
    await add(p, F.table); await pause(300); assert.deepStrictEqual(await overflow(p), []); assert.deepStrictEqual(errs, []); ok(lang + ' : réglages et refus traduits, aucun débordement à 360 px'); await c.close();
  }
  await b.close(); srv.close(); console.log(n + ' vérifications réussies');
})().catch(e => { console.error(e); process.exitCode = 1; }).finally(() => { fs.rmSync(DIR, { recursive: true, force: true }); if (process.exitCode) process.exit(); });
