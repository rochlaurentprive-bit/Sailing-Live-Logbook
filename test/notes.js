'use strict';
/* Test de l'onglet Notes (journal illustré, check-lists, entretien) — Playwright.
   Usage : NODE_PATH=$(npm root -g) node test/notes.js [--shots dossier]
   Chrome : /usr/bin/google-chrome. Hors ligne, sans Raspberry : source « ydwg » sans réponse, données injectées à la main. */
const { chromium } = require('playwright'), path = require('path'), fs = require('fs'), os = require('os');
const URL = 'file://' + path.join(__dirname, '..', 'www', 'index.html');
const SHOTS = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : null;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let ok = 0, ko = 0;
const t = (c, m) => { if (c) ok++; else { ko++; console.log('ECHEC : ' + m); } };

const SIZES = [[390, 844], [1024, 768], [1180, 820], [1280, 800], [1366, 1024], [1440, 900], [1728, 1117], [1920, 1080]];
// mots français qui ne doivent plus apparaître dans l'onglet traduit
const FR = /^(Ajouter|Aucune?|Nouvelle?|Supprimer|Modifier|Rechercher|Épingl\w*|Terminée|Historique|retard|Bientôt|Fermer|Enregistrer|Période|Trajets?|Filtres|Réinitialiser|Prendre|Dernière|tous|Tout|décocher|Renommer|Hier|Aujourd.hui|sans|avec|pour|dans|ton|vide|Voir|carte|jours?|mois|Ris|pris|vent|nœuds|Ex|Moteur|Vitesse|Vent|Entretien|Interventions?)$/i;
const FR_OK = /^$/;

async function mk(b, w, h, theme, cfgx) {
  const c = await b.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block' });
  await c.addInitScript(([cfg, th]) => { localStorage.setItem('cfg', JSON.stringify(cfg)); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); localStorage.setItem('theme', th); }, [Object.assign({ src: 'ydwg', ydHost: '127.0.0.1', ydPort: 9, lang: 'fr' }, cfgx || {}), theme || 'night']);
  const p = await c.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  await p.goto(URL); await p.waitForTimeout(1200);
  return { c, p, errs };
}
const goNotes = async p => { await p.evaluate(() => { go('notes'); noteTab('notes'); }); await p.waitForTimeout(350); };
const clearAll = p => p.evaluate(async () => { for (const s of ['notes', 'photos']) for (const o of await db.all(s)) await db.del(s, o.id); NF.q = ''; NF.types = []; NF.trip = 'all'; NF.per = 'all'; NCO = undefined; await renderNotes(); });
const fakeData = (p, on) => p.evaluate(on => {   // données « fraîches » (ou périmées) injectées à la main
  const k = { lat: 47.52, lon: -3.05, hdg: 245, cog: 240, sog: 6.2, tws: 14, twd: 230, aws: 9, awa: 40, depth: 8.4, baro: 1016 };
  for (const [a, v] of Object.entries(k)) { D[a] = v; T[a] = on ? NOW() : NOW() - 60000; }
}, on);
const png = (p, n) => p.evaluate(async n => {   // n photos de test générées localement, posées dans l'entrée « galerie »
  const dt = new DataTransfer();
  for (let i = 0; i < n; i++) { const cv = document.createElement('canvas'); cv.width = 200; cv.height = 150; const g = cv.getContext('2d'); g.fillStyle = ['#2F9BDC', '#E8742A', '#1FAF7E', '#8B6CF0', '#C98A0B'][i % 5]; g.fillRect(0, 0, 200, 150); g.fillStyle = '#fff'; g.fillRect(20, 90, 160, 30); const b = await new Promise(r => cv.toBlob(r, 'image/png')); dt.items.add(new File([b], 'test' + i + '.png', { type: 'image/png' })); }
  const i = document.querySelector('#nGal'); i.files = dt.files; i.dispatchEvent(new Event('change', { bubbles: true }));
}, n);

