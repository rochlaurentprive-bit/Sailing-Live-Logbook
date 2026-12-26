'use strict';
/* Aide : recherche (accents, casse, extrait surligné, ouverture au bon endroit, aucun résultat) et favoris (mémorisés), 5 langues. */
const { start, ok, count } = require('./_dh');
(async () => {
  const T = await start({ vp: { width: 390, height: 844 } }), P = T.P;
  await T.c.route('**/*', r => /^(http:\/\/127\.|data:|blob:)/.test(r.request().url()) ? r.continue() : r.abort());
  await P.evaluate(() => openHelp('help')); await T.pause(500);
  const type = async q => { await P.fill('#helpQ', q); await T.pause(150); };
  const res = () => P.evaluate(() => [...document.querySelectorAll('#helpBody .hres')].map(b => ({ k: b.dataset.hk, g: b.closest('.hsg').querySelector(':scope>b').textContent, m: [...b.querySelectorAll('mark')].map(x => x.textContent) })));
  await type('BABORD'); let r = await res();
  ok(r.some(x => x.k === 'buoy:Latérale bâbord') && r.some(x => x.m.some(m => m.toLowerCase() === 'bâbord')), 'insensible à la casse et aux accents, extrait surligné');
  ok(new Set(r.map(x => x.g)).size > 3, 'résultats groupés par rubrique');
  await type('manoeuvre'); ok((await res()).length > 0, '« manoeuvre » trouve « manœuvre »');
  const cover = { seelonce: 'vhf:', scintillant: 'buoy:', chalutier: 'light:', brume: '', Lima: 'flag:L', 'ligne outre': null, depassement: 'rule:', 'mal de mer': null, fusée: 'dis' };
  for (const [q, p] of Object.entries(cover)) { if (p === null) continue; await type(q); r = await res(); ok(r.some(x => x.k.startsWith(p)), 'trouve « ' + q + ' »'); }
  await type('cardinale est'); await P.click('[data-hk="buoy:Cardinale Est"]'); await T.pause(300);
  ok(await P.evaluate(() => { const e = document.querySelector('.hhit'), b = e && e.getBoundingClientRect(); return !!e && e.dataset.fk === 'buoy:Cardinale Est' && b.top >= 0 && b.top < innerHeight - 100 && RTAB === 'buoy' && !!e.querySelector('mark'); }), 'ouvre la bonne rubrique, à la bonne fiche, surlignée');
  await P.click('[data-hsback]'); await T.pause(200); ok((await res()).length > 0, 'retour aux résultats');
  await type('MMSI'); const hk = (await res()).find(x => x.k.startsWith('h:')).k; await P.evaluate(k => [...document.querySelectorAll('[data-hk]')].find(b => b.dataset.hk === k).click(), hk); await T.pause(300);
  ok(await P.evaluate(k => { const e = document.querySelector('.hhit'); return !!e && e.dataset.fk === k && e.open; }, hk), 'une rubrique « Fonctionnalités » est dépliée');
  await type('zzzzqq'); ok(await P.evaluate(() => !!document.getElementById('hsNone') && !document.querySelector('.hres')), 'aucun résultat : message clair');
  await type('<img src=x onerror=window.XSS=1>'); ok(await P.evaluate(() => !window.XSS), 'saisie échappée');
  /* favoris */
  await type(''); await P.click('[data-ht="fav"]'); ok(await P.evaluate(() => !!document.getElementById('hsNoFav')), 'favoris vides : message');
  await P.evaluate(() => openHelp('ref', 'flag')); await T.pause(400);
  const st = await P.evaluate(() => { const u = [...document.querySelectorAll('#helpBody [data-fk]')]; return { n: u.length, s: u.filter(e => e.querySelector('.hfav')).length, small: [...document.querySelectorAll('.hfav')].filter(b => b.getBoundingClientRect().width < 44 || b.getBoundingClientRect().height < 44).length }; });
  ok(st.n === st.s && st.small === 0, 'une étoile ≥ 44 px sur chaque fiche');
  await P.click('[data-fav="flag:O"]'); await P.evaluate(() => openHelp('help')); await T.pause(300);
  await P.click('[data-hg="secu"]'); await T.pause(200);
  const key = await P.evaluate(() => document.querySelectorAll('#helpBody details.hacc')[1].dataset.fk);
  const was = await P.evaluate(() => document.querySelectorAll('#helpBody details.hacc')[1].open);
  await P.evaluate(() => document.querySelectorAll('#helpBody details.hacc')[1].querySelector('.hfav').click());
  ok(await P.evaluate(() => document.querySelectorAll('#helpBody details.hacc')[1].open) === was, 'l’étoile ne déplie pas la rubrique');
  await P.reload(); await T.pause(2000); await P.evaluate(() => openHelp('fav')); await T.pause(400);
  ok(await P.evaluate(k => { const a = [...document.querySelectorAll('.hfrow [data-hk]')].map(b => b.dataset.hk); return a.length === 2 && a.includes('flag:O') && a.includes(k); }, key), 'favoris mémorisés après rechargement');
  await P.evaluate(() => I18N.setLang('de')); await T.pause(400);
  ok(await P.evaluate(() => /Mann über Bord|Oscar/.test(document.getElementById('helpBody').textContent) && document.querySelectorAll('.hfrow').length === 2), 'favoris conservés quand la langue change');
  await P.click('.hfrow [data-fav="flag:O"]'); ok(await P.evaluate(() => document.querySelectorAll('.hfrow').length) === 1, 'retirer un favori');
  /* 5 langues : clés uniques, index non vide, pas de débordement */
  const q = { fr: 'bouée', nl: 'BOEI', en: 'buoy', de: 'tonne', es: 'boya' };
  for (const [l, w] of Object.entries(q)) {
    await P.evaluate(l => { I18N.setLang(l); openHelp('help'); }, l); await T.pause(300); await type(w);
    const a = await P.evaluate(() => { const i = hsIndex(); return { n: i.length, d: i.length - new Set(i.map(u => u.k)).size, bad: i.filter(u => /undefined|\[object/.test(u.title + u.text) || !u.title).length, h: document.querySelectorAll('.hres').length, o: document.documentElement.scrollWidth - innerWidth }; });
    ok(a.n > 100 && a.d === 0 && a.bad === 0 && a.h > 0 && a.o <= 1, l + ' : ' + a.n + ' fiches indexées, ' + a.h + ' résultats, sans débordement');
  }
  ok(T.errs.length === 0, 'aucune erreur JavaScript ' + T.errs.join('|'));
  await T.stop(); console.log(count() + ' vérifications réussies');
})().catch(e => { console.error(e); process.exit(1); });
