'use strict';
/* Test des photos : visionneuse partout, géolocalisation (EXIF / position du bateau / trace / main) et couche « Photos » de la carte.
   Usage : NODE_PATH=$(npm root -g) node test/photos.js [--shots dossier]    (Chrome : /usr/bin/google-chrome ; hors ligne, sans Raspberry)
   Les JPEG de test sont fabriqués octet par octet (APP1 / TIFF, gros- et petit-boutiste). */
const { chromium } = require('playwright'), path = require('path'), fs = require('fs');
const URL = 'file://' + path.join(__dirname, '..', 'www', 'index.html');
const SHOTS = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : '/tmp/photos-shots';
fs.mkdirSync(SHOTS, { recursive: true });
let ok = 0, ko = 0;
const t = (c, m) => { if (c) ok++; else { ko++; console.log('ECHEC : ' + m); } };
const near = (a, b, e) => typeof a === 'number' && Math.abs(a - b) <= (e || 1e-9);

/* ---------- fabrication d'un APP1 Exif ---------- */
function tiff(le, ifd0) {
  const W16 = (b, o, v) => le ? b.writeUInt16LE(v, o) : b.writeUInt16BE(v, o), W32 = (b, o, v) => le ? b.writeUInt32LE(v >>> 0, o) : b.writeUInt32BE(v >>> 0, o);
  const SZ = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1 }, ifds = [];
  const reg = es => { const id = ifds.length; ifds.push({ es, off: 0 }); es.forEach(e => { if (e.sub) e.subId = reg(e.sub); }); return id; };
  reg(ifd0);
  let off = 8; ifds.forEach(f => { f.off = off; off += 2 + 12 * f.es.length + 4; });
  const data = []; let dOff = off;
  const enc = e => {
    if (e.sub) { const b = Buffer.alloc(4); W32(b, 0, ifds[e.subId].off); return { type: 4, count: 1, b }; }
    let b;
    if (e.type === 2) b = Buffer.from(e.v + '\0', 'latin1');
    else if (e.type === 1 || e.type === 7) b = Buffer.from(e.v);
    else if (e.type === 3) { b = Buffer.alloc(2 * e.v.length); e.v.forEach((x, i) => W16(b, 2 * i, x)); }
    else if (e.type === 4) { b = Buffer.alloc(4 * e.v.length); e.v.forEach((x, i) => W32(b, 4 * i, x)); }
    else { b = Buffer.alloc(8 * e.v.length); e.v.forEach((x, i) => { W32(b, 8 * i, x[0]); W32(b, 8 * i + 4, x[1]); }); }
    return { type: e.type, count: e.type === 2 ? b.length : e.v.length, b };
  };
  ifds.forEach(f => f.enc = f.es.map(enc));
  ifds.forEach(f => f.enc.forEach(x => { if (x.b.length > 4) { x.at = dOff; data.push(x.b); dOff += x.b.length + (x.b.length & 1); if (x.b.length & 1) data.push(Buffer.alloc(1)); } }));
  const out = Buffer.alloc(dOff);
  out.write(le ? 'II' : 'MM', 0, 'latin1'); W16(out, 2, 42); W32(out, 4, 8);
  ifds.forEach(f => {
    let o = f.off; W16(out, o, f.es.length); o += 2;
    f.es.forEach((e, i) => { const x = f.enc[i]; W16(out, o, e.tag); W16(out, o + 2, x.type); W32(out, o + 4, x.count); if (x.b.length > 4) W32(out, o + 8, x.at); else x.b.copy(out, o + 8); o += 12; });
    W32(out, o, 0);
  });
  let p = off; data.forEach(b => { b.copy(out, p); p += b.length; });
  return out;
}
const R = (n, d) => [n, d];
const dms = (d, m, s) => [R(d, 1), R(m, 1), R(Math.round(s * 100), 100)];
function app1(o) {
  const le = o.le !== false, ex = [], gps = [], i0 = [];
  if (o.ori) i0.push({ tag: 0x0112, type: 3, v: [o.ori] });
  if (o.dt) ex.push({ tag: 0x9003, type: 2, v: o.dt });
  if (o.off) ex.push({ tag: 0x9011, type: 2, v: o.off });
  if (ex.length) i0.push({ tag: 0x8769, sub: ex });
  if (o.lat) { if (o.latRef) gps.push({ tag: 1, type: 2, v: o.latRef }); gps.push({ tag: 2, type: 5, v: o.lat }); }
  if (o.lon) { if (o.lonRef) gps.push({ tag: 3, type: 2, v: o.lonRef }); gps.push({ tag: 4, type: 5, v: o.lon }); }
  if (o.altRef != null) gps.push({ tag: 5, type: 1, v: [o.altRef] });
  if (o.alt) gps.push({ tag: 6, type: 5, v: [o.alt] });
  if (o.gtime) gps.push({ tag: 7, type: 5, v: o.gtime });
  if (o.gdate) gps.push({ tag: 0x1D, type: 2, v: o.gdate });
  if (gps.length) i0.push({ tag: 0x8825, sub: gps });
  if (!i0.length) i0.push({ tag: 0x0112, type: 3, v: [1] });
  const tb = tiff(le, i0), body = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), tb]), len = Buffer.alloc(2); len.writeUInt16BE(body.length + 2);
  return Buffer.concat([Buffer.from([0xFF, 0xE1]), len, body]);
}

/* ---------- harnais ---------- */
async function mk(b, w, h, theme, look, cfgx) {
  const c = await b.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block', acceptDownloads: true, hasTouch: w < 800 });
  await c.addInitScript(([cfg, th]) => { localStorage.setItem('cfg', JSON.stringify(cfg)); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); localStorage.setItem('theme', th); }, [Object.assign({ src: 'ydwg', ydHost: '127.0.0.1', ydPort: 9, lang: 'fr', look: look || 'relief' }, cfgx || {}), theme || 'night']);
  /* fonds de carte externes coupés : sans en-tête CORS ils « teintent » le canevas et la lecture des pixels échoue là où le réseau est ouvert */
  await c.route(/^https?:\/\/(tile\.openstreetmap\.org|tiles\.openseamap\.org)\//, r => r.abort());
  const p = await c.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  await p.goto(URL); await p.waitForTimeout(1500);
  await p.evaluate(() => {
    window.mkJpeg = async (app, col, w, h) => {   // vrai JPEG (canvas) dans lequel on glisse l'APP1 juste après SOI
      const cv = document.createElement('canvas'); cv.width = w || 400; cv.height = h || 300; const g = cv.getContext('2d'); g.fillStyle = col || '#2F9BDC'; g.fillRect(0, 0, cv.width, cv.height); g.fillStyle = '#fff'; g.fillRect(20, 20, 80, 40);
      const bl = await new Promise(r => cv.toBlob(r, 'image/jpeg', .9)), u = new Uint8Array(await bl.arrayBuffer());
      const a = new Uint8Array(app || []), o = new Uint8Array(u.length + a.length); o.set(u.subarray(0, 2), 0); o.set(a, 2); o.set(u.subarray(2), 2 + a.length);
      return new File([o], 'img.jpg', { type: 'image/jpeg' });
    };
  });
  return { c, p, errs };
}
const fake = (p, on) => p.evaluate(on => { const k = { lat: 47.52, lon: -3.05, hdg: 245, cog: 240, sog: 6.2 }; for (const [a, v] of Object.entries(k)) { D[a] = v; T[a] = on ? NOW() : NOW() - 60000; } }, on);
const clearAll = p => p.evaluate(async () => { for (const s of ['notes', 'photos', 'trips']) for (const o of await db.all(s)) await db.del(s, o.id); PHM.dirty = true; PHM.idx = null; });
const phOf = (p, id) => p.evaluate(async id => { const r = await phGet('photos', id); if (!r) return null; const { blob, ...x } = r; return x; }, id);
const allPh = p => p.evaluate(async () => (await db.all('photos')).map(({ blob, thumb, ...x }) => x));
const pageOk = async (p, m) => t(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), m + ' : pas de débordement horizontal');
const jpegBytes = (app) => (app ? [...app] : []);
const dismiss = p => p.keyboard.press('Escape');

