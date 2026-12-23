'use strict';
const { start, ok, count } = require('./_dh'); const fs = require('fs');
(async () => {
  const T = await start(), P = T.P;
  /* ajout : une image (canvas) et un PDF, plusieurs pages */
  const add = (o) => P.evaluate(async (o) => {
    const cv = document.createElement('canvas'); cv.width = 800; cv.height = 600; const g = cv.getContext('2d'); g.fillStyle = '#ccc'; g.fillRect(0, 0, 800, 600); g.fillStyle = '#123'; g.fillRect(100, 100, 300, 200);
    const blob = await new Promise(r => cv.toBlob(r, 'image/png')); const f = new File([blob], 'scan.png', { type: 'image/png' });
    const pages = [await DOCS.pageFromFile(f), await DOCS.pageFromFile(f)];
    if (o.pdf) { const pdf = new File([new Blob(['%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF'])], 'a.pdf', { type: 'application/pdf' }); pages.push(await DOCS.pageFromFile(pdf)); }
    await DOCS.put({ id: o.id, title: o.title, kind: o.kind || '', cat: o.cat || 'boat', who: o.who || '', num: 'N-' + o.id, issued: '2024-01-01', expires: o.exp, notes: '', created: Date.now(), pages }); await DOCS.refreshList(); return DOCS.all().length;
  }, o);
  const d = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  ok(await add({ id: 'd1', title: 'Assurance Albatros', kind: 'insurance', exp: d(200) }) === 1, 'ajout d’un document image (2 pages)');
  ok(await add({ id: 'd2', title: 'Carte européenne Jean', kind: 'ehic', who: 'Jean', exp: d(45), pdf: 1 }) === 2, 'ajout d’un document avec image + PDF (3 pages)');
  await add({ id: 'd3', title: 'Radeau révision', exp: d(-5) });
  ok(await P.evaluate(async () => { try { await DOCS.put({ id: 'dx', title: 'Passeport', kind: 'passport', cat: 'crew', pages: [{ id: 'p', type: 'image/jpeg', blob: new Blob([1]), thumb: '' }] }); return 'écrit' } catch (e) { return e.code } }) === 'idcrypt', 'pièce d’identité avec image : refusée sans chiffrement (jamais écrite en clair)');
  const st = await P.evaluate(() => DOCS.all().map(x => [x.id, DOCS.status(x).k, x.pages.length, x.pages.map(p => p.type)]));
  ok(JSON.stringify(st.map(s => s[1])) === JSON.stringify(['ok', 'warn', 'bad']), 'échéances : vert (200 j), orange (45 j), rouge (expiré)');
  ok(st[1][2] === 3 && st[1][3].includes('application/pdf') && st[1][3].includes('image/jpeg'), 'plusieurs pages, PDF conservé tel quel, image ré-encodée en JPEG');
  /* écran, recherche, tri */
  await P.evaluate(() => go('docs')); await T.pause(800);
  ok(await P.evaluate(() => document.getElementById('v-docs').classList.contains('on') && document.querySelectorAll('#dcGrid > *').length >= 3), 'écran Documents : 3 cartes affichées');
  await P.fill('#dcQ', 'européenne'); await T.pause(400);
  ok(await P.evaluate(() => document.querySelectorAll('#dcGrid > *').length) === 1, 'recherche : 1 résultat pour « européenne »');
  await P.fill('#dcQ', ''); await T.pause(300);
  ok(await P.evaluate(() => document.querySelector('nav [data-v=docs]').classList.contains('dbad')), 'onglet : pastille rouge (document expiré)');
  /* persistance */
  await P.reload(); await T.pause(2500); await P.evaluate(() => DOCS.refreshList());
  ok(await P.evaluate(() => DOCS.all().length) === 3 && await P.evaluate(() => DOCS.all()[0].pages[0].blob.size > 100), 'persistance après rechargement (IndexedDB, blobs conservés)');
  /* absent de la synchro et de la sauvegarde par défaut */
  ok(!/myboat-docs|docs/.test(await P.evaluate(() => JSON.stringify([SYNC_KV, SYNC_ST]))), 'documents absents de la synchronisation Raspberry Pi');
  const dl = async () => { const dp = P.waitForEvent('download'); const pr = P.evaluate(() => download('carnet-sauvegarde.json', '{"x":1}', 'application/json')); const bt = P.locator('.mbm button', { hasText: 'Exporter sans protection' }); if (await bt.waitFor({ timeout: 1500 }).then(() => true, () => false)) await bt.click(); const [e] = await Promise.all([dp, pr]); return JSON.parse(fs.readFileSync(await e.path(), 'utf8')); };
  const j0 = await dl(); ok(!j0.docs && !j0.ident, 'sauvegarde : documents et identité exclus par défaut');
  await P.evaluate(() => IDENT.setBk(true)); const j1 = await dl(); if (process.env.DBG) console.log(Object.keys(j1), j1.docs && Object.keys(j1.docs), j1.docs && j1.docs.docs && j1.docs.docs.length, j1.docs && typeof j1.docs.docs[0].pages[0].blob); ok(j1.docs && j1.docs.docs.length === 3 && typeof j1.docs.docs[0].pages[0].blob === 'string', 'sauvegarde : documents inclus (base64) si la case est cochée');
  /* suppression */
  await P.evaluate(async () => { await DOCS.del('d3'); await DOCS.refreshList(); });
  ok(await P.evaluate(() => DOCS.all().length) === 2, 'suppression d’un document');
  ok(T.errs.length === 0, 'aucune erreur JavaScript ' + T.errs.join('|'));
  await T.stop(); console.log(count() + ' vérifications réussies');
})().catch(e => { console.error(e); process.exit(1); });
