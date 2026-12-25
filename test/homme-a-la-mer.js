'use strict';
/* Homme à la mer : rubrique, contenu (sources, statut, cinq langues), scénarios des animations, lecteur, liens, 360 px. */
const T = require('./_dh.js'); const { ok, pause } = T;
(async () => {
  const S = await T.start({ vp: { width: 360, height: 780 } }); const P = S.P;
  const errs = []; P.on('pageerror', e => errs.push(e.message));
  const info = await P.evaluate(() => PB.mob.map(f => ({ id: f.id, st: f.rv || 0, src: X(f.src).split(';').length,
    tx: [f.t, ...f.p].every(t => t.length === 5 && t.every(s => s && s.trim())) })));
  ok(info.length === 12, '12 fiches');
  ok(info.every(f => f.tx), 'titres et paragraphes en cinq langues');
  ok(info.every(f => f.st === 0 && f.src >= 2), 'chaque fiche : au moins deux sources, « pas encore relue »');
  ok(await P.evaluate(() => Object.values(MOBA).every(a => a.st.every(s => s.t && s.t.length === 5 && s.t.every(x => x && x.trim())))), 'étapes en cinq langues');
  ok(await P.evaluate(() => [...Object.values(MOBT)].every(v => Array.isArray(v) ? v.length === 5 : Object.values(v).every(w => w.length === 5))), 'libellés en cinq langues');

  /* scénarios : positions continues, caps définis, fin près de la personne, pas d'empannage dans la méthode sans empannage */
  const sc = await P.evaluate(() => Object.fromEntries(Object.keys(MOBA).map(k => {
    const n = MOBA[k].st.length, L = []; for (let p = 0; p <= n + 1e-9; p += .02) L.push(mobAt(k, Math.min(n, p)));
    const d = (a, b) => ((b - a) % 360 + 540) % 360 - 180;
    let jump = 0, turn = 0, gybe = 0, tack = 0;
    for (let i = 1; i < L.length; i++) { jump = Math.max(jump, Math.hypot(L[i].x - L[i - 1].x, L[i].y - L[i - 1].y)); turn = Math.max(turn, Math.abs(d(L[i - 1].hd, L[i].hd)));
      if (L[i].tack !== L[i - 1].tack) { if (Math.cos(L[i].hd * Math.PI / 180) > 0) tack++; else gybe++; } }
    const e = L[L.length - 1];
    return [k, { jump, turn, gybe, tack, end: Math.hypot(e.x - e.man[0], e.y - e.man[1]), fini: L.every(a => [a.x, a.y, a.hd].every(Number.isFinite)) }];
  })));
  for (const [k, r] of Object.entries(sc)) ok(r.fini && r.jump < 2.5 && r.turn < 45 && r.end < 7, `${k} : continu (saut ${r.jump.toFixed(1)} m, rotation ${r.turn.toFixed(0)}°), fin à ${r.end.toFixed(1)} m de la personne`);
  ok(sc.quick.tack >= 1 && sc.quick.gybe === 1, `arrêt rapide : un virement puis un empannage (${sc.quick.tack}/${sc.quick.gybe})`);
  ok(sc.reach.gybe === 0 && sc.reach.tack === 1, `en huit : un virement, aucun empannage (${sc.reach.tack}/${sc.reach.gybe})`);
  ok(sc.cape.gybe === 0 && sc.cape.tack === 1, `cape : un virement (${sc.cape.tack}/${sc.cape.gybe})`);
  ok(await P.evaluate(() => ['motor', 'spi', 'sling'].every(k => MOBA[k].st.some(s => s.e != null))), 'moteur : commande indiquée quand il sert');
  ok(await P.evaluate(() => { const n = MOBA.sling.st.length; const t = mobTow('sling', 3); return mobTow('sling', 1).length === 0 && t.length > 2 && mobTow('sling', n).length === 2; }), 'élingue à la traîne puis ramenée');

  /* rubrique, fiches, lecteur */
  await P.evaluate(() => openHelp('ref', 'mob')); await pause(300);
  ok(await P.locator('#helpSubs [data-rt="mob"]').count() === 1 && await P.locator('#helpBody .pbt').count() === 12, 'onglet et douze tuiles');
  ok(/entraînement/.test(await P.textContent('#helpBody .pbn')), 'rappel en tête de rubrique');
  await P.click('[data-pbo="mob:quick"]'); await pause(300);
  const F = '.pbf[data-id="mob:quick"]';
  await P.click(F + ' .mobCtl [data-mobp="next"]');
  ok(/1 \/ 6/.test(await P.textContent(F + ' output')), 'étape suivante');
  await P.click(F + ' .mobSteps [data-mobp="3"]');
  ok(/3 \/ 6/.test(await P.textContent(F + ' output')) && await P.locator(F + ' .mobSteps li.on [data-mobp="3"]').count() === 1, 'étape choisie');
  ok(await P.isVisible(F + ' .mobLv .mnvLev') && await P.getAttribute(F + ' .mobLv', 'data-pos') === '0', 'manette au point mort');
  await P.click(F + ' .mobCtl [data-mobp="prev"]'); ok(/2 \/ 6/.test(await P.textContent(F + ' output')), 'étape précédente');
  await P.click(F + ' [data-mobp="play"]'); await pause(900);
  const a = await P.evaluate(() => document.querySelector('.pbf.on')._p);
  await P.click(F + ' [data-mobp="play"]'); await pause(300);
  const b = await P.evaluate(() => document.querySelector('.pbf.on')._p); await pause(300);
  ok(a > 2 && b >= a && await P.evaluate(() => document.querySelector('.pbf.on')._p) === b, 'lecture puis pause');
  ok(await P.evaluate(() => [...document.querySelectorAll('.pbf.on button')].every(x => !x.offsetParent || (x.getBoundingClientRect().width >= 44 && x.getBoundingClientRect().height >= 44))), 'cibles de 44 px');
  await P.emulateMedia({ reducedMotion: 'reduce' }); await P.evaluate(() => renderHelp()); await pause(200);
  ok(await P.locator('#helpBody [data-mobp="play"]').count() === 0 && await P.locator('#helpBody .mobSteps li').count() > 20, 'animations réduites : pas de lecture, étapes écrites');
  await P.emulateMedia({ reducedMotion: 'no-preference' });

  /* les scènes : montées, objets connus, deux caméras, personne et bateau dans l'image à chaque étape */
  await P.evaluate(() => openHelp('ref', 'mob')); await P.click('[data-pbo="mob:quick"]'); await pause(600);
  ok(await P.evaluate(() => !!document.querySelector('.pbf.on .mobStage .pbsc canvas') && document.querySelector('.pbf.on .mobStage').dataset.ok === '1'), 'scène marine montée');
  await P.click('.pbf.on [data-mobvue="bord"]'); await pause(300);
  ok(await P.evaluate(() => document.querySelector('.pbf.on').dataset.vue === 'bord'), 'caméra « près du bord »');
  await P.click('.pbf.on [data-mobvue="dessus"]');
  const hors = await P.evaluate(() => {
    const out = [], sc = document.querySelector('.pbf.on .mobStage')._sc;
    for (const k of Object.keys(MOBA)) for (const vue of ['dessus', 'bord']) for (let p = 0; p <= MOBA[k].st.length; p++) {
      const e = mobEtat(k, p, vue, 3); sc.draw(e.etat); const b = e.etat.bateaux[0];
      for (const [nom, q] of [['personne', [e.men[0][0], e.men[0][1], .3]], ['bateau', [b.x, b.y, 1]]]) {
        const [x, y] = sc.project(q); if (!(x > 0 && x < 320 && y > 0 && y < MOBH)) out.push(`${k} ${vue} ${p} ${nom}`);
      }
    }
    return out;
  });
  ok(!hors.length, 'personne et bateau dans l’image : ' + (hors.slice(0, 6).join(', ') || 'partout'));
  const tous = await P.evaluate(() => { const out = []; for (const f of PB.mob) { const a = document.querySelector(`.pbf[data-id="${f.id}"]`); pbShow(a);
    for (const el of a.querySelectorAll('.mobStage')) { mobDessine(el, a._p || 0, 3); if (!el.querySelector('canvas') || !el.querySelector('svg')) out.push(f.id); } } pbClose(); return out; });
  ok(!tous.length, 'chaque fiche a sa scène ' + tous.join(', '));

  /* liens : VHF, écran MOB, assistant de manœuvre, recherche */
  await P.evaluate(() => openHelp('ref', 'mob')); await P.click('[data-pbo="mob:first"]'); await P.click('[data-mobvhf="mayday"]'); await pause(300);
  ok(await P.evaluate(() => document.querySelector('#v-vhf').classList.contains('on') && VHF.get().type === 'mayday' && VHF.get().nature === 'mob'), 'message MAYDAY homme à la mer');
  await P.evaluate(() => openHelp('ref', 'mob')); await P.click('[data-pbo="mob:hoist"]'); await P.click('[data-mobvhf="med"]'); await pause(400);
  ok(await P.evaluate(() => VHF.get().type === 'panpan' && VHF.get().nature === 'med' && !!document.querySelector('#vhfRead')), 'PAN PAN avis médical');
  await P.evaluate(() => { document.querySelector('#vrX').click(); go('help'); document.querySelector('#mobOv').classList.remove('hide'); });
  await P.click('#mobFiches'); await pause(300);
  ok(await P.locator('#helpBody .pb[data-pb="mob"]').count() === 1 && !(await P.isVisible('#mobOv')), 'depuis l’écran MOB');
  ok(await P.evaluate(() => /data-a="mob"/.test(document.querySelector('#mnv-js').textContent) && /openHelp\('ref','mob'\)/.test(document.querySelector('#mnv-js').textContent)), 'renvoi « urgences » des manœuvres');
  await P.evaluate(() => openHelp('ref', 'mob'));
  await P.fill('#helpQ', 'lifesling'); await pause(300);
  ok(await P.locator('[data-hk="mob:sling"]').count() === 1, 'la recherche trouve la fiche');
  await P.fill('#helpQ', '');

  for (const lang of ['fr', 'nl', 'en', 'de', 'es']) for (const theme of ['day', 'night', 'red']) {
    const bad = await P.evaluate(([lang, theme]) => {
      I18N.lang = lang; document.documentElement.dataset.theme = theme; const out = []; openHelp('ref', 'mob');
      const pb = document.querySelector('#helpBody .pb');
      if (/undefined|NaN|\[object/.test(pb.textContent)) out.push('texte manquant');
      for (const a of pb.querySelectorAll('.pbf[data-id]')) { pbShow(a); if (a.scrollWidth > a.clientWidth + 1) out.push(a.dataset.id); }
      pbClose(); if (document.documentElement.scrollWidth > innerWidth) out.push('page'); return out;
    }, [lang, theme]);
    ok(!bad.length, `${lang} ${theme} 360 px : ${bad.join(', ') || 'rien à signaler'}`);
  }
  ok(!errs.length && !S.errs.length, 'aucune erreur JS ' + errs.concat(S.errs).join(' | '));
  console.log(T.count() + ' vérifications OK'); await S.stop();
})().catch(e => { console.error(e.message); process.exit(1); });
