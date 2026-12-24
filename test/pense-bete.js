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
  await P.setViewportSize({ width: 1280, height: 800 });
  await P.evaluate(() => openHelp('ref', 'dis')); await pause(300);
  ok(await P.evaluate(() => document.documentElement.scrollHeight <= innerHeight && document.querySelector('.pbf.on').getBoundingClientRect().left > document.querySelector('.pbl').getBoundingClientRect().left), 'écran large : liste à gauche, fiche à droite, page sans défilement');
  ok(!S.errs.length, 'aucune erreur JS : ' + S.errs.join(' | '));
  console.log(T.count() + ' vérifications OK'); await S.stop();
})().catch(e => { console.error(e.message); process.exit(1); });
