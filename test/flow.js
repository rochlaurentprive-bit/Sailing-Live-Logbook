'use strict';
/* Synoptique des flux d'énergie (onglet Énergie › Direct) : sens et animation des flux, états, mouvement réduit, pas de reconstruction, mise en page. */
const { chromium } = require('playwright'), assert = require('assert'), http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '..', 'www'); const pause = ms => new Promise(r => setTimeout(r, ms));
let n = 0; const ok = m => { n++; console.log('  ✓ ' + m); };
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(WWW, q.url === '/' ? 'index.html' : q.url.split('?')[0]); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('Content-Type', f.endsWith('.html') ? 'text/html' : 'application/octet-stream'); r.end(fs.readFileSync(f)); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const U = 'http://127.0.0.1:' + srv.address().port + '/';
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const mk = async (o = {}) => {
    const c = await b.newContext({ viewport: { width: o.w || 390, height: o.h || 844 }, serviceWorkers: 'block', reducedMotion: o.rm ? 'reduce' : 'no-preference' });
    await c.addInitScript(`localStorage.setItem('cfg',${JSON.stringify(JSON.stringify(Object.assign({ src: 'demo', demoSpeed: 1, lang: 'fr' }, o.cfg || {})))});localStorage.setItem('ackResp','1');localStorage.setItem('piInit','1');localStorage.setItem('theme','${o.theme || 'night'}');`);
    const P = await c.newPage(); P.errs = []; P.on('pageerror', e => P.errs.push(e.message)); await P.goto(U); await pause(1800);
    await P.evaluate(() => go('energy')); await pause(400); return P;
  };
  const feed = (P, o) => P.evaluate(o => {   // fige la démo et pose des mesures connues
    clearInterval(simT); const t = NOW(); D.bats = {}; D.sol = {}; D.sys = {};
    if (o.bat) D.bats.house = Object.assign({ t }, o.bat); if (o.sol != null) D.sol.m = { w: o.sol, t };
    const s = { t }; ['consumption', 'solar', 'shore', 'alternator', 'acLoad'].forEach(k => { if (o[k] != null) s[k] = o[k]; }); if (Object.keys(s).length > 1) D.sys = s; enLive();
  }, o);
  const st = P => P.evaluate(() => {
    const on = [...document.querySelectorAll('#enSvg .enw.on')].map(g => g.id.slice(2)).sort();
    const run = id => document.getAnimations().filter(a => a.playState === 'running' && a.animationName === 'enFlow' && document.getElementById('w_' + id).contains(a.effect.target)).length;
    const anyFlowAnim = document.getAnimations().filter(a => a.animationName === 'enFlow').length;
    const nodes = [...document.querySelectorAll('#enSvg .enN.on')].map(g => g.id.slice(2)).sort();
    return { on, nodes, anyFlowAnim, run: ['sm', 'mb'].map(run), bat: document.getElementById('n_bat').getAttribute('class'), net: document.getElementById('enNet').className, bN: document.getElementById('bN').textContent, soc: document.getElementById('v_soc').textContent, bv: document.getElementById('v_bv').textContent, bi: document.getElementById('v_bi').textContent, val: id => 0,
      vals: Object.fromEntries(['sol', 'shore', 'alt', 'l12', 'l230'].map(k => [k, document.getElementById('v_' + k).textContent])) };
  });

  console.log('Charge solaire seule');
  let P = await mk();
  assert(await P.evaluate(() => !!document.getElementById('enSvg') && !!document.getElementById('enFl'))); ok('le synoptique est affiché');
  await feed(P, { bat: { soc: 80, v: 13.2, i: 5 }, sol: 200, consumption: 30, acLoad: 0 }); await pause(1500);
  let s = await st(P);
  assert.deepStrictEqual(s.on, ['bl', 'mb', 'sm']); ok('seules les branches solaire et conso 12 V sont actives : ' + s.on);
  assert.deepStrictEqual(s.run, [2, 2]); ok('le flux solaire est animé (animation CSS en cours)');
  assert(s.bat.includes('chg')); assert(s.net.split(' ').includes('p') && s.bN.startsWith('+')); ok('batterie en charge, solde positif ' + s.bN);
  assert.strictEqual(s.vals.sol, '200 W'); assert.strictEqual(s.soc, '80%'); ok('valeurs : ' + JSON.stringify(s.vals) + ' ' + s.soc);
  const anims = await P.evaluate(() => ['sc', 'cb', 'ab', 'bi'].map(id => getComputedStyle(document.querySelector('#w_' + id + ' .pa')).display)); assert(anims.every(d => d === 'none')); ok('branches inertes : aucune animation (affichage retiré)');

  console.log('Mise à jour sans reconstruction');
  await P.evaluate(() => { const e = document.getElementById('enSvg'); e.__mark = 1; document.getElementById('n_bat').__mark = 1; });
  await feed(P, { bat: { soc: 81, v: 13.3, i: 7 }, sol: 260, consumption: 40, acLoad: 0 }); await pause(900);
  assert(await P.evaluate(() => document.getElementById('enSvg').__mark === 1 && document.getElementById('n_bat').__mark === 1)); ok('le nœud SVG est conservé');
  assert.strictEqual((await st(P)).vals.sol, '260 W'); ok('valeurs mises à jour (interpolation terminée)');

  console.log('Décharge de nuit');
  await feed(P, { bat: { soc: 62, v: 12.6, i: -7 }, sol: 0, consumption: 90, acLoad: 0 }); await pause(1500);
  s = await st(P);
  assert.deepStrictEqual(s.on, ['bl']); assert(s.bat.includes('dis') && !s.bat.includes('chg')); assert(s.net.split(' ').includes('n') && s.bN.startsWith('−')); ok('seul le flux batterie → conso 12 V, batterie en décharge, solde ' + s.bN);
  assert.strictEqual(s.anyFlowAnim, 2); ok('une seule conduite animée (2 calques) ; aucune source');
  const dir = await P.evaluate(() => getComputedStyle(document.querySelector('#n_bat .ba')).transform); assert(dir !== 'none'); ok('flèche de décharge inversée');

  console.log('Quai + chargeur');
  await feed(P, { bat: { soc: 70, v: 13.8, i: 25 }, sol: 0, shore: 1400, consumption: 120, acLoad: 180, alternator: 0 }); await pause(1500);
  s = await st(P);
  assert.deepStrictEqual(s.on, ['bi', 'bl', 'cb', 'sc']); assert(s.nodes.includes('shore') && s.nodes.includes('chg') && !s.nodes.includes('sol')); ok('quai, chargeur et conso 230 V actifs : ' + s.on);
  assert.strictEqual(s.vals.shore, '1.4 kW'); ok('kW au-delà de 999 W : ' + s.vals.shore);
  assert.strictEqual(await P.evaluate(() => document.getElementById('enLeg').textContent.replace(/\s+/g, ' ').trim()), 'Quai 100 %'); ok('part des sources : Quai 100 %');

  console.log('Valeurs absentes');
  await feed(P, {}); await pause(800);
  s = await st(P);
  assert.deepStrictEqual(s.on, []); assert.strictEqual(s.anyFlowAnim, 0); ok('aucun flux, aucune animation de flux');
  assert.strictEqual(s.soc, '--'); assert.strictEqual(s.bv, '-- V'); assert.strictEqual(s.bi, '-- A'); assert(Object.values(s.vals).every(v => v === '--')); assert.strictEqual(s.bN, '--'); ok('tout reste « -- »');
  assert(await P.evaluate(() => document.getAnimations().filter(a => a.animationName === 'enUp' || a.animationName === 'enDn' || a.animationName === 'enPulse').length === 0)); ok('ni chevrons ni pulsation de batterie');

  console.log('Seuils d\'alerte');
  await feed(P, { bat: { soc: 14, v: 11.9, i: -12 }, consumption: 160 }); await pause(600);
  assert((await st(P)).bat.split(' ').includes('bd')); const fill = await P.evaluate(() => getComputedStyle(document.querySelector('#n_bat .lvf.wv1')).fill); assert(/enGbd/.test(fill)); ok('SOC 14 % : niveau en dégradé d\'alerte');
  await feed(P, { bat: { soc: 40, v: 12.3, i: -3 }, consumption: 60 }); await pause(400); assert((await st(P)).bat.split(' ').includes('wn')); ok('SOC 40 % : ambre');
  await feed(P, { bat: { soc: 90, v: 13.3, i: 1 }, consumption: 60 }); await pause(400); assert((await st(P)).bat.split(' ').includes('ok')); ok('SOC 90 % : vert');
  await feed(P, { bat: { soc: 60, v: 12.7, i: -5, tr: 30 }, consumption: 60 }); await pause(900);
  assert(await P.evaluate(() => !document.getElementById('n_aut').classList.contains('hid') && /^\d/.test(document.getElementById('v_aut').textContent))); ok('autonomie affichée quand elle est calculée : ' + await P.evaluate(() => document.getElementById('v_aut').textContent));
  await feed(P, { bat: { soc: 60, v: 12.7, i: 3 }, consumption: 60 }); await pause(400); assert(await P.evaluate(() => document.getElementById('n_aut').classList.contains('hid'))); ok('autonomie masquée sinon (rien d\'inventé)');

  console.log('Pause et focus');
  await P.evaluate(() => go('live')); await pause(300);
  assert.strictEqual(await P.evaluate(() => document.getAnimations().filter(a => document.getElementById('enSvg').contains(a.effect.target) && a.playState === 'running').length), 0); ok('onglet Énergie masqué : aucune animation du schéma ne tourne');
  await P.evaluate(() => go('energy')); await pause(300);
  await P.evaluate(() => { document.getElementById('n_sol').focus({ focusVisible: true }); });
  await pause(900); const fo = await P.evaluate(() => { const r = document.querySelector('#n_sol .nring'), c = getComputedStyle(r); return [c.opacity, c.stroke]; }); assert.strictEqual(fo[0], '1'); ok('focus clavier visible sur un nœud (' + fo[1] + ')');
  await P.evaluate(() => Object.defineProperty(document, 'hidden', { configurable: true, get: () => true })); await P.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  assert(await P.evaluate(() => document.getElementById('enFl').classList.contains('pz') && document.getAnimations().filter(a => a.animationName === 'enFlow' && a.playState === 'running').length === 0)); ok('page cachée : animations en pause');

  console.log('Contenu');
  const html = await P.evaluate(() => document.getElementById('enFl').outerHTML); assert(!/\p{Extended_Pictographic}/u.test(html)); ok('aucun émoji dans le synoptique');
  assert(await P.evaluate(() => document.querySelectorAll('#enSvg .enN').length === 8 && !!document.getElementById('n_shunt'))); ok('nœuds : 8 + batterie + Σ');
  const tgt = await P.evaluate(() => [...document.querySelectorAll('#enSvg .enN,#enSvg .enS')].map(g => { const r = (g.querySelector('.enb') || g.querySelector('.sh0')).getBoundingClientRect(); return Math.min(r.width, r.height) }));
  assert(tgt.filter(v => v > 0).every(v => v >= 44), tgt.join()); ok('cibles tactiles ≥ 44 px (' + Math.round(Math.min(...tgt.filter(v => v > 0))) + ' px mini)');
  assert.deepStrictEqual(P.errs, []); ok('aucune erreur JavaScript'); await P.context().close();

  console.log('Mise en page 390 × 844 : relief nuit / jour / rouge, classique');
  for (const [th, look] of [['night', 'relief'], ['day', 'relief'], ['red', 'relief'], ['night', 'classic']]) {
    P = await mk({ theme: th, cfg: { look } }); await feed(P, { bat: { soc: 86, v: 13.12, i: 3.1 }, sol: 1250, shore: 0, consumption: 64, acLoad: 0, alternator: 0 }); await pause(1200);
    const L = await P.evaluate(() => {
      const sv = document.getElementById('enSvg'), k = sv.getScreenCTM().a, card = document.getElementById('enFl').parentNode.getBoundingClientRect(), bad = [];
      sv.querySelectorAll('text,tspan').forEach(t => { const fs = parseFloat(getComputedStyle(t).fontSize) * k; if (t.textContent.trim() && fs < 10.9) bad.push(t.textContent + ' ' + fs.toFixed(1)); });
      document.querySelectorAll('.enBil *').forEach(e => { if (e.children.length === 0 && e.textContent.trim() && parseFloat(getComputedStyle(e).fontSize) < 11) bad.push(e.textContent); });
      const out = []; sv.querySelectorAll('.enN .lab').forEach(t => { const bb = t.getBoundingClientRect(), nb = t.parentNode.querySelector('.enb').getBoundingClientRect(); if (bb.left < nb.left - .5 || bb.right > nb.right + .5) out.push(t.textContent) });
      const eb = document.querySelector('.enBil').getBoundingClientRect();
      return { bad, out, hs: document.documentElement.scrollWidth - document.documentElement.clientWidth, cardOk: eb.right <= card.right + .5 && eb.left >= card.left - .5, w: Math.round(sv.getBoundingClientRect().width) };
    });
    assert.deepStrictEqual(L.bad, []); assert.deepStrictEqual(L.out, []); assert(L.hs <= 0 && L.cardOk); ok(`${th}/${look} : texte ≥ 11 px, libellés dans leur cartouche, pas de débordement (svg ${L.w} px)`);
    assert.deepStrictEqual(P.errs, []); await P.context().close();
  }

  console.log('Libellés dans les 5 langues');
  for (const lang of ['nl', 'en', 'de', 'es']) {
    P = await mk({ cfg: { lang } }); await feed(P, { bat: { soc: 86, v: 13.12, i: 3.1 }, sol: 100, consumption: 64 }); await pause(1500);
    const out = await P.evaluate(() => [...document.querySelectorAll('#enSvg .enN .lab')].map(t => { const bb = t.getBoundingClientRect(), nb = t.parentNode.querySelector('.enb').getBoundingClientRect(); return (bb.left < nb.left - .5 || bb.right > nb.right + .5) ? t.textContent : null }).filter(Boolean));
    assert.deepStrictEqual(out, []); const t = await P.evaluate(() => document.getElementById('bNc').textContent); assert(!/batterie$/.test(t) || lang === 'xx'); ok(lang + ' : libellés contenus (« ' + t + ' »)');
    await P.context().close();
  }

  console.log('Bureau 1440 × 900');
  P = await mk({ w: 1440, h: 900, theme: 'day' }); await feed(P, { bat: { soc: 64, v: 13.6, i: 22.5 }, sol: 60, shore: 1400, consumption: 150, acLoad: 180 }); await pause(1500);
  const D1 = await P.evaluate(() => { const e = document.scrollingElement, sv = document.getElementById('enSvg').getBoundingClientRect(), bil = document.querySelector('.enBil').getBoundingClientRect(), c = document.getElementById('enFl').parentNode.getBoundingClientRect(); return { v: e.scrollHeight - e.clientHeight, h: e.scrollWidth - e.clientWidth, inside: bil.bottom <= c.bottom + .5 && sv.top >= c.top - .5, w: Math.round(sv.width), hh: Math.round(sv.height) } });
  assert(D1.v <= 0 && D1.h <= 0 && D1.inside, JSON.stringify(D1)); ok('aucun défilement de page, schéma contenu dans sa carte (' + D1.w + ' × ' + D1.hh + ')');
  assert.deepStrictEqual(P.errs, []); await P.context().close();

  console.log('Mouvement réduit');
  P = await mk({ rm: true }); await feed(P, { bat: { soc: 80, v: 13.2, i: 5 }, sol: 200, consumption: 30 }); await pause(1200);
  const R = await P.evaluate(() => ({ st: document.getElementById('enFl').classList.contains('st'), anims: document.getAnimations().filter(a => a.playState === 'running' && document.getElementById('enSvg').contains(a.effect.target)).length, ch: getComputedStyle(document.querySelector('#w_sm .enCh')).display, n: document.querySelectorAll('#w_sm .enCh path').length, hide: getComputedStyle(document.querySelector('#w_sm .ph')).display }));
  assert(R.st && R.anims === 0 && R.ch !== 'none' && R.n >= 1 && R.hide === 'none', JSON.stringify(R)); ok('flux statiques, sens indiqué par ' + R.n + ' chevron(s) : ' + JSON.stringify(R));
  assert.deepStrictEqual(P.errs, []); await P.context().close();

  console.log('Mode éco');
  P = await mk({ cfg: { fluid: 'eco' } }); await feed(P, { bat: { soc: 80, v: 13.2, i: 5 }, sol: 200, consumption: 30 }); await pause(1200);
  const E = await P.evaluate(() => ({ eco: document.getElementById('enFl').classList.contains('eco'), names: [...new Set(document.getAnimations().filter(a => a.animationName && document.getElementById('enSvg').contains(a.effect.target)).map(a => a.animationName))], ease: getComputedStyle(document.querySelector('#w_sm .pa')).animationTimingFunction, intro: document.getElementById('enFl').classList.contains('intro') }));
  assert(E.eco && E.names.length === 1 && E.names[0] === 'enFlow' && /steps/.test(E.ease) && !E.intro, JSON.stringify(E)); ok('éco : flux à pas réduits, ni vague ni pulsation ni entrée en scène : ' + JSON.stringify(E.names));
  await P.context().close();

  console.log('Entrée en scène (une seule fois)');
  P = await mk(); const i1 = await P.evaluate(() => document.getElementById('enFl').classList.contains('intro')); await pause(2600);
  const i2 = await P.evaluate(() => document.getElementById('enFl').classList.contains('intro')); await P.evaluate(() => { EN.sub = 'ana'; renderEnergy(); }); await pause(300); await P.evaluate(() => { EN.sub = 'live'; renderEnergy(); }); await pause(200);
  const i3 = await P.evaluate(() => document.getElementById('enFl').classList.contains('intro')); assert(i1 && !i2 && !i3, [i1, i2, i3].join()); ok('jouée à la première ouverture seulement'); await P.context().close();

  await b.close(); srv.close(); console.log(`${n} vérifications réussies`); console.log('OK flow');
})().catch(e => { console.error(e); process.exit(1); });
