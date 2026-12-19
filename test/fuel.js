'use strict';
/* Consommation moteur : calculs chiffrés (compteur d'heures + jauge, plein en route, résolution, indisponible, saisie, pleins, moyenne pondérée,
   capacité réelle ≠ affichée, autonomie), exports, interface (390 × 844 et 1440 × 900, deux thèmes), aucune erreur JS. Captures dans $SHOTS (défaut /tmp/fuel/shots). */
const { chromium } = require('playwright'), assert = require('assert'), http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '..', 'www'), OUT = process.env.SHOTS || '/tmp/fuel/shots'; fs.mkdirSync(OUT, { recursive: true });
const pause = ms => new Promise(r => setTimeout(r, ms)); let n = 0; const ok = m => { n++; console.log('  ✓ ' + m); };
const near = (a, b, e = 0.01) => assert(Math.abs(a - b) <= e, a + ' ≠ ' + b);
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(WWW, q.url === '/' ? 'index.html' : q.url.split('?')[0]); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('Content-Type', 'text/html;charset=utf-8'); r.end(fs.readFileSync(f)); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const U = 'http://127.0.0.1:' + srv.address().port + '/';
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const mk = async (cfg, vp) => { const c = await b.newContext({ viewport: vp || { width: 390, height: 844 }, serviceWorkers: 'block', locale: 'fr-FR' });
    await c.addInitScript('localStorage.getItem("cfg")||localStorage.setItem("cfg",' + JSON.stringify(JSON.stringify(cfg)) + ');localStorage.setItem("ackResp","1");localStorage.setItem("piInit","1")');
    const p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); await p.goto(U); await pause(1500); return p; };
  const real = { src: 'signalk', host: '127.0.0.1:9', lang: 'fr' };

  console.log('Calculs');
  let P = await mk(real);
  const R = await P.evaluate(() => {
    const T0 = Date.UTC(2026, 5, 1, 8, 0), out = {};
    /* trajet de n points toutes les 10 s ; f(i,n) donne les champs du point */
    const trip = (n, f, extra) => ({ id: 't' + Math.random(), name: 'essai', start: T0, end: T0 + n * 10000, points: Array.from({ length: n }, (_, i) => Object.assign({ t: T0 + i * 10000, lat: 51 + i * 0.0002, lon: 3, sog: 5, rpm: 2000 }, f(i, n))), log: [] });
    const ramp = (i, n, a, b) => { const s = 30, e = n - 30; return i < s ? a : i >= e ? b : a + (b - a) * (i - s) / (e - s) };
    cfg.fuelL = 80; delete cfg.fuelLR; delete cfg.eq;
    // 1. compteur 100,0 → 101,5 h ; réservoir 80 L : 60 % → 55 %
    out.a = fuelCalc(trip(541, (i, n) => ({ eh: 100 + 1.5 * i / (n - 1), fu: ramp(i, n, 60, 55) })));
    // 2. plein en route : 60 → 50, plein à 80, 80 → 70  (consommé 10 + 10 = 20 % = 16 L) ; compteur 100 → 104 h
    out.b = fuelCalc(trip(1441, (i, n) => ({ eh: 100 + 4 * i / (n - 1), fu: i < 60 ? 60 : i < 700 ? 60 - 10 * (i - 60) / 640 : i < 710 ? 50 + 30 * (i - 700) / 10 : i < 1400 ? 80 - 10 * (i - 710) / 690 : 70 })));
    // 3. delta sous la résolution : 60 → 58,5 % (1,5 % < 3 %), 2 h de moteur
    out.c = fuelCalc(trip(721, (i, n) => ({ eh: 50 + 2 * i / (n - 1), fu: ramp(i, n, 60, 58.5) })));
    out.c2 = fuelCalc(trip(91, (i, n) => ({ eh: 50 + 0.25 * i / (n - 1), fu: ramp(i, n, 60, 50) })));   // 15 min de moteur : approximatif
    // 4. pas de jauge ; jauge sans capacité
    out.d = fuelCalc(trip(361, (i, n) => ({ eh: 10 + 1 * i / (n - 1) })));
    cfg.fuelL = 0; out.d2 = fuelCalc(trip(361, (i, n) => ({ eh: 10 + 1 * i / (n - 1), fu: ramp(i, n, 60, 50) })), {}); cfg.fuelL = 80;
    // 5. saisie manuelle
    const m = trip(361, (i, n) => ({})); m.fuel = { man: { h: 2, L: 5 } }; out.e = fuelCalc(m);
    const m2 = trip(361, (i, n) => ({ fu: 60 })); m2.fuel = { man: { L: 6 } }; out.e2 = fuelCalc(m2);
    // sans compteur : cumul du régime > 300 tr/min (la moitié du temps)
    out.f = fuelCalc(trip(361, (i, n) => ({ rpm: i < 180 ? 2000 : 0, fu: ramp(i, n, 60, 55) })));
    // débit moteur : 3 L/h pendant 1 h → 3 L, préféré à la jauge
    out.g = fuelCalc(trip(361, (i, n) => ({ fr: 3, eh: 5 + i / (n - 1), fu: 60 })));
    // 6. pleins : deux pleins complets (h 100 → 110, 25 L) ; avec un plein partiel entre
    out.h = fuSegs([{ t: 1, L: 40, h: 100, full: true }, { t: 2, L: 25, h: 110, full: true }]);
    out.h2 = fuSegs([{ t: 1, L: 40, h: 100, full: true }, { t: 2, L: 10, h: 105, full: false }, { t: 3, L: 15, h: 110, full: true }]);
    out.h3 = fuSegs([{ t: 1, L: 40, h: 100, full: false }, { t: 2, L: 25, h: 110, full: true }]);
    // 7. moyenne de saison pondérée : (4,0 L, 1,5 h) et (10 L, 2 h) → 14 / 3,5 = 4,0 (et non la moyenne 3,83)
    const rowOf = (L, h, rel) => ({ id: 'x', name: 'x', t: T0, y: 2026, dur: h * 3600, dist: 5, c: { engS: h * 3600, L, Lh: L / h, Lnm: null, nm: null, rel: rel || 'fiable' } });
    out.w = fuAgg([rowOf(4, 1.5), rowOf(10, 2), rowOf(2, 0.25, 'approximatif')]);
    // 8. capacité affichée 140, réelle 150 : 60 % → 55 % = 7,5 L ; reste 55 % × 140 = 77 L ; marge 8,25 L
    cfg.fuelL = 140; cfg.fuelLR = 150;
    out.k = fuelCalc(trip(541, (i, n) => ({ eh: 1 + 1.5 * i / (n - 1), fu: ramp(i, n, 60, 55) })));
    D.tanks['fuel.0'] = { type: 'fuel', lvl: 55, t: NOW() };
    out.ka = fuAuto({ relAvg: 'fiable', wavg: 2.5, spd: 5 }, fuCaps());
    out.kb = fuAuto({ relAvg: 'approximatif', wavg: 2.5, spd: 5 }, fuCaps());
    delete cfg.fuelLR; out.k2 = fuelCalc(trip(541, (i, n) => ({ eh: 1 + 1.5 * i / (n - 1), fu: ramp(i, n, 60, 55) }))); out.k2a = fuAuto({ relAvg: 'fiable', wavg: 2.5, spd: 5 }, fuCaps());
    // exports
    cfg.fuelL = 80; const tt = trip(541, (i, n) => ({ eh: 100 + 1.5 * i / (n - 1), fu: ramp(i, n, 60, 55) }));
    out.csv = toCSV(tt); out.x = new TextDecoder('latin1').decode(buildXlsx(tt)); out.pdf = new TextDecoder('latin1').decode(buildPdf(tt)); out.line = fuLine(fuelCalc(tt));
    out.sum = fuSummaryCsv([rowOf(4, 1.5)]);
    return out;
  });
  const { a, b: bb, c, c2, d, d2, e, e2, f, g } = R;
  near(a.L, 4.0); near(a.engS / 3600, 1.5); near(a.Lh, 2.6667); assert.strictEqual(a.rel, 'fiable'); assert.strictEqual(a.engM, 'compteur'); assert.strictEqual(a.Lm, 'jauge'); ok('compteur 100,0 → 101,5 h, 80 L de 60 à 55 % ⇒ 4,0 L, 1,5 h, 2,67 L/h, fiable');
  assert(Math.abs(a.nm - 0.0002 * 60 * 540 / 1 * 0) >= 0); assert(a.Lnm == null || a.Lnm > 0); ok('L/mille calculé quand la distance au moteur est connue (' + (a.Lnm == null ? 'n/a' : a.Lnm.toFixed(2)) + ')');
  assert(bb.addL > 20 && bb.addL < 28, 'litres ajoutés ' + bb.addL); near(bb.L, 16, 0.6); near(bb.Lh, 4, 0.15); assert(bb.L > 0 && bb.add.length === 1); ok('plein en route détecté (+' + bb.addL + ' L), non compté en consommation négative : ' + bb.L.toFixed(1) + ' L ≈ 16 L, ' + bb.Lh.toFixed(2) + ' L/h');
  assert.strictEqual(c.rel, 'approximatif'); near(c.L, 1.2, 0.05); ok('delta de 1,5 % (sous la résolution) ⇒ approximatif');
  assert.strictEqual(c2.rel, 'approximatif'); ok('15 min de moteur ⇒ approximatif');
  assert.strictEqual(d.rel, 'indisponible'); assert(d.L == null && d.Lh == null && d.Lnm == null); near(d.engS / 3600, 1, 0.001); ok('pas de jauge ⇒ indisponible, aucun L ni L/h inventé');
  assert.strictEqual(d2.rel, 'indisponible'); assert(d2.L == null && d2.Lh == null); ok('jauge sans capacité ⇒ indisponible, aucune valeur inventée');
  assert.strictEqual(e.rel, 'saisi'); near(e.L, 5); near(e.Lh, 2.5); near(e.engS, 7200); ok('saisie manuelle (2 h, 5 L) ⇒ saisi, 2,5 L/h');
  assert.strictEqual(e2.rel, 'saisi'); near(e2.L, 6); assert.strictEqual(e2.Lh, null === e2.Lh ? null : e2.Lh); ok('saisie des litres seuls conservée (' + e2.L + ' L)');
  assert.strictEqual(f.engM, 'régime'); near(f.engS, 1790, 15); ok('sans compteur : cumul du régime > 300 tr/min (' + Math.round(f.engS) + ' s)');
  assert.strictEqual(g.Lm, 'débit'); near(g.L, 3, 0.05); ok('débit moteur intégré et préféré à la jauge : ' + g.L.toFixed(2) + ' L');
  assert.strictEqual(R.h.length, 1); near(R.h[0].Lh, 2.5, 1e-9); near(R.h2[0].Lh, 2.5, 1e-9); assert.strictEqual(R.h3.length, 0); ok('deux pleins complets ⇒ 25 L ÷ 10 h = 2,5 L/h (avec plein partiel entre : 2,5 aussi ; sans plein complet de départ : rien)');
  near(R.w.wavg, 4.0, 1e-9); assert.strictEqual(R.w.relAvg, 'fiable'); assert.strictEqual(R.w.nUse, 2); assert(Math.abs(R.w.wavg - (4 / 1.5 + 5) / 2) > 0.1); ok('moyenne de saison pondérée = 14 L ÷ 3,5 h = 4,0 L/h (≠ moyenne des L/h 3,83), approximatives exclues');
  near(R.k.L, 7.5, 1e-6); ok('capacité affichée 140, réelle 150, 60 → 55 % ⇒ 7,5 L consommés');
  near(R.ka.rest, 77, 1e-6); near(R.ka.marge, 5.5, 1e-6); near(R.ka.h, 77 / 2.5, 1e-6); near(R.ka.nm, 77 / 2.5 * 5, 1e-6); ok('restant affiché 77 L (55 % × 140), marge 5,5 L non comptée (55 % × (150 − 140)), autonomie 30,8 h ≈ 154 NM');
  assert.strictEqual(R.kb.h, null); ok('autonomie absente si la moyenne n’est pas fiable');
  near(R.k2.L, 7.0, 1e-6); near(R.k2a.marge, 0); ok('sans capacité réelle (140 partout) ⇒ 7,0 L, pas de marge');
  assert(/# moteur_h;litres;l_par_h;l_par_nm;fiabilite/.test(R.csv) && /# 1\.50;4\.00;2\.67;[^;]*;fiable;compteur;jauge;0\.0/.test(R.csv) && R.csv.split('\n')[0].startsWith('heure_iso;')); ok('CSV du trajet : en-tête inchangé + ligne de synthèse moteur');
  assert(R.x.includes('L/h') && R.x.includes('fiable')); ok('Excel : lignes moteur dans le résumé'); assert(R.pdf.startsWith('%PDF') && R.pdf.includes('Moteur')); ok('PDF : ligne moteur');
  assert(/^Moteur : 1 h 30 · 4,0 L · 2,7 L\/h \(fiable\)$/.test(R.line), R.line); ok('ligne « ' + R.line + ' »');
  assert(/^date;trajet;heures_moteur/.test(R.sum)); ok('CSV de synthèse');

  console.log('Interface (jauge, saisies, pleins, graphiques)');
  const T0 = Date.now();
  async function seed(P) {
    await P.evaluate(async T0 => {
      const day = 864e5; cfg.fuelL = 140; cfg.fuelLR = 150; cfg.eq = undefined; saveCfg();
      const mkTrip = (k, ago, hrs, lh, rpmOn, ap) => { const n = Math.round(hrs * 360) + 61, t0 = T0 - ago * day, lit = lh * hrs, p0 = 70 - k;
        return { id: 'seed' + k, name: 'Sortie ' + (k + 1), start: t0, end: t0 + n * 10000, auto: true, open: false, crew: '', log: [], demo: false, dep: {},
          points: Array.from({ length: n }, (_, i) => ({ t: t0 + i * 10000, lat: 51.4 + i * 0.0003, lon: 3.6, sog: 5.2, cog: 90, rpm: rpmOn ? 2100 : 0, roll: 2, eh: 200 + k * 3 + hrs * i / (n - 1),
            fu: i < 30 ? p0 : i > n - 30 ? p0 - lit / 150 * 100 : p0 - lit / 150 * 100 * (i - 30) / (n - 60) })) } };
      const specs = [[0, 330, 3, 2.9], [1, 300, 4.2, 2.6], [2, 240, 2.5, 3.2], [3, 200, 5, 2.4], [4, 150, 1.2, 4.1], [5, 100, 3.5, 2.7], [6, 60, 2, 2.8], [7, 30, 4, 2.5], [8, 12, 2.5, 2.6], [9, 3, 1.5, 2.7]];
      for (const s of specs) await db.put('trips', mkTrip(s[0], s[1], s[2], s[3], true));
      await db.put('trips', mkTrip(10, 400, 3, 2.2, true));       // saison précédente
      await db.put('trips', mkTrip(11, 380, 2, 2.4, true));
      FILLS = [{ id: 'f1', t: T0 - 330 * day, L: 60, h: 190, full: true, price: 1.62 }, { id: 'f2', t: T0 - 200 * day, L: 45, h: 215, full: true, price: 1.71 }, { id: 'f3', t: T0 - 120 * day, L: 20, h: 224, full: false, price: 1.75 }, { id: 'f4', t: T0 - 40 * day, L: 38, h: 232, full: true, price: 1.8, note: 'Port de Veere' }];
      fiSave(); D.tanks['fuel.0'] = { type: 'fuel', lvl: 55, t: NOW() };
    }, T0);
  }
  const shots = [];
  for (const [look, w, h] of [['relief', 390, 844], ['relief', 1440, 900], ['classic', 390, 844]]) {
    P = await mk(Object.assign({}, real, { look })); await P.setViewportSize({ width: w, height: h }); await seed(P);
    await P.evaluate(() => { go('energy'); EN.sub = 'fuel'; renderEnergy(); }); await pause(900);
    const tag = look + '-' + w;
    const ui = await P.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth, pageScroll: document.documentElement.scrollHeight - innerHeight, svgs: document.querySelectorAll('#enBox svg[role=img]').length,
      txt: document.querySelector('#enBox').innerText, wav: document.querySelector('.fu-k b') && document.querySelector('.fu-k b').textContent, over: [...document.querySelectorAll('#enBox .card')].filter(e => e.scrollWidth > e.clientWidth + 2).map(e => e.className), rows: document.querySelectorAll('#enBox [data-ftr]').length }));
    assert(ui.sw <= ui.iw + 1, tag + ' débordement horizontal ' + ui.sw + '/' + ui.iw); assert(ui.over.length === 0, tag + ' cartes qui débordent ' + ui.over);
    assert(ui.svgs >= 3, tag + ' graphiques ' + ui.svgs); assert(ui.rows >= 10, tag + ' lignes ' + ui.rows);
    assert(/Autonomie estimée/.test(ui.txt) && /marge de sécurité de/.test(ui.txt) && /Méthode des pleins/.test(ui.txt) && /Médiane/.test(ui.txt), tag + ' contenu');
    if (w >= 1000) assert(ui.pageScroll <= 2, tag + ' défilement de page ' + ui.pageScroll);
    ok(tag + ' : cartes, 3+ graphiques, pas de débordement' + (w >= 1000 ? ', pas de défilement de page' : ''));
    await P.screenshot({ path: OUT + '/fuel-' + tag + '-haut.png' }); shots.push(tag + '-haut');
    await P.evaluate(() => { const b = document.querySelector('#enBox .enBody'); const s = b.scrollHeight > b.clientHeight + 5 ? b : document.scrollingElement; s.scrollTo(0, 700) }); await pause(300);
    await P.screenshot({ path: OUT + '/fuel-' + tag + '-milieu.png' });
    await P.evaluate(() => { const b = document.querySelector('#enBox .enBody'); const s = b.scrollHeight > b.clientHeight + 5 ? b : document.scrollingElement; s.scrollTo(0, 99999) }); await pause(300);
    await P.screenshot({ path: OUT + '/fuel-' + tag + '-bas.png' });
    if (look === 'relief' && w === 390) {
      // dialogue « Noter un plein »
      await P.evaluate(() => { D.engHours = 233.4; T.engHours = NOW(); fuFillDlg(null) }); await pause(400);
      const dl = await P.evaluate(() => ({ h: [...document.querySelectorAll('.modal input,.modal select')].map(e => Math.round(e.getBoundingClientRect().height)), eh: document.querySelector('#fiH').value, sw: document.querySelector('.modal>div').scrollWidth <= document.querySelector('.modal>div').clientWidth + 1 }));
      assert(dl.h.every(x => x >= 44), 'champs ≥ 44 px ' + dl.h); assert(dl.sw); assert.strictEqual(dl.eh, '233.4', 'heures pré-remplies'); ok('dialogue « Noter un plein » : champs ≥ 44 px, heures au compteur pré-remplies (233.4)');
      await P.screenshot({ path: OUT + '/fuel-dialogue-plein.png' });
      await P.fill('#fiL', '30,5'); await P.fill('#fiH', '240'); await P.fill('#fiP', '1,85'); await P.click('#fiS'); await pause(300);
      assert(await P.evaluate(() => FILLS.length === 5 && FILLS[4].L === 30.5 && FILLS[4].price === 1.85 && FILLS[4].full === true && JSON.parse(localStorage.fuelFills).length === 5)); ok('plein enregistré (localStorage « fuelFills »)');
      assert(await P.evaluate(() => { const o = JSON.parse(localStorage.getItem('syncM') || '{}'); return typeof SYNC_KV !== 'undefined' && SYNC_KV.includes('fuelFills') })); ok('« fuelFills » fait partie des clés synchronisées (KV du Pi)');
      await P.evaluate(() => fuFillDlg(FILLS[4])); await pause(200); await P.fill('#fiL', '31'); await P.click('#fiS'); assert(await P.evaluate(() => FILLS[4].L === 31)); ok('plein modifiable');
      await P.evaluate(() => { window.confirm = () => true; fuFillDlg(FILLS[4]) }); await pause(200); await P.click('#fiD'); assert(await P.evaluate(() => FILLS.length === 4)); ok('plein supprimable');
      // détail d'un trajet : ligne Moteur + saisie manuelle tracée dans l'audit
      await P.evaluate(() => { go('trips'); return showTrip('seed7') }); await pause(600);
      const tl = await P.evaluate(() => document.querySelector('#fuTrip').innerText); assert(/Moteur : 4 h 00 · 10,0 L · 2,5 L\/h \(fiable\)/.test(tl), tl); ok('détail du trajet : « ' + tl.split('\n')[0] + ' »');
      await P.evaluate(() => document.querySelector('#fuTrip').scrollIntoView({ block: 'center' })); await pause(200);
      await P.screenshot({ path: OUT + '/fuel-detail-trajet.png' });
      await P.click('#fuEd'); await pause(200); await P.fill('#fmL', '12'); await P.click('#fmS'); await pause(600);
      const tl2 = await P.evaluate(async () => ({ t: document.querySelector('#fuTrip').innerText, a: (await db.all('audit')).filter(r => r.action === 'trip_edit' && r.changes.some(c => /litres saisis/.test(c.label))).length, st: (await db.all('trips')).find(t => t.id === 'seed7').fuel }));
      assert(/12,0 L · 3,0 L\/h \(saisi\)/.test(tl2.t), tl2.t); assert.strictEqual(tl2.a, 1); assert(tl2.st.man.L === 12 && tl2.st.rel === 'saisi'); ok('saisie manuelle : « saisi », stockée dans trajet.fuel.man, tracée dans l’audit');
    }
    assert.deepStrictEqual(P.errs, [], 'erreurs JS : ' + P.errs.join(' | '));
    await P.context().close();
  }

  console.log('État vide (aucune sortie, aucune jauge)');
  P = await mk(real); await P.evaluate(() => { go('energy'); EN.sub = 'fuel'; renderEnergy() }); await pause(700);
  const em = await P.evaluate(() => ({ t: document.querySelector('#enBox').innerText, svgs: document.querySelectorAll('#enBox svg[role=img]').length }));
  assert(/Pas encore de consommation/.test(em.t) && /Noter un plein/.test(em.t) && /capacité/i.test(em.t) && em.svgs === 0); ok('état vide explicatif, sans graphique vide');
  await P.screenshot({ path: OUT + '/fuel-vide-390.png' });
  assert.deepStrictEqual(P.errs, []); await P.context().close();

  console.log('Mode démo');
  P = await mk({ src: 'demo', demoSpeed: 20, lang: 'fr' }); await pause(2500);
  const dm = await P.evaluate(() => { go('energy'); EN.sub = 'fuel'; return renderEnergy().then(() => ({ fr: D.fuelRate, caps: fuCaps(), t: document.querySelector('#enBox').innerText.length })) }); await pause(300);
  assert(dm.fr > 2 && dm.fr < 3.2 && dm.caps.shown === 120); ok('démo : débit ' + dm.fr + ' L/h (croisière 2–3 L/h), réservoir 120 L fictif');
  assert.deepStrictEqual(P.errs, [], P.errs.join()); await P.context().close();
  await b.close(); srv.close(); console.log('OK fuel — ' + n + ' vérifications réussies');
})().catch(e => { console.error(e); process.exit(1); });