(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  /* ===== 1. fonctionnel (390 × 844, nuit) ===== */
  { const { c, p, errs } = await mk(b, 390, 844, 'night'); await goNotes(p);
    t(await p.$$eval('#nSubs [data-nt]', a => a.length) === 3, '3 onglets internes');
    t(await p.$$eval('#nSubs svg', a => a.length) >= 3 && !/[\u{1F300}-\u{1FAFF}\u2705\u{1F527}]/u.test(await p.textContent('#nSubs')), 'onglets avec icônes SVG, sans émojis');
    t(await p.$$eval('#nTypes .ntp', a => a.length) === 6, '6 pastilles de type');
    t((await p.textContent('#noteList')).includes('Ton journal de bord est vide') && !(await p.textContent('#noteList')).includes('Aucune note.'), 'état vide illustré');
    t(await p.$('#noteList svg.nill') !== null, 'dessin SVG de l’état vide');
    // texte vide : message, rien d'ajouté
    await p.click('#nAdd'); t((await p.textContent('#nErr')).length > 0 && await p.evaluate(async () => (await db.all('notes')).length) === 0, 'note vide refusée avec message');
    // sans donnée fraîche : contexte absent, position absente
    await fakeData(p, false);
    await p.click('#nTypes .ntp:nth-child(2)'); await p.fill('#nText', 'Note sans données fraîches'); await p.click('#nAdd'); await p.waitForTimeout(300);
    let n = await p.evaluate(async () => (await db.all('notes'))[0]);
    t(n && n.type === 'Météo' && n.ctx === undefined && n.lat === null, 'donnée périmée : ni contexte ni position stockés (' + JSON.stringify(n && n.ctx) + ')');
    t(!(await p.textContent('#noteList')).match(/Cap|Vitesse|Prof\./), 'aucune pastille de contexte sans donnée fraîche');
    // une note par type, avec données fraîches
    await fakeData(p, true); await p.evaluate(() => { T.aws = NOW() - 60000; T.awa = NOW() - 60000; });
    const types = ['Événement', 'Météo', 'Équipage', 'Moteur / entretien', 'Mouillage / port', 'Autre'];
    for (let i = 0; i < 6; i++) {
      await p.evaluate(() => nComp(true));
      await p.click(`#nTypes .ntp:nth-child(${i + 1})`);
      t(await p.getAttribute(`#nTypes .ntp:nth-child(${i + 1})`, 'aria-checked') === 'true', 'pastille ' + types[i] + ' sélectionnée');
      await p.fill('#nText', 'Note ' + types[i] + ' ' + i); await fakeData(p, true); await p.evaluate(() => { T.aws = NOW() - 60000; T.awa = NOW() - 60000; });
      await p.click('#nAdd'); await p.waitForTimeout(250);
    }
    const all = await p.evaluate(async () => (await db.all('notes')).sort((a, b) => a.t - b.t));
    t(all.length === 7, '7 notes (1 sans données + 6 types) : ' + all.length);
    t(types.every((ty, i) => all[i + 1] && all[i + 1].type === ty), 'un type par note');
    const c1 = all[1];
    t(c1.ctx && c1.ctx.hdg === 245 && c1.ctx.sog === 6.2 && typeof c1.ctx.tws === 'number' && c1.ctx.twd === 230 && c1.ctx.depth === 8.4 && c1.ctx.baro === 1016, 'contexte frais capturé : ' + JSON.stringify(c1.ctx));
    t(c1.ctx && c1.ctx.aws === undefined && c1.ctx.awa === undefined, 'vent apparent périmé non stocké');
    t(c1.lat === 47.52 && c1.lon === -3.05, 'position capturée');
    t(await p.evaluate(() => $$('#noteList .nchip').length) >= 6, 'pastilles de contexte affichées');
    t(await p.evaluate(() => $$('#noteList .ndot').length) === 7, 'ligne de temps : une pastille par note');
    // anciennes notes (ancien format) et type inconnu
    await p.evaluate(async () => { const t0 = NOW() - 5 * 86400e3; await db.put('notes', { id: 'old1', t: t0, type: 'Événement', text: 'Ancienne note sans contexte', trip: null, lat: 47.5, lon: -3.0 }); await db.put('notes', { id: 'old2', t: t0 - 1e6, type: 'Type inconnu', text: 'Ancienne note type libre', trip: 'nexiste-pas', lat: null, lon: null }); await renderNotes(); });
    await p.waitForTimeout(250);
    t((await p.textContent('#noteList')).includes('Ancienne note sans contexte') && (await p.textContent('#noteList')).includes('Ancienne note type libre'), 'anciennes notes affichées');
    // photos : aperçu avant ajout, ajout, visionneuse
    await p.evaluate(() => nComp(true)); await p.fill('#nText', 'Note avec photos'); await png(p, 3); await p.waitForTimeout(400);
    t(await p.$$eval('#nPend .npv', a => a.length) === 3, 'vignettes d’aperçu avant ajout');
    await p.click('#nPend .npv button'); t(await p.$$eval('#nPend .npv', a => a.length) === 2, 'retirer une photo avant ajout');
    await p.click('#nAdd'); await p.waitForTimeout(900);
    t(await p.evaluate(async () => (await db.all('photos')).filter(x => x.note).length) === 2, '2 photos enregistrées');
    t(await p.$$eval('#noteList .nphb', a => a.length) === 2, 'vignettes dans la carte');
    await p.click('#noteList .nphb'); await p.waitForTimeout(500);
    t(await p.$('#pvN') !== null, 'visionneuse ouverte, navigation entre photos');
    await p.click('#pvN'); await p.waitForTimeout(300); t((await p.textContent('body')).includes('2 / 2'), 'photo suivante');
    await p.click('#pvX'); await p.waitForTimeout(200);
    // recherche, filtres, compteur
    const cnt = () => p.evaluate(() => $$('#noteList .nc').length);
    t(await cnt() === 10, '10 notes affichées : ' + await cnt());
    await p.fill('#nQ', 'photos'); await p.waitForTimeout(300); t(await cnt() === 1, 'recherche plein texte');
    t((await p.textContent('#nCnt')).includes('1 / 10'), 'compteur filtré : ' + await p.textContent('#nCnt'));
    await p.fill('#nQ', 'ANCIENNE note'); await p.waitForTimeout(300); t(await cnt() === 2, 'recherche insensible à la casse et aux accents');
    await p.fill('#nQ', 'zzzz'); await p.waitForTimeout(300); t((await p.textContent('#noteList')).includes('Aucune note ne correspond'), 'aucun résultat : message');
    await p.click('#noteList [data-rst]'); await p.waitForTimeout(300); t(await cnt() === 10, 'réinitialiser les filtres');
    await p.click('#nFbt'); await p.click('#nFTypes .ntp:nth-child(2)'); await p.waitForTimeout(300);
    t(await cnt() === 2, 'filtre par type (Météo : 2) : ' + await cnt());
    await p.click('#nFTypes .ntp:nth-child(2)'); await p.waitForTimeout(200);
    await p.selectOption('#nFPer', 'd1'); await p.waitForTimeout(300); t(await cnt() === 8, 'filtre période 24 h : ' + await cnt());
    await p.selectOption('#nFPer', 'all'); await p.waitForTimeout(200);
    // épingle
    await p.evaluate(() => { const e = document.querySelector('[data-note="old1"] [data-pin]'); e.scrollIntoView(); }); await p.click('[data-note="old1"] [data-pin]'); await p.waitForTimeout(400);
    t(await p.evaluate(async () => (await db.all('notes')).find(n => n.id === 'old1').pin === true), 'épingle enregistrée');
    t(await p.evaluate(() => document.querySelector('#noteList .nday').classList.contains('npin') && !!document.querySelector('.npin [data-note="old1"]')), 'note épinglée en tête');
    // modification
    await p.click('[data-note="old2"] [data-nedit]'); await p.waitForTimeout(300);
    t(await p.$$eval('#nnTy .ntp', a => a.length) === 6, 'édition : pastilles de type');
    await p.click('#nnTy .ntp:nth-child(5)'); await p.fill('#nnN', 'Ancienne note modifiée'); await p.click('#nnS'); await p.waitForTimeout(400);
    const o2 = await p.evaluate(async () => (await db.all('notes')).find(n => n.id === 'old2'));
    t(o2.text === 'Ancienne note modifiée' && o2.type === 'Mouillage / port' && o2.edited === true, 'modification enregistrée');
    // suppression avec confirmation
    let asked = false; p.removeAllListeners('dialog'); p.on('dialog', d => { asked = d.type() === 'confirm'; d.dismiss(); });
    await p.click('[data-note="old2"] [data-del]'); await p.waitForTimeout(300);
    t(asked && await p.evaluate(async () => (await db.all('notes')).some(n => n.id === 'old2')), 'suppression demande confirmation, refus = conservée');
    p.removeAllListeners('dialog'); p.on('dialog', d => d.accept());
    await p.click('[data-note="old2"] [data-del]'); await p.waitForTimeout(400);
    t(!(await p.evaluate(async () => (await db.all('notes')).some(n => n.id === 'old2'))), 'suppression confirmée');
    // sauvegarde / restauration
    const dl = p.waitForEvent('download'); await p.evaluate(() => document.querySelector('#bExport').click()); const d = await dl;
    const f = path.join(os.tmpdir(), 'notes-test-sauv.json'); await d.saveAs(f);
    const J = JSON.parse(fs.readFileSync(f, 'utf8'));
    t(Array.isArray(J.notes) && J.notes.length === 9 && J.notes.some(n => n.pin) && J.notes.some(n => n.ctx) && J.photos.length === 2, 'sauvegarde : notes, champs facultatifs et photos (' + J.notes.length + ')');
    await clearAll(p); t(await p.evaluate(async () => (await db.all('notes')).length) === 0, 'journal vidé');
    await p.setInputFiles('#bImport', f); await p.waitForTimeout(1200);
    const rest = await p.evaluate(async () => ({ n: (await db.all('notes')).length, ph: (await db.all('photos')).length, pin: (await db.all('notes')).filter(n => n.pin).length }));
    t(rest.n === 9 && rest.ph === 2 && rest.pin === 1, 'restauration identique : ' + JSON.stringify(rest));
    await goNotes(p);
    t(errs.length === 0, 'aucune erreur JS (notes) : ' + errs.join(' | '));
    await c.close(); }

  /* ===== 2. check-lists et entretien ===== */
  { const { c, p, errs } = await mk(b, 390, 844, 'night'); await p.evaluate(() => { go('notes'); noteTab('chk'); }); await p.waitForTimeout(400);
    const ring = () => p.evaluate(() => document.querySelector('.ckl[data-l="dep"] .ckring text').textContent);
    t(await ring() === '0%', 'check-list : progression de départ ' + await ring());
    await p.evaluate(() => document.querySelector('.ckl[data-l="dep"]').scrollIntoView());
    const boxes = await p.$$('.ckl[data-l="dep"] .ckcb input'); const bb = await boxes[0].boundingBox();
    t(bb.width >= 44 && bb.height >= 44, 'cases ≥ 44 px : ' + Math.round(bb.width) + '×' + Math.round(bb.height));
    await boxes[0].click(); await p.waitForTimeout(500); t(await ring() === '10%', 'progression après une case : ' + await ring());
    t(await p.evaluate(() => CHKS.lists.find(l => l.id === 'dep').items[0].done === true), 'case enregistrée');
    for (let i = 1; i < 10; i++) { await (await p.$$('.ckl[data-l="dep"] .ckcb input'))[i].click({ force: true }); await p.waitForTimeout(330); }
    t(await ring() === '100%' && await p.$('.ckl[data-l="dep"].fin') !== null, 'liste terminée mise en valeur');
    t(await p.evaluate(() => getComputedStyle(document.querySelector('.ckl[data-l="dep"] .ckit.dn .ckx')).textDecorationLine.includes('line-through')), 'éléments cochés barrés');
    await p.click('.ckl[data-l="dep"] [data-reset]'); await p.waitForTimeout(300); t(await ring() === '0%', 'tout décocher');
    // contrôle périodique : « fait » met à jour l'échéance
    await p.click('.ckl[data-l="per"] [data-done]'); await p.waitForTimeout(300);
    t(await p.evaluate(() => !!CHKS.lists.find(l => l.id === 'per').items[0].last) && /Dans/.test(await p.textContent('.ckl[data-l="per"] .ckit.per small')), 'contrôle périodique : échéance calculée');
    // entretien : échéances vert / orange / rouge
    await p.evaluate(() => { const d = 864e5, n = NOW(); MNT.length = 0; MNT.push(
      { id: 'a', t: n - 400 * d, cat: 'engine', title: 'Vidange', note: 'huile', h: null, cost: 80, next: { n: 12, u: 'm' } },
      { id: 'b', t: n - 28 * d, cat: 'safety', title: 'Fusées', note: '', h: null, cost: 0, next: { n: 30, u: 'd' } },
      { id: 'c', t: n - 10 * d, cat: 'hull', title: 'Anodes', note: '', h: null, cost: 0, next: { n: 12, u: 'm' } },
      { id: 'd', t: n - 30 * d, cat: 'sail', title: 'Sans échéance', note: 'x', h: null, cost: 12, next: null }); mnSave(); noteTab('mnt'); }); await p.waitForTimeout(400);
    t(await p.$('.mnop.late') !== null && await p.$('.mnop.soon') !== null && await p.$('.mnop.ok') !== null, 'entretien : rouge, orange et vert');
    t(await p.$$eval('.mnop', a => a.length) === 3 && await p.$$eval('.mnrow', a => a.length) === 4, 'cartes par opération (3) et journal complet (4)');
    t(/En retard/.test(await p.textContent('.mnop.late .mnstate')), 'état « en retard »');
    await p.click('.mnop.late [data-mdone]'); await p.waitForTimeout(300);
    t(await p.evaluate(() => MNT.length) === 5 && await p.$('.mnop.late') === null, '« fait aujourd’hui » : nouvelle entrée, plus en retard');
    await p.click('[data-mhist]'); await p.waitForTimeout(300); t(await p.$$eval('.mnhr', a => a.length) >= 1, 'historique');
    await p.click('#mhX'); await p.waitForTimeout(150);
    // nouvelle intervention via le formulaire
    await p.click('#mnAdd'); await p.fill('#mnT', 'Winch'); await p.fill('#mnNn', '3'); await p.click('#mnS'); await p.waitForTimeout(300);
    t(await p.evaluate(() => MNT.some(m => m.title === 'Winch' && m.next && m.next.n === 3)), 'nouvelle intervention enregistrée');
    // anciens formats : check-lists et entretien stockés sans les champs récents
    t(await p.evaluate(() => { localStorage.setItem('maint', JSON.stringify([{ id: 'z', t: Date.now() - 864e5, cat: 'inconnue', title: 'Ancien', note: '', h: null, cost: 0, next: null }])); MNT = JSON.parse(localStorage.getItem('maint')); mnRender(); return document.querySelectorAll('.mnrow').length === 1; }), 'entretien ancien format affiché');
    t(errs.length === 0, 'aucune erreur JS (check-lists / entretien) : ' + errs.join(' | '));
    await c.close(); }

  /* ===== 3. langues : aucun texte français résiduel ===== */
  { const { c, p, errs } = await mk(b, 1440, 900, 'night'); await p.evaluate(async () => { go('notes'); await db.put('notes', { id: 'L1', t: NOW() - 3600e3, type: 'Météo', text: 'x', trip: null, lat: 47.5, lon: -3, ctx: { hdg: 10, sog: 5, tws: 12, depth: 7, baro: 1010 }, pin: true }); await db.put('notes', { id: 'L2', t: NOW() - 90000e3, type: 'Autre', text: 'y', trip: null, lat: null, lon: null }); MNT.length = 0; MNT.push({ id: 'q', t: NOW() - 400 * 864e5, cat: 'engine', title: 'Z', note: '', h: null, cost: 0, next: { n: 12, u: 'm' } }); mnSave(); });
    for (const lang of ['nl', 'en', 'de', 'es']) {
      await p.evaluate(l => { I18N.setLang(l); go('notes'); }, lang); await p.waitForTimeout(500);
      for (const tab of ['notes', 'chk', 'mnt']) {
        await p.evaluate(x => noteTab(x), tab); await p.waitForTimeout(450);
        const txt = await p.evaluate(() => { const o = []; const w = document.createTreeWalker(document.querySelector('#v-notes'), NodeFilter.SHOW_TEXT); let n; while (n = w.nextNode()) { const e = n.parentElement; if (e.closest('.hide,[data-notr],script,style')) continue; if (!e.offsetParent && e.tagName !== 'BODY') continue; const s = n.data.trim(); if (s) o.push(s) } document.querySelectorAll('#v-notes [aria-label],#v-notes [placeholder],#v-notes [title]').forEach(e => { if (e.closest('.hide')) return; ['aria-label', 'placeholder', 'title'].forEach(a => { const v = e.getAttribute(a); if (v) o.push(v) }) }); return o });
        const bad = [...new Set(txt.filter(s => s.split(/[\s·/:]+/).some(w => FR.test(w) && !FR_OK.test(w)) && !/^(DÉMO)$/.test(s)))];
        t(bad.length === 0, `${lang}/${tab} : français résiduel : ${bad.slice(0, 6).join(' | ')}`);
      }
    }
    await p.evaluate(() => { I18N.setLang('fr'); }); t(errs.length === 0, 'aucune erreur JS (langues) : ' + errs.join(' | ')); await c.close(); }

  /* ===== 4. mise en page : pas de débordement, remplissage ≥ 90 % de la zone disponible ===== */
  const probe = () => {
    const sec = document.querySelector('#v-notes'), D0 = document.documentElement, vw = innerWidth, vh = innerHeight, wide = vw >= 1000, out = {};
    out.scrollW = D0.scrollWidth - vw; out.scrollH = D0.scrollHeight - vh;
    const r = sec.getBoundingClientRect(), cs = getComputedStyle(sec);
    out.zone = { x: r.left + parseFloat(cs.paddingLeft), w: r.width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), top: r.top, h: vh - r.top - 28 };
    const vis = e => { const q = e.getBoundingClientRect(); return q.width > 1 && q.height > 1 && e.offsetParent !== null };
    const tab = ['#nTabNotes', '#nTabChk', '#nTabMnt'].map(s => document.querySelector(s)).find(e => !e.classList.contains('hide'));
    const tr0 = tab.getBoundingClientRect(); out.tab = { w: tr0.width, h: tr0.height, bottom: tr0.bottom };
    const kids = [...tab.querySelectorAll('.njL,.njR,.ckcard,.cknotif,.mnsum,.mnop,.mnbar,.mnj,.ncomp,.nfil,#noteList')].filter(vis);
    if (kids.length) { const x0 = Math.min(...kids.map(e => e.getBoundingClientRect().left)), x1 = Math.max(...kids.map(e => e.getBoundingClientRect().right)); out.contentW = x1 - x0; }
    // débordement horizontal d'un élément de l'onglet
    out.over = [...sec.querySelectorAll('*')].filter(vis).filter(e => !e.closest('.hide,svg')).filter(e => { const q = e.getBoundingClientRect(); return q.right > vw + 1 || q.left < -1 }).slice(0, 3).map(e => e.className || e.tagName);
    out.small = [...sec.querySelectorAll('button,.ckcb input,input:not([type=hidden]):not([type=file]),select,textarea,label.b')].filter(vis).filter(e => !e.closest('.hide')).filter(e => { const q = e.getBoundingClientRect(); return (q.height < 43.5 || q.width < 43.5) && !(e.type === 'search' || e.tagName === 'TEXTAREA' && 0) && !(q.width > 100 && q.height >= 43.5) }).slice(0, 5).map(e => (e.id || e.className || e.tagName) + ' ' + Math.round(e.getBoundingClientRect().width) + '×' + Math.round(e.getBoundingClientRect().height));
    if (wide) { for (const s of ['.njL', '.njR', '#noteList']) { const e = document.querySelector(s); if (e && vis(e)) { const q = e.getBoundingClientRect(); out[s] = { top: q.top, h: q.height, bottom: q.bottom, sc: e.scrollHeight > e.clientHeight + 1 }; } } }
    return out;
  };
  const seedMany = p => p.evaluate(async () => {
    const H = 3600e3, now = NOW(); await db.put('trips', { id: 'T1', name: 'Trajet test', open: false, start: now - 30 * H, end: now - 20 * H, points: Array.from({ length: 20 }, (_, i) => ({ lat: 47.5 + i * 0.004, lon: -3.05 + i * 0.005 + Math.sin(i) * 0.002 })), log: [] });
    for (let i = 0; i < 14; i++) await db.put('notes', { id: 's' + i, t: now - i * 5 * H, type: ['Événement', 'Météo', 'Équipage', 'Moteur / entretien', 'Mouillage / port', 'Autre'][i % 6], text: 'Note de test numéro ' + i + ' — un texte assez long pour passer à la ligne sur un petit écran de téléphone.', trip: i < 5 ? 'T1' : null, lat: i % 2 ? 47.52 + i * 0.001 : null, lon: i % 2 ? -3.05 : null, ctx: i % 2 ? { hdg: 200, sog: 5.5, tws: 12, depth: 8 } : undefined, pin: i === 3 });
    MNT.length = 0; for (let i = 0; i < 6; i++)MNT.push({ id: 'm' + i, t: now - (i * 70) * 864e5, cat: ['engine', 'rig', 'sail', 'hull', 'elec', 'safety'][i], title: 'Opération ' + i, note: 'n', h: null, cost: 10, next: { n: 6, u: 'm' } }); mnSave(); await renderNotes();
  });
  for (const theme of ['night', 'day', 'red', 'classic']) for (const [w, h] of SIZES) {
    if (theme !== 'night' && ![[390, 844], [1440, 900], [1180, 820]].some(s => s[0] === w)) continue;
    const { c, p, errs } = await mk(b, w, h, theme === 'classic' ? 'night' : theme, theme === 'classic' ? { look: 'classic' } : {});
    await goNotes(p); await seedMany(p); await p.waitForTimeout(400);
    for (const tab of ['notes', 'chk', 'mnt']) {
      await p.evaluate(x => noteTab(x), tab); await p.waitForTimeout(500);
      const r = await p.evaluate(probe), tag = `${theme} ${w}×${h} ${tab}`;
      t(r.scrollW <= 1, tag + ' : débordement horizontal de la page ' + r.scrollW);
      t(r.over.length === 0, tag + ' : éléments hors écran ' + r.over.join(','));
      if (theme !== 'classic') t(r.small.length === 0, tag + ' : cibles < 44 px ' + r.small.join(' ; '));
      if (w >= 1000 && theme !== 'classic') {
        t(r.scrollH <= 1, tag + ' : la page défile (' + r.scrollH + ')');
        t(r.tab.bottom - r.zone.top >= r.zone.h * 0.9, tag + ' : hauteur utile ' + Math.round(r.tab.bottom - r.zone.top) + ' / ' + Math.round(r.zone.h));
        t(r.contentW >= r.zone.w * 0.9, tag + ' : largeur utile ' + Math.round(r.contentW) + ' / ' + Math.round(r.zone.w));
        if (tab === 'notes') { t(r['.njR'] && r['.njR'].h >= r.zone.h * 0.9 - 80, tag + ' : colonne du fil pleine hauteur'); t(r['#noteList'] && r['#noteList'].sc, tag + ' : le fil défile dans son cadre'); }
      }
      if (SHOTS && (theme !== 'classic' || w === 1440)) await p.screenshot({ path: path.join(SHOTS, `t-${theme}-${w}x${h}-${tab}.png`) });
    }
    t(errs.length === 0, `${theme} ${w}×${h} : erreurs JS ${errs.join(' | ')}`); await c.close();
  }
  await b.close();
  console.log(ko ? `${ko} échec(s), ${ok} vérifications réussies` : `${ok} vérifications réussies`);
  process.exit(ko ? 1 : 0);
})();
