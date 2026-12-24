'use strict';
/* Test du « Plan du constructeur » (Notes › Entretien) — Playwright.
   Usage : NODE_PATH=$(npm root -g) node test/entretien-plan.js. Chrome : /usr/bin/google-chrome. Hors ligne. */
const { chromium } = require('playwright'), path = require('path'), fs = require('fs');
// servie par une adresse http fictive (aucun réseau) : en file://, Chrome peut perdre le stockage local au rechargement
const URL = 'http://appli.test/index.html', WWW = path.join(__dirname, '..', 'www');
let ok = 0, ko = 0;
const t = (c, m) => { if (c) ok++; else { ko++; console.log('ECHEC : ' + m); } };

async function mk(b, w, lang, maint) {
  const c = await b.newContext({ viewport: { width: w, height: 844 }, serviceWorkers: 'block', acceptDownloads: true });
  await c.route(u => !/^(data|blob):/.test(u.href), r => {
    const u = new global.URL(r.request().url()), f = path.join(WWW, path.normalize(decodeURIComponent(u.pathname)));
    return u.host === 'appli.test' && f.startsWith(WWW) && fs.existsSync(f) && fs.statSync(f).isFile() ? r.fulfill({ path: f }) : r.abort(); });
  await c.addInitScript(([lang, maint]) => {
    if (localStorage.getItem('cfg')) return;
    localStorage.setItem('cfg', JSON.stringify({ src: 'ydwg', ydHost: '127.0.0.1', ydPort: 9, lang })); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1');
    if (maint) localStorage.setItem('maint', JSON.stringify(maint));
  }, [lang, maint || null]);
  const p = await c.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/ERR_|WebSocket|Failed to load/.test(m.text())) errs.push(m.text()); }); p.on('dialog', d => d.accept());
  await p.goto(URL); await p.waitForTimeout(1200);
  await p.evaluate(() => { go('notes'); noteTab('mnt'); }); await p.waitForTimeout(300);
  return { c, p, errs };
}
const pick = async (p, brand, model) => { await p.click('#mnPlanGo'); await p.click(`[data-pb="${brand}"]`); if (model) await p.selectOption('#plMod', model); await p.waitForTimeout(250); };
const over = p => p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || [...document.querySelectorAll('#nTabMnt *, .modal *')].some(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1); }));
const old = () => [{ id: 'a', t: Date.now() - 100 * 864e5, cat: 'engine', title: 'Vidange moteur', note: 'à moi', h: 812, cost: 90, next: { n: 12, u: 'm' } }];

