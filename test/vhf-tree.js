'use strict';
/* VHF : « Décris ta situation » (routage vers les messages existants), raccourcis PAN PAN, mode lecture en deux langues, bandeau. */
const { start, ok, count } = require('./_dh');
(async () => {
  const T = await start({ vp: { width: 390, height: 844 } }), P = T.P;
  await T.c.route('**/*', r => /^(http:\/\/127\.|data:|blob:)/.test(r.request().url()) ? r.continue() : r.abort());
  await P.evaluate(() => { IDENT.set('call', 'ON4ABC'); VHF.set({ lang: 'en' }); VHF.open(); }); await T.pause(600);
  const st = () => P.evaluate(() => { const s = VHF.get(); return [s.type, s.nature, s.assist, s.hz].join(' '); });
  const click = async s => { await P.click(s); await T.pause(120); };
  const closeRead = () => click('#vrX');
  ok(await P.evaluate(() => /ne remplace pas la formation radio/.test(document.querySelector('#vGo .vmemo').textContent)), 'bandeau « Aide-mémoire »');
  ok(await P.evaluate(() => [...document.querySelectorAll('#vGo .b')].length === 3 && [...document.querySelectorAll('#vGo .b')].every(b => b.getBoundingClientRect().height >= 44) && document.querySelectorAll('#vCards .vcard').length === 7), 'entrée, deux raccourcis (≥ 44 px) et accès direct aux 7 messages');
  /* Oui → MAYDAY */
  await click('#vTreeBtn'); ok(await P.evaluate(() => document.querySelectorAll('#vhfTree [data-d]').length === 3), 'question 1 : Oui / Non / Je ne sais pas');
  await click('[data-d=yes]'); ok(await P.evaluate(() => document.querySelectorAll('#vhfTree [data-n]').length === VHF.NAT.length && !document.querySelector('#vhfTree [data-h]')), 'question 2 : les natures existantes, sans danger pour les autres si danger grave');
  await click('[data-n=fire]'); ok(await P.evaluate(() => document.querySelectorAll('#vhfTree [data-a]').length === VHF.ASS.length), 'question 3 : les assistances existantes');
  await click('[data-back]'); ok(await P.evaluate(() => !!document.querySelector('#vhfTree [data-n]')), 'retour à la question précédente');
  await click('[data-n=flood]'); await click('[data-a=pump]');
  ok(await st() === 'mayday flood pump ' && await P.evaluate(() => !!document.getElementById('vhfRead') && !document.getElementById('vhfTree') && !document.querySelector('#vhfRead .vwhy')), 'Oui : MAYDAY prérempli, ouvert en mode lecture');
  await click('#vrN');
  const bi = await P.evaluate(() => [...document.querySelectorAll('#vrB .vln')].map(l => ({ s: l.querySelector('.vt').textContent, t: (l.querySelector('.vbi') || {}).textContent || '', a: l.querySelector('.vt').getBoundingClientRect(), b: l.querySelector('.vbi') && l.querySelector('.vbi').getBoundingClientRect(), fs: parseFloat(getComputedStyle(l.querySelector('.vt')).fontSize), fs2: l.querySelector('.vbi') ? parseFloat(getComputedStyle(l.querySelector('.vbi')).fontSize) : 0 })));
  await click('#vrN'); const bi2 = await P.evaluate(() => [...document.querySelectorAll('#vrB .vln')].map(l => [l.querySelector('.vt').textContent, (l.querySelector('.vbi') || {}).textContent || '']));
  ok(bi.every(l => !/^(MAYDAY|THIS IS)/.test(l.s) || !l.t), 'formules internationales et identité non doublées');
  const fl = bi2.find(x => x[0] === 'TAKING ON WATER'); ok(!!fl && fl[1] === 'VOIE D’EAU', 'deux langues : « TAKING ON WATER » + « VOIE D’EAU »');
  ok(await P.evaluate(() => { const l = [...document.querySelectorAll('#vrB .vln.bi')][0], a = l.querySelector('.vt'), b = l.querySelector('.vbi'); return b.getBoundingClientRect().top >= a.getBoundingClientRect().bottom - 1 && parseFloat(getComputedStyle(b).fontSize) < parseFloat(getComputedStyle(a).fontSize) && document.documentElement.scrollWidth <= innerWidth; }), 'téléphone : traduction dessous, en plus petit');
  await P.setViewportSize({ width: 1280, height: 800 }); await T.pause(200);
  ok(await P.evaluate(() => { const l = document.querySelector('#vrB .vln.bi'); return l.querySelector('.vbi').getBoundingClientRect().left > l.querySelector('.vt').getBoundingClientRect().right - 1; }), 'grand écran : côte à côte');
  await P.setViewportSize({ width: 390, height: 844 }); await closeRead();
  await P.evaluate(() => { VHF.set({ lang: 'fr' }); VHF.readOpen(); }); await click('#vrN'); ok(await P.evaluate(() => !document.querySelector('#vrB .vbi')), 'même langue : une seule'); await closeRead();
  await P.evaluate(() => VHF.set({ lang: 'en', type: 'cancel', aT: '12:00' })); await P.evaluate(() => VHF.readOpen()); await click('#vrN');
  ok(await P.evaluate(() => /VEUILLEZ ANNULER MON ALERTE DE DÉTRESSE DE 12:00 UTC/.test(document.getElementById('vrB').textContent)), 'annulation : traduction déjà présente dans l’appli'); await closeRead();
  /* Non → PAN PAN ; danger pour les autres → SÉCURITÉ ; Je ne sais pas → MAYDAY expliqué */
  await click('#vTreeBtn'); await click('[data-d=no]'); await click('[data-n=engine]'); await click('[data-a=tow]');
  ok(await st() === 'panpan engine tow ', 'Non : PAN PAN'); await closeRead();
  await P.evaluate(() => VHF.set({ hzx: 'ancienne précision' }));
  await click('#vTreeBtn'); await click('[data-d=no]'); await click('[data-h=haz2]');
  ok((await st()).startsWith('securite') && (await st()).endsWith('haz2') && await P.evaluate(() => VHF.get().hzx === '' && !!document.getElementById('vhfRead')), 'danger pour les autres : SÉCURITÉ, sans ancienne précision'); await closeRead();
  await click('#vTreeBtn'); await click('[data-d=dk]'); ok(await P.evaluate(() => !document.querySelector('#vhfTree [data-h]')), 'Je ne sais pas : natures seulement'); await click('[data-n=coll]'); await click('[data-a=imm]');
  ok(await st() === 'mayday coll imm haz2' && await P.evaluate(() => /par prudence/.test((document.querySelector('#vhfRead .vwhy') || {}).textContent || '')), 'Je ne sais pas : MAYDAY avec la phrase qui l’explique'); await closeRead();
  ok(await P.evaluate(() => /par prudence/.test(document.getElementById('vWhy').textContent)), 'explication aussi sur l’écran du message');
  await click('#vCards [data-t=panpan]'); ok(await P.evaluate(() => document.getElementById('vWhy').textContent === ''), 'explication retirée au choix direct');
  /* raccourcis */
  await click('[data-go-t=med]'); ok((await st()).startsWith('panpan med adv') && await P.evaluate(() => !!document.getElementById('vhfRead')), 'Consultation médicale : PAN PAN, avis médical'); await closeRead();
  ok(/URGENCE|MEDICAL EMERGENCY/.test(await P.evaluate(() => VHF.text())) && /REQUIRE MEDICAL ADVICE/.test(await P.evaluate(() => VHF.text())), 'formules existantes reprises');
  await click('[data-go-t=tow]'); ok(await P.evaluate(() => !document.querySelector('#vhfTree [data-h]') && !!document.querySelector('#vhfTree [data-n]')), 'Remorquage : demande ce qui se passe (nature non devinée)');
  await click('[data-n=steer]'); ok((await st()).startsWith('panpan steer tow'), 'Demande de remorquage : PAN PAN'); await closeRead();
  /* langue du message depuis l'assistant */
  await click('#vTreeBtn'); await click('[data-d=no]');
  ok(await P.evaluate(() => { const b = [...document.querySelectorAll('#vhfTree [data-ml]')]; return b.length === 5 && b.every(x => x.getBoundingClientRect().height >= 44 && x.getBoundingClientRect().width >= 44); }), 'arbre : choix des 5 langues du message (≥ 44 px)');
  await click('#vhfTree [data-ml=nl]');
  ok(await P.evaluate(() => VHF.get().lang === 'nl' && !!document.querySelector('#vhfTree [data-n]') && document.querySelector('#vhfTree [data-ml=nl]').classList.contains('on')), 'langue changée sans repartir du début');
  await click('[data-n=dismast]'); await click('[data-a=imm]');
  ok(await P.evaluate(() => !!document.querySelector('#vhfRead [data-ml=nl].on')), 'message proposé : même sélecteur');
  await click('#vrN');
  ok(await P.evaluate(() => /ONTMAST/.test(document.getElementById('vrB').textContent)), 'message en néerlandais');
  await click('#vhfRead [data-ml=de]');
  ok(await P.evaluate(() => /MASTBRUCH/.test(document.getElementById('vrB').textContent) && /2 \/ 2/.test(document.querySelector('#vhfRead .vrh b').textContent) && document.getElementById('vf_lang').value === 'de'), 'changement immédiat, même étape, même réglage que les messages classiques'); await closeRead();
  await P.reload(); await T.pause(2500); ok(await P.evaluate(() => VHF.get().lang === 'de'), 'langue du message mémorisée');
  await P.evaluate(() => { VHF.set({ lang: 'en' }); VHF.open(); }); await T.pause(400);
  /* 5 langues, sans débordement */
  for (const l of ['nl', 'en', 'de', 'es']) {
    await P.evaluate(l => { I18N.setLang(l); }, l); await T.pause(300); await click('#vTreeBtn'); await click('[data-d=no]');
    const r = await P.evaluate(() => ({ o: document.getElementById('vhfTree').querySelector('.vrb').scrollWidth - document.getElementById('vhfTree').querySelector('.vrb').clientWidth, t: document.getElementById('vhfTree').textContent + document.getElementById('vGo').textContent }));
    ok(r.o <= 1 && !/situation\b.*Décris|Que se passe|danger pour la navigation|undefined|Aide-mémoire/.test(r.t), l + ' : traduit, sans débordement'); await click('#vhfTree [data-x]');
  }
  await click('#vTreeBtn'); await P.evaluate(() => go('live')); ok(await P.evaluate(() => !document.getElementById('vhfTree')), 'changer d’onglet ferme les questions');
  ok(T.errs.length === 0, 'aucune erreur JavaScript ' + T.errs.join('|'));
  await T.stop(); console.log(count() + ' vérifications réussies');
})().catch(e => { console.error(e); process.exit(1); });
