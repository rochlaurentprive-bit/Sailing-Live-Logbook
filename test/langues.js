'use strict';
/* Langues de l'appli : douze langues (fr, nl, en, de, es + da, sv, nb, fi, it, el, pt).
   NODE_PATH=$(npm root -g) node test/langues.js            parcours court des écrans principaux par langue (360 px)
   LANGUES_COMPLET=1 … node test/langues.js                 parcours complet (toutes les fiches du pense-bête et des manœuvres)
   LANGUES=it,el … node test/langues.js                     seulement ces langues
   LANGUES_REF=<commit> : état de référence pour « les cinq langues existantes donnent les mêmes textes » (par défaut c769bf8, 40.3-r).
   Vérifie : démarrage, aucune erreur, aucun « undefined », aucune case vide, aucun texte français résiduel, pas de débordement à 360 px,
   sélecteur (douze langues sous leur propre nom, avis unique, cibles de 44 px, apparence classique), réglage conservé, premier lancement,
   signalement d'une erreur de traduction, repli sur l'anglais (chaîne retirée exprès), langues de base inchangées. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), { execSync } = require('child_process');
const { serve, launch, ouvrir, parcours } = require('../tools/i18n/parcours'), L = require('../tools/i18n/lib'), OUTIL = require('../tools/i18n/i18n');
const WWW = path.join(__dirname, '..', 'www'), COMPLET = !!process.env.LANGUES_COMPLET, TOUTES = [...L.BASE, ...L.AJOUT];
const LANGS = process.env.LANGUES ? process.env.LANGUES.split(',') : TOUTES, REF = process.env.LANGUES_REF || 'c769bf8';
let n = 0; const ok = m => { n++; console.log('  ✓ ' + m); }, info = m => console.log('  · ' + m);
const NOMS = { fr: 'Français', nl: 'Nederlands', en: 'English', de: 'Deutsch', es: 'Español', da: 'Dansk', sv: 'Svenska', nb: 'Norsk bokmål', fi: 'Suomi', it: 'Italiano', el: 'Ελληνικά', pt: 'Português' };
/* commandes visibles sans aucun libellé (ni texte, ni image, ni attribut) : « cases vides » */
const VIDES = () => [...document.querySelectorAll('button,summary,label,option,legend,th,h2,h3')].filter(e => { if (e.tagName !== 'OPTION' && !(e.offsetWidth && e.offsetHeight)) return false; if (e.querySelector('svg,img,canvas,i,input,select,textarea')) return false; return !(e.textContent.trim() || e.getAttribute('aria-label') || e.title || e.value); }).length;

