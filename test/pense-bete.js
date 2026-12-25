'use strict';
/* Pense-bête illustré : fiches, langues, thèmes, 360 px, recherche, rythmes des feux. Réseau externe non requis. */
const T = require('./_dh.js'); const { ok, pause } = T;
(async () => {
  const S = await T.start({ vp: { width: 360, height: 780 } }); const P = S.P;
  const info = await P.evaluate(() => Object.fromEntries(Object.entries(PB).map(([r, L]) => [r, L.map(f => ({ id: f.id, svg: /<svg[\s\S]*<\/svg>/.test(f.svg()), src: !!f.src && !!X(f.src), rv: f.rv || 0, tx: [f.t, ...(f.p || []), ...(Array.isArray(f.src) ? [f.src] : [])].every(t => t.length === 5 && t.every(x => typeof x === 'string' && x.trim())) }))])));
  const all = Object.values(info).flat();
  ok(all.length > 0 && all.every(f => f.svg && f.src && f.tx && [0, 1, 2].includes(f.rv)), `${all.length} fiches : dessin, source, statut, cinq langues`);
  ok(new Set(all.map(f => f.id)).size === all.length, 'identifiants uniques');
  ok(await P.evaluate(() => Object.values(PBT).every(v => v.length === 5) && PB_STAT.every(v => v.length === 5)), 'libellés d’interface en cinq langues');
  const dis = ['canon', 'son', 'etoiles', 'sos', 'mayday', 'nc', 'carre', 'flammes', 'fusee', 'fumee', 'bras', 'asn', 'satellite', 'epirb', 'sart', 'toile', 'colorant'];
  ok(dis.every(k => info.dis.some(f => f.id === 'dis:' + k)), 'annexe IV : les quinze signaux a à o, la toile et le colorant');
  /* table de référence (AISM R1001 éd. 2.0) : nombre d’éclats brefs, éclat long, période, cadence */
  const REF = { Q: { p: 1, n: 1, step: 1 }, VQ: { p: .5, n: 1, step: .5 }, Q3: { p: 10, n: 3, step: 1 }, VQ3: { p: 5, n: 3, step: .5 }, Q6: { p: 15, n: 6, step: 1, long: true }, VQ6: { p: 10, n: 6, step: .5, long: true }, Q9: { p: 15, n: 9, step: 1 }, VQ9: { p: 10, n: 9, step: .5 } };
  const R = await P.evaluate(() => PBR);
  ok(Object.entries(REF).every(([k, v]) => { const r = R[k], s = r.on.filter(x => x[1] - x[0] < 1), l = r.on.filter(x => x[1] - x[0] >= 2); return r.per === v.p && s.length === v.n && l.length === (v.long ? 1 : 0) && s.every((x, i) => !i || Math.abs(x[0] - s[i - 1][0] - v.step) < 1e-9) && !r.ill; }), 'cardinales : éclats, cadence, éclat long et période conformes à la table');
  ok(R.FL2.on.length === 2 && R.FL21.on.length === 3 && R.ISO.on[0][1] - R.ISO.on[0][0] === R.ISO.per / 2 && R.WB.per === 3 && R.WB.on[0][1] === 1 && R.WY.on[0][0] === 1.5 && R.WY.on[0][1] === 2.5, 'Fl(2), Fl(2+1), isophase, épave (1 s, 0,5 s d’éclipse)');
  await P.evaluate(() => openHelp('ref', 'buoy'));
  const lamps = await P.evaluate(() => Object.fromEntries([...document.querySelectorAll('.pbf[data-id]')].map(a => [a.dataset.id, [...a.querySelectorAll('[data-r]')].map(g => g.dataset.r + ':' + g.querySelector('circle:nth-child(2)').getAttribute('class').slice(-1) + ':' + getComputedStyle(g).animationName)])));
  const EXP = { 'Cardinale Nord': 'Q:w', 'Cardinale Est': 'Q3:w', 'Cardinale Sud': 'Q6:w', 'Cardinale Ouest': 'Q9:w', 'Latérale bâbord': 'FL1:r', 'Latérale tribord': 'FL1:g', 'Danger isolé': 'FL2:w', 'Eaux saines': 'ISO:w', 'Marque spéciale': 'FLY:y' };
  ok(Object.entries(EXP).every(([k, v]) => lamps['buoy:' + k][0] === `${v}:pbk-${v.split(':')[0]}`), 'chaque marque clignote au rythme et à la couleur attendus');
  ok(await P.evaluate(() => [...document.querySelectorAll('.pbf[data-id^="buoy:"]')].filter(a => a.querySelector('[data-r]')).every(a => a.querySelector('.pbrh') && a.querySelector('.pbrh').textContent.length > 8)), 'le rythme est aussi écrit en toutes lettres');
  await P.emulateMedia({ reducedMotion: 'reduce' });
  ok(await P.evaluate(() => getComputedStyle(document.querySelector('[data-r]')).animationName === 'none'), 'animations réduites : feu fixe, rythme écrit');
  await P.emulateMedia({ reducedMotion: 'no-preference' });
  /* lot 3 : secteurs (règle 21) et composition des feux (règles 23 à 30) */
  const sec = await P.evaluate(() => Object.fromEntries(Object.entries(PBSEC).map(([k, v]) => [k, v[1] - v[0]])));
  ok(sec.m === 225 && sec.s === 112.5 && sec.p === 112.5 && sec.st === 135 && sec.a === 360, 'secteurs 225°, 112,5°, 112,5°, 135°, 360°');
  const seen = await P.evaluate(() => { const L = [['m', 'w'], ['p', 'r'], ['s', 'g'], ['st', 'w']]; return [0, 90, 180].map(v => pbSeen(L, v).map(l => l[0]).join()); });
  ok(seen.join('|') === 'm,p,s|m,s|st', 'de face, côté tribord, arrière : les bons feux');
  await P.evaluate(() => openHelp('ref', 'light'));
  const nb = await P.evaluate(() => Object.fromEntries(PB.light.filter(f => f.L).map(f => [f.id.slice(6), [0, 90, 180].reduce((n, v) => { const d = document.createElement('div'); d.innerHTML = f.svg(v); return n + d.querySelectorAll('[data-l] text.pbLs').length; }, 0)])));
  ok(nb['Voilier en route'] === 4 && nb['Au mouillage'] === 3 && nb['remorquage'] === 9, 'voilier, mouillage, remorquage : nombre de feux vus sous les trois angles');
  for (const lang of ['fr', 'nl', 'en', 'de', 'es']) for (const theme of ['day', 'night', 'red']) {
    const bad = await P.evaluate(([lang, theme]) => {
      I18N.lang = lang; document.documentElement.dataset.theme = theme; const out = [];
      for (const r of Object.keys(PB)) {
        openHelp('ref', r); const pb = document.querySelector('#helpBody .pb');
        if (!pb || pb.querySelectorAll('.pbf[data-id]').length !== PB[r].length) out.push(r + ' fiches');
        if (/undefined|NaN|\[object/.test(pb.innerHTML)) out.push(r + ' texte manquant');
        if (document.documentElement.scrollWidth > innerWidth) out.push(r + ' débordement liste');
        for (const a of pb.querySelectorAll('.pbf[data-id]')) {
          pbShow(a); if (a.scrollWidth > a.clientWidth + 1) out.push(a.dataset.id + ' débordement');
          const x = a.querySelector('.pbx').getBoundingClientRect(); if (x.width < 44 || x.height < 44) out.push(a.dataset.id + ' cible');
          if (theme === 'red' && a.querySelector('.pbred') && getComputedStyle(a.querySelector('.pbred')).display === 'none') out.push(a.dataset.id + ' couleurs en lettres');
        }
        pbClose();
      }
      return out;
    }, [lang, theme]);
    ok(!bad.length, `${lang} ${theme} 360 px : ${bad.join(', ') || 'rien à signaler'}`);
  }
  await P.evaluate(() => { I18N.lang = 'fr'; document.documentElement.dataset.theme = 'day'; openHelp('ref', 'dis'); });
  await P.click('[data-pbo="dis:fumee"]'); await pause(200);
  ok(await P.isVisible('.pbf[data-id="dis:fumee"]'), 'une tuile ouvre sa fiche');
  await P.click('.pbf[data-id="dis:fumee"] .hfav'); await P.click('.pbf[data-id="dis:fumee"] .pbx');
  ok(!(await P.isVisible('.pbf[data-id="dis:fumee"]')), 'la croix referme la fiche');
  await P.evaluate(() => { HTAB = 'fav'; renderHelp(); }); await P.click('[data-hk="dis:fumee"]'); await pause(200);
  ok(await P.isVisible('.pbf[data-id="dis:fumee"]'), 'le favori rouvre la fiche');
  await P.keyboard.press('Escape');
  await P.fill('#helpQ', 'fumigène'); await pause(200); await P.click('[data-hk="dis:fumee"]'); await pause(200);
  ok(await P.isVisible('.pbf[data-id="dis:fumee"]'), 'la recherche trouve et ouvre la fiche');
  await P.keyboard.press('Escape');
  await P.click('[data-pbq="dis"]'); await pause(200);
  const good = await P.getAttribute('.pbquiz', 'data-good'); await P.click(`[data-pba="${good}"]`);
  ok(/1 \/ 1/.test(await P.textContent('.pbqr')), 'Me tester : bonne réponse comptée');
  await P.keyboard.press('Escape');
  await P.click('[data-pbo="dis:mayday"]'); await P.click('.pbf[data-id="dis:mayday"] [data-vhfopen]'); await pause(400);
  ok(await P.evaluate(() => document.querySelector('#v-vhf').classList.contains('on')), 'le bouton ouvre le message VHF');
  /* chaque fiche de feux montre exactement les feux de sa table, sous les trois angles */
  const feux = await P.evaluate(() => PB.light.filter(f => f.L).map(f => {
    let faux = '';
    for (const v of [0, 90, 180]) { const d = document.createElement('div'); d.innerHTML = f.svg(v);
      const vu = [...d.querySelectorAll('[data-l]')].map(g => g.dataset.l).sort(), du = pbSeen(f.L, v).map(([k, c, h]) => [k, c, h, v].join()).sort();
      const coul = [...d.querySelectorAll('[data-l]')].every(g => g.querySelector('circle').classList.contains('pc-' + g.dataset.l.split(',')[1]));
      if (vu.join(';') !== du.join(';') || !coul) faux = f.id + ' ' + v; }
    return faux; }));
  ok(feux.length === 14, `${feux.length} fiches de feux contrôlées`);
  ok(feux.every(x => !x), 'feux affichés = feux de la table (couleur, secteur, hauteur, vue) ' + feux.filter(Boolean).join(', '));
  /* règle 24 (e) : le remorqué montre feux de côté et feu de poupe selon le point de vue */
  const lt = await P.evaluate(() => { const f = PB.light.find(f => f.id === 'light:remorquage'); return [0, 90, 180, 270].map(v => { const d = document.createElement('div'); d.innerHTML = f.svg(v); return [...d.querySelectorAll('[data-lt]')].map(g => g.dataset.lt.split(',')[0]).sort().join(); }); });
  ok(lt.join('|') === 'p,s|s|st|p', 'remorqué : feux de côté et de poupe ' + lt.join('|'));
  /* lot 6 : les exemples se recalculent ; les règles empiriques portent leur limite */
  await P.evaluate(() => openHelp('ref', 'maree'));
  const out = async id => (await P.textContent(`.pbf[data-id="maree:${id}"] .pbout`)).replace(/\s+/g, ' ');
  const out2 = async id => (await P.textContent(`.pbf[data-id="rep:${id}"] .pbout`)).replace(/\s+/g, ' ');
  await P.click('[data-pbo="maree:douziemes"]'); await P.fill('.pbf.on [data-pbc="bm"]', '0'); await P.fill('.pbf.on [data-pbc="pm"]', '12');
  ok(/\+1 h1\/121 m/.test(await out('douziemes')) && /\+3 h3\/126 m/.test(await out('douziemes')) && /\+6 h1\/1212 m/.test(await out('douziemes')), 'douzièmes recalculés');
  await P.keyboard.press('Escape'); await P.click('[data-pbo="maree:pied"]'); await P.fill('.pbf.on [data-pbc="sonde"]', '-1'); await P.fill('.pbf.on [data-pbc="h"]', '4'); await P.fill('.pbf.on [data-pbc="te"]', '2');
  ok(/= 3 m/.test(await out('pied')) && /= 1 m/.test(await out('pied')), 'pied de pilote recalculé, sonde découvrante comprise');
  await P.fill('.pbf.on [data-pbc="h"]', ''); ok((await out('pied')).trim() === '', 'champ vide : aucun résultat inventé');
  await P.keyboard.press('Escape'); await P.click('[data-pbo="maree:triangle"]'); await P.fill('.pbf.on [data-pbc="nav"]', '4'); await P.fill('.pbf.on [data-pbc="courant"]', '3'); await P.fill('.pbf.on [data-pbc="ang"]', '90');
  ok(/5 nd/.test(await out('triangle')) && /36,87°/.test(await out('triangle')), 'triangle des vitesses : 4 et 3 à angle droit donnent 5');
  await P.keyboard.press('Escape');
  ok(await P.evaluate(() => ['douziemes', 'pied', 'courant', 'tiers'].every(k => PB.maree.find(f => f.id === 'maree:' + k).p.some(t => t[0].startsWith('Limite')))), 'règles empiriques : limite écrite');
  await P.evaluate(() => openHelp('ref', 'rep'));
  await P.click('[data-pbo="rep:phare"]'); ok(/18,72 M/.test(await out2('phare')), 'phare 49 m, œil 4 m : 18,72 milles');
  await P.keyboard.press('Escape'); await P.click('[data-pbo="rep:conversions"]'); await P.fill('.pbf.on [data-pbc="kn"]', '10'); ok(/18,52 km\/h = 5,14 m\/s/.test(await out2('conversions')), 'conversions recalculées');
  await P.keyboard.press('Escape');
  /* le voilier dans l'eau, l'amure, la gîte et la flèche du vent racontent la même chose */
  const sea = await P.evaluate(() => {
    const d = document.createElement('div'), res = { bad: [], beau: [], boats: 0, plans: 0 };
    const PLAN = { 'wind:apparent': 0, 'wind:rafales': 315, 'wind:pointe': 0 };
    for (const rub in PB) for (const f of PB[rub]) {
      d.innerHTML = f.svg();
      const boats = [...d.querySelectorAll('.pb-boat')], arrow = d.querySelector('.pb-wind'), scenes = [...d.querySelectorAll('.pbsc[data-tack]')];
      res.boats += boats.length + scenes.length;
      /* voilier des scènes marines (canevas) : mêmes règles, vérifiées sur la géométrie du dessin */
      for (const b of scenes) {
        const tack = +b.dataset.tack, sp = JSON.parse(b.dataset.scene), g = PBSC.probe(sp), heel = +b.dataset.heel;
        const mid = g.waterline.reduce((a, p) => a + p[1], 0) / g.waterline.length;
        if (!(g.waterline.length > 10 && g.hullLow[1] > Math.min(...g.waterline.map(p => p[1])) && g.deck[1] < mid)) res.bad.push(f.id + ' : coque non coupée à la flottaison');
        if (!(heel >= 0 && heel <= .45 && Math.abs(g.heel) <= .45)) res.bad.push(f.id + ' : gîte ' + heel);
        if (heel > .03 && Math.sign(g.heel) !== tack) res.bad.push(f.id + ' : gîte du côté du vent');
        if (Math.sign(g.boomZ) !== tack) res.bad.push(f.id + ' : voiles du mauvais côté');
        if (arrow) { const n = arrow.getAttribute('d').match(/-?[\d.]+/g).map(Number), end = /H-?[\d.]+$/.test(arrow.getAttribute('d')) ? n[2] : n[n.length - 2];
          if (tack !== (end < n[0] ? -1 : 1)) res.bad.push(f.id + ' : amure contraire à la flèche du vent'); }
        else if (tack !== -1) res.bad.push(f.id + ' : tribord amures attendu par défaut');
      }
      for (const b of boats) {
        const tack = +b.dataset.tack, heel = +b.dataset.heel;
        if (!b.querySelector('clipPath') || !b.querySelector('[clip-path]')) res.bad.push(f.id + ' : coque non coupée à la flottaison');
        if (!(heel >= 0 && heel <= .45)) res.bad.push(f.id + ' : gîte ' + heel);
        const mirrored = /scale\(-/.test(b.firstElementChild.getAttribute('transform'));
        if (mirrored !== (tack === 1)) res.bad.push(f.id + ' : dessin et amure différents');
        if (arrow) { const n = arrow.getAttribute('d').match(/-?[\d.]+/g).map(Number), end = /H-?[\d.]+$/.test(arrow.getAttribute('d')) ? n[2] : n[n.length - 2];
          if (tack !== (end < n[0] ? -1 : 1)) res.bad.push(f.id + ' : amure contraire à la flèche du vent'); }
        else if (tack !== -1) res.bad.push(f.id + ' : tribord amures attendu par défaut');
      }
      const wf = PLAN[f.id] ?? (/^rule:Règle 12 /.test(f.id) ? 0 : null);
      if (wf != null) for (const p of d.querySelectorAll('.pb-plan[data-type=sail]')) {
        const rel = (wf - p.dataset.hd + 720) % 360; res.plans++;
        if (rel < 15 || rel > 345) res.bad.push(f.id + ' : voilier face au vent');
        else if (rel < 165 && +p.dataset.tack !== -1 || rel > 195 && +p.dataset.tack !== 1) res.bad.push(f.id + ' : voiles du mauvais côté (' + rel + ')');
      }
      const m = f.id.match(/^wind:b(\d+)$/); if (m) res.beau[+m[1]] = [+scenes[0].dataset.heel, +scenes[0].dataset.sail, +scenes[0].dataset.tack];
    }
    return res;
  });
  ok(sea.boats > 30 && sea.plans >= 6 && !sea.bad.length, 'voilier : flottaison, amure, gîte et vent cohérents ' + sea.boats + '/' + sea.plans + ' ' + sea.bad.join(' ; '));
  ok(sea.beau.length === 13 && sea.beau[0][0] === 0 && sea.beau.every((v, i) => !i || v[0] > sea.beau[i - 1][0] && v[1] <= sea.beau[i - 1][1]) && sea.beau.every(v => v[2] === -1), 'Beaufort : droit par calme, gîte croissante, toile décroissante, tribord amures');
  /* scène marine : un seul contexte WebGL, une seule fiche animée, arrêt de l'animation, repli 2D */
  const scene = async (force) => {
    const Q = await T.start({ vp: { width: 390, height: 844 } }), q = Q.P;
    await q.evaluate(force => { const G = HTMLCanvasElement.prototype.getContext; window.__gl = new Set();
      HTMLCanvasElement.prototype.getContext = function (type, o) { if (/webgl/.test(type)) { if (force === 'sans') return null; window.__gl.add(this); } return G.call(this, type, o); };
      if (force === 'gl') window.__forceGL = true; }, force);
    ok(await q.evaluate(() => PBSC.stats.renders === 0 && PBSC.stats.mode === ''), force + ' : rien n’est créé au démarrage');
    await q.evaluate(() => openHelp('ref', 'wind')); await pause(4000);
    ok(await q.evaluate(() => PBSC.stats.renders >= 4 && [...document.querySelectorAll('.pbt .pbsc[data-ok]')].length >= 4), force + ' : les vignettes visibles sont dessinées');
    await q.click('[data-pbo="wind:b5"]'); await pause(1500);
    /* machine chargée : on attend que la file des vignettes soit vide avant de compter */
    if (force === 'gl') await q.waitForFunction(() => PBSC.running(), null, { timeout: 60000 }).catch(() => {});
    if (force === 'sans') for (let i = 0, p = -1; i < 40; i++) { const n = await q.evaluate(() => PBSC.stats.renders); if (n === p) break; p = n; await pause(1500); }
    /* l'image suivante vient après trois fois le temps de la précédente : sous charge, on attend la condition, pas un délai */
    const n0 = await q.evaluate(() => PBSC.stats.renders);
    if (force === 'gl') ok(await q.waitForFunction(n0 => PBSC.running() && PBSC.stats.renders > n0 + 1, n0, { timeout: 60000, polling: 100 }).then(() => true, () => false), 'gl : la fiche ouverte s’anime');
    else ok(await q.evaluate(n0 => !PBSC.running() && PBSC.stats.renders === n0 && !!document.querySelector('.pbf.on .pbsc[data-ok]'), n0), 'sans WebGL : image fixe, aucun calcul en boucle');
    const pix = await q.evaluate(() => { const c = document.querySelector('.pbf.on .pbsc canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let dark = 0; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] < 12) dark++; return dark / (d.length / 4); });
    ok(pix < .02, force + ' : pas de carré noir');
    const gl = await q.evaluate(() => ({ n: window.__gl.size, mode: PBSC.stats.mode }));
    if (force === 'gl') ok(gl.mode === 'webgl' && gl.n === 1, 'un seul contexte WebGL pour toutes les vignettes');
    if (force === 'sans') ok(gl.mode === '2d' && gl.n === 0, 'sans WebGL : repli sur le canevas 2D');
    await q.click('.pbf.on .pbx'); await pause(600);
    const n1 = await q.evaluate(() => PBSC.stats.renders); await pause(1200);
    ok(await q.evaluate(n1 => !PBSC.running() && PBSC.stats.renders === n1, n1), force + ' : fiche fermée, plus aucun rendu');
    await q.emulateMedia({ reducedMotion: 'reduce' }); await q.click('[data-pbo="wind:b6"]'); await pause(2500);
    const n2 = await q.evaluate(() => PBSC.stats.renders); await pause(1200);
    ok(await q.evaluate(n2 => !PBSC.running() && PBSC.stats.renders === n2 && !!document.querySelector('.pbf.on .pbsc[data-ok]'), n2), force + ' : animations réduites, image fixe');
    ok(!Q.errs.length, force + ' : aucune erreur JS ' + Q.errs.join(' | ')); await Q.stop();
  };
  await scene('sans'); await scene('gl');
  /* signaux sonores : la suite jouée par chaque fiche = la suite de la table (nombre, ordre, durées), et rien sans appui */
  const SONS = { man: 'b1 l5', m0: 'b1', m1: 'b1 b1', m2: 'b1 b1 b1', m3: 'b1 b1 b1 b1 b1', m4: 'l5 l5 b1', m5: 'l5 l5 b1 b1', m6: 'l5 b1 l5 b1', m7: 'l5', fog: 'l5 b1 b1', f0: 'l5', f1: 'l5 l5', f2: 'l5 b1 b1', f3: 'l5 b1 b1 b1', f4: 'c5', f5: 's1 s1 s1 c5 s1 s1 s1', f6: 'b1 l5 b1', f7: 'c5 g5' };
  await P.evaluate(() => { pbClose(); openHelp('ref', 'snd'); }); await pause(300);
  ok(await P.evaluate(() => PBSON.a === null && !PBSON.btn), 'sons : rien n’est créé ni joué sans appui');
  const joue = {};
  for (const k of Object.keys(SONS)) {
    await P.evaluate(k => { pbClose(); pbShow(document.querySelector(`.pbf[data-id="snd:${k}"]`)); }, k);
    await P.click('.pbf.on [data-pbson]');
    joue[k] = await P.evaluate(() => PBSON.log.map(l => l[0] + l[1]).join(' ') + (document.querySelectorAll('.pbf.on [data-son]').length === PBSON.log.length ? '' : ' (pavés)'));
  }
  const faux = Object.keys(SONS).filter(k => joue[k] !== SONS[k]);
  ok(!faux.length, 'sons : dix-huit suites jouées conformes à la table ' + faux.map(k => k + '=' + joue[k]).join(', '));
  await P.click('.pbf.on [data-pbx]'); ok(await P.evaluate(() => !PBSON.btn), 'sons : la fiche fermée se tait');
  await P.click('button.pbqb[data-pbear]'); await P.click('.pbf.on [data-pbea]');
  ok(/\/ 1$/.test(await P.textContent('.pbf.on .pbqr')), 'à l’oreille : un son, quatre sens, score de séance');
  await P.click('.pbf.on button[data-pbear]');
  ok(await P.locator('.pbf.on [data-pbson]').count() === 3 && await P.locator('.pbf.on .pbstrip:visible').count() === 0, 'à l’oreille : un sens, trois sons à écouter');
  await P.evaluate(() => pbClose());
  /* mer et avis : la voilure dessinée diminue avec la force, à sec de toile à partir de 10 */
  ok(await P.evaluate(() => ['mer', 'avis'].every(k => pbClasses(k).every((c, i) => { const o = pbClScene(k, i)[0], v = o.objets[0].voilure; return v === PBSAIL[o.force] && (o.force < 10 || v === 0); }))), 'mer et avis : voilure réduite avec la force, comme les fiches Beaufort');
  await P.setViewportSize({ width: 1280, height: 800 });
  await P.evaluate(() => openHelp('ref', 'dis')); await pause(300);
  ok(await P.evaluate(() => document.documentElement.scrollHeight <= innerHeight && document.querySelector('.pbf.on').getBoundingClientRect().left > document.querySelector('.pbl').getBoundingClientRect().left), 'écran large : liste à gauche, fiche à droite, page sans défilement');
  ok(!S.errs.length, 'aucune erreur JS : ' + S.errs.join(' | '));
  console.log(T.count() + ' vérifications OK'); await S.stop();
})().catch(e => { console.error(e.message); process.exit(1); });
