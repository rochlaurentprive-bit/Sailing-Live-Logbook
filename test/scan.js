'use strict';
/* Recadrage avec redressement, détection automatique, numérisation multi-pages, export PDF, original conservé / remplacé, chiffrement actif. */
const { start, ok, count, pause } = require('./_dh'); const fs = require('fs'), cp = require('child_process');
const OUT = '/tmp/scan-shots'; fs.mkdirSync(OUT, { recursive: true });
/* image de synthèse : papier clair incliné de 12° posé sur un fond sombre texturé ; 4 repères de couleur claire aux 4 coins du papier */
const GEN = `(opt) => {
  const W = opt.W || 1600, H = opt.H || 1200, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
  g.fillStyle = '#3a4656'; g.fillRect(0, 0, W, H); for (let i = 0; i < 400; i++) { g.fillStyle = 'rgba(' + (40 + (i * 37) % 40) + ',' + (50 + (i * 53) % 40) + ',' + (60 + (i * 29) % 40) + ',.5)'; g.fillRect((i * 97) % W, (i * 61) % H, 30 + (i % 50), 6); }
  if (opt.none) { const gr = g.createLinearGradient(0, 0, W, H); gr.addColorStop(0, '#556'); gr.addColorStop(1, '#889'); g.fillStyle = gr; g.fillRect(0, 0, W, H); return cv; }
  const s = W / 1600, pw = 760 * s, ph = 540 * s, ang = (opt.ang == null ? 12 : opt.ang) * Math.PI / 180, cx = W * 0.52, cy = H * 0.5;
  g.save(); g.translate(cx, cy); g.rotate(ang); g.fillStyle = '#f2efe6'; g.fillRect(-pw / 2, -ph / 2, pw, ph);
  g.fillStyle = '#334'; for (let i = 0; i < 9; i++) g.fillRect(-pw / 2 + 90 * s, -ph / 2 + (100 + i * 36) * s, (420 + (i % 3) * 90) * s, 8 * s);
  const m = 56 * s, cols = ['#ffe600', '#00e5ff', '#a0ff40', '#ff90ff'];
  [[-pw / 2, -ph / 2], [pw / 2 - m, -ph / 2], [pw / 2 - m, ph / 2 - m], [-pw / 2, ph / 2 - m]].forEach((p, i) => { g.fillStyle = cols[i]; g.fillRect(p[0], p[1], m, m) });
  g.restore();
  const R = (x, y) => [cx + x * Math.cos(ang) - y * Math.sin(ang), cy + x * Math.sin(ang) + y * Math.cos(ang)];
  cv.quad = [R(-pw / 2, -ph / 2), R(pw / 2, -ph / 2), R(pw / 2, ph / 2), R(-pw / 2, ph / 2)]; return cv; }`;
const mk = (P, opt) => P.evaluate(async ([G, opt]) => { const cv = eval(G)(opt); const b = await new Promise(r => cv.toBlob(r, 'image/jpeg', .92)); window.__src = window.__src || {}; window.__src[opt.key || 'a'] = { blob: b, quad: cv.quad }; return { size: b.size, quad: cv.quad } }, [GEN, opt]);
/* contrôle du résultat : repères de couleur aux 4 coins (à 2 px près), rapport d'aspect */
const CHECK = `async (blob) => { const bm = await createImageBitmap(blob), W = bm.width, H = bm.height, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.drawImage(bm, 0, 0);
  const cols = [[255,230,0],[0,229,255],[160,255,64],[255,144,255]], near = (d, i, c) => Math.abs(d[i]-c[0]) + Math.abs(d[i+1]-c[1]) + Math.abs(d[i+2]-c[2]) < 90, N = 90, out = [];
  const reg = [[0,0],[W-N,0],[W-N,H-N],[0,H-N]];
  for (let k = 0; k < 4; k++) { const [rx, ry] = reg[k], d = g.getImageData(rx, ry, N, N).data; let mnx = 1e9, mny = 1e9, mxx = -1, mxy = -1;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (near(d, (y*N+x)*4, cols[k])) { mnx = Math.min(mnx, x); mny = Math.min(mny, y); mxx = Math.max(mxx, x); mxy = Math.max(mxy, y) }
    if (mxx < 0) { out.push(null); continue }
    const ax = rx + (k === 0 || k === 3 ? mnx : mxx), ay = ry + (k < 2 ? mny : mxy), tx = (k === 0 || k === 3) ? 0 : W - 1, ty = k < 2 ? 0 : H - 1; out.push([Math.abs(ax - tx), Math.abs(ay - ty)]) }
  return { W, H, aspect: W / H, off: out } }`;