(async () => {
  const html = L.lire(), cat = L.catalogue(html), b = await launch(); let { srv, url } = await serve(WWW);
  const frCles = new Map(cat.map(e => [e.fr, e]));
  const reserve = {};   // par langue : textes français restés à l'écran

  console.log('Outil de langues');
  { const html2 = OUTIL.blocs(html, cat); assert.strictEqual(html2, html, 'blocs périmés : lancer « node tools/i18n/i18n.js construire »'); ok(`catalogue de ${cat.length} chaînes, blocs de www/index.html à jour`);
    for (const l of L.AJOUT) { const t = L.lireTrad(l), parId = new Map(cat.map(e => [e.id, e])); let err = 0; for (const [id, v] of t) { const e = parId.get(id); if (e && OUTIL.controle(e, v, l, 'x').err.length) err++; } assert.strictEqual(err, 0, l + ' : traductions en erreur'); }
    ok('traductions enregistrées : variables, balises et mots de procédure intacts'); }

  console.log(`Parcours ${COMPLET ? 'complet' : 'court'} des écrans à 360 px, par langue`);
  const vides = {};
  for (const l of ['fr', ...LANGS.filter(x => x !== 'fr')]) {
    const P = await ouvrir(b, url, l, { width: 360, height: 740 }), deb = [];
    assert.strictEqual(await P.evaluate(() => I18N.lang), l); assert.strictEqual(await P.evaluate(() => document.documentElement.lang), l);
    vides[l] = 0;
    const R = await parcours(P, { court: !COMPLET, apres: async (nom) => { const r = await P.evaluate(V => ({ w: document.documentElement.scrollWidth, iw: innerWidth, v: eval('(' + V + ')')() }), VIDES.toString()); if (r.w > r.iw + 1) deb.push(nom + ' ' + r.w); vides[l] += r.v; } });
    const tout = Object.entries(R).flatMap(([e, x]) => x.map(y => [e, ...y]));
    const ko = tout.filter(x => x[1] === '!'); assert.deepStrictEqual(ko, [], l + ' : étapes en erreur');
    const und = tout.filter(x => /\bundefined\b|\[object |\{\{|\bNaN\b/.test(x[2])); assert.deepStrictEqual(und.slice(0, 5), [], l + ' : texte « undefined »');
    assert.deepStrictEqual(P.errs, [], l + ' : erreurs JavaScript');
    assert.deepStrictEqual(deb, [], l + ' : débordement horizontal à 360 px');
    assert(vides[l] <= vides.fr, `${l} : ${vides[l]} cases vides (français : ${vides.fr})`);
    if (l !== 'fr') {   // texte français resté tel quel alors qu'une traduction existe
      const col = L.BASE.includes(l) ? l : 'en';
      reserve[l] = new Set(tout.filter(x => x[1] !== 'n' && x[1] !== 'c').map(x => x[2]).filter(s => { const e = frCles.get(s); return e && e[col] !== e.fr && /\p{L}{4}/u.test(s); }));
    }
    ok(`${l} : ${Object.keys(R).length} étapes, ${tout.length} textes, aucune erreur, aucun « undefined », pas de débordement, ${vides[l]} case(s) vide(s)` + (l !== 'fr' ? `, ${reserve[l].size} texte(s) français résiduel(s)` : ''));
    await P.context().close();
  }
  /* Les textes français résiduels des langues ajoutées ne doivent pas dépasser ceux de l'anglais (défauts déjà présents avant ce chantier, listés pour information). */
  if (reserve.en) { if (reserve.en.size) info('déjà en français dans la version anglaise (avant ce chantier) : ' + [...reserve.en].slice(0, 12).map(s => '« ' + s.slice(0, 40) + ' »').join(', '));
    for (const l of LANGS.filter(x => L.AJOUT.includes(x))) { const plus = [...reserve[l]].filter(s => !reserve.en.has(s)); assert.deepStrictEqual(plus.slice(0, 8), [], l + ' : texte français résiduel'); }
    ok('langues ajoutées : aucun texte français de plus que dans la version anglaise'); }

  console.log('Sélecteur de langue');
  for (const look of ['relief', 'classic']) {
    const P = await ouvrir(b, url, 'fr', { width: 360, height: 740, cfg: { look }, horloge: false });
    await P.evaluate(() => { go('set'); document.querySelector('details[data-g=lang]').open = true; }); await P.waitForTimeout(300);
    assert(await P.evaluate(() => { const s = document.getElementById('sLang'); return s.options.length === 12 && getComputedStyle(s).display === 'none'; }));
    await P.click('#sLangBtn'); await P.waitForTimeout(200);
    const li = await P.evaluate(() => [...document.querySelectorAll('#lgBox [data-lg]')].map(e => ({ k: e.dataset.lg, n: e.querySelector('span').textContent, s: (e.querySelector('small') || {}).textContent || '', h: e.offsetHeight, w: e.offsetWidth, on: e.getAttribute('aria-checked') })));
    assert.strictEqual(li.length, 12); for (const x of li) { assert.strictEqual(x.n, NOMS[x.k]); assert(x.h >= 44 && x.w >= 44, x.k + ' cible ' + x.h); assert.strictEqual(!!x.s, L.AJOUT.includes(x.k), x.k + ' mention'); }
    assert.strictEqual(li.filter(x => x.on === 'true').map(x => x.k).join(), 'fr');
    assert(await P.evaluate(() => { const r = document.getElementById('lgBox').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && document.documentElement.scrollWidth <= innerWidth + 1; }));
    ok(`${look} : douze langues, chacune sous son propre nom, mention discrète sur les sept nouvelles, cibles ≥ 44 px, pas de débordement`);
    await P.click('#lgBox [data-lg=da]'); await P.waitForTimeout(150);
    let av = await P.evaluate(() => ({ t: document.getElementById('lgBox').textContent, ok: document.querySelector('[data-lgok]').textContent, stay: document.querySelector('[data-lgstay]').textContent, h: Math.min(document.querySelector('[data-lgok]').offsetHeight, document.querySelector('[data-lgstay]').offsetHeight), lang: I18N.lang }));
    assert(av.t.includes('Maskinoversættelse') && av.t.includes('Traduction automatique, pas encore relue')); assert.strictEqual(av.ok, 'Fortsæt'); assert.strictEqual(av.stay, 'Rester en français'); assert.strictEqual(av.lang, 'fr'); assert(av.h >= 44);
    await P.click('[data-lgstay]'); await P.waitForTimeout(150);
    assert(await P.evaluate(() => I18N.lang === 'fr' && document.getElementById('lgModal').classList.contains('hide') && !localStorage.getItem('langAck'))); ok(`${look} : avis à la sélection d'une langue non relue ; « Rester en français » ne change rien`);
    await P.click('#sLangBtn'); await P.click('#lgBox [data-lg=da]'); await P.click('[data-lgok]'); await P.waitForTimeout(400);
    assert(await P.evaluate(() => I18N.lang === 'da' && JSON.parse(localStorage.getItem('cfg')).lang === 'da' && cfg.lang === 'da' && localStorage.getItem('langAck') === '["da"]' && document.getElementById('sLangBtn').textContent.includes('Dansk') && !document.getElementById('sLangNote').hidden));
    await P.reload(); await P.waitForTimeout(1200);
    assert(await P.evaluate(() => I18N.lang === 'da' && document.documentElement.lang === 'da' && document.getElementById('lgModal').classList.contains('hide'))); ok(`${look} : « Fortsæt » applique le danois, réglage conservé après rechargement, avis non répété`);
    // aller-retour : une langue de base se choisit sans avis ; revenir au danois ne redemande rien
    await P.evaluate(() => { go('set'); LANGUI.open(); }); await P.click('#lgBox [data-lg=de]'); await P.waitForTimeout(300); assert.strictEqual(await P.evaluate(() => I18N.lang), 'de');
    await P.evaluate(() => LANGUI.open()); await P.click('#lgBox [data-lg=da]'); await P.waitForTimeout(300); assert.strictEqual(await P.evaluate(() => I18N.lang), 'da'); ok(`${look} : langue de base sans avis, retour au danois sans nouvel avis`);
    // « À propos » et signalement d'une erreur de traduction
    await P.evaluate(() => { go('map'); go('set'); }); await P.waitForTimeout(200);
    const ab = await P.evaluate(() => ({ vis: !document.getElementById('lgAbout').hidden, t: document.getElementById('lgAbout').textContent, h: document.getElementById('lgRep').offsetHeight }));
    assert(ab.vis && ab.t.includes('Maskinoversættelse') && ab.t.includes('Meld en oversættelsesfejl') && ab.h >= 44);
    const req = []; P.on('request', r => { if (!r.url().startsWith(url)) req.push(r.url()); });
    await P.evaluate(() => document.getElementById('lgRep').click()); await P.waitForTimeout(300);
    const sg = await P.evaluate(() => ({ on: document.getElementById('v-sugg').classList.contains('on'), t: document.getElementById('sgText').value, href: document.getElementById('sgSend').href, brouillon: localStorage.getItem('suggDraft') }));
    assert(sg.on && /^Meld en oversættelsesfejl · Dansk \(da\) · .*\(map\)\n/.test(sg.t), sg.t); assert(sg.href.includes('lang=da')); assert.deepStrictEqual(req, []);
    await P.evaluate(() => { go('set'); document.getElementById('lgRep').click(); }); await P.waitForTimeout(200); assert.strictEqual(await P.evaluate(() => document.getElementById('sgText').value), sg.t);
    ok(`${look} : « À propos » porte la mention et le lien ; le signalement ouvre « Suggestions » prérempli (langue, écran), sans rien envoyer`);
    assert.deepStrictEqual(P.errs, []); await P.context().close();
  }
  { // langue de base : ni mention ni lien
    const P = await ouvrir(b, url, 'en', { horloge: false }); assert(await P.evaluate(() => document.getElementById('lgAbout').hidden && document.getElementById('sLangNote').hidden)); await P.context().close(); ok('langue de base : aucune mention, aucun lien de signalement'); }

  console.log('Grec');
  { const P = await ouvrir(b, url, 'el', { horloge: false });
    const r = await P.evaluate(() => { const dans = pdfLatin(() => [I18N.lang, I18N.ext, tr('Carte'), LOC()]); const t = document.getElementById('phToast'); return { dans, apres: [I18N.lang, I18N.ext, LOC()], toast: t ? t.textContent : '', octets: pdfBytes('Ελληνικά').filter(c => c === 63).length, sigma: [hsNorm('ΠΛΟΥΣ πλους').n, hsNorm('Άγκυρα').n] }; });
    assert.deepStrictEqual(r.dans, ['en', false, 'Chart', 'en-GB']); assert.deepStrictEqual(r.apres, ['el', true, 'el-GR']); assert(/PDF/.test(r.toast) && /αγγλικά/.test(r.toast)); assert.strictEqual(r.octets, 8);
    assert.deepStrictEqual(r.sigma, ['πλουσ πλουσ', 'αγκυρα']); assert.deepStrictEqual(P.errs, []); await P.context().close();
    const Q = await ouvrir(b, url, 'it', { horloge: false }); assert.deepStrictEqual(await Q.evaluate(() => [pdfLatin(() => I18N.lang), !!document.getElementById('phToast')]), ['it', false]); await Q.context().close();
    ok('grec : PDF (Helvetica, sans alphabet grec) produits avec des libellés anglais et une ligne qui le dit ; recherche sans accents ni sigma final ; autres langues inchangées'); }

  console.log('Premier lancement (aucun réglage enregistré)');
  for (const [loc, att, avis] of [['da-DK', 'da', true], ['nb-NO', 'nb', true], ['no', 'nb', true], ['nn-NO', 'nb', true], ['sv-SE', 'sv', true], ['fi-FI', 'fi', true], ['it-IT', 'it', true], ['el-GR', 'el', true], ['pt-PT', 'pt', true], ['pt-BR', 'pt', true], ['fr-BE', 'fr', false], ['nl-NL', 'nl', false], ['de-CH', 'de', false], ['es-ES', 'es', false], ['en-US', 'en', false], ['pl-PL', 'en', false], ['fil-PH', 'en', false], ['is-IS', 'en', false]]) {
    const P = await ouvrir(b, url, null, { vierge: true, locale: loc, horloge: false });
    const r = await P.evaluate(() => ({ l: I18N.lang, auto: I18N.auto, avis: !document.getElementById('lgModal').classList.contains('hide'), ack: !document.getElementById('ackModal').classList.contains('hide'), b: document.getElementById('ackLang').textContent }));
    assert.strictEqual(r.l, att, loc); assert.strictEqual(r.avis, avis, loc + ' avis'); assert(r.ack && r.auto && r.b.includes(NOMS[att]));
    if (loc === 'da-DK') { assert.strictEqual(await P.evaluate(() => document.querySelector('[data-lgstay]').textContent), 'English'); await P.click('[data-lgstay]'); await P.waitForTimeout(300); assert(await P.evaluate(() => I18N.lang === 'en' && JSON.parse(localStorage.getItem('cfg')).lang === 'en' && !localStorage.getItem('langAck'))); }
    if (loc === 'it-IT') { await P.click('[data-lgok]'); await P.waitForTimeout(300); assert(await P.evaluate(() => I18N.lang === 'it' && JSON.parse(localStorage.getItem('cfg')).lang === 'it' && localStorage.getItem('langAck') === '["it"]' && !document.getElementById('ackModal').classList.contains('hide'))); }
    if (loc === 'pl-PL') { await P.click('#ackLang'); await P.waitForTimeout(200); assert.strictEqual(await P.evaluate(() => document.querySelectorAll('#lgBox [data-lg]').length), 12); await P.click('#lgBox [data-lg=es]'); await P.waitForTimeout(300); assert.strictEqual(await P.evaluate(() => I18N.lang), 'es'); }
    assert.deepStrictEqual(P.errs, [], loc); await P.context().close();
  }
  ok('langue de l’appareil proposée si l’appli l’a (no et nn → norsk bokmål, pt-BR → português), sinon anglais ; avis unique pour une langue non relue ; choix possible depuis l’avertissement');

  console.log('Repli sur l’anglais et lecture des blocs (bloc d’essai en italien)');
  { // bloc d'essai : « ‹it› » + anglais pour toutes les chaînes, sauf deux retirées exprès
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'langues-')), m = new Map();
    const raws = cat.filter(e => e.src === 'raw' && !e.motif && !e.ambigu && e.fr !== e.en && /\p{L}{5}/u.test(e.fr) && !e.fr.includes(' · ')), tups = cat.filter(e => e.src === 'tuple' && !e.gabarit && !e.ambigu && !e.vhf && e.fr !== e.en && /\p{L}{5}/u.test(e.fr) && !e.fr.includes(' · '));
    const sansR = raws[10], sansT = tups[10], motif = cat.find(e => e.src === 'raw' && e.motif && /^[^{]{6,}\{1\}[^{]*$/.test(e.fr)), amb = cat.filter(e => e.ambigu && e.src === 'tuple' && !e.vhf), gab = cat.find(e => e.gabarit);
    for (const e of cat) if (e !== sansR && e !== sansT) m.set(e.id, '‹it› ' + e.en);
    const a = html.indexOf(L.DEBUT), z = html.indexOf(L.FIN), bl = OUTIL.bloc('it', cat, m);
    let h2 = html.slice(0, a + L.DEBUT.length) + '\n' + bl + '\n' + html.slice(z); h2 = h2.replace(/<script type="text\/plain" id="i18n-it"[^>]*>[\s\S]*?<\/script>\n(?=<script type="text\/plain" id="i18n-it")/, '');
    if ((h2.match(/id="i18n-it"/g) || []).length > 1) h2 = html.replace(/<script type="text\/plain" id="i18n-it"[^>]*>[\s\S]*?<\/script>/, () => bl);
    fs.writeFileSync(path.join(tmp, 'index.html'), h2); const S2 = await serve(tmp), P = await ouvrir(b, S2.url, 'it', { horloge: false });
    const r = await P.evaluate(([sansR, sansT, okR, okT, motif, amb, gab]) => ({
      nb: I18N.nb('it'), sansR: tr(sansR.fr), sansT: X([sansT.fr, sansT.nl, sansT.en, sansT.de, sansT.es]), okR: tr(okR.fr), okT: X([okT.fr, okT.nl, okT.en, okT.de, okT.es]),
      motif: tr(motif.fr.replace('{1}', '42')), amb: amb.map(e => X([e.fr, e.nl, e.en, e.de, e.es])), seg: X(['7 · ' + okT.fr, '', '7 · ' + okT.en, '', '']), segKo: X(['7 · ' + sansT.fr, '', '7 · ' + sansT.en, '', '']),
      gab: gab ? X([gab.fr.replace(/\{(\d)\}/g, (x, d) => 'v' + d), '', gab.en.replace(/\{(\d)\}/g, (x, d) => 'v' + d), '', '']) : null, vhf: [VHF.ML(), document.documentElement.lang, LOC()],
      inconnu: [tr('Texte absent du dictionnaire'), X(['Tuple absent', 'x', 'Missing tuple', 'x', 'x']), X(['Seul le français']), X(['', '', '', '', ''])] }),
      [sansR, sansT, raws[11], tups[11], motif, amb.slice(0, 6), gab]);
    assert(r.nb >= cat.length - 5, 'bloc lu : ' + r.nb);
    assert.strictEqual(r.sansR, sansR.en.replace(/«\s?/g, '“').replace(/\s?»/g, '”')); assert.strictEqual(r.sansT, sansT.en); ok(`chaîne retirée du bloc : repli sur l’anglais (table « ${sansR.fr.slice(0, 30)} » → « ${r.sansR.slice(0, 30)} », tuple « ${sansT.fr.slice(0, 30)} » → « ${r.sansT.slice(0, 30)} »)`);
    assert.strictEqual(r.okR, '‹it› ' + raws[11].en); assert.strictEqual(r.okT, '‹it› ' + tups[11].en); ok('chaîne présente : lue dans le bloc (même empreinte dans l’outil et dans l’appli)');
    assert.strictEqual(r.motif, '‹it› ' + motif.en.replace('{1}', '42')); ok('phrase à valeurs : « ' + r.motif.slice(0, 50) + ' »');
    amb.slice(0, 6).forEach((e, i) => assert.strictEqual(r.amb[i], '‹it› ' + e.en, e.fr)); ok(`texte français à double sens : départagé par l’anglais (${amb.slice(0, 3).map(e => '« ' + e.fr + ' » → ' + e.en).join(' ; ')})`);
    assert.strictEqual(r.seg, '7 · ‹it› ' + tups[11].en); assert.strictEqual(r.segKo, '7 · ' + sansT.en); if (gab) assert.strictEqual(r.gab, '‹it› ' + gab.en.replace(/\{(\d)\}/g, (x, d) => 'v' + d)); ok('tuples composés (« 7 · … », phrases à valeurs des fiches Beaufort) : traduits, sinon anglais en entier');
    assert.deepStrictEqual(r.inconnu, ['Texte absent du dictionnaire', 'Missing tuple', 'Seul le français', '']); assert.deepStrictEqual(r.vhf, ['en', 'it', 'it-IT']); ok('texte inconnu : jamais « undefined » ; message VHF en anglais d’office ; formats it-IT');
    // toutes les chaînes du catalogue, par lots : jamais vide, jamais « undefined »
    let mauvais = 0; for (let i = 0; i < cat.length; i += 800) mauvais += await P.evaluate(es => es.filter(e => { const a = e.t ? X([e.fr, e.nl, e.en, e.de, e.es]) : tr(e.fr); return typeof a !== 'string' || !a || /undefined/.test(a); }).length, cat.slice(i, i + 800).filter(e => !e.gabarit && !e.vhf).map(e => ({ fr: e.fr, nl: e.nl, en: e.en, de: e.de, es: e.es, t: e.src === 'tuple' })));
    assert.strictEqual(mauvais, 0); ok(`les ${cat.length} chaînes du catalogue rendent un texte non vide en italien`);
    assert.deepStrictEqual(P.errs, []); await P.context().close(); S2.srv.close(); fs.rmSync(tmp, { recursive: true, force: true });
  }

  console.log('Langues de base inchangées (référence ' + REF + ')');
  { let ref = null; try { ref = execSync(`git show ${REF}:www/index.html`, { cwd: path.join(__dirname, '..'), maxBuffer: 64 << 20, encoding: 'utf8' }); } catch (e) { info('référence introuvable, comparaison sautée'); }
    if (ref) {
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'langues-ref-')); fs.writeFileSync(path.join(tmp, 'index.html'), ref); const S2 = await serve(tmp);
      const memes = (a, c) => { const m = new Map(c.map(e => [e.fr + '\u0001' + e.en, e])); return a.filter(e => { const x = m.get(e.fr + '\u0001' + e.en); return x && x.nl === e.nl && x.de === e.de && x.es === e.es; }); };
      const communs = memes(L.catalogue(ref), cat).filter(e => !e.gabarit && !e.vhf).map(e => ({ fr: e.fr, nl: e.nl, en: e.en, de: e.de, es: e.es, t: e.src !== 'raw' })), sorties = [];
      for (const u of [S2.url, url]) { const P = await ouvrir(b, u, 'fr', { horloge: false }), o = {};
        for (const l of L.BASE) { await P.evaluate(l => I18N.setLang(l), l); o[l] = []; for (let i = 0; i < communs.length; i += 1000) o[l].push(...await P.evaluate(es => es.map(e => [tr(e.fr), e.t ? X([e.fr, e.nl, e.en, e.de, e.es]) : '', tr(e.fr.replace(/\{(\d)\}/g, '7')), tr(' ' + e.fr + ' · ' + e.fr)]), communs.slice(i, i + 1000))); }
        o.divers = await P.evaluate(() => { const r = {}; for (const l of ['fr', 'nl', 'en', 'de', 'es']) { I18N.setLang(l); r[l] = [LOC(), card(0), card(90), card(225), card(270), WEST(), hrFmtD(3.5), hrFmtD(-3.5), unitK(), TF('{1} sur {2}', 3, 4), VHF.ML(), tr('12 nds'), tr('« Direct »')]; } return r; });
        sorties.push(o); assert.deepStrictEqual(P.errs, []); await P.context().close(); }
      assert.deepStrictEqual(sorties[1], sorties[0]); ok(`${communs.length} chaînes × 5 langues × 4 formes (tr, tuple, phrase à valeurs, texte composé) : sorties identiques à la référence`);
      S2.srv.close(); fs.rmSync(tmp, { recursive: true, force: true });
    } }

  await b.close(); srv.close();
  console.log('\n' + n + ' vérifications réussies');
})().catch(e => { console.error('ÉCHEC :', e); process.exit(1); });
