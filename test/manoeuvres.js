'use strict';
/* Test de l'aide aux manœuvres de port — Playwright. Usage : NODE_PATH=$(npm root -g) node test/manoeuvres.js
   Hors ligne : toute requête non locale est abandonnée. */
const { chromium } = require('playwright'), path = require('path'), fs = require('fs');
const URL = 'http://norohe.test/index.html', WWW = path.join(__dirname, '..', 'www');
const serve = r => { const u = new globalThis.URL(r.request().url()), f = path.join(WWW, decodeURIComponent(u.pathname)); return u.hostname === 'norohe.test' && f.startsWith(WWW) && fs.existsSync(f) ? r.fulfill({ path: f }) : r.abort(); };
let ok = 0, ko = 0;
const t = (c, m) => { if (c) ok++; else { ko++; console.log('ECHEC : ' + m); } };

async function mk(b, lang, w, h, opt) {
  const c = await b.newContext(Object.assign({ viewport: { width: w || 390, height: h || 844 }, serviceWorkers: 'block', acceptDownloads: true }, opt || {}));
  await c.addInitScript(l => { if (!localStorage.getItem('cfg')) { localStorage.setItem('cfg', JSON.stringify({ src: 'ydwg', ydHost: '127.0.0.1', ydPort: 9, lang: l })); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); } }, lang || 'fr');
  const out = [];
  await c.route(/^https?:/, serve);
  const p = await c.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  await p.goto(URL); await p.waitForTimeout(1200);
  return { c, p, errs, out };
}
const Q = '#v-mnv ';
const tap = (p, a, v) => p.click(Q + `[data-a=${a}]` + (v != null ? `[data-v="${v}"]` : ''));
/* parcours en trois étapes : on va à l'étape de la question avant de répondre */
const ETAPE = { type: 1, act: 1, bord: 1, vcl: 2, vdir: 2, ccl: 2, cdir: 2, crew: 3, ext: 3, remous: 3 };
async function decrire(p, reps) { for (const [a, v] of reps) { await tap(p, 'etape', ETAPE[a]); await tap(p, a, v); } }
/* sections repliables : on ouvre celle dont on a besoin, comme au doigt */
async function ouvrir(p, ...ks) { for (const k of ks) { const d = p.locator(Q + `details[data-k="${k}"]`); if (!await d.evaluate(e => e.open)) await d.locator('summary').first().click(); } }
const overflow = p => p.evaluate(() => { const bad = []; document.querySelectorAll('#v-mnv *').forEach(e => { if (e.closest('svg')) return; const r = e.getBoundingClientRect(); if (r.width && (r.right > innerWidth + 1 || r.left < -1)) bad.push(e.tagName + '.' + e.className); }); return { doc: document.documentElement.scrollWidth - innerWidth, bad: bad.slice(0, 4) }; });
const small = p => p.evaluate(() => [...document.querySelectorAll('#v-mnv button, #v-mnv input, #v-mnv summary')].filter(e => e.offsetWidth && (e.offsetHeight < 44 || e.offsetWidth < 44)).map(e => (e.dataset.a || e.tagName) + ' ' + e.offsetWidth + 'x' + e.offsetHeight));

/* dans la page : cherche, pour chaque manœuvre et chaque refus, une situation qui l'atteint */
const search = () => {
  const boats = [], B = { loa: 10, draft: 1.8, mid: true, thr: true, pas: 'droit', trans: 'saildrive', saf: 1, astern: true };
  for (const pas of ['droit', 'gauche', 'peu']) for (const mid of [true, false]) for (const thr of [true, false]) boats.push(Object.assign({}, B, { pas, mid, thr }));
  const got = {}, codes = {};
  const types = ['quai', 'ponton', 'catway', 'box_pieux', 'ducs_albe', 'couple', 'culaquai_pendille', 'culaquai_ancre', 'coffre', 'chenal', 'ecluse', 'ponton_attente'];
  const acts = { quai: ['in', 'out'], ponton: ['in', 'out'], catway: ['in', 'out'], box_pieux: ['in', 'out'], ducs_albe: ['in'], couple: ['in', 'out'], culaquai_pendille: ['in', 'out'], culaquai_ancre: ['in'], coffre: ['in', 'out'], chenal: ['turn', 'wait'], ecluse: ['in'], ponton_attente: ['wait'] };
  const see = (s, b) => { const r = MNV.evaluate(s, b); if (r.code && !codes[r.code]) codes[r.code] = { s, list: r.list.map(x => x.m.id) }; for (const x of r.list) got[x.m.id] = got[x.m.id] || s.type; return r; };
  for (const type of types) for (const act of acts[type]) for (const vdir of ['nul', 'pousse', 'ecarte', 'de_face', 'de_arriere']) for (const vcl of [0, 1, 2, 3]) for (const [cdir, ccl] of [[null, 0], ['de_face', 1], ['de_face', 2], ['de_face', 3], ['pousse', 2]]) for (const crew of [1, 2, 3]) for (const [len, larg] of [[null, null], [1.35, 1.6], [2, 2.5]]) for (const ext of [false, true]) {
    if (ext && type !== 'couple') continue;
    for (const bord of ['babord', 'tribord']) { const b = boats[(vcl + crew) % boats.length]; see({ type, act, vdir, vcl, cdir, ccl, crew, len, larg, bord, vois: { ext } }, b); }
  }
  /* bateaux différents pour les manœuvres qui dépendent de la fiche */
  for (const b of boats) for (const type of types) for (const act of acts[type]) for (const vdir of ['nul', 'pousse', 'ecarte', 'de_face', 'de_arriere']) for (const vcl of [0, 1, 2]) for (const bord of ['babord', 'tribord']) see({ type, act, vdir, vcl, ccl: 0, crew: 3, len: type === 'chenal' ? null : 2, larg: 2.5, bord, vois: { ext: type === 'couple' && act === 'out' && vcl === 1 } }, b);
  see({ type: 'quai', act: 'in', vdir: 'ecarte', vcl: 1, ccl: 0, crew: 2, len: 1.1 }, B);
  see({ type: 'quai', act: 'in', vdir: 'ecarte', vcl: 1, ccl: 0, crew: 2, depth: 1.2 }, B);
  see({ type: 'quai', act: 'in', vcl: null, crew: 2 }, B);
  see({ type: 'couple', act: 'in', vdir: 'de_face', vcl: 1, ccl: 0, crew: 1 }, B);
  return { got, codes, missing: MNV.M.filter(m => !got[m.id]).map(m => m.id), total: MNV.M.length };
};

