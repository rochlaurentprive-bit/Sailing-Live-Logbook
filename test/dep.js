'use strict';
/* Fiche de départ : démarrage manuel (hors démo) avec fiche, « sans la fiche », départ automatique, pré-remplissage, niveaux automatiques,
   MOB et alarmes fiche ouverte, détail + CSV / Excel / PDF, météo consignée depuis l'onglet Météo. Captures dans $SHOTS (défaut /tmp/depw/shots). */
const { chromium } = require('playwright'), assert = require('assert'), http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '..', 'www'), OUT = process.env.SHOTS || '/tmp/depw/shots'; fs.mkdirSync(OUT, { recursive: true });
const pause = ms => new Promise(r => setTimeout(r, ms)); let n = 0; const ok = m => { n++; console.log('  ✓ ' + m); };
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(WWW, q.url === '/' ? 'index.html' : q.url.split('?')[0]); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('Content-Type', 'text/html'); r.end(fs.readFileSync(f)); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const U = 'http://127.0.0.1:' + srv.address().port + '/';
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const mk = async (cfg, vp) => { const c = await b.newContext({ viewport: vp || { width: 390, height: 844 }, serviceWorkers: 'block' });
    await c.addInitScript('localStorage.getItem("cfg")||localStorage.setItem("cfg",' + JSON.stringify(JSON.stringify(cfg)) + ');localStorage.setItem("ackResp","1");localStorage.setItem("piInit","1")');
    const p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); await p.goto(U); await pause(1500); return p; };
  const click = (p, s) => p.evaluate(s => document.querySelector(s).click(), s);
  const real = { src: 'signalk', host: '127.0.0.1:9', lang: 'fr' };

  console.log('Démarrage manuel hors démo : la fiche s’ouvre avant');
  let P = await mk(real);
  await P.evaluate(() => { D.tanks['fuel.0'] = { type: 'fuel', lvl: 62, t: NOW() }; D.tanks['freshWater.0'] = { type: 'freshWater', lvl: 80, t: NOW() }; });
  await click(P, '#btnRec'); await pause(500);
  assert(await P.evaluate(() => !!document.querySelector('#depDlg') && !cur)); ok('fiche ouverte, aucun trajet encore créé');
  assert(await P.evaluate(() => document.querySelector('#depGo').disabled)); ok('« Démarrer la navigation » inactif tant que les champs obligatoires manquent');
  assert(await P.evaluate(() => /à compléter \(7 champs\)/.test(document.querySelector('#depSt').textContent))); ok('état « à compléter (7 champs) »');
  assert(await P.evaluate(() => [...document.querySelectorAll('#depDlg input:not([type=checkbox]),#depDlg select')].filter(e => e.offsetParent).every(e => e.getBoundingClientRect().height >= 43.5))); ok('champs de saisie ≥ 44 px');
  assert(await P.evaluate(() => /mesuré par le bateau/.test(document.querySelector('#depDlg [data-f="lv_fuel"]').textContent) && !document.querySelector('#depDlg [data-k="lv.fuel"]') && !!document.querySelector('#depDlg [data-k="lv.bat"]'))); ok('niveaux gasoil / eau : affichés « mesuré par le bateau », non saisissables ; batteries (absentes du réseau) : saisie libre');
  await P.screenshot({ path: OUT + '/dep-390-haut.png' });
  await P.fill('#dp_chef', 'Marc Dupont'); await P.fill('#dp_n', '4'); await P.fill('#dp_from', 'Veere'); await P.fill('#dp_to', 'Breskens');
  assert(await P.evaluate(() => document.querySelector('#depGo').disabled)); ok('toujours inactif sans « météo consultée »');
  await P.fill('#dpNm', 'Anne'); await P.press('#dpNm', 'Enter'); await P.fill('#dpNm', 'Luc'); await click(P, '[data-act="addName"]');
  await P.fill('#dp_kids', '1'); await P.selectOption('#dp_zone', 'z60'); await P.selectOption('#dp_multi', 'non');
  assert(await P.evaluate(() => /6 milles/.test(document.querySelector('#dpLegal').textContent) && /pas un avis juridique/.test(document.querySelector('#dpLegal').textContent) && /ne calcule pas les zones belges/.test(document.querySelector('#dpLegal').textContent) && /est concernée/.test(document.querySelector('#dpLegal').textContent))); ok('zone 6 à 60 milles : textes France et Belgique, « à vérifier », zones belges non calculées');
  await click(P, '[data-k="wx"]'); await click(P, '[data-k="sec.brief"]'); await click(P, '[data-k="sec.vest"]');
  await P.selectOption('#dp_wxSrc', 'coast'); await P.fill('#dp_wxTxt', 'SW 4 à 5, rafales 25');
  assert(await P.evaluate(() => !document.querySelector('#depGo').disabled && /complète/.test(document.querySelector('#depSt').textContent))); ok('champs obligatoires remplis : bouton actif, état « complète »');
  await P.evaluate(() => document.querySelector('#depBody').scrollTo(0, 99999)); await pause(200); await P.screenshot({ path: OUT + '/dep-390-bas.png' });
  assert(await P.evaluate(() => { const g = document.querySelector('#depGo').getBoundingClientRect(); return g.bottom <= innerHeight && g.height >= 44; })); ok('bouton d’action visible en bas de l’écran (390 × 844)');
  await click(P, '#depGo'); await pause(500);
  const r1 = await P.evaluate(() => ({ dlg: !!document.querySelector('#depDlg'), dep: cur && cur.dep, s: cur && cur.log[0], bar: !document.querySelector('#depBar').classList.contains('hide') }));
  assert(!r1.dlg && r1.dep.chef === 'Marc Dupont' && r1.dep.n === 4 && r1.dep.names.length === 2 && r1.dep.zone === 'z60' && r1.dep.wx === true && r1.dep.sec.vest === true); ok('trajet créé avec cur.dep rempli');
  assert(r1.dep.lvA && /62 %/.test(r1.dep.lvA.fuel) && /80 %/.test(r1.dep.lvA.water)); ok('niveaux automatiques mémorisés au départ depuis D.tanks (' + r1.dep.lvA.fuel + ')');
  assert(r1.s.kind === 'start' && r1.s.depS.c === 'Marc Dupont' && r1.s.depS.n === 4 && r1.s.depS.to === 'Breskens'); ok('ligne de journal « départ » enrichie (chef, personnes, destination)');
  assert(!r1.bar); ok('fiche complète : pas de bandeau');
  // détail, CSV, Excel, PDF
  const ex = await P.evaluate(async () => { cur.points.push({ t: NOW() - 5000, lat: 51.5, lon: 3.6, sog: 4 }, { t: NOW(), lat: 51.52, lon: 3.62, sog: 4 }); const id = cur.id; await db.put('trips', cur);
    document.querySelector('#btnRec').click(); await new Promise(r => setTimeout(r, 500)); go('trips'); await showTrip(id); await new Promise(r => setTimeout(r, 300));
    const t = (await db.all('trips')).find(x => x.id === id), x = buildXlsx(t), pdf = buildPdf(t);
    return { id, blk: document.querySelector('#depBlk') && document.querySelector('#depBlk').textContent, csv: toLogCSV(t), xl: new TextDecoder('latin1').decode(x).includes('xl/worksheets/sheet3.xml') && new TextDecoder('latin1').decode(x).length > 100, pdf: String.fromCharCode(...pdf.slice(0, 20000)), line: document.querySelector('.wlr.k-start summary').textContent }; });
  assert(/Marc Dupont/.test(ex.blk) && /Breskens/.test(ex.blk) && /complète/.test(ex.blk) && /mesuré par le bateau/.test(ex.blk)); ok('bloc « Fiche de départ » en tête du détail du trajet');
  assert(/fiche_de_depart;valeur;fondement/.test(ex.csv) && /"Chef de bord";"Marc Dupont"/.test(ex.csv) && /exigé : AR belge art. 6.1 §2/.test(ex.csv)); ok('CSV : section « fiche de départ », une ligne par champ, avec le fondement');
  assert(ex.xl && /Fiche de d/.test(ex.pdf) && /Marc Dupont/.test(ex.pdf)); ok('Excel (feuille supplémentaire) et PDF (section en tête)');
  assert(/Marc Dupont/.test(ex.line) && /4 personnes/.test(ex.line) && /Breskens/.test(ex.line)); ok('ligne « Départ » du tableau de journal : résumé affiché');
  await P.screenshot({ path: OUT + '/dep-390-detail.png' });
  // seconde navigation : pré-remplissage ; « sans la fiche »
  await click(P, '#tBack'); await click(P, '#btnRec'); await pause(500);
  const pre = await P.evaluate(() => ({ chef: document.querySelector('#dp_chef').value, from: document.querySelector('#dp_from').value, crew: [...document.querySelectorAll('#dpNames .dpq2')].map(x => x.textContent), n: document.querySelector('#dp_n').value }));
  assert.strictEqual(pre.chef, 'Marc Dupont'); assert.strictEqual(pre.from, 'Breskens'); assert(pre.crew.length === 2 && pre.n === ''); ok('seconde navigation : chef de bord, dernier lieu d’arrivée et équipiers habituels pré-remplis (le nombre de personnes reste à saisir)');
  await click(P, '[data-act="skip"]'); await pause(500);
  const r2 = await P.evaluate(() => ({ cur: !!cur, bar: !document.querySelector('#depBar').classList.contains('hide'), t: document.querySelector('#depBar').textContent, dlg: !!document.querySelector('#depDlg') }));
  assert(r2.cur && r2.bar && !r2.dlg && /Fiche de départ à compléter/.test(r2.t) && /7 champs/.test(r2.t)); ok('« Démarrer sans la fiche » : trajet démarré, bandeau « à compléter (7 champs) » sur Direct');
  await P.screenshot({ path: OUT + '/dep-390-bandeau.png' });
  await P.evaluate(() => go('trips')); await pause(300);
  assert(await P.evaluate(() => !document.querySelector('#depBarLb').classList.contains('hide'))); ok('bandeau aussi dans le Logbook');
  // ouvrir depuis le bandeau, compléter, tracer dans l'audit
  await click(P, '#depBarLb [data-depopen]'); await pause(400);
  assert(await P.evaluate(() => !!document.querySelector('#depDlg') && document.querySelector('#depGo').dataset.act === 'save')); ok('la fiche s’ouvre en édition (bouton « Enregistrer »)');
  await P.fill('#dp_chef', 'Marc Dupont'); await P.fill('#dp_n', '3'); await P.fill('#dp_from', 'Breskens'); await P.fill('#dp_to', 'Vlissingen'); await P.fill('#dp_shore_tel'.replace('_shore_tel', '_shore\\.tel'), '+32 470 00 00 00').catch(() => {});
  await click(P, '[data-k="wx"]'); await click(P, '[data-k="sec.brief"]'); await click(P, '[data-k="sec.vest"]'); await click(P, '[data-act="save"]'); await pause(800);
  const au = await P.evaluate(async () => ({ bar: document.querySelector('#depBar').classList.contains('hide'), a: (await db.all('audit')).filter(r => r.action === 'trip_edit' && (r.changes || []).some(c => /Chef de bord|Destination/.test(c.label))).length, tel: JSON.stringify(await db.all('audit')).includes('470') }));
  assert(au.bar && au.a >= 1 && !au.tel); ok('modification après le départ : bandeau retiré, tracée dans l’audit (téléphone jamais recopié)');
  await P.evaluate(() => { cur.points.push({ t: NOW() - 5000, lat: 51.5, lon: 3.6, sog: 4 }, { t: NOW(), lat: 51.52, lon: 3.62, sog: 4 }); document.querySelector('#btnRec').click(); }); await pause(500);
  assert(P.errs.length === 0, P.errs.join('|')); ok('aucune erreur JavaScript');

  console.log('Départ automatique, MOB et alarmes');
  P = await mk(real);
  await P.evaluate(() => { startTrip(true); go('live'); }); await pause(400);
  r2.a = await P.evaluate(() => ({ dlg: !!document.querySelector('#depDlg'), bar: !document.querySelector('#depBar').classList.contains('hide'), auto: cur.auto }));
  assert(r2.a.auto && !r2.a.dlg && r2.a.bar); ok('départ automatique : aucune fiche imposée, trajet ouvert, bandeau « à compléter »');
  await P.evaluate(() => go('trips')); await pause(200);
  assert(await P.evaluate(() => !document.querySelector('#depBarLb').classList.contains('hide'))); ok('bandeau dans le Logbook (départ automatique)');
  await click(P, '#depBarLb [data-depopen]'); await pause(300);
  await P.evaluate(() => { AL.extra.push((chk) => chk('tdep', 'Alarme de test fiche', true, false)); alCheck(); }); await pause(400);
  assert(await P.evaluate(() => !document.querySelector('#depAl').classList.contains('hide') && /Alarme de test fiche/.test(document.querySelector('#depAl').textContent))); ok('une alarme reste visible (recopiée) fiche ouverte');
  const mob = await P.evaluate(() => { const B = document.querySelector('#depMob'), r = B.getBoundingClientRect(); return { h: r.height, w: r.width, top: document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === B || B.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) }; });
  assert(mob.h >= 44 && mob.top); await P.dispatchEvent('#depMob', 'pointerdown'); await pause(1200);
  assert(await P.evaluate(() => !!(MOB && MOB.active))); ok('MOB déclenché depuis la fiche ouverte (maintien 1 s)');
  await P.evaluate(() => mobEnd && mobEnd());
  await click(P, '[data-act="cancel"]'); await P.evaluate(() => { document.querySelector('#btnRec').click(); }); await pause(300);

  console.log('Mode démo : tests existants inchangés');
  P = await mk({ src: 'demo', demoSpeed: 20, lang: 'fr' });
  await click(P, '#btnRec'); await pause(500);
  assert(await P.evaluate(() => !document.querySelector('#depDlg') && !!cur && cur.open && !document.querySelector('#depBar').classList.contains('hide'))); ok('démo : démarrage manuel direct (pas de fiche), bandeau seulement');
  await click(P, '#btnRec'); await pause(300);

  console.log('Météo consultée dans l’appli (prévision de démonstration simulée)');
  await P.evaluate(() => go('wx')); for (let k = 0; k < 30 && !(await P.evaluate(() => !!WXV.data)); k++) await pause(300);
  assert(await P.evaluate(() => !!document.querySelector('#v-wx [data-depwx="tab"]'))); ok('prévision affichée : bouton « Consigner dans le journal »');
  assert(await P.evaluate(() => document.querySelector('#v-wx [data-depwx="tab"]').getBoundingClientRect().height >= 43.5)); ok('bouton ≥ 44 px');
  await P.screenshot({ path: OUT + '/dep-390-meteo.png' });
  const ex1 = await P.evaluate(() => { const d = WXV.data, t0 = Date.now(), end = t0 + 12 * 3600e3; let i0 = 0, bd = 1e18; d.ts.forEach((x, i) => { const e = Math.abs(x - t0); if (e < bd) { bd = e; i0 = i } }); const ix = []; for (let i = i0; i < d.ts.length && (i === i0 || d.ts[i] <= end); i++) ix.push(i); const f = a => ix.map(i => d.S[a][i]);
    return { w: [Math.min(...f('wind')), Math.max(...f('wind'))], g: Math.max(...f('gust')), h: Math.max(...f('wh')), r: Math.max(...f('rain')), p: [Math.min(...f('pres')), Math.max(...f('pres'))] }; });
  await click(P, '#v-wx [data-depwx="tab"]'); await pause(400);
  const dr = await P.evaluate(() => ({ d: JSON.parse(localStorage.getItem('depDraft') || 'null'), msg: document.querySelector('#v-wx .depWxMsg').textContent }));
  assert(dr.d && dr.d.wx && dr.d.wxc.src === 'Démonstration (fictif)'); assert(Math.abs(dr.d.wxc.w[0] - ex1.w[0]) < 1e-6 && Math.abs(dr.d.wxc.w[1] - ex1.w[1]) < 1e-6 && Math.abs(dr.d.wxc.g - ex1.g) < 1e-6 && Math.abs(dr.d.wxc.h - ex1.h) < 1e-6 && Math.abs(dr.d.wxc.r - ex1.r) < 1e-6 && Math.abs(dr.d.wxc.p[0] - ex1.p[0]) < 1e-6 && Math.abs(dr.d.wxc.p[1] - ex1.p[1]) < 1e-6);
  assert(/Météo consignée dans le journal · \d\d:\d\d/.test(dr.msg)); ok('sans trajet : brouillon local avec les valeurs affichées (vent, rafales, vagues, pluie, pression) et confirmation « Météo consignée dans le journal · HH:MM »');
  await click(P, '#btnRec'); await pause(300);
  // (démo : le trajet démarre directement ; on y consigne une seconde fois)
  await click(P, '#v-wx [data-depwx="tab"]'); await pause(500);
  const tr1 = await P.evaluate(() => ({ wx: cur.dep.wx, src: cur.dep.wxc.src, k: cur.log[cur.log.length - 1].kind, note: cur.log[cur.log.length - 1].note, txt: cur.dep.wxTxt }));
  assert(tr1.wx && tr1.k === 'wx' && /Démonstration \(fictif\)/.test(tr1.note) && tr1.note === tr1.txt && /nds/.test(tr1.note)); ok('trajet ouvert : fiche mise à jour et ligne de journal « météo consultée » : ' + tr1.note.slice(0, 60) + '…');
  await click(P, '#v-wx [data-depwx="tab"]'); await pause(400);
  assert(await P.evaluate(() => cur.log.filter(e => e.kind === 'wx').length === 2)); ok('un second clic ajoute une nouvelle ligne');
  await click(P, '#btnRec'); await pause(300);
  // fiche suivante : reprend le brouillon (hors démo)
  await P.evaluate(() => { WXV.data = null; WXV.err = 'x'; renderWx() });
  assert(await P.evaluate(() => !document.querySelector('#v-wx [data-depwx="tab"]'))); ok('pas de prévision : pas de bouton');
  P = await mk(real); await P.evaluate(() => localStorage.setItem('depDraft', JSON.stringify({ wx: true, wxSrc: 'app', wxTxt: 'Windy · test', wxc: { at: Date.now() - 60000, src: 'Windy', place: { n: 'Ma position' }, t1: Date.now(), w: [10, 14] }, at: Date.now() - 60000 })));
  await click(P, '#btnRec'); await pause(400);
  assert(await P.evaluate(() => document.querySelector('[data-k="wx"]').checked && /Windy · test/.test(document.querySelector('#dp_wxTxt').value) && /Météo consultée dans l’appli/.test(document.querySelector('#dpWxInfo').textContent) && !document.querySelector('[data-act="wxOpen"]'))); ok('brouillon repris par la prochaine fiche : « consultée dans l’appli à HH:MM », sans lien « Ouvrir la météo »');
  await P.evaluate(() => document.querySelector('[data-act="cancel"]').click());
  await P.evaluate(() => localStorage.removeItem('depDraft')); await click(P, '#btnRec'); await pause(300);
  assert(await P.evaluate(() => !!document.querySelector('[data-act="wxOpen"]'))); ok('rien de consigné : lien « Ouvrir la météo » proposé');
  await P.evaluate(() => document.querySelector('[data-act="cancel"]').click());
  assert(await P.evaluate(() => { const b = document.querySelector('#depWxMap'); return !!b && b.disabled; })); ok('panneau de la carte : bouton inactif tant qu’aucune météo de zone n’est chargée');
  assert(P.errs.length === 0, P.errs.join('|')); ok('aucune erreur JavaScript');

  console.log('Grand écran 1440 × 900 (relief et classique)');
  for (const look of ['relief', 'classic']) {
    P = await mk({ ...real, look }, { width: 1440, height: 900 });
    await P.evaluate(() => { D.tanks['fuel.0'] = { type: 'fuel', lvl: 62, t: NOW() }; }); await click(P, '#btnRec'); await pause(500);
    const g = await P.evaluate(() => { const d = document.querySelector('#depDlg>div').getBoundingClientRect(), bd = document.querySelector('#depBody'), c = [...document.querySelectorAll('#depBody>.dpc')].map(x => x.getBoundingClientRect().left); return { h: d.height, inH: d.bottom <= innerHeight, cols: c[1] > c[0] + 200, scroll: bd.scrollHeight >= bd.clientHeight, page: document.documentElement.scrollHeight <= innerHeight + 1, go: document.querySelector('#depGo').getBoundingClientRect().bottom <= innerHeight, open: [...document.querySelectorAll('#depBody details')].every(x => x.open) }; });
    assert(g.inH && g.cols && (g.page || look === 'classic') && g.go && g.open, JSON.stringify(g)); ok(look + ' : boîte de dialogue dans l’écran, deux colonnes, contenu dans son cadre, pas de défilement de page');
    await P.screenshot({ path: OUT + '/dep-1440-' + look + '.png' });
    await P.fill('#dp_chef', 'Marc'); await P.fill('#dp_n', '2'); await P.fill('#dp_from', 'A'); await P.fill('#dp_to', 'B'); await click(P, '[data-k="wx"]'); await click(P, '[data-k="sec.brief"]'); await click(P, '[data-k="sec.vest"]'); await click(P, '#depGo'); await pause(500);
    if (look === 'relief') { await P.evaluate(() => { cur.points.push({ t: NOW() - 5000, lat: 51.5, lon: 3.6, sog: 4 }, { t: NOW(), lat: 51.52, lon: 3.62, sog: 4 }); const id = cur.id; document.querySelector('#btnRec').click(); setTimeout(() => { go('trips'); showTrip(id) }, 500) }); await pause(1500);
      assert(await P.evaluate(() => { const d = document.querySelector('#depBlk'); return !!d && d.open && document.documentElement.scrollHeight <= innerHeight + 1; })); ok('relief : bloc de la fiche dans le détail, sans défilement de page'); await P.screenshot({ path: OUT + '/dep-1440-detail.png' }); }
    assert(P.errs.length === 0, P.errs.join('|'));
  }
  await b.close(); srv.close(); console.log('\n' + n + ' vérifications réussies');
})().catch(e => { console.error('ÉCHEC :', e); process.exit(1); });