(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  { const { c, p, errs } = await mk(b, 390, 'fr', old());
    /* données embarquées */
    const d = await p.evaluate(() => ({ ids: MPLANS.map(x => x.id), bad: MPLANS.flatMap(x => x.ops.filter(o => !MP_OPS[o[0]] || !(o[1] || o[2] || o[3]) || (o[4] && !MP_NT[o[4]])).map(o => x.id + ':' + o[0])), models: MPLANS.flatMap(x => x.models) }));
    t(d.bad.length === 0, 'chaque opération a un libellé et au moins une valeur : ' + d.bad);
    t(!d.models.some(m => /N2\.|Beta|1GM|D2-50|D2-60|4JH45/.test(m)), 'aucun modèle écarté n’est embarqué : ' + d.models);
    /* Autre moteur et Volvo D1-20 */
    await pick(p, 'Volvo Penta', 'D1-20');
    let r = await p.evaluate(() => mpRows().map(r => [r.op, r.v.h, r.v.m, r.on]));
    const g = op => r.find(x => x[0] === op), eq = (op, h, mo) => g(op) && g(op)[1] === h && g(op)[2] === mo;
    t(eq('huile', 200, 12) && eq('prefiltre_r', 400, 12) && eq('turbine_r', 400, 24) && eq('soupapes_a', 600, 0) && eq('courroie_r', 600, 48) && eq('coolant', 8000, 48) && eq('ctl200', 200, 12) && eq('ctl400', 400, 12), 'valeurs D1-20 du manuel 7748803 : ' + JSON.stringify(r));
    t(!g('sd_joint_r') && !g('cables_r') && r.every(x => x[3]), 'sans réponse : ni embase ni Xact ; le reste coché');
    await p.click('[data-ptr="arbre"]'); t(await p.evaluate(() => mpRows().find(r => r.op === 'ctl200').items.some(i => i.id === 'joint_i') && !mpRows().some(r => r.op === 'sd_joint_r')), 'ligne d’arbre');
    await p.click('[data-peq="xact"]'); t(await p.evaluate(() => mpRows().some(r => r.op === 'cables_r')), 'Xact');
    await p.click('[data-peq="xact"]');
    await p.click('[data-ptr="sd"]'); r = await p.evaluate(() => mpRows().map(r => [r.op, r.v.h, r.v.m, r.on]));
    t(eq('sd_joint_r', 0, 84) && await p.evaluate(() => !mpRows().find(r => r.op === 'ctl200').items.some(i => i.id === 'joint_i') && mpRows().find(r => r.op === 'ctl400').items.some(i => i.id === 'sd_joint_c')), 'embase S');
    t((await p.textContent('#nTabMnt')).includes('100 à 200 h'), 'fourchette de vidange affichée');
    await p.click('[data-pd="v13|ctl200"] summary'); await p.click('[data-pon="v13|ctl200|batterie"]'); await p.waitForTimeout(200);
    t(await p.evaluate(() => !mpRows().find(r => r.op === 'ctl200').items.find(i => i.id === 'batterie').on) && await p.$('[data-pd="v13|ctl200"][open]') !== null, 'contrôle décoché, détail resté ouvert');
    const txt = await p.textContent('#nTabMnt');
    t(txt.includes('Valeurs indicatives relevées dans le manuel du constructeur. Ton manuel et ton usage passent avant.'), 'phrase fixe');
    t(txt.includes('Volvo Penta, manuel d’instructions D1, D2, réf. 7748803') && txt.includes('06-2013'), 'source visible');
    t(await p.$$eval('.plrow', a => a.every(e => e.textContent.includes('réf. 7748803 · 06-2013 · p. 3'))), 'source sur chaque valeur');
    t(!(await over(p)), 'pas de débordement à 390 px');
    t(await p.$$eval('#nTabMnt button, #nTabMnt select, #nTabMnt .plck, #nTabMnt input:not([type=checkbox])', a => a.filter(e => e.getBoundingClientRect().height < 43.5).map(e => e.id || e.className)).then(a => a.length === 0), 'cibles tactiles ≥ 44 px');
    /* modifier, retrouver après rechargement, revenir */
    await p.click('[data-pv="v13|prefiltre_r"]'); await p.fill('#pvH', '150'); await p.click('#pvS'); await p.waitForTimeout(250);
    t((await p.textContent('.plrow[data-k="v13|prefiltre_r"]')).includes('modifiée par toi'), 'marquée « modifiée par toi »');
    await p.reload(); await p.waitForTimeout(1200); await p.evaluate(() => { go('notes'); noteTab('mnt'); }); await p.click('#mnPlanGo'); await p.waitForTimeout(250);
    t(await p.evaluate(() => MP.model === 'D1-20' && mpRows().find(r => r.op === 'prefiltre_r').v.h === 150), 'réglage conservé après rechargement');
    await p.click('[data-pv="v13|prefiltre_r"]'); await p.click('#pvR'); await p.waitForTimeout(200);
    t(await p.evaluate(() => !MP.ov['v13|prefiltre_r'] && mpRows().find(r => r.op === 'prefiltre_r').v.h === 400), 'retour à la valeur du constructeur');
    await p.click('[data-pv="v13|prefiltre_r"]'); await p.fill('#pvH', '150'); await p.click('#pvS');
    /* décocher, doublon, création */
    await p.click('[data-pon="v13|air_r"]'); await p.waitForTimeout(200);
    t(await p.$('.plrow[data-k="v13|huile"] .pldup') !== null, 'carte équivalente « Vidange moteur » signalée');
    const NB = await p.evaluate(() => mpRows().filter(r => r.on).length - 1);
    await p.click('#plCreate'); await p.waitForTimeout(300);
    let m = await p.evaluate(() => MNT);
    t(m.filter(x => x.todo).length === NB && !m.some(x => /Filtre à air : remplacement/.test(x.title)), 'cartes créées, décochée exclue : ' + m.length);
    t(!m.some(x => x.title === 'Huile moteur et filtre à huile') && m.find(x => x.id === 'a').next.n === 12 && !m.find(x => x.id === 'a').plan, '« Laisser » : carte d’origine intacte, pas de doublon');
    t(await p.$$eval('.mnop', a => a.length) === NB + 1 && await p.$$eval('.mnrow', a => a.length) === 1, 'les cartes à renseigner ne sont pas des interventions');
    t((await p.textContent('.mnops')).includes('À renseigner'), 'état « à renseigner »');
    t(!(await over(p)), 'cartes : pas de débordement');
    t(await p.evaluate(() => { const x = MNT.find(q => q.plan && q.plan.op === 'ctl200'); return x.plan.items.length === 9 && !x.plan.items.includes('batterie'); }) && (await p.textContent('.mnops')).includes('Détail (9)'), 'fiche : détail des contrôles groupés');
    /* mise à jour de la carte existante, sans doublon au second passage */
    await p.click('#mnPlanGo'); await p.selectOption('[data-pa="v13|huile"]', 'maj'); await p.click('#plCreate'); await p.waitForTimeout(300);
    m = await p.evaluate(() => MNT);
    const a = m.find(x => x.id === 'a');
    t(m.length === NB + 1 && a.next.n === 12 && a.next.h === 200 && a.plan.op === 'huile' && a.note === 'à moi' && a.cost === 90, '« Mettre à jour » : même carte, historique gardé : ' + m.length + ' ' + JSON.stringify(a.next));
    /* double critère : au premier atteint */
    t(await p.evaluate(() => { D.engHours = 812 + 250; T.engHours = NOW(); const d = mnDue(MNT.find(x => x.id === 'a')); return d.st === 'late' && / h/.test(d.txt) && !!d.at; }), 'retard par les heures avant la date');
    t(await p.evaluate(() => { D.engHours = 813; T.engHours = NOW(); const x = MNT.find(x => x.id === 'a'), d = mnDue({ ...x, t: NOW() - 400 * 864e5 }); return d.st === 'late' && / j/.test(d.txt); }), 'retard par la date avant les heures');
    /* Fait aujourd'hui : garde les deux critères et le plan */
    const id = await p.evaluate(() => MNT.find(x => x.plan.op === 'prefiltre_r').id);
    await p.click(`[data-mdone="${id}"]`); await p.waitForTimeout(250);
    const f = await p.evaluate(() => MNT.filter(x => x.plan && x.plan.op === 'prefiltre_r'));
    t(f.length === 1 && !f[0].todo && f[0].next.h === 150 && f[0].next.n === 12 && f[0].plan.mod === true, 'fait aujourd’hui : ' + JSON.stringify(f));
    t((await p.textContent(`.mnop[data-opid="${f[0].id}"]`)).includes('modifiée par toi'), 'carte marquée modifiée');
    await p.click(`[data-prev="${f[0].id}"]`); await p.waitForTimeout(250);
    t(await p.evaluate(i => { const x = MNT.find(q => q.id === i); return x.next.h === 400 && !x.plan.mod && !MP.ov['v13|prefiltre_r']; }, f[0].id), 'revenir à la valeur depuis la carte');
    /* modifier une carte « à renseigner » sans la déclarer faite */
    const id2 = await p.evaluate(() => MNT.find(x => x.plan.op === 'coolant').id);
    await p.click(`.mnop[data-opid="${id2}"] .mnbt [data-me]`); await p.fill('#mnNh', '400'); await p.click('#mnS'); await p.waitForTimeout(250);
    t(await p.evaluate(i => { const x = MNT.find(q => q.id === i); return x.todo && x.next.h === 400 && x.next.n === 48 && x.plan.mod; }, id2), 'fréquence changée, toujours à renseigner');
    /* sauvegarde */
    const [dl] = await Promise.all([p.waitForEvent('download'), p.evaluate(() => { go('set'); document.querySelector('#bExport').click(); })]);
    const j = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
    t(j.maintPlan && j.maintPlan.model === 'D1-20' && j.maintPlan.ov['v13|coolant'].h === 400 && j.maintPlan.trans === 'sd' && j.maint.length === NB + 1, 'sauvegarde : réglages et échéances');
    await p.evaluate(() => { MP = mpNorm(); mpSave(); MNT = []; mnSave(); });
    await p.setInputFiles('#bImport', { name: 's.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(j)) }); await p.waitForTimeout(800);
    t(await p.evaluate(n => MP.model === 'D1-20' && MP.trans === 'sd' && MNT.length === n, NB + 1), 'restauration');
    t(errs.length === 0, 'aucune erreur console : ' + errs.join(' | '));
    await c.close(); }
  /* Autre moteur, et création avec la date du dernier entretien */
  { const { c, p, errs } = await mk(b, 360, 'fr');
    await pick(p, 'autre');
    t(await p.$$eval('.plrow', a => a.length) === 0 && (await p.textContent('#nTabMnt')).includes('Aucune valeur n’est proposée'), 'autre moteur : aucune valeur');
    await p.click('#plAdd'); await p.click('#paS'); t((await p.textContent('#paE')).length > 0, 'opération vide refusée');
    await p.fill('#paT', 'Vidange maison'); await p.fill('#paH', '100'); await p.click('#paS'); await p.waitForTimeout(250);
    await p.fill('#plD', '2026-03-01'); await p.fill('#plH', '500'); await p.click('#plCreate'); await p.waitForTimeout(250);
    t(await p.evaluate(() => MNT.length === 1 && !MNT[0].todo && MNT[0].h === 500 && MNT[0].next.u === 'h' && MNT[0].next.n === 100), 'carte avec date et heures');
    await p.click('#mnPlanGo'); await p.click('[data-pb="Yanmar"]'); await p.selectOption('#plMod', '3YM30'); await p.waitForTimeout(250);
    t(!(await over(p)), 'pas de débordement à 360 px');
    await p.click('[data-pv="ym|coude"]'); t(!(await over(p)), 'fenêtre de fréquence à 360 px');
    t(errs.length === 0, 'aucune erreur console (360) : ' + errs.join(' | '));
    await c.close(); }
  /* 5 langues */
  for (const lang of ['nl', 'en', 'de', 'es']) {
    const { c, p, errs } = await mk(b, 390, lang);
    const seen = [];
    for (const [br, mo] of [['Volvo Penta', 'D1-20'], ['Volvo Penta', 'D2-55'], ['Volvo Penta', 'MD2030'], ['Yanmar', '3YM20'], ['Yanmar', '4JH5E'], ['Vetus', 'M2.06']]) {
      if (await p.$('#mnPlanGo')) await p.click('#mnPlanGo');
      await p.click(`[data-pb="${br}"]`); await p.selectOption('#plMod', mo); if (await p.$('[data-ptr]')) { await p.click('[data-ptr="sd"]'); for (const k of ['retr', 'xact']) await p.check(`[data-peq="${k}"]`); await p.click('[data-pd$="ctl400"] summary'); } await p.waitForTimeout(200);
      seen.push(await p.evaluate(() => [...document.querySelectorAll('#nTabMnt *:not([data-notr]):not(option)')].flatMap(e => [...e.childNodes].filter(n => n.nodeType === 3 && !e.closest('[data-notr]')).map(n => n.data.trim())).filter(Boolean).join('\n')));
      t(!(await over(p)), lang + ' ' + mo + ' : débordement');
    }
    const fr = seen.join('\n').split('\n').map(x => lang === 'de' ? x.replace(/\b(des|du)\b/gi, '') : x).filter(x => /\b(le|la|les|du|des|ton|tes|heures|mois|valeur|manuel|moteur|huile|remplacement|nettoyage|ou)\b/i.test(x) && !(lang === 'nl' && /\b(of)\b/i.test(x)) && !(lang === 'es' && /\b(la|manual|motor|mes|o)\b/i.test(x)));
    t(fr.length === 0, lang + ' : reste du français : ' + [...new Set(fr)].slice(0, 6).join(' / '));
    await p.click('#plCreate'); await p.waitForTimeout(250);
    t(await p.$$eval('.mnop', a => a.length) > 5 && !(await over(p)), lang + ' : cartes');
    t(errs.length === 0, lang + ' : erreur console ' + errs.join(' | '));
    await c.close();
  }
  await b.close();
  console.log(`entretien-plan : ${ok} OK, ${ko} échec(s)`); process.exit(ko ? 1 : 0);
})();
