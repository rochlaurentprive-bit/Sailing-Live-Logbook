'use strict';
/* Serveurs de secours : grille de profondeur en une requête (ERDDAP) avec repli sur le service REST ; bouées : serveurs Overpass interrogés en parallèle décalé. Tout est simulé. */
const { chromium } = require('playwright'), assert = require('assert'), path = require('path');
const URL = 'file://' + path.join(__dirname, '..', 'www', 'index.html'); let n = 0; const ok = m => { n++; console.log('  ✓ ' + m); };
const erddap = url => { const m = /%5B\(([-\d.]+)\):(\d+):\(([-\d.]+)\)%5D%5B\(([-\d.]+)\):(\d+):\(([-\d.]+)\)%5D/.exec(url) || /\[\(([-\d.]+)\):(\d+):\(([-\d.]+)\)\]\[\(([-\d.]+)\):(\d+):\(([-\d.]+)\)\]/.exec(decodeURIComponent(url)); const [s, st, nn, w, st2, e] = m.slice(1).map(Number), d = st / 960, rows = [];
  for (let la = s; la <= nn + 1e-9; la += d) for (let lo = w; lo <= e + 1e-9; lo += d) rows.push([+la.toFixed(6), +lo.toFixed(6), -(2 + 30 * (la - s) / (nn - s))]);   // fond qui descend vers le nord : 2 à 32 m
  return { table: { columnNames: ['latitude', 'longitude', 'elevation'], columnUnits: ['degrees_north', 'degrees_east', 'm'], rows } }; };
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const mk = async (mode) => { const c = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' }); const hits = { erddap: 0, rest: 0, ov: [] };
    await c.addInitScript(() => { localStorage.setItem('cfg', JSON.stringify({ src: 'demo', lang: 'fr' })); localStorage.setItem('ackResp', '1'); });
    await c.route('**/*', async r => { const u = r.request().url();
      if (u.startsWith('file:')) return r.continue();
      if (u.includes('erddap.emodnet.eu')) { hits.erddap++; if (mode.erddap === 'ok') return r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(erddap(u)) }); return r.abort(); }
      if (u.includes('rest.emodnet-bathymetry.eu/depth_profile')) { hits.rest++; const k = +/nSamples=(\d+)/.exec(u)[1]; return r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(Array.from({ length: k }, (_, i) => -(3 + i % 20))) }); }
      if (u.includes('/interpreter')) { const h = u.split('/')[2]; hits.ov.push(h); if (h === mode.ovGood) return r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ elements: [{ type: 'node', id: 1, lat: 47.4785, lon: -3.0745, tags: { 'seamark:type': 'buoy_lateral', 'seamark:name': 'Essai 7', 'seamark:buoy_lateral:category': 'port', 'seamark:buoy_lateral:colour': 'red' } }] }) }); return; /* les autres ne répondent jamais */ }
      return r.abort(); });
    const p = await c.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); await p.goto(URL); await p.waitForTimeout(2500); await p.evaluate(() => go('map')); await p.waitForTimeout(800); return { p, hits, errs, c }; };
  const iso = async p => { await p.evaluate(async () => { const cb = $('#mapIso'); cb.checked = true; cb.dispatchEvent(new Event('change')); ISO.vk = ''; await isoLoad(); }); await p.waitForTimeout(400); return p.evaluate(() => ({ src: ISO.G && ISO.G.src, segs: ISO.segs ? Object.values(ISO.segs).reduce((a, x) => a + x.length, 0) : 0, rows: ISO.G && ISO.G.rows })); };

  console.log('Profondeurs : serveur ERDDAP');
  let X = await mk({ erddap: 'ok' }); let r = await iso(X.p);
  assert.strictEqual(r.src, 'erddap'); assert(r.segs > 0, JSON.stringify(r)); assert(X.hits.erddap >= 1 && X.hits.rest === 0); ok('grille obtenue en une requête, isobathes tracées (' + r.segs / 4 + ' segments), service REST non sollicité');
  assert.deepStrictEqual(X.errs, []); await X.c.close();
  console.log('Profondeurs : ERDDAP en panne');
  X = await mk({ erddap: 'down' }); r = await iso(X.p);
  assert(r.src !== 'erddap' && r.segs > 0 && X.hits.rest > 0, JSON.stringify(r)); ok('repli sur le service REST (' + X.hits.rest + ' requêtes), isobathes tracées');
  assert.deepStrictEqual(X.errs, []); await X.c.close();
  console.log('Bouées : serveurs saturés');
  X = await mk({ erddap: 'down', ovGood: 'overpass.kumi.systems' });   // 3ᵉ de la liste : les deux premiers ne répondent pas
  const t0 = Date.now(); const out = await X.p.evaluate(async () => { for (const k of Object.keys(window)) { } const f = window.seaQuery || window.seaq || null; const g = { lat: 47.4785, lon: -3.0745 }; const codes = []; const j = await ovRace('[out:json];node(around:50,47.4785,-3.0745)["seamark:type"];out;', codes); return { n: j.elements.length, last: localStorage.getItem('ovLast') }; });
  const dt = Date.now() - t0; assert.strictEqual(out.n, 1); assert(out.last.includes('kumi')); assert(dt < 8000, 'trop lent : ' + dt + ' ms'); ok('le 3ᵉ serveur répond en ' + (dt / 1000).toFixed(1) + ' s sans attendre l’échec des deux premiers ; il devient le serveur préféré');
  const t1 = Date.now(); await X.p.evaluate(async () => { await ovRace('[out:json];out;', []); }); assert(Date.now() - t1 < 1500); ok('requête suivante : serveur préféré interrogé en premier (' + (Date.now() - t1) + ' ms)');
  await X.p.evaluate(async () => { const c = document.querySelector('canvas#map').getBoundingClientRect(); await mapObjTap(c.width / 2, c.height / 2); }); await X.p.waitForTimeout(500);
  const pop = await X.p.evaluate(() => { const e = document.querySelector('#seaPop'); return e && !e.hidden ? e.textContent : ''; }); assert(pop.includes('Essai 7'), 'bulle : ' + pop); ok('toucher la carte : la bulle de la bouée s’affiche (« ' + pop.slice(0, 40).trim() + '… »)');
  assert.deepStrictEqual(X.errs, []);
  await X.c.close(); await b.close(); console.log(n + ' vérifications réussies');
})().catch(e => { console.error('✗ ' + (e.stack || e.message).split('\n').slice(0, 3).join(' | ')); process.exit(1); });