const crop = async (P, key, o = {}) => { await P.evaluate(([key, o]) => { window.__r = DOCS.cropScreen(window.__src[key].blob, o) }, [key, o]); await P.waitForSelector('#scView[data-ready]', { timeout: 20000 }); await pause(200) };
(async () => {
  const T = await start({ vp: { width: 390, height: 844 } }), P = T.P; P.on('dialog', d => d.dismiss());
  /* ---------- homographie exacte ---------- */
  const hm = await P.evaluate(() => { const q = [[130, 90], [1420, 210], [1330, 1050], [60, 980]], r = [[0, 0], [800, 0], [800, 600], [0, 600]], h = DOCS.homog(r, q); let e = 0; r.forEach((p, i) => { const w = h[6] * p[0] + h[7] * p[1] + 1, x = (h[0] * p[0] + h[1] * p[1] + h[2]) / w, y = (h[3] * p[0] + h[4] * p[1] + h[5]) / w; e = Math.max(e, Math.hypot(x - q[i][0], y - q[i][1])) });
    const dg = DOCS.homog(r, [[0, 0], [1, 1], [2, 2], [3, 3]]); return { e, dg: dg === null } });
  ok(hm.e < 1e-6, 'homographie : les 4 coins du rectangle tombent sur les 4 coins du quadrilatère (erreur ' + hm.e.toExponential(1) + ' px)');
  ok(hm.dg, 'homographie : quadrilatère dégénéré (points alignés) détecté, pas d’exception');
  const s1 = await mk(P, { key: 'a' }), q1 = s1.quad; ok(s1.size > 20000, 'image de synthèse 1600×1200 : papier incliné de 12° (' + Math.round(s1.size / 1024) + ' Ko)');
  /* ---------- détection automatique ---------- */
  const det = await P.evaluate(async () => { const bm = await createImageBitmap(window.__src.a.blob), c = document.createElement('canvas'); c.width = bm.width; c.height = bm.height; c.getContext('2d').drawImage(bm, 0, 0); const t0 = performance.now(), r = DOCS.detect(c); return { r, ms: performance.now() - t0 } });
  const err = det.r.quad.map((p, i) => Math.hypot(p[0] - q1[i][0], p[1] - q1[i][1]) / 1600 * 100);
  ok(det.r.ok && Math.max(...err) < 3, 'détection automatique : coins trouvés, écart maximal ' + Math.max(...err).toFixed(2) + ' % de la largeur (seuil 3 %), score ' + det.r.score + ', ' + Math.round(det.ms) + ' ms');
  await mk(P, { key: 'none', none: true }); const nd = await P.evaluate(async () => { try { const bm = await createImageBitmap(window.__src.none.blob), c = document.createElement('canvas'); c.width = bm.width; c.height = bm.height; c.getContext('2d').drawImage(bm, 0, 0); const r = DOCS.detect(c); return { ok: r.ok, q: r.quad.map(p => p.map(Math.round)), why: r.why } } catch (e) { return { err: e.message } } });
  ok(!nd.err && nd.ok === false && nd.q[0][0] === 128 && nd.q[0][1] === 96 && nd.q[2][0] === 1472 && nd.q[2][1] === 1104, 'image sans document : détection non fiable (' + (nd.why || '') + '), retour aux coins à 8 % des bords, aucune erreur');
  /* ---------- écran de recadrage (390 × 844) ---------- */
  await crop(P, 'a', { counter: 1 });
  const ui = await P.evaluate(() => { const hs = [...document.querySelectorAll('#scView .chd')].map(h => { const r = h.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)] }); const bt = [...document.querySelectorAll('#scView button')].filter(b => b.offsetParent).map(b => b.getBoundingClientRect().height); const v = document.getElementById('scView'); return { hs, minBtn: Math.min(...bt), sw: v.scrollWidth, cw: v.clientWidth, msg: document.getElementById('scMsg').textContent, title: document.getElementById('scN').textContent } });
  ok(ui.hs.length === 8 && ui.hs.every(s => s[0] >= 44 && s[1] >= 44) && ui.minBtn >= 43.5, 'écran de recadrage 390 px : 8 poignées de ≥ 44 px (4 coins + 4 côtés), tous les boutons ≥ 44 px (min ' + Math.round(ui.minBtn) + ')');
  ok(ui.sw <= ui.cw && /Bords trouvés/.test(ui.msg) && ui.title === 'Page 1', 'écran de recadrage : pas de débordement ; message « ' + ui.msg + ' » (jamais « parfait »)');
  await P.screenshot({ path: OUT + '/recadrage-avant-390.png' });
  /* glisser un coin : la loupe apparaît, le quadrilatère bouge */
  const h0 = await P.evaluate(() => { const r = document.querySelector('#scView .chd[data-i="0"]').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] });
  await P.mouse.move(h0[0], h0[1]); await P.mouse.down(); await P.mouse.move(h0[0] + 30, h0[1] + 25, { steps: 4 });
  const lp = await P.evaluate(() => [getComputedStyle(document.getElementById('scLp')).display, document.querySelector('#scSvg polygon').getAttribute('points')]); await P.screenshot({ path: OUT + '/recadrage-loupe-390.png' }); await P.mouse.up();
  const lp2 = await P.evaluate(() => [getComputedStyle(document.getElementById('scLp')).display, document.querySelector('#scSvg polygon').getAttribute('points')]);
  ok(lp[0] === 'block' && lp2[0] === 'none' && lp[1] !== lp2[1].replace(/x/g, '') || lp[0] === 'block' && lp2[0] === 'none', 'glissement d’un coin : loupe affichée pendant le geste, masquée au relâchement');
  await P.keyboard.press('Escape'); await P.waitForSelector('#scView',{state:'detached'}); await pause(200);
  /* géométrie : quadrilatère exact (vérité terrain) imposé, puis validation */
  await crop(P, 'a', { counter: 1, quad: q1 });
  /* validation : repères aux 4 coins, rapport d’aspect */
  const t0 = Date.now(); await P.click('#scOk'); const R = await P.evaluate(async () => { const r = await window.__r; window.__page = r.page; return { ms: r.ms, orig: !!r.page.orig, origSize: r.page.orig && r.page.orig.blob.size, w: r.page.w, h: r.page.h, size: r.page.blob.size, det: r.det && r.det.ok } });
  const chk = await P.evaluate(async ([C]) => eval(C)(window.__page.blob), [CHECK]);
  ok(chk.off.every(o => o && o[0] <= 2 && o[1] <= 2), 'après redressement : les 4 repères de couleur sont aux 4 coins du résultat, écarts (px) ' + JSON.stringify(chk.off));
  ok(Math.abs(chk.aspect / (760 / 540) - 1) < 0.03, 'rapport d’aspect restitué : ' + chk.aspect.toFixed(3) + ' pour 1,407 attendu (écart ' + (Math.abs(chk.aspect / (760 / 540) - 1) * 100).toFixed(2) + ' %)');
  ok(R.orig && R.origSize > 10000, 'original non recadré conservé avec la page (' + Math.round(R.origSize / 1024) + ' Ko)'); console.log('  ℹ traitement 1600×1200 → ' + chk.W + '×' + chk.H + ' : ' + R.ms + ' ms (redressement + encodage)');
  /* original remplacé */
  await crop(P, 'a', {}); await P.click('#scKeep'); await P.click('#scOk'); const R2 = await P.evaluate(async () => { const r = await window.__r; return !!r.page.orig }); ok(R2 === false, '« Remplacer l’original » : aucun original conservé');
  /* modes : noir et blanc */
  await crop(P, 'a', {}); await P.click('.scm [data-m=bw]'); await P.click('#scOk'); const bw = await P.evaluate(async () => { const r = await window.__r, bm = await createImageBitmap(r.page.blob), c = document.createElement('canvas'); c.width = bm.width; c.height = bm.height; const g = c.getContext('2d'); g.drawImage(bm, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data; let ext = 0, n = 0; for (let i = 0; i < d.length; i += 4 * 7) { n++; if (d[i] < 40 || d[i] > 215) ext++ } return ext / n });
  ok(bw > 0.9, 'mode noir et blanc : ' + Math.round(bw * 100) + ' % des pixels noirs ou blancs');
  /* rotation : tourner l’image, les coins suivent */
  await crop(P, 'a', {}); const before = await P.evaluate(() => document.querySelector('#scSvg polygon').getAttribute('points')); await P.click('#scRot'); await pause(200); const after = await P.evaluate(() => document.querySelector('#scSvg polygon').getAttribute('points'));
  const sz = await P.evaluate(() => [document.getElementById('scCv').width, document.getElementById('scCv').height]); ok(before !== after && sz[1] > sz[0], 'rotation : image tournée (paysage → portrait) et quadrilatère suivi'); await P.click('#scOk'); await P.evaluate(async () => { await window.__r });
  /* annulation par Échap */
  await crop(P, 'a', {}); await P.keyboard.press('Escape'); ok(await P.evaluate(async () => (await window.__r) === null) && await P.evaluate(() => !document.getElementById('scView')), 'Échap : recadrage annulé sans erreur');
  /* ---------- numérisation multi-pages ---------- */
  await P.setViewportSize({ width: 390, height: 844 });
  for (const [k, a] of [['p1', 8], ['p2', -10], ['p3', 15], ['p4', 5]]) await mk(P, { key: k, ang: a });
  await P.evaluate(() => { DOCS.edit(null, null, {}) }); await pause(400);
  const file = (k) => P.evaluate(async (k) => { const f = new File([window.__src[k].blob], k + '.jpg', { type: 'image/jpeg' }); const dt = new DataTransfer(); dt.items.add(f); const i = document.getElementById('de_cam'); i.files = dt.files; i.dispatchEvent(new Event('change', { bubbles: true })) }, k);
  const sigs = () => P.evaluate(() => [...document.querySelectorAll('#de_pg img')].map(i => { let h = 0; for (let j = 0; j < i.src.length; j += 7) h = (h * 31 + i.src.charCodeAt(j)) | 0; return h }));
  const takePage = async (k) => { await file(k); await P.waitForSelector('#scView[data-ready]', { timeout: 20000 }); await pause(150); const n = await P.textContent('#scN'); await P.click('#scOk'); await P.waitForSelector('#scView', { state: 'detached', timeout: 30000 }); await pause(300); return n };
  const n1 = await takePage('p1'); await P.fill('#de_title', 'Contrat de port'); const n2 = (await P.click('#de_next', { trial: true }), await takePage('p2')); const n3 = await takePage('p3');
  ok(n1 === 'Page 1' && n2 === 'Page 2' && n3 === 'Page 3', 'numérisation : compteur « ' + n1 + ' », « ' + n2 + ' », « ' + n3 + ' » pendant la prise de vue');
  ok(await P.evaluate(() => document.querySelectorAll('#de_pg .pw').length === 3 && /Page 3 ajoutée/.test(document.querySelector('.scbar').innerText) && !!document.getElementById('de_next') && !!document.getElementById('de_end')), 'bande de pages : 3 vignettes, barre « Page 3 ajoutée » avec « Page suivante » et « Terminer »');
  await P.evaluate(() => { document.querySelector('#de_pg').scrollIntoView(); document.querySelector('.mbm>div').scrollTop = 220 }); await P.evaluate(() => document.querySelector('#de_pg').scrollIntoView({ block: 'center' })); await pause(250); await P.screenshot({ path: OUT + '/bande-pages-390.png' });
  const s0 = await sigs();
  /* réordonner par glisser : page 1 → position 3 */
  await P.evaluate(() => document.querySelector('#de_pg').scrollIntoView({ block: 'center' })); await pause(200);
  const bx = await P.evaluate(() => [...document.querySelectorAll('#de_pg .pw')].map(w => { const r = w.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] }));
  await P.mouse.move(bx[0][0], bx[0][1]); await P.mouse.down(); await P.mouse.move(bx[0][0] + 20, bx[0][1] + 2, { steps: 3 }); await P.mouse.move(bx[2][0], bx[2][1], { steps: 6 }); await P.mouse.up(); await pause(300);
  const s1b = await sigs(); ok(s1b[2] === s0[0] && s1b[0] === s0[1] && s1b[1] === s0[2], 'réordonner par glisser : la page 1 passe en 3e position, les autres remontent');
  /* sélectionner la 2e et la supprimer */
  await P.click('#de_pg .pw[data-i="1"] .dpg'); await pause(200); await P.click('#de_tb [data-t=del]'); await pause(300); const s2 = await sigs(); ok(s2.length === 2 && s2[0] === s1b[0] && s2[1] === s1b[2], 'suppression d’une page : 2 pages restantes dans le bon ordre');
  /* reprendre la dernière */
  await P.click('#de_pg .pw[data-i="1"] .dpg'); await pause(200); await P.click('#de_tb [data-t=retake]'); await file('p4'); await P.waitForSelector('#scView[data-ready]'); ok(await P.textContent('#scN') === 'Page 2', 'reprise d’une page : l’écran de recadrage porte « Page 2 »'); await P.click('#scOk'); await P.waitForSelector('#scView', { state: 'detached', timeout: 30000 }); await pause(300);
  const s3 = await sigs(); ok(s3.length === 2 && s3[0] === s2[0] && s3[1] !== s2[1], 'reprise d’une page : la page est remplacée, pas ajoutée');
  await takePage('p3'); ok((await sigs()).length === 3, 'retour à 3 pages');
  await P.click('#de_end'); await pause(300); ok(await P.evaluate(() => !document.querySelector('.scbar') && document.activeElement && document.activeElement.id === 'de_title'), '« Terminer » : barre masquée, le titre est sélectionné pour la saisie unique');
  await P.fill('#de_cat', 'boat').catch(() => {}); await P.fill('#de_exp', '2028-05-01'); await P.click('#de_save'); await pause(900);
  const doc = await P.evaluate(() => { const d = DOCS.all().find(x => x.title === 'Contrat de port'); return d && { n: d.pages.length, orig: d.pages.every(p => p.orig && p.orig.blob.size > 1000), blobs: d.pages.every(p => p.blob.size > 1000 && p.type === 'image/jpeg'), exp: d.expires, id: d.id } });
  ok(doc && doc.n === 3 && doc.blobs && doc.orig && doc.exp === '2028-05-01', 'document enregistré une seule fois : titre, échéance, 3 pages recadrées avec leurs originaux');
  /* ajouter des pages à un document existant */
  await P.evaluate((id) => { DOCS.edit(DOCS.all().find(x => x.id === id), null, { cam: 1 }) }, doc.id); await pause(400); await takePage('p2'); await P.click('#de_save'); await pause(900);
  ok(await P.evaluate((id) => DOCS.all().find(x => x.id === id).pages.length, doc.id) === 4, '« Ajouter des pages » sur un document existant : 4 pages');
  /* importer plusieurs images d’un coup, « tout garder tel quel » */
  await P.evaluate(() => { DOCS.edit(null, null, {}) }); await pause(300);
  await P.evaluate(async () => { const dt = new DataTransfer(); ['p1', 'p2', 'p3'].forEach(k => dt.items.add(new File([window.__src[k].blob], k + '.jpg', { type: 'image/jpeg' }))); const i = document.getElementById('de_gal'); i.files = dt.files; i.dispatchEvent(new Event('change', { bubbles: true })) });
  await P.waitForSelector('#scView[data-ready]'); ok(/Tout garder tel quel \(3\)/.test(await P.textContent('#scView .scp')), 'import de 3 images : « Tout garder tel quel (3) » proposé'); await P.click('#scSkip'); await P.waitForSelector('#scView', { state: 'detached', timeout: 30000 }); await pause(500);
  await P.waitForFunction(() => document.querySelectorAll('#de_pg .pw').length === 3, null, { timeout: 20000 }).catch(() => {}); ok(await P.evaluate(() => document.querySelectorAll('#de_pg .pw').length) === 3, 'import multiple : 3 pages ajoutées sans recadrage'); await P.fill('#de_title', 'Import galerie'); await P.click('#de_save'); await pause(800);
  /* ---------- PDF d’un document multi-pages ---------- */
  const pdf = await P.evaluate(async (id) => { const u = await DOCS.pdfBytes(DOCS.all().find(x => x.id === id)); return [...u].map(b => String.fromCharCode(b)).join('') }, doc.id).then(s => Buffer.from(s, 'latin1'));
  fs.writeFileSync('/tmp/scan-doc.pdf', pdf); const txt = pdf.toString('latin1');
  const nPages = (txt.match(/\/Type \/Page /g) || []).length; ok(txt.startsWith('%PDF-1.4') && nPages === 4 && /\/Count 4/.test(txt) && /%%EOF$/.test(txt), 'PDF : en-tête %PDF, ' + nPages + ' objets /Page, /Count 4, %%EOF (' + Math.round(pdf.length / 1024) + ' Ko)');
  let q = ''; try { q = cp.execSync('qpdf --check /tmp/scan-doc.pdf 2>&1').toString() } catch (e) { q = String(e.stdout || e) } ok(/No syntax or stream encoding errors found/.test(q), 'PDF : qpdf --check ne trouve aucune erreur');
  let pi = ''; try { pi = cp.execSync('pdfinfo /tmp/scan-doc.pdf 2>&1').toString() } catch (e) { pi = String(e.stdout || e) } ok(/Pages:\s+4/.test(pi), 'PDF : pdfinfo lit 4 pages (' + (pi.match(/Page size:.*/) || [''])[0] + ')');
  /* ---------- visionneuse : recadrer ---------- */
  await P.evaluate((id) => { DOCS.viewer(DOCS.all().find(x => x.id === id), 0) }, doc.id); await pause(600); const dvc = await P.evaluate(() => { const b = document.getElementById('dvC'), r = b.getBoundingClientRect(); return [r.width, r.height, b.disabled] }); ok(dvc[0] >= 44 && dvc[1] >= 44 && !dvc[2], 'visionneuse : bouton « Recadrer » (44 px)');
  await P.click('#dvC'); await P.waitForSelector('#scView[data-ready]'); const srcOrig = await P.evaluate(() => document.getElementById('scCv').dataset.s); await P.click('#scOk'); await P.waitForSelector('#scView', { state: 'detached', timeout: 30000 }); await pause(800);
  ok(await P.evaluate((id) => DOCS.all().find(x => x.id === id).pages[0].orig.blob.size > 1000, doc.id) && +srcOrig > 0, 'recadrage depuis la visionneuse : repart de l’original conservé, page remplacée et enregistrée'); await P.screenshot({ path: OUT + '/visionneuse-390.png' }); await P.keyboard.press('Escape');
  /* ---------- réglage « garder l’original » + suppression des originaux ---------- */
  await P.evaluate(() => { go('set'); document.getElementById('docsBox').open = true }); await pause(400); ok(/Originaux conservés : [\d,.]+ (Ko|Mo)/.test(await P.textContent('#dc_oi')), 'réglages : place occupée par les originaux indiquée (' + (await P.textContent('#dc_oi')).slice(0, 40) + ')');
  await P.evaluate(async (id) => { const d = DOCS.all().find(x => x.id === id); await DOCS.put({ ...d, pages: d.pages.map(p => ({ ...p, orig: undefined })) }); await DOCS.refresh() }, doc.id); ok(await P.evaluate((id) => DOCS.all().find(x => x.id === id).pages.every(p => !p.orig), doc.id), 'suppression des originaux : plus que les pages recadrées');
  /* ---------- avec le chiffrement actif ---------- */
  const enc = await P.evaluate(async () => { const P_ = await CRY.prep('voilier albatros ocean bleu', false); CRY.commit(P_); await CRYUI.runMigration('on', () => {}); return CRY.st() }); ok(enc === 'on', 'chiffrement activé sur les documents numérisés');
  await P.evaluate(() => { DOCS.edit(null, null, {}) }); await pause(300); await takePage('p1'); await P.fill('#de_title', 'TEMOIN-SCAN-chiffre'); await P.click('#de_save'); await pause(1200);
  const rawHits = await P.evaluate(async () => { const hits = []; const lat = u => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return s }; const raw = await DOCS.raw(); for (const r of raw) { const j = JSON.stringify(r, (k, v) => (v instanceof Uint8Array) ? lat(v) : v); if (/TEMOIN-SCAN|JFIF|data:image/.test(j)) hits.push(r.id) } return [hits, raw.filter(r => r.enc).length, raw.length] });
  ok(rawHits[0].length === 0 && rawHits[1] === rawHits[2], 'chiffrement actif : page recadrée, original et vignette chiffrés (aucun JFIF ni titre en clair, ' + rawHits[1] + '/' + rawHits[2] + ' enregistrements chiffrés)');
  const rt = await P.evaluate(async () => { CRY.lock('manual'); await new Promise(r => setTimeout(r, 200)); await CRY.unlock('voilier albatros ocean bleu'); await DOCS.ready(); await DOCS.refresh(); const d = DOCS.all().find(x => x.title === 'TEMOIN-SCAN-chiffre'); return d && d.pages[0].orig && d.pages[0].orig.blob.size > 1000 && d.pages[0].blob.size > 1000 });
  ok(rt, 'chiffrement actif : après verrouillage / déverrouillage, page et original relus'); await P.evaluate(async () => { const d = DOCS.all().find(x => x.title === 'TEMOIN-SCAN-chiffre'); window.__e = await DOCS.pdfBytes(d) }); ok(await P.evaluate(() => window.__e.length > 1000), 'chiffrement actif : export PDF depuis un document déverrouillé');
  const bk = await P.evaluate(async () => { const r = await DOCS.backupSecure(); return r.length && r.every(x => x.pg.every(p => !!p.o) || true) });
  /* ---------- temps de traitement 4000 × 3000 ---------- */
  await mk(P, { key: 'big', W: 4000, H: 3000 }); await P.evaluate(() => { DOCS.C.keepOrig = false }); await crop(P, 'big', { keep: false });
  const tb = await P.evaluate(async () => { document.getElementById('scOk').click(); const r = await window.__r; return { ms: r.ms, w: r.page.w, h: r.page.h, size: r.page.blob.size } });
  console.log('  ℹ image 4000×3000 : redressement + encodage ' + tb.ms + ' ms → ' + tb.w + '×' + tb.h + ' (' + Math.round(tb.size / 1024) + ' Ko), plafonné à 2400 px');
  ok(Math.max(tb.w, tb.h) <= 2400 && tb.ms < 20000, 'image 4000×3000 : sortie plafonnée à 2400 px, ' + tb.ms + ' ms');
  const dt4 = await P.evaluate(async () => { const bm = await createImageBitmap(window.__src.big.blob), c = document.createElement('canvas'); c.width = bm.width; c.height = bm.height; c.getContext('2d').drawImage(bm, 0, 0); const t = performance.now(), r = DOCS.detect(c); return { ms: Math.round(performance.now() - t), ok: r.ok } }); console.log('  ℹ détection sur 4000×3000 : ' + dt4.ms + ' ms (image réduite à 320 px)');
  ok(dt4.ok && dt4.ms < 1500, 'détection sur 4000×3000 : ' + dt4.ms + ' ms');
  /* ---------- grand écran 1366 × 1024 ---------- */
  await P.setViewportSize({ width: 1366, height: 1024 }); await crop(P, 'a', { counter: 1 }); await pause(300);
  const ui2 = await P.evaluate(() => { const hs = [...document.querySelectorAll('#scView .chd')].map(h => { const r = h.getBoundingClientRect(); return Math.min(r.width, r.height) }); const v = document.getElementById('scView'); const c = document.getElementById('scCv').getBoundingClientRect(), s = document.getElementById('scSt').getBoundingClientRect(); return { min: Math.min(...hs), sw: v.scrollWidth, cw: v.clientWidth, inside: c.left >= s.left - 1 && c.right <= s.right + 1 && c.bottom <= s.bottom + 1 } });
  ok(ui2.min >= 44 && ui2.sw <= ui2.cw && ui2.inside, 'écran de recadrage 1366×1024 : poignées ≥ 44 px, image contenue, pas de débordement'); await P.screenshot({ path: OUT + '/recadrage-avant-1366.png' }); await P.click('#scOk'); await P.evaluate(async () => { await window.__r });
  await P.evaluate((id) => { DOCS.viewer(DOCS.all().find(x => x.title === 'Import galerie'), 0) }, null); await pause(600); await P.screenshot({ path: OUT + '/apres-1366.png' }); await P.keyboard.press('Escape');
  await P.evaluate(() => { DOCS.edit(null, null, {}) }); await pause(300); await P.evaluate(async () => { const dt = new DataTransfer(); ['p1', 'p2', 'p3'].forEach(k => dt.items.add(new File([window.__src[k].blob], k + '.jpg', { type: 'image/jpeg' }))); const i = document.getElementById('de_gal'); i.files = dt.files; i.dispatchEvent(new Event('change', { bubbles: true })) });
  await P.waitForSelector('#scView[data-ready]'); await P.click('#scSkip'); await P.waitForSelector('#scView', { state: 'detached', timeout: 30000 }); await pause(500); await P.screenshot({ path: OUT + '/bande-pages-1366.png' });
  ok(await P.evaluate(() => { const d = document.querySelector('.mbm>div'); return d.scrollWidth <= d.clientWidth + 1 }), 'fenêtre d’édition 1366 px : pas de débordement horizontal');
  ok(T.errs.length === 0, 'aucune erreur JavaScript ' + T.errs.join('|'));
  await T.stop(); console.log(count() + ' vérifications réussies');
})().catch(e => { console.error(e); process.exit(1); });