(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  { const { c, p, errs } = await mk(b, 'fr');
    /* la bibliothèque : 45 manœuvres, statut, animation */
    const lib = await p.evaluate(() => ({ n: MNV.M.length, anim: MNV.M.filter(m => MNV.ANIM.has(m.id)).length, a: MNV.M.filter(m => m.rel === 'a').map(m => m.id).join(' '), non: MNV.M.filter(m => m.rel === 'n').length, st: MNV.M.every(m => ['a', 's', 'n'].includes(m.rel)) }));
    t(lib.n === 45 && lib.anim === 45, '45 manœuvres animées : ' + JSON.stringify(lib));
    t(lib.st && lib.non === 19, 'statut sur chaque manœuvre, 19 non relues');
    t(lib.a === 'A01 A02 A04 A06 A08 A09 A11 B01 B02 B03 B05 B06 C01 C02 C03 C05 C06 C07 D03 E01 F01 F02 F03 G01 G02 G03', 'liste validée : ' + lib.a);
    const s = await p.evaluate(search);
    t(!s.missing.length, 'manœuvres jamais proposées : ' + s.missing);
    for (const k of ['R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'R7', 'R9']) t(!!s.codes[k], 'refus atteint : ' + k);
    for (const k of ['R2', 'R3', 'R4', 'R5', 'R6', 'R7', 'R9']) if (s.codes[k]) t(!s.codes[k].list.length, k + ' : rien n’est proposé ' + s.codes[k].list);
    /* règles précises */
    const r = await p.evaluate(() => {
      const bt = { loa: 10, draft: 1.8 }, ids = x => x.list.map(y => y.m.id);
      const base = { type: 'quai', act: 'in', vdir: 'ecarte', vcl: 1, ccl: 0, crew: 2 };
      return {
        calm: MNV.evaluate(Object.assign({}, base, { vcl: null }), bt),
        unknownBoat: ids(MNV.evaluate(base, {})),
        mid: ids(MNV.evaluate(base, { mid: true })),
        r1: MNV.evaluate({ type: 'coffre', act: 'in', vcl: 3, ccl: 0, crew: 2 }, bt),
        r1q: MNV.evaluate(Object.assign({}, base, { vcl: 3 }), bt),
        shoal: MNV.evaluate(Object.assign({ shoals: [{ x: -0.2, y: 0.3, r: 1.5 }] }, base), bt).code,
        order: MNV.evaluate({ type: 'quai', act: 'in', vdir: 'pousse', vcl: 1, ccl: 0, crew: 2 }, {}).list.map(x => [x.m.id, x.spec, x.score, x.m.rel === 'n' ? 1 : 0, x.m.diff])
      };
    });
    t(r.calm.miss.includes('vforce') && !r.calm.list.length, 'vent inconnu : demandé, rien de proposé');
    t(!r.unknownBoat.includes('A02') && !r.unknownBoat.includes('A11') && r.mid.includes('A02'), 'un renseignement absent ne remplit aucune condition');
    t(r.r1q.code === 'R1' && !r.r1q.list.length && r.r1.list.length > 0 && r.r1.list.every(x => x.m.r === 'coffre'), 'vent fort : aucune place, le coffre reste');
    t(r.shoal === 'R6', 'haut-fond sur la trajectoire : ' + r.shoal);
    const cmp = (a, b) => b[1] - a[1] || b[2] - a[2] || a[3] - b[3] || a[4] - b[4];
    t(r.order.every((x, i) => !i || cmp(r.order[i - 1], x) <= 0), 'classement : précision, favorables, statut, difficulté ' + JSON.stringify(r.order));
    /* la manœuvre écrite pour le cas passe devant la générique */
    const k = await p.evaluate(() => {
      const f = (vcl, vdir, mid) => MNV.evaluate({ type: 'quai', act: 'in', vdir, vcl, ccl: 0, crew: 2 }, { mid }).list.map(x => x.m.id);
      return { c1: f(1, 'ecarte', true), c2: f(2, 'ecarte', true), c0: f(0, null, true), c0d: f(0, 'ecarte', true), sans: f(1, 'ecarte', false) };
    });
    t(k.c1[0] === 'A02' && k.c1.indexOf('A02') < k.c1.indexOf('A01'), 'vent qui écarte, classe 1 : A02 avant A01 ' + k.c1);
    t(k.c2[0] === 'A02' && !(k.c2.indexOf('A01') >= 0 && k.c2.indexOf('A01') < k.c2.indexOf('A02')), 'vent qui écarte, classe 2 : A02 en tête ' + k.c2);
    t(k.c0[0] === 'A01' && k.c0d[0] === 'A01', 'vent classe 0 : A01 en tête ' + k.c0 + ' / ' + k.c0d);
    t(!k.sans.includes('A02') && k.sans[0] === 'A03', 'sans taquet au maître-bau : A03 ' + k.sans);

    /* solution de repli (A03 quand le bateau a un taquet) et ligne « place courte » */
    for (const mid of [true, false]) {
      await p.evaluate(m => { MNV.setBoat('mid', m); MNV.open('A03'); }, mid);
      const d = await p.locator(Q + '.mnvW').innerText();
      t(/Solution de repli : si tu ne peux pas utiliser le taquet au maître-bau/.test(d) === mid && /pas de taquet au maître-bau/.test(d) !== mid, 'A03, taquet ' + mid + ' : sous-titre');
    }
    const rp = await p.evaluate(() => [true, false].map(mid => [1, 2].map(vcl => MNV.evaluate({ type: 'quai', act: 'in', vdir: 'ecarte', vcl, ccl: 0, crew: 2 }, { mid, thr: true }).list.map(x => [x.m.id, x.repli]))));
    t(rp[0].every(l => l[l.length - 1][0] === 'A03' && l[l.length - 1][1] === 1 && l.filter(x => x[1]).length === 1), 'avec taquet : A03 proposée en dernier ' + JSON.stringify(rp[0]));
    t(rp[1].every(l => l.some(x => x[0] === 'A03') && l.every(x => !x[1])), 'sans taquet : pas de repli ' + JSON.stringify(rp[1]));
    for (const [len, attendu] of [['15', 1], ['17', 0]]) {
      await p.evaluate(() => { MNV.setBoat('mid', true); MNV.setBoat('loa', 10); MNV.show('q'); });
      await decrire(p, [['type', 'quai'], ['act', 'in'], ['vcl', 1], ['vdir', 'ecarte'], ['ccl', 0], ['crew', 2]]);
      await p.fill(Q + '[data-n=len]', len); await tap(p, 'analyse', 'q');
      t(await p.locator(Q + '.mnvCourte').count() === attendu, 'place de ' + len + ' m pour 10 m : ligne place courte ' + attendu);
    }
    await p.evaluate(() => { localStorage.removeItem('mnv'); MNV.setBoat('loa', ''); });
    await p.reload(); await p.waitForTimeout(1200);

    /* A01 reste proposée en créneau */
    const cr = await p.evaluate(() => [1.45, 1.2].map(len => MNV.evaluate({ type: 'quai', act: 'in', vdir: 'ecarte', vcl: 0, ccl: 0, crew: 2, len }, {}).list.map(x => x.m.id)));
    t(cr[0].includes('A01') && !cr[1].length, 'créneau : A01 proposée, et rien sous 1,3 : ' + JSON.stringify(cr));

    /* barre à roue ou barre franche */
    const lire = id => p.evaluate(id => { MNV.open(id); const q = s => [...document.querySelectorAll('#v-mnv ' + s)].map(e => e.textContent); return { tags: q('.mnvBarre'), note: q('.mnvBarreN')[0], tout: document.querySelector('#v-mnv .mnvW').textContent }; }, id);
    t(await p.evaluate(() => MNV.boat().helm === null), 'barre : non renseignée par défaut');
    const n0 = await lire('A03');
    t(n0.tags.includes('Barre : vers le quai') && /Avec une barre franche, le geste est inversé/.test(n0.note), 'sans type : formulation actuelle ' + n0.tags);
    await p.evaluate(() => MNV.show('boat')); await ouvrir(p, 'b2'); await tap(p, 'boat', 'helm:roue');
    const r0 = await lire('A03');
    t(r0.tags.includes('Roue : vers le quai') && /barre à roue/.test(r0.note), 'roue ' + r0.tags);
    await p.evaluate(() => MNV.show('boat')); await ouvrir(p, 'b2'); await tap(p, 'boat', 'helm:franche');
    const f0 = await lire('A03');
    t(f0.tags.includes('Barre franche : vers le large') && /barre franche vers le large : l’avant|barre franche vers le large : l'avant/.test(f0.tout) && !/barre vers le quai/.test(f0.tout), 'franche, A03 ' + f0.tags);
    /* toutes les étapes : chaque consigne avec un côté est convertie, les phrases ne gardent aucun « barre vers » */
    const tous = await p.evaluate(() => MNV.M.map(m => { MNV.open(m.id); return [m.id, [...document.querySelectorAll('#v-mnv .mnvBarre')].map(e => e.textContent), document.querySelector('#v-mnv .mnvW').textContent]; }));
    const reste = tous.flatMap(([id, tags]) => tags.map((x, i) => [id + '.' + (i + 1), x]).filter(([, x]) => !/^Barre franche : /.test(x) && !/: (milieu)$/.test(x)));
    t(reste.every(([k, x]) => k === 'A05.1' && /à confirmer/.test(x)), 'seul doute marqué : ' + JSON.stringify(reste));
    const vieux = tous.filter(([id, , txt]) => /barre (légèrement )?(vers le (large|quai)|à l'opposé)|Barrer vers/.test(id === 'A05' ? txt.replace(/\(barre franche vers le large\)/, '') : txt)).map(x => x[0]);
    t(!vieux.length, 'phrases non adaptées à la barre franche : ' + vieux);
    const sauve = await p.evaluate(() => { const j = JSON.parse(JSON.stringify(MNV.exportBackup())); MNV.setBoat('helm', null); MNV.importBackup(j); return [j.boat.helm, MNV.boat().helm]; });
    t(sauve[0] === 'franche' && sauve[1] === 'franche', 'barre dans la sauvegarde ' + sauve);
    await p.evaluate(() => { localStorage.removeItem('mnv'); }); await p.reload(); await p.waitForTimeout(1200);

    /* parcours par les questions */
    await p.evaluate(() => MNV.show('q'));
    await tap(p, 'etape', 3); await tap(p, 'analyse', 'q');
    t(await p.locator(Q + '.mnvStop[data-code=R7]').count() === 1, 'sans réponse : l’appli demande');
    await tap(p, 'view', 'q');
    await decrire(p, [['type', 'quai'], ['act', 'in'], ['vcl', 1], ['vdir', 'ecarte'], ['ccl', 0], ['crew', 2]]);
    let o;
    for (const e of [1, 2, 3]) {
      await tap(p, 'etape', e);
      o = await overflow(p); t(o.doc <= 0 && !o.bad.length, '390 questions étape ' + e + ' ' + JSON.stringify(o));
      t(!(await small(p)).length, 'cibles questions étape ' + e + ' : ' + await small(p));
    }
    await p.evaluate(() => MNV.setBoat('mid', true));
    await tap(p, 'analyse', 'q');
    const quick = await p.evaluate(() => MNV.result().list.map(x => x.m.id).join());
    t(quick.length > 0, 'des propositions par les questions');
    const card = n => p.locator(Q + '.mnvCard >> nth=' + n);
    const txt0 = await card(0).innerText();
    t(/A02/.test(txt0) && /Parce que : vent qui écarte, vent 8 – 14 nœuds/.test(txt0), 'première proposition et son pourquoi : ' + txt0 + ' | ' + await p.locator(Q + '.mnvCard').allInnerTexts());
    const a01 = await p.locator(Q + '.mnvCard[data-v=A01]').innerText();
    t(/Convient surtout par vent faible/.test(a01) && /Parce que : /.test(a01), 'générique : mention ' + a01);
    await card(0).click();
    t(await p.locator(Q + '.mnvMotifs .mnvPq').count() === 1, 'le pourquoi est repris sur la manœuvre');
    t(await p.locator(Q + '.mnvWarn').count() >= 1 && await p.locator(Q + '.mnvBadge[data-rel]').count() === 1, 'avertissement et statut sur la manœuvre');
    await tap(p, 'rate'); t(await p.locator(Q + '.mnvRate').isVisible(), '« Et si ça rate ? »');
    const before = await p.locator(Q + 'h2').innerText();
    await tap(p, 'autre');
    t(await p.locator(Q + 'h2').innerText() !== before || await p.locator(Q + '[role=status]').count() === 1, '« Une autre solution »');
    const pos = () => p.locator(Q + '[data-me]').getAttribute('transform');
    const p0 = await pos(); await tap(p, 'play'); await p.waitForTimeout(1500); const p1 = await pos();
    t(p0 !== p1, 'lecture : le bateau bouge');
    const v = await p.evaluate(() => MNV.player().p); t(v > 0.4 && v < 1.01, 'cadence de lecture : ' + v + ' étape après 1,5 s');
    await tap(p, 'play'); const p2 = await pos(); await p.waitForTimeout(500); t(p2 === await pos(), 'pause');
    const k2 = await p.evaluate(() => MNV.player().p);
    await tap(p, 'next'); await p.waitForTimeout(3000);
    const k3 = await p.evaluate(() => MNV.player().p); t(k3 === Math.floor(k2 + 1e-6) + 1, 'étape suivante : ' + k2 + ' -> ' + k3);
    t(!(await small(p)).length, 'cibles manœuvre : ' + await small(p));
    o = await overflow(p); t(o.doc <= 0 && !o.bad.length, '390 manœuvre ' + JSON.stringify(o));

    /* éditeur de scène : même résultat que les questions */
    await p.evaluate(() => MNV.show('sc'));
    await ouvrir(p, 'sctype'); await tap(p, 'type', 'quai');
    await tap(p, 'edadd', 'vent');   // la flèche posée pointe vers le large : le vent écarte du quai
    for (const [a, v] of [['act', 'in'], ['vcl', 1], ['ccl', 0], ['crew', 2]]) await tap(p, a, v);
    await tap(p, 'analyse', 'sc');
    const scene = await p.evaluate(() => MNV.result().list.map(x => x.m.id).join());
    t(scene === quick, 'scène et questions concordent : ' + scene + ' / ' + quick);
    await tap(p, 'view', 'sc');
    const boat = p.locator(Q + '.mnvEd [data-o]').filter({ has: p.locator('[fill="url(#mnvH)"]') });
    await boat.scrollIntoViewIfNeeded();
    await p.evaluate(() => document.querySelector('#v-mnv .mnvEd .mnvStage').scrollIntoView({ block: 'center' }));
    const xy = () => p.evaluate(() => { const o = MNV.editor().sc.objs.find(q => q.k === 'bateau'); return [o.x, o.y, o.a]; });
    const a0 = await xy(), bb = await boat.boundingBox();
    await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down(); await p.mouse.move(bb.x + bb.width / 2 + 60, bb.y + bb.height / 2 + 20, { steps: 5 }); await p.mouse.up();
    const a1 = await xy(); t(a1[0] > a0[0], 'glisser le bateau ' + a0 + ' -> ' + a1);
    await tap(p, 'edr'); t((await xy())[2] === 15, 'tourner');
    await tap(p, 'edundo'); t((await xy())[2] === 0, 'annuler');
    await ouvrir(p, 'obj', 'sctype');
    for (const k of ['quai', 'ponton', 'catway', 'taquet', 'pieu', 'duc', 'bouee', 'pendille', 'ancre', 'hautfond', 'voisin', 'bajoyer', 'vent', 'courant']) await tap(p, 'edadd', k);
    t(await p.evaluate(() => new Set(MNV.editor().sc.objs.map(q => q.k)).size >= 14), 'tous les objets se posent');
    const types = await p.evaluate(() => [...document.querySelectorAll('#v-mnv [data-a=type]')].map(e => e.dataset.v));
    t(types.length === 12, 'tous les types de place');
    for (const k of types) { await tap(p, 'type', k); t(await p.evaluate(k => MNV.sceneSit().type === k, k), 'scène de départ : ' + k); }
    await p.setViewportSize({ width: 360, height: 780 });
    o = await overflow(p); t(o.doc <= 0 && !o.bad.length, '360 éditeur ' + JSON.stringify(o));
    t(!(await small(p)).length, '360 cibles éditeur : ' + await small(p));
    const hit = await p.evaluate(() => [...document.querySelectorAll('#v-mnv .mnvEd [data-hit]')].map(e => { const r = e.getBoundingClientRect(); return Math.round(Math.max(r.width, r.height)) + 'x' + Math.round(Math.min(r.width, r.height)); }).filter(s => s.split('x').some(n => +n < 39)));
    t(!hit.length, '360 objets de la scène : ' + hit);
    await tap(p, 'type', 'catway'); await ouvrir(p, 'places'); await p.fill(Q + '[data-en]', 'Ma place <b>'); await tap(p, 'edsave');
    t(await p.evaluate(() => MNV.scenes().length === 1 && MNV.scenes()[0].name === 'Ma place <b>'), 'place enregistrée, sans injection');

    /* fiche du bateau */
    await p.evaluate(() => { MNV.show('boat'); }); await ouvrir(p, 'b1', 'b2', 'b3', 'b4');
    await p.fill(Q + '[data-n=loa]', '10.7'); await p.locator(Q + '[data-n=loa]').dispatchEvent('change');
    await tap(p, 'boat', 'mid:true'); await tap(p, 'boat', 'pas:gauche');
    t(await p.evaluate(() => { const b = MNV.boat(); return b.loa === 10.7 && b.mid === true && b.pas === 'gauche' && b.thr === null && b.draft === null; }), 'fiche : saisies gardées, rien de supposé');
    o = await overflow(p); t(o.doc <= 0 && !o.bad.length, '360 fiche ' + JSON.stringify(o));
    t(!(await small(p)).length, '360 cibles fiche : ' + await small(p));

    /* sauvegarde et restauration */
    await p.evaluate(() => go('set'));
    const dl = p.waitForEvent('download'); await p.evaluate(() => document.querySelector('#bExport').click());
    const file = await (await dl).path(), j = JSON.parse(fs.readFileSync(file, 'utf8'));
    t(j.mnv && j.mnv.scenes.length === 1 && j.mnv.boat.mid === true && j.mnv.loa === 10.7, 'dans la sauvegarde : ' + JSON.stringify(j.mnv && j.mnv.boat));
    await p.evaluate(() => { localStorage.removeItem('mnv'); }); await p.reload(); await p.waitForTimeout(1200);
    t(await p.evaluate(() => MNV.scenes().length === 0), 'vidé avant restauration');
    await p.setInputFiles('#bImport', { name: 'carnet-sauvegarde.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(j)) });
    await p.waitForTimeout(1500);
    t(await p.evaluate(() => MNV.scenes().length === 1 && MNV.boat().mid === true && MNV.boat().loa === 10.7), 'restauré');

    /* entrée par le menu « Plus » */
    await p.setViewportSize({ width: 390, height: 844 });
    await p.evaluate(() => { go('dash'); document.getElementById('navMore').click(); });
    await p.waitForTimeout(500);
    await p.click('#moreSheet [data-go=mnv]');
    t(await p.locator('#v-mnv').isVisible(), 'entrée par « Plus »');
    t(!errs.length, 'erreurs : ' + errs.join(' | '));
    await c.close(); }

  /* nouveau parcours : première visite, ligne du bateau, effacer, pas-à-pas, dernière place, clavier */
  { const { c, p, errs } = await mk(b, 'fr');
    await p.evaluate(() => MNV.show('q'));
    t(await p.locator(Q + '.mnvNeufB').count() === 1 && await p.locator(Q + '.mnvBoatL').count() === 0, 'première visite : la fiche est proposée');
    await tap(p, 'plustard'); t(await p.locator(Q + '.mnvNeufB').count() === 0 && /rien de renseigné/.test(await p.locator(Q + '.mnvBoatL').innerText()), 'plus tard : ligne du bateau');
    await p.reload(); await p.waitForTimeout(1200); await p.evaluate(() => MNV.show('q'));
    t(await p.locator(Q + '.mnvNeufB').count() === 0, 'ne s’impose plus après rechargement');
    await p.evaluate(() => { MNV.setBoat('loa', 10.5); MNV.setBoat('trans', 'saildrive'); MNV.setBoat('helm', 'roue'); MNV.setBoat('mid', true); MNV.show('q'); });
    const l = await p.locator(Q + '.mnvBoatL').innerText(); t(/10,5 m · Saildrive · Barre à roue · Taquet au maître-bau/.test(l), 'résumé du bateau : ' + l);
    t(await p.locator(Q + '.mnvBoatL [data-a=view][data-v=boat]').count() === 1, 'un seul bouton Modifier');
    t(await p.locator(Q + '.mnvRep').count() === 0, 'rien à reprendre au départ');
    await decrire(p, [['type', 'quai'], ['act', 'in'], ['bord', 'tribord'], ['vcl', 1], ['vdir', 'ecarte'], ['ccl', 0], ['crew', 2]]);
    await tap(p, 'etape', 2); await p.click(Q + '[data-a=clear][data-v=vcl]');
    t(await p.evaluate(() => MNV.state().q.vcl === null) && await p.locator(Q + '[data-a=clear][data-v=vcl]').count() === 0 && await p.locator(Q + '[data-a=vcl].on').count() === 0, 'effacer : plus de sélection');
    await tap(p, 'vcl', 1); await tap(p, 'etape', 3);
    const depth = Q + '[data-n=depth]';
    t(await p.locator(Q + '[data-a=pas][data-v="depth:1"]').isDisabled(), 'pas-à-pas : une mesure vide ne part pas d’un nombre inventé');
    await p.fill(depth, '3'); await p.locator(depth).dispatchEvent('change'); await tap(p, 'etape', 3); await tap(p, 'pas', 'depth:1');
    t(await p.inputValue(depth) === '3.1' && await p.evaluate(() => MNV.quickSit().depth === 3.1), 'pas-à-pas');
    await tap(p, 'analyse', 'q');
    await p.reload(); await p.waitForTimeout(1200); await p.evaluate(() => MNV.show('q'));
    await tap(p, 'reprise');
    const rq = await p.evaluate(() => { const q = MNV.state().q; return [q.type, q.act, q.bord, q.vcl, q.ccl, q.crew, MNV.state().step]; });
    t(JSON.stringify(rq) === '["quai","in","tribord",null,null,null,2]', 'dernière place reprise, temps et équipage redemandés : ' + JSON.stringify(rq));
    /* clavier : le focus reste sur la commande après le redessin */
    await p.focus(Q + '[data-a=vcl][data-v="2"]'); await p.keyboard.press('Enter');
    t(await p.evaluate(() => { const a = document.activeElement; return a.dataset.a === 'vcl' && a.dataset.v === '2' && a.getAttribute('aria-pressed') === 'true'; }), 'clavier : focus conservé');
    const sansNom = await p.evaluate(() => [...document.querySelectorAll('#v-mnv button, #v-mnv input, #v-mnv summary')].filter(e => e.offsetWidth && !(e.getAttribute('aria-label') || e.textContent.trim() || e.placeholder)).length);
    t(!sansNom, 'commandes sans nom : ' + sansNom);
    t(!errs.length, 'parcours erreurs : ' + errs.join(' | '));
    await c.close(); }

  /* rien d'utile sous la barre d'action : manette, dessin, dernier bouton ; la scène tient sans défiler */
  for (const [w, h, look] of [[360, 640], [390, 844], [412, 915], [390, 844, 'classic']]) {
    const { c, p, errs } = await mk(b, 'fr', w, h), nom = w + 'x' + h + (look ? ' ' + look : '');
    if (look) { await p.evaluate(l => { cfg.look = l; saveCfg(); }, look); await p.reload(); await p.waitForTimeout(1200); }
    await p.evaluate(() => { MNV.setBoat('mid', true); MNV.show('q'); });
    /* un élément amené à l'écran n'est ni sous la barre d'action ni sous la navigation */
    const libre = (sel, dernier) => p.evaluate(([sel, dernier]) => {
      const all = [...document.querySelectorAll(sel)].filter(e => e.checkVisibility() && e.getClientRects().length), e = dernier ? all[all.length - 1] : all[0];
      if (!e) return 'absent';
      e.scrollIntoView({ block: dernier ? 'end' : 'nearest' });
      const r = e.getBoundingClientRect(), bar = document.querySelector('#v-mnv .mnvBarA'), br = bar && bar.getBoundingClientRect(), nav = document.querySelector('nav').getBoundingClientRect();
      if (br && r.bottom > br.top + 1 && r.top < br.bottom - 1 && r.right > br.left && r.left < br.right) return 'sous la barre ' + Math.round(r.bottom) + ' > ' + Math.round(br.top);
      if (br && br.bottom > nav.top + 1) return 'barre sous la navigation';
      if (r.bottom > nav.top + 1) return 'sous la navigation ' + Math.round(r.bottom) + ' > ' + Math.round(nav.top);
      const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return t && (e === t || e.contains(t) || t.contains(e)) ? '' : 'recouvert par ' + (t && t.tagName + '.' + t.getAttribute('class'));
    }, [sel, dernier]);
    const dit = async (quoi, sel, dernier) => { const x = await libre(sel, dernier); t(!x, nom + ' ' + quoi + ' : ' + x); };
    await dit('étape 1, dernier bouton', '#v-mnv .mnvZone button', true);
    await decrire(p, [['type', 'quai'], ['act', 'in'], ['vcl', 1], ['vdir', 'ecarte'], ['ccl', 2]]);
    await tap(p, 'etape', 2);
    const z = await p.evaluate(() => { const z = document.querySelector('#v-mnv .mnvZone'), c = document.querySelector('#v-mnv .mnvStepC'); z.scrollTop = 0; return [z.clientHeight, Math.round(c.getBoundingClientRect().bottom - z.getBoundingClientRect().top), document.documentElement.scrollHeight - innerHeight]; });
    if (h >= 800 && !look) t(z[1] <= z[0] + 1, nom + ' étape 2 entière sans défiler : ' + z);
    else t(z[1] <= 2 * z[0], nom + ' étape 2 en un seul petit défilement : ' + z);
    t(z[2] <= 0, nom + ' : la page ne défile pas ' + z);
    await dit('étape 2, dernière commande', '#v-mnv .mnvStepC button', true);
    await p.evaluate(() => MNV.show('sc'));
    const sc = await p.evaluate(() => {
      const z = document.querySelector('#v-mnv .mnvZone'); z.scrollTop = 0;
      const zr = z.getBoundingClientRect(), br = document.querySelector('#v-mnv .mnvBarA').getBoundingClientRect(), nav = document.querySelector('nav').getBoundingClientRect();
      const bad = ['.mnvEd .mnvStage', '.mnvEd .mnvSel', '.mnvEd>.mnvPal'].filter(s => { const r = document.querySelector('#v-mnv ' + s).getBoundingClientRect(); return r.top < zr.top - 1 || r.bottom > Math.min(zr.bottom, br.top) + 1; });
      const st = document.querySelector('#v-mnv .mnvEd svg.mnvSvg').getBoundingClientRect();
      return { bad, w: Math.round(st.width), r: st.width / st.height, nav: br.bottom <= nav.top + 1 };
    });
    t(!sc.bad.length && sc.nav && sc.w >= 200 && Math.abs(sc.r - 4 / 3.6) < .03, nom + ' scène entière entre les outils et la barre : ' + JSON.stringify(sc));
    await dit('dessin de la scène', '#v-mnv .mnvEd svg.mnvSvg');
    await dit('scène, dernier bouton', '#v-mnv .mnvZone button, #v-mnv .mnvZone summary', true);
    await p.evaluate(() => MNV.open('A02'));
    await dit('manette', '#v-mnv .mnvCmd');
    await dit('dessin de la fiche', '#v-mnv .mnvStage svg.mnvSvg');
    await dit('fiche, dernier élément', '#v-mnv .mnvZone summary, #v-mnv .mnvZone button', true);
    const o = await overflow(p); t(o.doc <= 0 && !o.bad.length, nom + ' débordement ' + JSON.stringify(o));
    t(!errs.length, nom + ' erreurs : ' + errs.join(' | '));
    await c.close();
  }

  /* au clavier seul, de l'ouverture du module à une proposition puis à sa fiche */
  for (const [w, h] of [[390, 844], [1280, 800]]) {
    const { c, p, errs } = await mk(b, 'fr', w, h);
    await p.evaluate(() => { MNV.setBoat('mid', true); MNV.show('q'); });
    const trace = [], soucis = [];
    const aller = async (a, v, touche) => {
      for (let i = 0; i < 80; i++) {
        await p.keyboard.press('Tab');
        const f = await p.evaluate(() => { const e = document.activeElement, r = e.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return { m: !!e.closest('#v-mnv'), a: e.dataset.a || '', v: e.dataset.v || '', vu: !!t && (e === t || e.contains(t) || t.contains(e)), contour: getComputedStyle(e).outlineStyle !== 'none', nom: e.tagName + ' ' + (e.dataset.a || '') + ' ' + (e.dataset.v || '') }; });
        if (f.m && (!f.vu || !f.contour)) soucis.push(f.nom + (f.vu ? ' sans contour' : ' caché'));
        if (f.m && f.a === a && (v == null || f.v === String(v))) { trace.push(i + 1); await p.keyboard.press(touche || 'Enter'); await p.waitForTimeout(150); return true; }
      }
      t(false, w + ' clavier : ' + a + ' ' + v + ' inatteignable'); return false;
    };
    for (const [a, v, k] of [['type', 'quai'], ['act', 'in', 'Space'], ['suivant'], ['vdir', 'ecarte'], ['vcl', 1], ['ccl', 0], ['suivant'], ['crew', 2], ['analyse', 'q'], ['open']]) if (!await aller(a, v, k)) break;
    t(await p.evaluate(() => MNV.state().view === 'man' && document.activeElement.tagName === 'H2'), w + ' clavier : fiche ouverte, focus sur le titre');
    t(trace.length === 10 && Math.max(...trace) <= 40, w + ' clavier : tabulations par choix ' + trace);
    t(!soucis.length, w + ' clavier : focus ' + [...new Set(soucis)].slice(0, 6));
    /* l'ordre de tabulation suit l'écran dans l'étape 1 */
    await p.evaluate(() => { MNV.show('q'); }); await tap(p, 'etape', 1);
    const ordre = [];
    for (let i = 0; i < 16; i++) { await p.keyboard.press('Tab'); ordre.push(await p.evaluate(() => document.activeElement.dataset.a || '')); }
    t(ordre.join().startsWith('type,type,type,type,type,type,type,type,type,type,type,type,act,act,bord,bord'), w + ' clavier : ordre étape 1 ' + ordre);
    t(!errs.length, w + ' clavier erreurs : ' + errs.join(' | '));
    await c.close();
  }

  /* écran large : la page ne défile pas ; un seul bouton principal par écran */
  for (const [h, look] of [[800], [720], [800, 'classic'], [720, 'classic']]) { const { c, p, errs } = await mk(b, 'de', 1280, h);
    if (look) { await p.evaluate(l => { cfg.look = l; saveCfg(); }, look); await p.reload(); await p.waitForTimeout(1200); }
    await p.evaluate(() => { MNV.setBoat('mid', true); });
    const voir = async nom => {
      const r = await p.evaluate(() => ({ s: document.documentElement.scrollHeight - innerHeight, pr: [...document.querySelectorAll('#v-mnv button.b:not(.sec)')].filter(e => e.offsetWidth).map(e => e.dataset.a) }));
      t(r.s <= 0, '1280x' + h + ' ' + nom + ' : la page défile de ' + r.s); t(r.pr.length <= 1, '1280x' + h + ' ' + nom + ' : boutons principaux ' + r.pr);
      const o = await overflow(p); t(o.doc <= 0 && !o.bad.length, '1280x' + h + ' ' + nom + ' ' + JSON.stringify(o));
    };
    await p.evaluate(() => MNV.show('q')); await voir('questions');
    await decrire(p, [['type', 'quai'], ['act', 'in'], ['vcl', 1], ['vdir', 'ecarte'], ['ccl', 2], ['crew', 2]]);
    for (const e of [1, 2, 3]) { await tap(p, 'etape', e); await voir('étape ' + e); t(await p.locator(Q + '.mnvBarA').isVisible(), '1280x' + h + ' barre d’action ' + e); }
    await tap(p, 'analyse', 'q'); await voir('propositions');
    t(await p.locator(Q + '.mnvSplit .mnvCard').count() > 0 && await p.locator(Q + '.mnvStepC').count() === 1, 'large : situation à gauche, propositions à droite');
    await p.click(Q + '.mnvCard >> nth=0'); await voir('fiche');
    t(await p.locator(Q + '.mnvBarA [data-a=autre]').isVisible(), '1280x' + h + ' barre de la fiche');
    for (const v of ['sc', 'boat', 'cat']) { await p.evaluate(v => MNV.show(v), v); await voir(v); }
    t(!errs.length, 'large erreurs : ' + errs.join(' | '));
    await c.close(); }

  /* ordinateur : entrée dans la colonne de gauche, éditeur aux bonnes proportions et dans l'écran */
  { const { c, p, errs } = await mk(b, 'fr', 1280, 800);
    t(await p.locator('nav [data-v=mnv]').isVisible(), '1280 : entrée dans la colonne de gauche');
    await p.click('nav [data-v=mnv]'); await tap(p, 'view', 'sc');
    const r = await p.evaluate(() => { const r = document.querySelector('#v-mnv .mnvEd svg.mnvSvg').getBoundingClientRect(); return [r.width, r.height]; });
    t(r[1] < 800 && Math.abs(r[0] / r[1] - 4 / 3.6) < 0.02, '1280 éditeur : ' + r);
    const o = await overflow(p); t(o.doc <= 0 && !o.bad.length, '1280 sans débordement ' + JSON.stringify(o));
    t(!errs.length, '1280 erreurs : ' + errs.join(' | '));
    await c.close(); }

  /* apparence classique : pas de bouton de plus dans la barre, entrée en tête des Réglages */
  { const { c, p, errs } = await mk(b, 'fr');
    await p.evaluate(() => { cfg.look = 'classic'; saveCfg(); }); await p.reload(); await p.waitForTimeout(1200);
    t(!(await p.locator('nav [data-v=mnv]').isVisible()), 'classique : barre inchangée');
    await p.evaluate(() => go('set'));
    t((await p.locator('#mnvSet').boundingBox()).height >= 44, 'classique : bouton dans les Réglages');
    await p.click('#mnvSet'); t(await p.locator('#v-mnv').isVisible(), 'classique : l’aide s’ouvre');
    const o = await overflow(p); t(o.doc <= 0 && !o.bad.length, 'classique 390 sans débordement ' + JSON.stringify(o));
    t(!errs.length, 'classique erreurs : ' + errs.join(' | '));
    await c.close(); }

  /* cinq langues : textes présents, aucun manquant, pas de débordement */
  let fr = null;
  for (const lang of ['fr', 'nl', 'en', 'de', 'es']) {
    const { c, p, errs } = await mk(b, lang, 360, 780);
    const txt = {};
    for (const id of await p.evaluate(() => MNV.M.map(m => m.id))) {
      await p.evaluate(id => MNV.open(id), id);
      txt[id] = await p.evaluate(() => ({ t: document.querySelector('#v-mnv h2').innerText, steps: [...document.querySelectorAll('#v-mnv .mnvSteps li > div')].map(e => e.firstChild.textContent.trim()), all: document.querySelector('#v-mnv').textContent, svg: document.querySelectorAll('#v-mnv svg.mnvSvg [data-me]').length, badge: document.querySelectorAll('#v-mnv .mnvBadge[data-rel]').length, ban: document.querySelectorAll('#v-mnv .mnvNonRelue').length }));
      const o = await overflow(p); if (o.doc > 0 || o.bad.length) t(false, lang + ' 360 ' + id + ' ' + JSON.stringify(o));
    }
    if (!fr) fr = txt;
    const bad = Object.keys(txt).filter(id => { const x = txt[id]; return !x.t || !x.steps.length || x.steps.some(s => !s) || x.svg !== 1 || x.badge !== 1 || /undefined|\bNaN\b|\{\d\}/.test(x.all); });
    t(!bad.length, lang + ' : manœuvres incomplètes ' + bad);
    if (lang !== 'fr') { const same = Object.keys(txt).filter(id => txt[id].steps.some((s, i) => s === fr[id].steps[i])); t(!same.length, lang + ' : étapes restées en français ' + same.slice(0, 5)); }
    t(Object.values(txt).filter(x => x.ban).length === 19, lang + ' : bandeau sur les 19 non relues');
    await p.evaluate(() => MNV.setBoat('helm', 'franche'));
    const fr2 = await p.evaluate(() => MNV.M.map(m => { MNV.open(m.id); return document.querySelector('#v-mnv .mnvW').textContent; }).join(' '));
    t(!/undefined|\bk_[a-z]+\b|\bh_franche\b|\bbarreF\b/.test(fr2), lang + ' : barre franche, textes présents');
    const oo = await overflow(p); t(oo.doc <= 0 && !oo.bad.length, lang + ' 360 barre franche ' + JSON.stringify(oo));
    await p.evaluate(() => MNV.setBoat('helm', null));
    for (const v of ['q', 'sc', 'boat', 'cat']) {
      await p.evaluate(v => MNV.show(v), v);
      if (v === 'boat') await ouvrir(p, 'b1', 'b2', 'b3', 'b4');
      for (const e of v === 'q' ? [1, 2, 3] : [0]) {
        if (e) await tap(p, 'etape', e);
        const o = await overflow(p); t(o.doc <= 0 && !o.bad.length, lang + ' 360 ' + v + e + ' ' + JSON.stringify(o));
        t(!(await small(p)).length, lang + ' 360 cibles ' + v + e + ' : ' + await small(p));
      }
    }
    t(!errs.length, lang + ' erreurs : ' + errs.join(' | '));
    await c.close();
  }
  /* « Parce que » et « Attention » dans les cinq langues */
  { const debut = { fr: ['Parce que :', 'Attention :'], nl: ['Omdat:', 'Let op:'], en: ['Because:', 'Watch out:'], de: ['Weil:', 'Achtung:'], es: ['Porque:', 'Atención:'] };
    for (const lang of Object.keys(debut)) {
      const { c, p, errs } = await mk(b, lang, 360, 780);
      await p.evaluate(() => MNV.show('q'));
      await decrire(p, [['type', 'quai'], ['act', 'in'], ['vcl', 2], ['vdir', 'de_arriere'], ['ccl', 0], ['crew', 2]]);
      await p.evaluate(() => MNV.setBoat('mid', true));
      await tap(p, 'analyse', 'q');
      const x = (await p.locator(Q + '.mnvCard').allInnerTexts()).join('\n');
      t(x.includes(debut[lang][0]) && x.includes(debut[lang][1]) && !/undefined|\{\d\}|\b[vbs]_[a-z0-9]+\b/.test(x), lang + ' : motifs ' + x.slice(0, 300));
      const o = await overflow(p); t(o.doc <= 0 && !o.bad.length, lang + ' 360 propositions ' + JSON.stringify(o));
      t(!errs.length, lang + ' motifs erreurs : ' + errs.join(' | '));
      await c.close();
    } }
  /* manette des gaz et pare-battages */
  { const { c, p, errs } = await mk(b, 'fr', 360, 780);
    t(await p.evaluate(() => { const x = MNV.boat(); return [x.cmd, x.fcyl, x.boule, x.fetr, x.planche].every(v => v === null); }), 'commande et défenses : non renseignées par défaut');
    /* levier présent et cohérent avec « moteur » à chaque étape des 45 */
    const lev = await p.evaluate(() => {
      const bad = []; let n = 0, texte = [];
      for (const m of MNV.M) {
        MNV.open(m.id);
        const steps = [...document.querySelectorAll('#v-mnv .mnvSteps li')];
        for (let k = 1; k <= steps.length; k++) {
          MNV.seek(k); n++;
          const li = steps[k - 1], mot = li.querySelector('.mnvMot').textContent.replace(/^Moteur : /, '').split(', ')[0];
          const attendu = mot === 'à-coups' ? null : mot === 'point mort' ? '0' : mot === 'avant puis arrière' ? '-1' : mot.startsWith('avant') ? '1' : mot.startsWith('arrière') ? '-1' : 'inconnu';
          const box = document.querySelector('#v-mnv .mnvLevs'), on = [...box.querySelectorAll('[data-z].on')].map(z => z.dataset.z).join();
          const cmd = document.querySelector('#v-mnv .mnvCmdT').textContent, vig = li.querySelector('.mnvVig [data-z].on');
          if (attendu === null) { texte.push(m.id + '.' + k); if (!box.hidden || vig || !cmd.includes(mot)) bad.push(m.id + '.' + k + ' sans position'); continue; }
          const ang = parseFloat((box.querySelector('.bras').style.transform.match(/-?[\d.]+/) || [0])[0]);
          if (box.hidden || on !== attendu || Math.sign(ang) !== +attendu || !cmd.includes(mot) || !cmd.includes('Étape ' + k) || !/Barre/.test(cmd) || !vig || vig.dataset.z !== attendu || !box.getAttribute('aria-label').includes(mot)) bad.push(m.id + '.' + k + ' ' + mot + ' ' + on + ' ' + ang);
        }
      }
      return { bad: bad.slice(0, 6), n, texte };
    });
    t(!lev.bad.length && lev.texte.join() === 'F03.2', 'levier sur ' + lev.n + ' étapes : ' + JSON.stringify(lev));
    /* en lecture : le levier revient au point mort après un coup bref */
    const bref = await p.evaluate(() => { const on = () => document.querySelector('#v-mnv .mnvLevs [data-z].on').dataset.z; MNV.open('A06'); return [1.05, 1.4, 1.9, 2].map(x => { MNV.seek(x); return on(); }); });
    t(bref.join() === '0,-1,0,-1', 'coup bref : ' + bref);
    /* pare-battages : statut partout, et du bon bord dans les deux cas */
    const pb = await p.evaluate(() => {
      const bad = [], zone = document.createElement('div'); let cartes = 0, sans = 0;
      for (const m of MNV.M) {
        MNV.open(m.id);
        const st = document.querySelector('#v-mnv [data-pbrel]');
        if (st && st.dataset.pbrel === 'n' && /pas encore relu/.test(st.textContent)) cartes++;
        const nb = document.querySelectorAll('#v-mnv svg.mnvSvg [data-pbg] .mnvPb').length;
        if (!m.pb.length) { sans++; if (nb) bad.push(m.id + ' dessin sans donnée'); } else if (!nb || !document.querySelector('#v-mnv .mnvLeg li') || document.querySelectorAll('#v-mnv .mnvPbL li').length !== m.pb.length) bad.push(m.id + ' incomplet');
      }
      /* bord : la défense « côté quai » est, à l'écran, du côté du quai (ou du catway) */
      document.querySelector('#v-mnv .mnvW').appendChild(zone); zone.style.width = '340px';
      for (const m of MNV.M.filter(m => m.pb.some(x => x[1] === 'quai'))) for (const bord of ['babord', 'tribord']) {
        const catway = m.r === 'place', arrive = !(m.id[0] === 'B' || ['C05', 'E02', 'E03'].includes(m.id));
        const seul = Object.assign({}, m, { pb: m.pb.filter(x => x[1] === 'quai') });
        const sc = MNV.scene(seul, { bord, type: catway ? 'catway' : 'quai', vdir: null }); zone.innerHTML = sc.svg; sc.place(zone, arrive ? sc.n : 0);
        const svg = zone.querySelector('svg'), me = svg.querySelector('[data-me]'), mat = me.transform.baseVal.consolidate().matrix;
        for (const f of me.querySelectorAll('[data-pbg] .mnvPb')) {
          const bb = f.getBBox(), x = bb.x + bb.width / 2, y = bb.y + bb.height / 2, dx = mat.a * x + mat.c * y, dy = mat.b * x + mat.d * y;
          const versCatway = svg.dataset.mx === '1' ? 1 : -1;
          if (catway ? Math.sign(dx) !== versCatway : dy >= 0) { bad.push(m.id + ' ' + bord + ' mauvais côté'); break; }
          if (Math.sign(y) !== (bord === 'babord' ? -1 : 1)) { bad.push(m.id + ' ' + bord + ' pas ' + bord); break; }
        }
      }
      zone.remove();
      return { bad: bad.slice(0, 8), cartes, sans };
    });
    t(!pb.bad.length, 'pare-battages : ' + pb.bad);
    t(pb.cartes === 45 && pb.sans === 6, 'statut « pas encore relu » sur les 45 : ' + JSON.stringify(pb));
    /* le bord suit la situation décrite, jusque dans la légende */
    for (const bord of ['babord', 'tribord']) {
      await p.evaluate(() => MNV.show('q'));
      await decrire(p, [['type', 'quai'], ['act', 'in'], ['bord', bord], ['vcl', 1], ['vdir', 'ecarte'], ['ccl', 0], ['crew', 2]]);
      await p.evaluate(() => MNV.setBoat('mid', true)); await tap(p, 'analyse', 'q'); await p.click(Q + '.mnvCard >> nth=0');
      const l = await p.locator(Q + '.mnvLeg').innerText();
      t(l.toLowerCase().includes(bord === 'babord' ? 'bâbord' : 'tribord'), 'légende ' + bord + ' : ' + l);
    }
    let o = await overflow(p); t(o.doc <= 0 && !o.bad.length, '360 manœuvre avec défenses ' + JSON.stringify(o));
    /* ce que l'utilisateur a à bord */
    await p.evaluate(() => MNV.show('boat')); await ouvrir(p, 'b1', 'b2', 'b3');
    await tap(p, 'boat', 'cmd:bi'); await tap(p, 'boat', 'fetr:false'); await tap(p, 'boat', 'boule:true'); await tap(p, 'boat', 'planche:false');
    await p.fill(Q + '[data-n=fcyl]', '0'); await p.locator(Q + '[data-n=fcyl]').dispatchEvent('change');
    o = await overflow(p); t(o.doc <= 0 && !o.bad.length, '360 fiche ' + JSON.stringify(o));
    t(!(await small(p)).length, '360 cibles fiche : ' + await small(p));
    await p.evaluate(() => MNV.open('A09'));
    t(await p.locator(Q + '.mnvLv').count() === 2 && await p.locator(Q + '.mnvManque').count() === 1, 'deux leviers, et attention cylindriques (boule déclarée : pas d’alerte d’étrave)');
    o = await overflow(p); t(o.doc <= 0 && !o.bad.length, '360 deux leviers ' + JSON.stringify(o));
    const ex = await p.evaluate(() => { const sit = { type: 'quai', act: 'in', vdir: 'de_face', vcl: 1, ccl: 0, crew: 2, len: 1.5 }; const a = MNV.evaluate(sit, { fetr: false, boule: true }).list.map(x => x.m.id), b = MNV.evaluate(sit, { fetr: false, boule: false }), c = MNV.evaluate(sit, {}).list.map(x => x.m.id); return { a: a.includes('A09'), b: b.list.some(x => x.m.id === 'A09'), br: b.out.some(x => x.m.id === 'A09' && x.w.some(w => w.k === 'def_etrave')), c: c.includes('A09') }; });
    t(ex.a && !ex.b && ex.br && ex.c, 'prérequis de la bibliothèque : ' + JSON.stringify(ex));
    const sv = await p.evaluate(() => { const j = JSON.parse(JSON.stringify(MNV.exportBackup())); localStorage.removeItem('mnv'); ['cmd', 'fcyl', 'fetr'].forEach(k => MNV.setBoat(k, null)); MNV.importBackup(j); const x = MNV.boat(); return [x.cmd, x.fcyl, x.fetr, x.planche]; });
    t(JSON.stringify(sv) === '["bi",0,false,false]', 'sauvegarde : ' + JSON.stringify(sv));
    t(!errs.length, 'commandes et défenses, erreurs : ' + errs.join(' | '));
    await c.close(); }
  /* trois thèmes */
  { const { c, p, errs } = await mk(b, 'fr');
    const col = [];
    for (const th of ['day', 'night', 'red']) {
      await p.evaluate(th => { document.documentElement.dataset.theme = th; MNV.open('C07'); }, th);
      col.push(await p.evaluate(() => getComputedStyle(document.querySelector('#v-mnv svg.mnvSvg stop')).stopColor));
    }
    t(new Set(col).size === 3, 'trois thèmes distincts : ' + col);
    t(!errs.length, 'thèmes erreurs : ' + errs.join(' | '));
    await c.close(); }
  /* animations réduites */
  { const { c, p, errs } = await mk(b, 'fr', 390, 844, { reducedMotion: 'reduce' });
    await p.evaluate(() => MNV.open('A01'));
    t(await p.locator(Q + '[data-a=play]').count() === 0, 'animations réduites : pas de lecture');
    t(await p.evaluate(() => getComputedStyle(document.querySelector('#v-mnv .mnvLevs .bras')).transitionDuration === '0s'), 'animations réduites : levier sans mouvement');
    const pos = () => p.locator(Q + '[data-me]').getAttribute('transform');
    const a = await pos(); await tap(p, 'next'); const bb = await pos(); await p.waitForTimeout(400);
    t(a !== bb && bb === await pos(), 'étape suivante sans mouvement');
    t(!errs.length, 'réduit erreurs : ' + errs.join(' | '));
    await c.close(); }
  await b.close();
  console.log(`${ok} réussis, ${ko} échoués`); process.exit(ko ? 1 : 0);
})();