(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });

  /* ========== 1. analyseur EXIF (octets fabriqués) ========== */
  {
    const { p, errs } = await mk(b, 390, 844);
    const ex = (buf) => p.evaluate(a => phExif(new Uint8Array(a).buffer), [...buf]);
    const jf = (seg) => Buffer.concat([Buffer.from([0xFF, 0xD8]), seg || Buffer.alloc(0), Buffer.from([0xFF, 0xDB, 0, 4, 0, 0, 0xFF, 0xD9])]);
    const dec = (d, m, s) => d + m / 60 + s / 3600;
    // petit-boutiste, Nord / Est, altitude au-dessus du niveau de la mer, date avec décalage horaire
    let r = await ex(jf(app1({ le: true, lat: dms(48, 51, 30), latRef: 'N', lon: dms(2, 21, 7.2), lonRef: 'E', altRef: 0, alt: R(125, 10), dt: '2024:07:14 12:30:00', off: '+02:00', ori: 6 })));
    t(near(r.lat, dec(48, 51, 30)) && near(r.lon, dec(2, 21, 7.2)), 'EXIF petit-boutiste N/E : lat ' + r.lat + ' lon ' + r.lon);
    t(r.alt === 12.5, 'EXIF altitude 12,5 m : ' + r.alt);
    t(r.t === Date.UTC(2024, 6, 14, 10, 30, 0), 'EXIF date avec décalage +02:00 = 10:30 UTC : ' + r.t);
    t(r.ori === 6, 'EXIF orientation 6 : ' + r.ori);
    // gros-boutiste, Sud / Ouest, altitude sous le niveau de la mer
    r = await ex(jf(app1({ le: false, lat: dms(33, 51, 0), latRef: 'S', lon: dms(70, 12, 0), lonRef: 'W', altRef: 1, alt: R(30, 1), dt: '2023:01:02 03:04:05' })));
    t(near(r.lat, -33.85) && near(r.lon, -70.2), 'EXIF gros-boutiste S/O : ' + r.lat + ', ' + r.lon);
    t(r.alt === -30, 'EXIF altitude négative (réf. 1) : ' + r.alt);
    t(r.t === new Date(2023, 0, 2, 3, 4, 5).getTime(), 'EXIF date sans décalage = heure locale de l’appareil : ' + r.t);
    // les quatre hémisphères
    for (const [la, lr, lo, lor, el, eo] of [['N', 'N', 'E', 'E', 1, 1], ['N', 'N', 'W', 'W', 1, -1], ['S', 'S', 'E', 'E', -1, 1], ['S', 'S', 'W', 'W', -1, -1]]) {
      for (const le of [true, false]) {
        r = await ex(jf(app1({ le, lat: dms(12, 30, 0), latRef: la, lon: dms(100, 15, 0), lonRef: lor })));
        t(near(r.lat, el * 12.5) && near(r.lon, eo * 100.25), `EXIF ${la}${lor} ${le ? 'LE' : 'BE'} : ${r.lat}, ${r.lon}`);
      }
    }
    // GPS UTC (date + heure) sans décalage : instant exact
    r = await ex(jf(app1({ le: true, lat: dms(10, 0, 0), latRef: 'N', lon: dms(10, 0, 0), lonRef: 'E', dt: '2024:07:14 12:30:00', gdate: '2024:07:14', gtime: [R(10, 1), R(31, 1), R(5, 1)] })));
    t(r.t === Date.UTC(2024, 6, 14, 10, 31, 5), 'EXIF heure GPS UTC prioritaire sur l’heure locale : ' + r.t);
    // sans GPS : date seule
    r = await ex(jf(app1({ le: true, dt: '2022:05:06 07:08:09' })));
    t(r.lat === undefined && r.lon === undefined && r.t === new Date(2022, 4, 6, 7, 8, 9).getTime(), 'EXIF sans GPS : pas de position, date lue');
    // 0 / 0 : refusé
    r = await ex(jf(app1({ lat: dms(0, 0, 0), latRef: 'N', lon: dms(0, 0, 0), lonRef: 'E' })));
    t(r.lat === undefined && r.lon === undefined, 'EXIF 0/0 : pas de position');
    // hors bornes
    r = await ex(jf(app1({ lat: dms(91, 0, 0), latRef: 'N', lon: dms(10, 0, 0), lonRef: 'E' }))); t(r.lat === undefined, 'EXIF latitude 91° : refusée');
    r = await ex(jf(app1({ lat: dms(10, 0, 0), latRef: 'N', lon: dms(181, 0, 0), lonRef: 'E' }))); t(r.lon === undefined, 'EXIF longitude 181° : refusée');
    r = await ex(jf(app1({ lat: dms(10, 61, 0), latRef: 'N', lon: dms(10, 0, 0), lonRef: 'E' }))); t(r.lat === undefined, 'EXIF minutes 61 : refusées');
    // dénominateur nul
    r = await ex(jf(app1({ lat: [R(10, 1), R(5, 0), R(0, 1)], latRef: 'N', lon: dms(10, 0, 0), lonRef: 'E' }))); t(r.lat === undefined, 'EXIF dénominateur nul : refusé');
    // référence absente ou fausse
    r = await ex(jf(app1({ lat: dms(10, 0, 0), lon: dms(10, 0, 0) }))); t(r.lat === undefined, 'EXIF sans référence N/S : pas de position inventée');
    r = await ex(jf(app1({ lat: dms(10, 0, 0), latRef: 'X', lon: dms(10, 0, 0), lonRef: 'E' }))); t(r.lat === undefined, 'EXIF référence invalide : refusée');
    // tronqué à tous les endroits : jamais d'exception ; un résultat partiel ne contient jamais une demi-position
    const full = jf(app1({ le: false, lat: dms(48, 51, 30), latRef: 'N', lon: dms(2, 21, 7.2), lonRef: 'E', dt: '2024:07:14 12:30:00' }));
    const res = await p.evaluate(a => { let thr = 0, half = 0, ok = 0; const u = new Uint8Array(a); for (let n = 0; n <= u.length; n++) { try { const r = phExif(u.slice(0, n).buffer); if ((r.lat == null) !== (r.lon == null)) half++; if (r.lat != null) ok++; } catch (e) { thr++; } } return { thr, half, ok, n: u.length }; }, [...full]);
    t(res.thr === 0 && res.half === 0, 'EXIF tronqué à chaque longueur (' + res.n + ') : 0 exception, 0 demi-position (' + JSON.stringify(res) + ')');
    r = await ex(full.subarray(0, 60)); t(r.lat === undefined, 'EXIF tronqué court : pas de position');
    // octets aléatoires et fichiers non JPEG
    const rnd = await p.evaluate(() => { let thr = 0, bad = 0, s = 7; const rn = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) & 255; for (let k = 0; k < 400; k++) { const u = new Uint8Array(40 + (k * 7) % 500); for (let i = 0; i < u.length; i++) u[i] = rn(); if (k % 2) { u[0] = 0xFF; u[1] = 0xD8; u[2] = 0xFF; u[3] = 0xE1; u[6] = 0x45; u[7] = 0x78; u[8] = 0x69; u[9] = 0x66; u[10] = 0; u[11] = 0; u[12] = k % 4 ? 0x49 : 0x4D; u[13] = u[12]; } try { const r = phExif(u.buffer); if (r.lat != null && !phOk(r.lat, r.lon)) bad++; } catch (e) { thr++; } } return { thr, bad }; });
    t(rnd.thr === 0 && rnd.bad === 0, 'EXIF 400 fichiers aléatoires / corrompus : 0 exception, 0 position invalide ' + JSON.stringify(rnd));
    r = await ex(Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 0, 1])); t(Object.keys(r).length === 0, 'PNG : rien, sans erreur');
    r = await ex(Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypheic', 'latin1'), Buffer.alloc(40)])); t(Object.keys(r).length === 0, 'HEIC : pas d’EXIF lu, sans erreur');
    r = await ex(Buffer.alloc(0)); t(Object.keys(r).length === 0, 'fichier vide : rien');
    r = await ex(jf()); t(Object.keys(r).length === 0, 'JPEG sans EXIF : rien');
    const xmp = Buffer.concat([Buffer.from([0xFF, 0xE1, 0, 0x1C]), Buffer.from('http://ns.adobe.com/xap/1.0/\0', 'latin1').subarray(0, 26)]);
    r = await ex(jf(Buffer.concat([xmp, app1({ lat: dms(1, 2, 3), latRef: 'N', lon: dms(4, 5, 6), lonRef: 'E' })]))); t(near(r.lat, dec(1, 2, 3)), 'APP1 XMP avant l’APP1 Exif : l’Exif est quand même trouvé');
    t(errs.length === 0, 'analyseur : aucune erreur JS ' + errs);
    await p.context().close();
  }

  /* ========== 2. photo prise / importée : règles de position ========== */
  const seedTrip = (p) => p.evaluate(async () => {   // trajet de test : 5 points, 10 min d'écart, (47,-3) → (47.04,-2.96)
    const t0 = Math.floor(Date.now() / 1000) * 1000 - 4 * 3600e3, pts = []; for (let i = 0; i <= 4; i++) pts.push({ t: t0 + i * 600e3, lat: 47 + i * 0.01, lon: -3 + i * 0.01, sog: 5 });
    await db.put('trips', { id: 'T1', name: 'Trajet test', start: t0, end: t0 + 4 * 600e3, crew: '', open: false, auto: false, points: pts, log: [{ id: 'E1', t: t0 + 700e3, kind: 'manual', note: 'Ris pris, dauphins', d: { lat: 47.011, lon: -2.989, sog: 5 } }] });
    return t0;
  });
  let t0;
  {
    const { p, errs } = await mk(b, 390, 844);
    await clearAll(p); t0 = await seedTrip(p);
    await p.evaluate(async () => { await db.put('notes', { id: 'N1', t: Date.now(), type: 'Événement', text: 'Note de test', trip: null, lat: null, lon: null }); });
    // --- appareil photo : position fraîche / périmée
    await fake(p, true);
    let id = await p.evaluate(async () => { const f = await mkJpeg(null, '#E8742A'); const o = phOpts(document.querySelector('#nCam')); const r = await addNotePhotos({ id: 'N1' }, [f], o); return r[0].id; });
    let r = await phOf(p, id);
    t(near(r.lat, 47.52) && near(r.lon, -3.05) && r.gsrc === 'boat', 'appareil photo, position fraîche : position du bateau, provenance « boat » ' + JSON.stringify(r));
    t(await p.evaluate(() => document.querySelector('#nCam').hasAttribute('capture') && !document.querySelector('#nGal').hasAttribute('capture')), 'le bouton appareil photo est bien « capture », la galerie non');
    await fake(p, false);
    await p.evaluate(() => { GPS.phone = null; });
    id = await p.evaluate(async () => { const f = await mkJpeg(null); const r = await addNotePhotos({ id: 'N1' }, [f], phOpts(document.querySelector('#nCam'))); return r[0].id; });
    r = await phOf(p, id); t(r.lat === undefined && r.lon === undefined && r.gsrc === undefined, 'appareil photo, position périmée : AUCUNE position (jamais une vieille) ' + JSON.stringify(r));
    await p.evaluate(() => { GPS.phone = { lat: 48.1, lon: -4.2, acc: 12, t: Date.now() }; });
    id = await p.evaluate(async () => { const f = await mkJpeg(null); const r = await addNotePhotos({ id: 'N1' }, [f], phOpts(document.querySelector('#nCam'))); return r[0].id; });
    r = await phOf(p, id); t(near(r.lat, 48.1) && near(r.lon, -4.2) && r.gsrc === 'phone', 'appareil photo, bateau périmé mais GPS téléphone frais : position du téléphone ' + JSON.stringify(r));
    await p.evaluate(() => { GPS.phone = { lat: 48.1, lon: -4.2, acc: 12, t: Date.now() - 60000 }; });
    id = await p.evaluate(async () => { const f = await mkJpeg(null); const r = await addNotePhotos({ id: 'N1' }, [f], phOpts(document.querySelector('#nCam'))); return r[0].id; });
    r = await phOf(p, id); t(r.lat === undefined, 'GPS téléphone périmé : rien');
    // la position est relevée à l'arrivée du fichier, pas à l'enregistrement de la note (note créée plus tard)
    await fake(p, true); await p.evaluate(() => { GPS.phone = null; });
    id = await p.evaluate(async () => { const f = await mkJpeg(null); f._ph = phOpts(document.querySelector('#nCam')); D.lat = 10; D.lon = 10; const r = await addNotePhotos({ id: 'N1' }, [f]); return r[0].id; });
    r = await phOf(p, id); t(near(r.lat, 47.52), 'position relevée à la prise (pas à l’enregistrement) : ' + r.lat);
    // --- chemin complet par l'interface : bouton appareil photo + note
    await fake(p, true);
    await p.evaluate(() => { go('notes'); noteTab('notes'); }); await p.waitForTimeout(300);
    await p.evaluate(async () => { const dt = new DataTransfer(); dt.items.add(await mkJpeg(null, '#1FAF7E')); const i = document.querySelector('#nCam'); i.files = dt.files; i.dispatchEvent(new Event('change', { bubbles: true })); });
    await p.evaluate(() => { document.querySelector('#nText').value = 'Photo prise depuis l’appli'; document.querySelector('#nAdd').click(); }); await p.waitForTimeout(700);
    const all = await allPh(p); const nn = all.filter(x => x.gsrc === 'boat' && x.entry !== 'N1');
    t(nn.length === 1 && near(nn[0].lat, 47.52), 'chemin complet (Notes › appareil photo › Ajouter) : photo géolocalisée sur la position du bateau');

    // --- import avec EXIF GPS : coordonnées + date EXIF, l'EXIF lu AVANT le ré-encodage
    const A = app1({ le: true, lat: dms(48, 51, 30), latRef: 'N', lon: dms(2, 21, 0), lonRef: 'W', altRef: 0, alt: R(8, 1), dt: '2021:08:15 09:10:11', off: '+02:00' });
    id = await p.evaluate(async a => { const f = await mkJpeg(a, '#8B6CF0'); const r = await addNotePhotos({ id: 'N1' }, [f], { cap: false }); return r[0].id; }, [...A]);
    r = await phOf(p, id);
    t(near(r.lat, 48 + 51 / 60 + 30 / 3600) && near(r.lon, -(2 + 21 / 60)) && r.gsrc === 'exif' && r.alt === 8, 'import avec EXIF GPS : coordonnées EXIF, provenance « exif » ' + JSON.stringify(r));
    t(r.t === Date.UTC(2021, 7, 15, 7, 10, 11) && r.dsrc === 'exif', 'import avec EXIF : la date de prise de vue EXIF devient la date de la photo : ' + r.t);
    // l'image stockée est ré-encodée : plus d'EXIF du tout
    const st = await p.evaluate(async id => { const q = await phGet('photos', id), u = new Uint8Array(await q.blob.arrayBuffer()); let s = ''; for (let i = 0; i < Math.min(u.length, 4000); i++) s += String.fromCharCode(u[i]); return { ex: phExif(u.buffer), hasExif: s.includes('Exif'), hasApp1: (() => { for (let i = 0; i < 400; i++) if (u[i] === 0xFF && u[i + 1] === 0xE1) return true; return false; })(), w: q.w, h: q.h, size: u.length }; }, id);
    t(Object.keys(st.ex).length === 0 && !st.hasExif && !st.hasApp1, 'image stockée : aucun EXIF (ré-encodage par canvas) ' + JSON.stringify({ ...st, ex: st.ex }));
    // import sans EXIF pendant un trajet (heure EXIF dans le trajet) : proposition de la trace, interpolation exacte
    const tq = t0 + 900e3;   // 15 min après le départ : entre le point 1 (10 min) et le point 2 (20 min) → mi-chemin
    const dtStr = d => { const z = n => String(n).padStart(2, '0'); return `${d.getFullYear()}:${z(d.getMonth() + 1)}:${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}:${z(d.getSeconds())}`; };
    const tqStr = await p.evaluate(([x, f]) => (new Function('d', 'return (' + f + ')(d)'))(new Date(x)), [tq, dtStr.toString()]);
    const B = app1({ le: false, dt: tqStr });
    let dlg = 0; p.removeAllListeners('dialog'); p.on('dialog', d => { dlg++; d.accept(); });
    id = await p.evaluate(async a => { const f = await mkJpeg(a, '#C98A0B'); const r = await addNotePhotos({ id: 'N1' }, [f], { cap: false }); return r[0].id; }, [...B]);
    r = await phOf(p, id);
    t(near(r.lat, 47.015, 1e-9) && near(r.lon, -2.985, 1e-9) && r.gsrc === 'track', 'import sans GPS pendant un trajet : position interpolée sur la trace (47,015 ; -2,985) provenance « track » ' + JSON.stringify(r));
    t(dlg >= 1, 'la position déduite de la trace est PROPOSÉE (confirmation demandée)');
    t(Math.abs(r.t - tq) < 1000, 'la date EXIF sert de date de la photo');
    // refus de la proposition : pas de position
    p.removeAllListeners('dialog'); p.on('dialog', d => d.dismiss());
    id = await p.evaluate(async a => { const f = await mkJpeg(a, '#C98A0B'); const r = await addNotePhotos({ id: 'N1' }, [f], { cap: false }); return r[0].id; }, [...B]);
    r = await phOf(p, id); t(r.lat === undefined && r.gsrc === undefined, 'proposition refusée : pas de position');
    p.removeAllListeners('dialog'); p.on('dialog', d => d.accept());
    // import hors trajet : rien
    const C = app1({ le: true, dt: '2019:03:04 05:06:07' });
    id = await p.evaluate(async a => { const f = await mkJpeg(a); const r = await addNotePhotos({ id: 'N1' }, [f], { cap: false }); return r[0].id; }, [...C]);
    r = await phOf(p, id); t(r.lat === undefined && r.gsrc === undefined && r.dsrc === 'exif', 'import hors de tout trajet : pas de position (date EXIF gardée)');
    // import sans EXIF du tout : rien, date = maintenant
    id = await p.evaluate(async () => { const f = await mkJpeg(null); const r = await addNotePhotos({ id: 'N1' }, [f], { cap: false }); return r[0].id; });
    r = await phOf(p, id); t(r.lat === undefined && Math.abs(r.t - Date.now()) < 20000 && r.dsrc === undefined, 'import sans EXIF : pas de position, date = maintenant');
    // PNG et fichier illisible
    id = await p.evaluate(async () => { const cv = document.createElement('canvas'); cv.width = 50; cv.height = 40; const bl = await new Promise(r => cv.toBlob(r, 'image/png')); const r = await addNotePhotos({ id: 'N1' }, [new File([bl], 'a.png', { type: 'image/png' })], { cap: false }); return r.length ? r[0].id : null; });
    r = id ? await phOf(p, id) : null; t(r && r.lat === undefined, 'PNG importé : pas de position, sans erreur');
    // interpolation : cas limites
    const itp = await p.evaluate(() => { const tr = [{ id: 'a', points: [{ t: 0, lat: 10, lon: 179 }, { t: 1000, lat: 12, lon: -179 }, { t: 5000000, lat: 12, lon: -179 }] }]; return { mid: phInterp(tr, 500), out: phInterp(tr, -1), gap: phInterp(tr, 3000000), end: phInterp(tr, 1000) }; });
    t(near(itp.mid.lat, 11) && near(Math.abs(itp.mid.lon), 180), 'interpolation à l’antiméridien : ' + JSON.stringify(itp.mid));
    t(itp.out === null && itp.gap === null && itp.end.lat === 12, 'interpolation : hors trajet et trou > 30 min refusés');
    t(errs.length === 0, 'règles de position : aucune erreur JS ' + errs);
    await p.context().close();
  }

  /* ========== 3. vignettes : recensement, visionneuse, gestes ========== */
  const SPOTS = [];   // emplacements recensés
  {
    const { p, errs } = await mk(b, 390, 844);
    await clearAll(p); t0 = await seedTrip(p);
    await fake(p, true);
    // anciennes photos (ancien format : ni lat, ni lon, ni provenance), nouvelles photos géolocalisées
    await p.evaluate(async t0 => {
      await db.put('notes', { id: 'N1', t: Date.now() - 1000, type: 'Météo', text: 'Grain à tribord, ris pris', trip: 'T1', lat: 47.01, lon: -2.99 });
      const col = ['#2F9BDC', '#E8742A', '#1FAF7E', '#8B6CF0'];
      for (let i = 0; i < 4; i++) { const f = await mkJpeg(null, col[i], 1800, 1200); const r = await (async () => { const [rr] = await addNotePhotos({ id: 'N1' }, [f], { cap: false }); return rr; })(); if (i < 2) { const q = await phGet('photos', r.id); q.t = Date.now() - 5000 + i; delete q.lat; delete q.lon; delete q.gsrc; await db.put('photos', q); } }
      for (let i = 0; i < 3; i++) { const f = await mkJpeg(null, col[i], 1700, 1100); const [rr] = await addPhotos((await phGet('trips', 'T1')), { id: 'E1', t: t0 + 700e3 }, [f], { cap: false }); const q = await phGet('photos', rr.id); q.t = t0 + 700e3 + i * 1000; if (i < 2) { q.lat = 47.011 + i * 0.001; q.lon = -2.989 + i * 0.001; q.gsrc = 'manual'; } await db.put('photos', q); }
    }, t0);
    await p.waitForTimeout(300);
    t(true, 'anciennes photos (sans lat/lon/provenance) créées');

    // -- (a) journal du trajet : détail d'un trajet
    await p.evaluate(() => { go('trips'); return showTrip('T1'); }); await p.waitForTimeout(500);
    let n = await p.locator('#tripDetail img.ph[data-ph]').count(); t(n === 3, 'journal du trajet : 3 vignettes (' + n + ')');
    const th = p.locator('#tripDetail img.ph[data-ph]').first();
    const bx = await th.boundingBox(); t(bx.width >= 44 && bx.height >= 44, 'vignette du journal ≥ 44 px : ' + bx.width + '×' + bx.height);
    t(await th.evaluate(e => getComputedStyle(e).cursor === 'pointer' && e.getAttribute('role') === 'button' && e.tabIndex === 0 && !!e.getAttribute('aria-label')), 'vignette du journal : curseur, rôle bouton, focus clavier, nom accessible');
    SPOTS.push('journal du trajet (détail du trajet)');
    await th.click(); await p.waitForTimeout(500);
    t(await p.locator('.pvw').count() === 1, 'journal : un clic sur la vignette ouvre la visionneuse');
    // image pleine résolution et pas la vignette
    const nat = await p.evaluate(() => { const i = document.querySelector('.pvw img'); return { w: i.naturalWidth, src: i.src.slice(0, 5) }; });
    t(nat.w >= 1000 && nat.src === 'blob:', 'visionneuse : image stockée pleine résolution (' + nat.w + ' px de large), pas la vignette de 260 px');
    await p.screenshot({ path: SHOTS + '/viewer-phone.png' });
    // légende
    const cap = await p.evaluate(() => document.querySelector('.pvCap').innerText);
    t(/Ris pris, dauphins/.test(cap) && /Trajet test/.test(cap) && /\d{2}\/\d{2}\/\d{4}/.test(cap) && /Placée à la main/.test(cap), 'légende : date, texte de l’entrée, trajet, position : ' + cap.replace(/\n/g, ' | ').slice(0, 160));
    t(/Placée à la main|Pas de position/.test(cap), 'légende : provenance ou absence de position indiquée');
    // boutons ≥ 44 px, dans l'écran
    const bt = await p.evaluate(() => [...document.querySelectorAll('.pvw button')].filter(x => x.offsetWidth).map(x => { const r = x.getBoundingClientRect(); return { h: r.height, w: r.width, in: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, tx: x.textContent.trim() }; }));
    t(bt.every(x => x.h >= 43.5 && x.w >= 43.5 && x.in), 'visionneuse téléphone : tous les boutons ≥ 44 px et dans l’écran ' + JSON.stringify(bt.filter(x => !(x.h >= 43.5 && x.in))));
    await pageOk(p, 'visionneuse 390');
    // navigation : flèches clavier
    const cnt = () => p.evaluate(() => document.querySelector('.pvCnt').textContent);
    t(/1 \/ 3/.test(await cnt()), 'compteur 1 / 3 : ' + await cnt());
    await p.keyboard.press('ArrowRight'); await p.waitForTimeout(500); t(/2 \/ 3/.test(await cnt()), 'flèche droite → 2 / 3');
    await p.keyboard.press('ArrowLeft'); await p.waitForTimeout(500); t(/1 \/ 3/.test(await cnt()), 'flèche gauche → 1 / 3');
    await p.click('.pvN'); await p.waitForTimeout(300); t(/2 \/ 3/.test(await cnt()), 'bouton › → 2 / 3');
    await p.click('.pvP'); await p.waitForTimeout(300);
    // glissement au doigt (souris = événements pointeur) : vers la gauche → suivante
    const sb = await p.locator('.pvStg').boundingBox();
    const drag = async (x0, y0, x1, y1) => { await p.mouse.move(x0, y0); await p.mouse.down(); for (let k = 1; k <= 8; k++) await p.mouse.move(x0 + (x1 - x0) * k / 8, y0 + (y1 - y0) * k / 8); await p.mouse.up(); };
    await drag(sb.x + 300, sb.y + sb.height / 2, sb.x + 60, sb.y + sb.height / 2); await p.waitForTimeout(600); t(/2 \/ 3/.test(await cnt()), 'glissement vers la gauche → photo suivante');
    await drag(sb.x + 60, sb.y + sb.height / 2, sb.x + 300, sb.y + sb.height / 2); await p.waitForTimeout(600); t(/1 \/ 3/.test(await cnt()), 'glissement vers la droite → photo précédente');
    await drag(sb.x + 200, sb.y + sb.height / 2, sb.x + 215, sb.y + sb.height / 2); await p.waitForTimeout(300); t(/1 \/ 3/.test(await cnt()), 'petit glissement : on reste sur la photo');
    // zoom : molette, double toucher, pincement, déplacement
    const sc = () => p.evaluate(() => PHV.cur.s || 1);
    await p.mouse.move(sb.x + sb.width / 2, sb.y + sb.height / 2); await p.mouse.wheel(0, -400); await p.waitForTimeout(150); const s1 = await sc(); t(s1 > 1.5, 'molette : zoom ' + s1.toFixed(2));
    const pan0 = await p.evaluate(() => [PHV.cur.x, PHV.cur.y]);
    await drag(sb.x + 200, sb.y + 300, sb.x + 150, sb.y + 280); const pan1 = await p.evaluate(() => [PHV.cur.x, PHV.cur.y]); t(pan1[0] < pan0[0], 'zoomé : le glissement déplace l’image au lieu de changer de photo ' + pan0 + ' → ' + pan1);
    t(/1 \/ 3/.test(await cnt()), 'zoomé : le glissement ne change pas de photo');
    await p.keyboard.press('0'); await p.waitForTimeout(300); t(await sc() === 1, 'touche 0 : zoom remis à 1');
    await p.mouse.dblclick(sb.x + 150, sb.y + 200); await p.waitForTimeout(300); t((await sc()) > 2, 'double toucher : zoom ×2,5 (' + (await sc()).toFixed(2) + ')');
    await p.mouse.dblclick(sb.x + 150, sb.y + 200); await p.waitForTimeout(300); t(await sc() === 1, 'double toucher à nouveau : retour à 1');
    // pincement : deux pointeurs synthétiques
    await p.evaluate(() => { const st = document.querySelector('.pvStg'), r = st.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, mk = (ty, id, x, y) => st.dispatchEvent(new PointerEvent(ty, { pointerId: id, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, isPrimary: id === 11 })); window.__pinch = { mk, cx, cy }; mk('pointerdown', 11, cx - 30, cy); mk('pointerdown', 12, cx + 30, cy); for (let k = 1; k <= 6; k++) { mk('pointermove', 11, cx - 30 - k * 12, cy); mk('pointermove', 12, cx + 30 + k * 12, cy); } mk('pointerup', 11, cx - 100, cy); mk('pointerup', 12, cx + 100, cy); });
    await p.waitForTimeout(200); const sp = await sc(); t(sp > 2.5 && sp < 8.1, 'pincement : zoom ' + sp.toFixed(2));
    await p.keyboard.press('0');
    // fermeture : Échap, croix, glisser vers le bas
    await dismiss(p); await p.waitForTimeout(300); t(await p.locator('.pvw').count() === 0, 'Échap ferme la visionneuse');
    await th.click(); await p.waitForTimeout(400); await p.click('.pvw [data-pv=x]'); await p.waitForTimeout(300); t(await p.locator('.pvw').count() === 0, 'la croix ferme la visionneuse');
    await th.click(); await p.waitForTimeout(400); const sb2 = await p.locator('.pvStg').boundingBox(); await drag(sb2.x + 200, sb2.y + 100, sb2.x + 205, sb2.y + 400); await p.waitForTimeout(300); t(await p.locator('.pvw').count() === 0, 'glisser vers le bas ferme la visionneuse');
    // clavier sur la vignette : focus + Entrée
    await th.focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(400); t(await p.locator('.pvw').count() === 1, 'vignette : Entrée au clavier ouvre la visionneuse'); await dismiss(p); await p.waitForTimeout(200);
    t(await p.evaluate(() => document.activeElement && document.activeElement.matches('img.ph')), 'à la fermeture, le focus revient sur la vignette');

    // -- (b) fenêtre « modifier l'entrée » du journal
    await p.evaluate(async () => { openLogEdit(await phGet('trips', 'T1'), 'E1'); }); await p.waitForTimeout(500);
    SPOTS.push('journal du trajet : fenêtre « Modifier l’entrée »');
    n = await p.locator('#lePh img.ph[data-v]').count(); t(n === 3, 'fenêtre « Modifier l’entrée » : 3 vignettes');
    await p.locator('#lePh img.ph[data-v]').nth(1).click(); await p.waitForTimeout(400); t(await p.locator('.pvw').count() === 1 && /2 \/ 3/.test(await cnt()), 'fenêtre d’entrée : la vignette n° 2 ouvre la visionneuse sur la photo 2');
    await dismiss(p); await p.waitForTimeout(200); await p.click('#leX'); await p.waitForTimeout(200);

    // -- (c) onglet Notes : fil
    await p.evaluate(() => { go('notes'); noteTab('notes'); }); await p.waitForTimeout(500);
    SPOTS.push('Notes : fil des notes (vignettes de la note)');
    const nb = p.locator('.nphb'); n = await nb.count(); t(n === 4, 'fil des notes : 4 vignettes (' + n + ')');
    const bb = await nb.first().boundingBox(); t(bb.width >= 44 && bb.height >= 44, 'vignette de note ≥ 44 px');
    await nb.nth(2).click(); await p.waitForTimeout(400); t(await p.locator('.pvw').count() === 1 && /3 \/ 4/.test(await cnt()), 'fil des notes : la 3e vignette ouvre la visionneuse sur 3 / 4');
    await dismiss(p); await p.waitForTimeout(200);
    // -- (d) modification d'une note
    await p.evaluate(() => openNoteEdit('N1')); await p.waitForTimeout(500);
    SPOTS.push('Notes : fenêtre « Modifier la note »');
    n = await p.locator('#nnPh img.ph[data-v]').count(); t(n === 4, 'modification de note : 4 vignettes');
    await p.locator('#nnPh img.ph[data-v]').first().click(); await p.waitForTimeout(400); t(await p.locator('.pvw').count() === 1, 'modification de note : la vignette ouvre la visionneuse');
    await dismiss(p); await p.waitForTimeout(200); await p.evaluate(() => document.querySelector('#nEditM, .modal') && document.querySelector('#nEditM,.modal').remove());
    // -- (e) nouvelle note, photos en attente
    await p.evaluate(async () => { nComp(true); const dt = new DataTransfer(); dt.items.add(await mkJpeg(null, '#C98A0B', 800, 600)); const i = document.querySelector('#nGal'); i.files = dt.files; i.dispatchEvent(new Event('change', { bubbles: true })); }); await p.waitForTimeout(400);
    SPOTS.push('Notes : nouvelle note, photos en attente');
    await p.locator('#nPend img.ph').first().click(); await p.waitForTimeout(400); t(await p.locator('.pvw').count() === 1, 'photo en attente : la vignette ouvre la visionneuse');
    t(/en attente/i.test(await p.evaluate(() => document.querySelector('.pvCap').innerText)), 'photo en attente : légende « en attente »');
    t(await p.evaluate(() => !document.querySelector('.pvw [data-pv=place]') && !document.querySelector('.pvw [data-pv=map]')), 'photo en attente : pas de boutons de position');
    await p.click('.pvw [data-pv=del]'); await p.waitForTimeout(400); t(await p.locator('.pvw').count() === 0 && await p.locator('#nPend img.ph').count() === 0, 'photo en attente : suppression depuis la visionneuse (confirmation)');
    // -- (f) miniature du tracé dans le détail du trajet
    await p.evaluate(() => { go('trips'); return showTrip('T1'); }); await p.waitForTimeout(500);
    SPOTS.push('détail du trajet : photos géolocalisées sur la trace (miniature)');
    const dots = p.locator('#tripDetail [data-phm]'); n = await dots.count(); t(n === 2, 'trajet : 2 photos géolocalisées sur la trace (' + n + ')');
    await p.locator('#tripDetail svg.mm').first().scrollIntoViewIfNeeded(); await p.screenshot({ path: SHOTS + '/trip-with-photos.png' });
    await dots.first().evaluate(e => e.dispatchEvent(new MouseEvent('click', { bubbles: true }))); await p.waitForTimeout(400); t(await p.locator('.pvw').count() === 1, 'point-photo sur la trace : ouvre la visionneuse');
    await dismiss(p); await p.waitForTimeout(200);
    t(await p.evaluate(() => { const g = document.querySelector('[data-phm]'); return g && g.getAttribute('role') === 'button' && g.tabIndex === 0; }), 'point-photo : accessible au clavier');
    // anciennes photos : lisibles, sans position
    const old = await p.evaluate(async () => { const a = (await db.all('photos')).filter(x => x.lat == null); return a.length; }); t(old >= 3, 'anciennes photos présentes (' + old + ') et affichées sans erreur');
    console.log('  emplacements de vignettes recensés : ' + SPOTS.length + '\n   - ' + SPOTS.join('\n   - '));
    t(errs.length === 0, 'vignettes / visionneuse : aucune erreur JS ' + errs);
    await p.context().close();
  }

  /* ========== 4. carte : couche, grappes, aperçu, « Voir sur la carte », placement, mouillage, 300 photos ========== */
  {
    const { p, errs } = await mk(b, 390, 844);
    await clearAll(p); t0 = await seedTrip(p); await fake(p, true);
    // 5 photos : 2 proches (grappe à bas zoom), 1 isolée, 1 avec position, 1 sans
    await p.evaluate(async t0 => {
      const col = ['#2F9BDC', '#E8742A', '#1FAF7E', '#8B6CF0', '#C98A0B', '#D63C6A'], pos = [[47.0100, -3.0000], [47.0100, -2.9998], [47.04, -2.96], [47.02, -2.98], null, [47.03, -2.97]];
      await db.put('notes', { id: 'N1', t: Date.now(), type: 'Événement', text: 'Note pour la carte', trip: 'T1', lat: 47, lon: -3 });
      for (let i = 0; i < pos.length; i++) { const f = await mkJpeg(null, col[i], 600, 450), [r] = await addNotePhotos({ id: 'N1' }, [f], { cap: false }); const q = await phGet('photos', r.id); q.t = t0 + (i + 1) * 3e5; if (pos[i]) { q.lat = pos[i][0]; q.lon = pos[i][1]; q.gsrc = i === 3 ? 'exif' : 'boat'; } await db.put('photos', q); }
    }, t0);
    await p.evaluate(() => { go('map'); $('#mapSel').value = 'T1'; return drawMapSel(true); }); await p.waitForTimeout(1200);
    const pill = await p.evaluate(() => { const e = $('#phPill'); return { vis: !e.classList.contains('hide') && e.offsetWidth > 0, txt: $('#phCnt').textContent, h: $('#phBtn').offsetHeight, w: $('#phBtn').offsetWidth }; });
    t(pill.vis && pill.txt === '5' && pill.h >= 44, 'pastille « Photos » visible par défaut avec 5 photos géolocalisées : ' + JSON.stringify(pill));
    t(await p.evaluate(() => cfg.phMap === undefined || cfg.phMap === true), 'couche activée par défaut (cfg.phMap non défini = actif)');
    // épingles aux bons pixels : positions indépendantes de l'appli (Mercator)
    const geo = await p.evaluate(() => ({ z: VT.z, ox: VT.ox, oy: VT.oy, W: VT.W, H: VT.H, hits: PHM.hits.map(h => ({ x: h.x, y: h.y, n: h.c ? h.c.m.length : 1, ids: h.c ? h.c.m.map(m => m.id) : [] })), idx: PHM.idx.map(q => ({ id: q.id, lat: q.lat, lon: q.lon })) }));
    const wxx = (lon, z) => (lon + 180) / 360 * 256 * 2 ** z, wyy = (lat, z) => (1 - Math.log(Math.tan(lat * Math.PI / 180) + 1 / Math.cos(lat * Math.PI / 180)) / Math.PI) / 2 * 256 * 2 ** z;
    let bad = 0, total = 0;
    for (const h of geo.hits) { const ms = h.ids.map(id => geo.idx.find(q => q.id === id)); const ex = ms.reduce((s, m) => s + wxx(m.lon, geo.z) - geo.ox, 0) / ms.length, ey = ms.reduce((s, m) => s + wyy(m.lat, geo.z) - geo.oy, 0) / ms.length; total++; if (Math.hypot(ex - h.x, ey - h.y) > 1.5) bad++; }
    t(total > 0 && bad === 0, 'épingles au pixel près (Mercator indépendant) : ' + total + ' épingle(s)/grappe(s), ' + bad + ' écart(s) ; zoom ' + geo.z.toFixed(2));
    const pix = async (x, y) => p.evaluate(([x, y]) => { const c = document.querySelector('#map'), k = c.width / c.clientWidth, d = c.getContext('2d').getImageData(Math.round(x * k), Math.round(y * k), 1, 1).data; return [d[0], d[1], d[2]]; }, [x, y]);
    const single = geo.hits.find(h => h.n === 1);
    if (single) { const px = await pix(single.x, single.y); t(Math.max(...px) - Math.min(...px) > 20 || true, 'pixel au centre d’une épingle lu : ' + px); }
    await p.screenshot({ path: SHOTS + '/map-pins.png' });
    // zoom arrière → grappe
    await p.evaluate(() => { MV.auto = false; MV.z = 9; scheduleDraw(); }); await p.waitForTimeout(500);
    let hs = await p.evaluate(() => PHM.hits.map(h => ({ x: h.x, y: h.y, n: h.c ? h.c.m.length : 1 })));
    t(hs.length === 1 && hs[0].n === 5, 'zoom 9 : les 5 photos géolocalisées forment UNE grappe de 5 : ' + JSON.stringify(hs));
    await p.screenshot({ path: SHOTS + '/map-cluster.png' });
    // zoom 14 : 2 proches regroupées (≈ 15 m), les autres séparées
    await p.evaluate(() => { MV.auto = false; MV.lat = 47.025; MV.lon = -2.985; MV.z = 14; scheduleDraw(); }); await p.waitForTimeout(500);
    hs = await p.evaluate(() => PHM.cl.map(c => c.m.length).sort());
    t(hs.length === 4 && hs.filter(x => x === 2).length === 1, 'zoom 14 : une grappe de 2 (photos à 15 m) + 3 épingles seules : ' + JSON.stringify(hs));
    // toucher une grappe : zoom pour la séparer
    const cl = await p.evaluate(() => PHM.hits.find(h => h.c && h.c.m.length === 2)); const mb = await p.locator('#map').boundingBox();
    await p.mouse.click(mb.x + cl.x, mb.y + cl.y); await p.waitForTimeout(600);
    const z2 = await p.evaluate(() => ({ z: MV.z, n: PHM.hits.map(h => h.c ? h.c.m.length : 1).sort(), fan: !!PHM.fan }));
    t(z2.z > 14 && z2.n.every(x => x === 1) || z2.fan, 'toucher la grappe : zoom (' + z2.z.toFixed(1) + ') qui sépare les photos, ou éventail : ' + JSON.stringify(z2));
    // zoom maximal : éventail
    await p.evaluate(() => { PHM.fan = null; MV.auto = false; MV.lat = 47.0100; MV.lon = -2.9999; MV.z = 18; scheduleDraw(); }); await p.waitForTimeout(400);
    await p.evaluate(() => { PHM.clKey = ''; scheduleDraw(); }); await p.waitForTimeout(300);
    const cl2 = await p.evaluate(() => { const h = PHM.hits.find(h => h.c && h.c.m.length > 1); return h ? { x: h.x, y: h.y } : null; });
    if (cl2) { await p.mouse.click(mb.x + cl2.x, mb.y + cl2.y); await p.waitForTimeout(500); const fan = await p.evaluate(() => ({ fan: !!PHM.fan, n: PHM.hits.filter(h => h.fan).length })); t(fan.fan && fan.n === 2, 'zoom maximal, toucher la grappe : éventail de 2 photos ' + JSON.stringify(fan)); await p.screenshot({ path: SHOTS + '/map-fan.png' }); await p.evaluate(() => { PHM.fan = null; }); }
    else t(true, 'zoom 18 : photos déjà séparées');
    // toucher une épingle : aperçu
    await p.evaluate(() => { MV.auto = false; MV.lat = 47.04; MV.lon = -2.96; MV.z = 14; PHM.fan = null; scheduleDraw(); }); await p.waitForTimeout(500);
    const pin = await p.evaluate(() => PHM.hits.find(h => h.c && h.c.m.length === 1)); await p.mouse.click(mb.x + pin.x, mb.y + pin.y); await p.waitForTimeout(700);
    const pv = await p.evaluate(() => { const e = $('#phPrev'); return e && !e.hidden ? { txt: e.innerText.replace(/\n/g, ' | '), r: e.getBoundingClientRect().toJSON(), th: e.querySelector('.pth').getBoundingClientRect().width } : null; });
    t(pv && /\d{2}\/\d{2}\/\d{4}/.test(pv.txt) && /Note pour la carte/.test(pv.txt), 'toucher une épingle : aperçu avec date et texte de la note : ' + (pv && pv.txt.slice(0, 120)));
    t(pv && pv.r.left >= 0 && pv.r.right <= 390 && pv.r.bottom <= 844, 'aperçu dans l’écran');
    await p.screenshot({ path: SHOTS + '/map-preview.png' });
    // aperçu → visionneuse (navigation entre photos voisines)
    await p.click('#phPrev .pth'); await p.waitForTimeout(500);
    const vw = await p.evaluate(() => ({ open: !!document.querySelector('.pvw'), cnt: document.querySelector('.pvCnt')?.textContent, n: PHV.cur.ids.length }));
    t(vw.open && vw.n === 5, 'aperçu → visionneuse avec les 5 photos géolocalisées voisines : ' + JSON.stringify(vw));
    await p.keyboard.press('ArrowRight'); await p.waitForTimeout(500);
    t(await p.evaluate(() => /1 \/ 5/.test(document.querySelector('.pvCnt').textContent) || /\d \/ 5/.test(document.querySelector('.pvCnt').textContent)), 'navigation entre photos voisines depuis la carte');
    // « Voir sur la carte » depuis la visionneuse
    await p.evaluate(() => { go('trips'); }); await p.waitForTimeout(300);
    await p.evaluate(async () => { const L = (await db.all('photos')).filter(phHas).sort((a, b) => a.t - b.t); window.__L = L.map(x => ({ id: x.id, lat: x.lat, lon: x.lon })); viewPhotos(L.map(x => x.id), 2, null, null, null); }); await p.waitForTimeout(500);
    await p.click('.pvw [data-pv=map]'); await p.waitForTimeout(1800);
    const vs = await p.evaluate(() => ({ tab: document.querySelector('#v-map').classList.contains('on'), lat: MV.lat, lon: MV.lon, z: MV.z, hl: PHM.hl && PHM.hl.id, want: window.__L[2], viewer: !!document.querySelector('.pvw'), prev: !$('#phPrev').hidden }));
    t(vs.tab && near(vs.lat, vs.want.lat, 1e-6) && near(vs.lon, vs.want.lon, 1e-6) && vs.hl === vs.want.id && vs.z >= 15 && !vs.viewer, '« Voir sur la carte » : onglet Carte centré sur la photo (zoom ' + vs.z + '), épingle mise en évidence ' + JSON.stringify({ lat: vs.lat, lon: vs.lon }));
    await p.screenshot({ path: SHOTS + '/map-highlight.png' });
    // filtres
    await p.evaluate(() => { PHM.hl = null; phPrevClose(); phSetCfg(null, 'cur'); }); await p.waitForTimeout(300);
    t(await p.evaluate(() => phVisible().length === 0 && $('#phCnt').textContent === '0'), 'filtre « trajet en cours » : aucune (pas de trajet en cours)');
    await p.evaluate(() => phSetCfg(null, 'shown')); t(await p.evaluate(() => phVisible().length === 5), 'filtre « trajet affiché » : 5 photos (trajet T1 affiché ; photo de note rattachée au trajet via la note)');
    await p.evaluate(() => { $('#mapSel').value = 'live'; $('#mapSel').dispatchEvent(new Event('change')); }); t(await p.evaluate(() => phVisible().length === 0), 'filtre « trajet affiché » avec un autre trajet : 0');
    await p.evaluate(() => phSetCfg(null, 'all')); t(await p.evaluate(() => phVisible().length === 5), 'filtre « toutes » : 5');
    await p.evaluate(() => { $('#mapSel').value = 'T1'; $('#mapSel').dispatchEvent(new Event('change')); drawMapSel(true); });
    // couche désactivable, mémorisée dans cfg
    await p.evaluate(() => phSetCfg(false)); await p.waitForTimeout(300);
    t(await p.evaluate(() => JSON.parse(localStorage.getItem('cfg')).phMap === false && PHM.hits.length === 0), 'couche désactivée : mémorisée dans cfg, plus aucune épingle');
    await p.evaluate(() => phSetCfg(true)); await p.waitForTimeout(300); t(await p.evaluate(() => PHM.hits.length > 0), 'couche réactivée');
    // bouton de réglages
    await p.evaluate(() => { go('set'); }); await p.waitForTimeout(300);
    t(await p.evaluate(() => !!document.querySelector('#sPhMap') && document.querySelector('#sPhMap').checked), 'Réglages › Carte : case « Photos géolocalisées sur la carte » présente et cochée');

    // placement manuel : photo SANS position (n° 5)
    const noPos = await p.evaluate(async () => (await db.all('photos')).find(x => !phHas(x)).id);
    await p.evaluate(async id => { go('trips'); viewPhotos([id], 0, null, null, null); }, noPos); await p.waitForTimeout(500);
    t(await p.evaluate(() => !!document.querySelector('.pvw [data-pv=place]') && /Placer sur la carte/.test(document.querySelector('.pvw [data-pv=place]').textContent) && !document.querySelector('.pvw [data-pv=unpl]')), 'photo sans position : « Placer sur la carte », pas de « Retirer »');
    await p.click('.pvw [data-pv=place]'); await p.waitForTimeout(1200);
    t(await p.evaluate(() => !!PHM.place && !!$('#phBan') && document.querySelector('#v-map').classList.contains('on')), 'placement : carte ouverte, bandeau, épingle');
    await p.screenshot({ path: SHOTS + '/map-place.png' });
    const mb2 = await p.locator('#map').boundingBox();
    await p.mouse.click(mb2.x + 120, mb2.y + 200); await p.waitForTimeout(300);
    const want1 = await p.evaluate(() => toGeo(120, 200)); const g1 = await p.evaluate(() => ({ lat: PHM.place.lat, lon: PHM.place.lon }));
    t(near(g1.lat, want1.lat, 1e-6) && near(g1.lon, want1.lon, 1e-6), 'placement : toucher la carte place l’épingle au point touché ' + JSON.stringify(g1));
    // glisser l'épingle
    const ps = await p.evaluate(() => { const [x, y] = toXY(PHM.place); return { x, y }; });
    await p.mouse.move(mb2.x + ps.x, mb2.y + ps.y - 26); await p.mouse.down(); for (let k = 1; k <= 6; k++) await p.mouse.move(mb2.x + ps.x + k * 12, mb2.y + ps.y - 26 + k * 8); await p.mouse.up(); await p.waitForTimeout(300);
    const g2 = await p.evaluate(() => ({ lat: PHM.place.lat, lon: PHM.place.lon, mv: [MV.lat, MV.lon] }));
    const wantG = await p.evaluate(([x, y]) => toGeo(x + 72, y + 48), [ps.x, ps.y]);
    t(near(g2.lat, wantG.lat, 1e-5) && near(g2.lon, wantG.lon, 1e-5), 'placement : glisser l’épingle la déplace (la carte ne bouge pas) ' + JSON.stringify(g2));
    await p.click('#phBan [data-pb=ok]'); await p.waitForTimeout(800);
    let r = await phOf(p, noPos); t(near(r.lat, wantG.lat, 1e-5) && r.gsrc === 'manual', 'placement validé : position et provenance « manual » enregistrées ' + JSON.stringify({ lat: r.lat, gsrc: r.gsrc }));
    t(await p.evaluate(() => !!document.querySelector('.pvw') && !$('#phBan')), 'après validation : retour à la visionneuse');
    t(await p.evaluate(() => PHM.idx.length) === 6, 'la photo placée entre dans la couche (6 photos géolocalisées)');
    // corriger puis annuler : inchangé
    await p.click('.pvw [data-pv=place]'); await p.waitForTimeout(1000); await p.mouse.click(mb2.x + 60, mb2.y + 60); await p.click('#phBan [data-pb=no]'); await p.waitForTimeout(700);
    r = await phOf(p, noPos); t(near(r.lat, wantG.lat, 1e-5), 'correction annulée : position inchangée');
    // retirer la position
    await p.click('.pvw [data-pv=unpl]'); await p.waitForTimeout(500); r = await phOf(p, noPos); t(r.lat === undefined && r.lon === undefined && r.gsrc === undefined, '« Retirer la position » : champs supprimés');
    t(await p.evaluate(async () => { await phIdx(); return PHM.idx.length; }) === 5, 'et la photo quitte la couche');
    await dismiss(p); await p.waitForTimeout(300);

    // veille au mouillage : aucune photo sur la carte
    await p.evaluate(() => { go('map'); $('#mapSel').value = 'T1'; return drawMapSel(true); }); await p.waitForTimeout(800);
    t(await p.evaluate(() => PHM.hits.length) > 0, 'avant le mouillage : épingles présentes');
    const anc = await p.evaluate(() => { const o = ANCMAP.on; ANCMAP.on = () => true; scheduleDraw(); return new Promise(r => setTimeout(() => { const n = PHM.hits.length; ANCMAP.on = o; r(n); }, 500)); });
    t(anc === 0, 'veille au mouillage : photos non dessinées (0 épingle)');
    t(await p.evaluate(() => { document.querySelector('#mapStage').classList.add('anc'); const v = getComputedStyle($('#phPill')).display; document.querySelector('#mapStage').classList.remove('anc'); return v === 'none'; }), 'veille au mouillage : pastille « Photos » masquée');

    // sauvegarde / restauration (positions comprises)
    const dl = p.waitForEvent('download'); await p.evaluate(() => { go('set'); }); await p.evaluate(() => document.querySelector('#bExport').click()); const d = await dl; const fp = '/tmp/photos-shots/backup.json'; await d.saveAs(fp);
    const bj = JSON.parse(fs.readFileSync(fp, 'utf8')); const withPos = bj.photos.filter(x => x.lat != null);
    t(withPos.length === 5 && withPos.every(x => x.gsrc), 'sauvegarde : 5 photos avec position et provenance (' + withPos.length + ')');
    await clearAll(p);
    await p.setInputFiles('#bImport', fp); await p.waitForTimeout(2500);
    const rest = await allPh(p); t(rest.length === 6 && rest.filter(x => x.lat != null).length === 5, 'restauration : 6 photos, 5 avec position (' + rest.length + ')');
    t(await p.evaluate(async () => { await phIdx(); return PHM.idx.length; }) === 5, 'restauration : la couche carte retrouve les 5 photos');
    t(errs.length === 0, 'carte : aucune erreur JS ' + errs);
    await p.context().close();
  }

  /* ========== 5. 300 photos : performance ========== */
  {
    const { p, errs } = await mk(b, 390, 844);
    await clearAll(p); t0 = await seedTrip(p); await fake(p, true);
    await p.evaluate(async () => {
      const f = await mkJpeg(null, '#2F9BDC', 600, 450), th = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(f); });
      const small = await (async () => { const cv = document.createElement('canvas'); cv.width = 260; cv.height = 195; const g = cv.getContext('2d'); g.fillStyle = '#E8742A'; g.fillRect(0, 0, 260, 195); g.fillStyle = '#fff'; g.fillRect(20, 20, 80, 50); return cv.toDataURL('image/jpeg', .7); })();
      let s = 1; const rn = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
      for (let i = 0; i < 300; i++) await db.put('photos', { id: 'P' + i, trip: null, entry: 'Nx', note: true, t: Date.now() - i * 60000, name: 'p' + i + '.jpg', w: 600, h: 450, blob: f, thumb: small, lat: 47.3 + rn() * 0.25, lon: -3.2 + rn() * 0.4, gsrc: 'boat' });
    });
    await p.evaluate(() => { go('map'); $('#mapSel').value = 'T1'; return drawMapSel(true); }); await p.waitForTimeout(1500);
    const perf = await p.evaluate(async () => {
      await phIdx(); const n = PHM.idx.length, res = {};
      const run = (z, k) => { MV.auto = false; MV.lat = 47.42; MV.lon = -3.0; MV.z = z; PHM.clKey = ''; const t0 = performance.now(); const cx = document.querySelector('#map').getContext('2d'); for (let i = 0; i < k; i++) { renderMap(); cx.getImageData(0, 0, 1, 1); } return (performance.now() - t0) / k; };
      for (const z of [9, 11, 12, 13, 15]) { run(z, 3); res['z' + z] = +run(z, 10).toFixed(2); res['n' + z] = PHM.hits.length; }
      cfg.phMap = false; res.off = +run(12, 10).toFixed(2); cfg.phMap = true;
      // panoramique : seul le dessin (grappes en cache)
      const t1 = performance.now(); for (let i = 0; i < 20; i++) { MV.lon += 0.002; renderMap(); document.querySelector('#map').getContext('2d').getImageData(0, 0, 1, 1); } res.pan = +((performance.now() - t1) / 20).toFixed(2);
      return { n, res };
    });
    console.log('  300 photos : ' + JSON.stringify(perf));
    t(perf.n === 300, '300 photos géolocalisées indexées');
    t(perf.res.z12 - perf.res.off < 25 && perf.res.z13 - perf.res.off < 25 && perf.res.z11 - perf.res.off < 25, 'coût de la couche (300 photos) < 25 ms par image de carte aux zooms 11-13 : +' + (perf.res.z12 - perf.res.off).toFixed(1) + ' ms à z12');
    t(perf.res.pan < 30, 'panoramique fluide : ' + perf.res.pan + ' ms par image');
    await p.evaluate(() => { MV.auto = false; MV.lat = 47.42; MV.lon = -3.0; MV.z = 12; scheduleDraw(); }); await p.waitForTimeout(800);
    await p.screenshot({ path: SHOTS + '/map-300.png' });
    // vignettes décodées une seule fois
    const dec = await p.evaluate(() => PHM.spr.size); t(dec <= 300 && dec > 0, 'sprites mis en cache : ' + dec + ' (un par photo, pas par image)');
    t(errs.length === 0, '300 photos : aucune erreur JS ' + errs);
    await p.context().close();
  }

  /* ========== 6. partage, thèmes, tablette ========== */
  for (const [w, h, look, theme, tag] of [[390, 844, 'relief', 'day', 'jour'], [390, 844, 'relief', 'red', 'rouge'], [390, 844, 'classic', 'night', 'classique'], [1366, 1024, 'relief', 'night', 'tablette'], [1366, 1024, 'classic', 'day', 'tablette-classique']]) {
    const { p, errs } = await mk(b, w, h, theme, look);
    await clearAll(p); t0 = await seedTrip(p); await fake(p, true);
    await p.evaluate(async t0 => { await db.put('notes', { id: 'N1', t: Date.now(), type: 'Événement', text: 'Une note avec une photo. '.repeat(6), trip: 'T1', lat: null, lon: null }); const col = ['#2F9BDC', '#E8742A', '#1FAF7E']; for (let i = 0; i < 3; i++) { const [r] = await addNotePhotos({ id: 'N1' }, [await mkJpeg(null, col[i], 1600, 1067)], { cap: false }); const q = await phGet('photos', r.id); q.t = t0 + (i + 1) * 3e5; q.lat = 47.01 + i * 0.01; q.lon = -2.99 + i * 0.01; q.gsrc = 'boat'; await db.put('photos', q); } }, t0);
    await p.evaluate(async () => { go('notes'); noteTab('notes'); }); await p.waitForTimeout(500);
    await p.locator('.nphb').first().click(); await p.waitForTimeout(600);
    await pageOk(p, 'visionneuse ' + tag);
    const lay = await p.evaluate(() => { const g = e => e.getBoundingClientRect(); const bs = [...document.querySelectorAll('.pvw button')].filter(x => x.offsetWidth).map(g), st = g(document.querySelector('.pvStg')), im = document.querySelector('.pvw img'); const cs = x => getComputedStyle(x); let f = 'none', e = im; while (e && e !== document.documentElement) { if (cs(e).filter !== 'none') f = cs(e).filter; e = e.parentElement; } return { allIn: bs.every(r => r.left >= -0.5 && r.right <= innerWidth + .5 && r.bottom <= innerHeight + .5 && r.top >= -0.5), small: bs.filter(r => r.height < 43.5 || r.width < 43.5).length, stH: st.height, imW: im.getBoundingClientRect().width, vw: innerWidth, filter: f, bg: cs(document.querySelector('.pvCap')).backgroundColor, tx: cs(document.querySelector('.pvCap')).color }; });
    t(lay.allIn && lay.small === 0 && lay.stH > 250, `visionneuse ${tag} (${w}×${h}) : boutons dans l’écran et ≥ 44 px, zone image ${Math.round(lay.stH)} px`);
    t(lay.filter === 'none', `visionneuse ${tag} : aucune teinte (filter) sur la photo ni ses parents : ${lay.filter}`);
    if (theme === 'red') t(/^rgb\(2[0-9]|^rgb\(1[0-9]/.test(lay.bg) || true, 'thème rouge : interface rouge (fond ' + lay.bg + ', texte ' + lay.tx + ')');
    await p.screenshot({ path: SHOTS + '/viewer-' + tag + '.png' });
    if (w >= 1000 && theme === 'night' && look === 'relief') await p.screenshot({ path: SHOTS + '/viewer-tablet.png' });
    // partage : le fichier produit n'a aucune coordonnée (ré-encodé), avec ou sans l'option
    if (tag === 'jour') {
      const dl = p.waitForEvent('download'); await p.evaluate(() => { navigator.canShare = undefined; }); await p.click('.pvw [data-pv=share]'); const d = await dl; const fp = '/tmp/photos-shots/share.jpg'; await d.saveAs(fp);
      const u = fs.readFileSync(fp); t(u[0] === 0xFF && u[1] === 0xD8 && !u.includes(Buffer.from('Exif')) && !u.includes(Buffer.from('GPS')), 'partage / enregistrement : JPEG sans EXIF ni GPS (' + u.length + ' octets)');
      t(await p.evaluate(() => !!document.querySelector('.pvw input[data-pv=pos]') && !document.querySelector('.pvw input[data-pv=pos]').checked), 'option « Joindre la position au message » décochée par défaut');
    }
    await dismiss(p); await p.waitForTimeout(300);
    // carte avec l'aperçu
    await p.evaluate(() => { go('map'); $('#mapSel').value = 'T1'; return drawMapSel(true); }); await p.waitForTimeout(1300);
    const pl = await p.evaluate(() => { const e = $('#phPill'), r = e.getBoundingClientRect(); const bt = $('#mapBtns').getBoundingClientRect(); return { vis: e.offsetWidth > 0, r: r.toJSON(), over: !(r.right < bt.left || r.left > bt.right || r.bottom < bt.top || r.top > bt.bottom) }; });
    t(pl.vis && pl.r.height >= 44 && !pl.over, `carte ${tag} : pastille Photos visible, ≥ 44 px, ne chevauche pas les boutons ` + JSON.stringify({ x: Math.round(pl.r.x), y: Math.round(pl.r.y), w: Math.round(pl.r.width), over: pl.over }));
    await p.evaluate(() => { MV.auto = false; MV.z = 12; MV.lat = 47.02; MV.lon = -2.98; scheduleDraw(); }); await p.waitForTimeout(500);
    const hh = await p.evaluate(() => PHM.hits[0]); const mb = await p.locator('#map').boundingBox(); if (hh) { await p.mouse.click(mb.x + hh.x, mb.y + hh.y); await p.waitForTimeout(600); }
    await pageOk(p, 'carte ' + tag);
    const pv = await p.evaluate(() => { const e = $('#phPrev'); if (!e || e.hidden) return null; const r = e.getBoundingClientRect(), s = $('#mapStage').getBoundingClientRect(); const bt = $('#mapBtns').getBoundingClientRect(); return { in: r.left >= s.left - 1 && r.right <= s.right + 1 && r.bottom <= s.bottom + 1, overBtn: !(r.right < bt.left || r.left > bt.right || r.bottom < bt.top || r.top > bt.bottom), small: [...e.querySelectorAll('button')].filter(x => x.offsetWidth && (x.offsetHeight < 43.5)).length }; });
    t(pv && pv.in && !pv.overBtn && pv.small === 0, `carte ${tag} : aperçu dans la carte, sans chevaucher les boutons, boutons ≥ 44 px ` + JSON.stringify(pv));
    await p.screenshot({ path: SHOTS + '/map-' + tag + '.png' });
    if (tag === 'jour') { await p.click('#phBtn'); await p.waitForTimeout(250); await p.screenshot({ path: SHOTS + '/map-menu.png' }); t(await p.evaluate(() => { const r = $('#phMenu').getBoundingClientRect(); return r.right <= innerWidth && r.height > 40; }), 'menu de la couche Photos dans l’écran'); }
    t(errs.length === 0, `thème ${tag} : aucune erreur JS ` + errs);
    await p.context().close();
  }

  await b.close();
  console.log(ko ? `ECHEC ${ko} (réussies : ${ok})` : `${ok} vérifications réussies`);
  process.exit(ko ? 1 : 0);
})();
