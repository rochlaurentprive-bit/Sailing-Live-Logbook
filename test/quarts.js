'use strict';
/* Test du tableau de quarts — Playwright. Usage : NODE_PATH=$(npm root -g) node test/quarts.js
   Hors ligne : toute requête non locale est abandonnée. */
const { chromium } = require('playwright'), path = require('path');
/* page servie par interception à une adresse locale fictive (pas de file:// : Chrome y perd parfois le localStorage au rechargement) */
const URL = 'http://norohe.test/index.html', WWW = path.join(__dirname, '..', 'www'), fs = require('fs');
const serve = r => { const u = new globalThis.URL(r.request().url()), f = path.join(WWW, decodeURIComponent(u.pathname)); return u.hostname === 'norohe.test' && f.startsWith(WWW) && fs.existsSync(f) ? r.fulfill({ path: f }) : r.abort(); };
let ok = 0, ko = 0;
const t = (c, m) => { if (c) ok++; else { ko++; console.log('ECHEC : ' + m); } };
async function mk(b, lang, w, h) {
  const c = await b.newContext({ viewport: { width: w || 390, height: h || 844 }, serviceWorkers: 'block', timezoneId: 'Europe/Brussels' });
  await c.addInitScript(l => { if (!localStorage.getItem('cfg')) { localStorage.setItem('cfg', JSON.stringify({ src: 'ydwg', ydHost: '127.0.0.1', ydPort: 9, lang: l })); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); } }, lang || 'fr');
  await c.route(/^https?:/, serve);
  const p = await c.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  await p.goto(URL); await p.waitForTimeout(1200);
  return { c, p, errs };
}
const overflow = p => p.evaluate(() => { const bad = []; document.querySelectorAll('#qtDlg [role=dialog] *, #qtRow *').forEach(e => { if (e.closest('.qtScr') && !e.classList.contains('qtScr')) return; const r = e.getBoundingClientRect(); if (r.width && (r.right > innerWidth + 1 || r.left < -1)) bad.push(e.tagName + '.' + e.className); }); return { doc: document.documentElement.scrollWidth - innerWidth, bad: bad.slice(0, 4) }; });
const small = p => p.evaluate(() => [...document.querySelectorAll('#qtDlg button, #qtDlg input, #qtDlg select, #qtRow button, #depQt')].filter(e => { return e.offsetWidth && e.offsetHeight < 44; })   /* taille de mise en page : l'animation d'appui (scale .94, 340 ms) ne la change pas */.map(e => e.textContent.trim() || e.id || e.tagName));
/* horloge de l'appli fixée à une date donnée (CLK) */
const clock = (p, iso) => p.evaluate(iso => { CLK.v = new Date(iso).getTime(); CLK.base = Date.now(); CLK.k = 1; }, iso);

(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  { const { c, p, errs } = await mk(b, 'fr');
    /* équité, 2 à 5 équipiers */
    const eq = await p.evaluate(() => { const bad = []; for (let nc = 2; nc <= 5; nc++) for (let n = 1; n <= nc; n++) for (const dur of [1, 2, 3, 4]) for (const len of [6, 17, 24, 48.5]) {
      const q = { crew: 'ABCDE'.slice(0, nc).split(''), dur, n, len, start: new Date('2026-07-10T18:00').getTime() }; q.grid = QUARTS.generate(q);
      const on = QUARTS.totals(q).map(x => x.on), sum = on.reduce((a, x) => a + x, 0);
      if (q.grid.some(s => s.length !== n || new Set(s).size !== n)) bad.push('effectif ' + [nc, n, dur, len]);
      if (Math.max(...on) - Math.min(...on) > dur + 1e-6) bad.push('équité ' + [nc, n, dur, len] + ' ' + on);
      if (Math.abs(sum - n * len) > 1e-6) bad.push('total ' + [nc, n, dur, len]);
      if (nc >= 2 * n && q.grid.some((s, i) => i && s.some(k => q.grid[i - 1].includes(k)))) bad.push('enchaîne ' + [nc, n, dur, len]);
    } return bad.slice(0, 5); });
    t(!eq.length, eq.join(' | '));
    const mq = await p.evaluate(() => { const q = { crew: ['1', '2', '3', '4'], dur: 3, n: 2, len: 18, start: new Date('2026-07-10T18:00').getTime() }; q.grid = QUARTS.generate(q); return QUARTS.totals(q).map(x => x.rest); });
    t(mq.every(x => x === 9), 'exemple de la maquette : 9 h de repos chacun ' + mq);
    t(await p.evaluate(() => [{ crew: ['A'], dur: 3, n: 1 }, { crew: ['A', 'B'], dur: 3, n: 3 }, { crew: ['A', 'B'], dur: 0, n: 1 }].every(x => !QUARTS.valid(Object.assign({ start: 1, len: 12 }, x)))), 'réglages invalides refusés');
    /* passage de minuit et changement d'heure */
    const dst = await p.evaluate(() => { const f = d => { const s = QUARTS.slots({ start: new Date(d).getTime(), len: 12, dur: 3 }); return s.map(x => new Date(x.a).getHours() + '-' + new Date(x.b).getHours() + ':' + (x.b - x.a) / 3600e3); }; return [f('2026-07-10T21:00'), f('2026-03-28T22:00'), f('2026-10-24T22:00')]; });
    t(dst[0][0] === '21-0:3' && dst[0][1] === '0-3:3', 'minuit ' + dst[0]);
    t(dst[1][1] === '1-5:3' && dst[2][1] === '1-3:3' && dst[1].concat(dst[2]).every(x => x.endsWith(':3')), 'changement d’heure : durées réelles ' + dst[1] + ' / ' + dst[2]);
    /* depuis la fiche de départ, saisie à l'écran */
    await clock(p, '2026-07-10T17:00:00+02:00');
    await p.evaluate(() => { cfg.depCrew = ['Camille']; depOpen('start', null); });
    await p.fill('#dp_chef', 'Alex'); await p.click('#depQt');
    t(await p.locator('#qtDlg').count() === 1 && await p.locator('#qtDlg .qtCrew [data-a=rm]').count() === 0, 'personne ajouté d’office');
    t(await p.inputValue('#qtDur') === '' && await p.inputValue('#qtN') === '' && await p.inputValue('#qtLen') === '', 'rien d’inventé dans les réglages');
    await p.click('#qtSugg [data-n=Alex]'); await p.click('#qtSugg [data-n=Camille]');
    for (const n of ['Sam <i>', 'Lou']) { await p.fill('#qtName', n); await p.click('#qtDlg [data-a=add]'); }
    await p.click('#qtDlg [data-a=gen]'); t((await p.locator('#qtErr').innerText()).length > 10, 'message si incomplet');
    await p.fill('#qtDur', '3'); await p.dispatchEvent('#qtDur', 'change'); await p.fill('#qtN', '2'); await p.dispatchEvent('#qtN', 'change');
    await p.fill('#qtStart', '2026-07-10T18:00'); await p.dispatchEvent('#qtStart', 'change'); await p.fill('#qtLen', '18'); await p.dispatchEvent('#qtLen', 'change');
    await p.click('#qtDlg [data-a=gen]');
    t(await p.locator('#qtDlg .qtCell').count() === 24, '6 quarts x 4 équipiers');
    t((await small(p)).length === 0, 'cibles : ' + await small(p));
    let o = await overflow(p); t(o.doc <= 0 && !o.bad.length, '390 tableau ' + JSON.stringify(o));
    await p.click('#qtDlg .qtCell[data-s="0"][data-k="2"]');
    t(await p.evaluate(() => QUARTS.get().grid[0].length === 3) && /3 sur 2/.test(await p.locator('#qtDlg .qtGrid').innerText()), 'retouche case par case signalée');
    await p.click('#qtDlg .qtCell[data-s="0"][data-k="2"]');
    t(/Début dans[\s\S]*1 h 00/.test(await p.locator('#qtNowBox').innerText()), 'début dans 1 h');
    await p.click('#qtDlg [data-a=close]'); await p.evaluate(() => document.querySelector('#depDlg').remove());
    /* pendant la navigation : journal + sonnerie */
    await clock(p, '2026-07-10T17:59:50+02:00'); await p.evaluate(() => startTrip(false));
    await clock(p, '2026-07-10T18:00:30+02:00'); await p.evaluate(() => alCheck());
    const log = () => p.evaluate(() => cur.log.filter(e => e.ev === 'watch').map(e => e.note));
    t((await log()).length === 1 && /18:00.*Alex, Camille/.test((await log())[0]), 'premier quart inscrit ' + await log());
    t(/Alex, Camille[\s\S]*3 h 00|Alex, Camille[\s\S]*2 h 5/.test(await p.evaluate(() => { const s = QUARTS.status(NOW()); return s.who + ' ' + s.left; })), 'de quart maintenant');
    await clock(p, '2026-07-10T20:51:00+02:00'); await p.evaluate(() => alCheck());
    t(/Relève à 21:00 : Sam <i>, Lou/.test(await p.locator('#alBar').innerText()), 'sonnerie 10 min avant : ' + await p.locator('#alBar').innerText());
    await clock(p, '2026-07-10T21:00:10+02:00'); await p.evaluate(() => { alCheck(); alCheck(); });
    t(/Relève de quart : Sam <i>, Lou/.test(await p.locator('#alBar').innerText()), 'alarme à la relève');
    t((await log()).length === 2 && /21:00/.test((await log())[1]), 'relève inscrite une seule fois ' + await log());
    await p.evaluate(() => { QUARTS.get().alarm = -1; alCheck(); });
    t(!/Relève/.test(await p.locator('#alBar').innerText()), 'sonnerie désactivable');
    await clock(p, '2026-07-11T00:00:05+02:00'); await p.evaluate(() => alCheck());
    t((await log()).length === 3 && /00:00.*Alex, Camille/.test((await log())[2]), 'relève de minuit ' + await log());
    t(await p.evaluate(() => !cfg.wOn && !cfg.wChief), 'veille de quart existante non modifiée');
    await p.evaluate(() => go('trips')); await p.waitForTimeout(300);
    t(/De quart maintenant : Alex, Camille/.test(await p.locator('#qtRow').innerText()), 'ligne du Logbook');
    o = await overflow(p); t(o.doc <= 0 && !o.bad.length, '390 logbook ' + JSON.stringify(o));
    await p.click('#qtRow button');
    /* partage : image et PDF faits sur l'appareil */
    const ex = await p.evaluate(async () => { const P = QUARTS.pages(), u = await QUARTS.pdfBytes(); return { n: P.length, w: P[0].width, png: P[0].toDataURL().length, pdf: String.fromCharCode(...u.slice(0, 5)) }; });
    t(ex.n === 1 && ex.png > 2000 && ex.pdf === '%PDF-', 'image et PDF ' + JSON.stringify(ex));
    const bk = await p.evaluate(() => JSON.stringify(Object.keys(localStorage).filter(k => k !== 'quarts' && /Lou/.test(localStorage.getItem(k)))));
    t(bk === '[]', 'noms stockés seulement dans « quarts » : ' + bk);
    const av = await p.evaluate(() => !!localStorage.getItem('quarts') && !!QUARTS.get()); t(av, 'tableau présent avant rechargement');
    await p.reload(); await p.waitForTimeout(1200);
    const rl = await p.evaluate(() => (localStorage.getItem('quarts') || 'absent').slice(0, 80) + ' | ' + (window.QUARTS && QUARTS.get() ? QUARTS.get().crew.length : 'aucun'));
    t(/ 4$/.test(rl), 'conservé après rechargement : ' + rl);
    t(!errs.length, 'erreurs : ' + errs.join(' | '));
    await c.close(); }
  for (const lang of ['nl', 'en', 'de', 'es']) {
    const { c, p, errs } = await mk(b, lang, 360, 780);
    await p.evaluate(() => { QUARTS.create({ crew: ['Alexandra Exemple', 'Ben', 'Chris', 'Dominique', 'Eli'], dur: 4, n: 2, start: NOW(), len: 24 }); go('trips'); });
    let o = await overflow(p); t(o.doc <= 0 && !o.bad.length, lang + ' 360 logbook ' + JSON.stringify(o));
    await p.evaluate(() => QUARTS.open());
    o = await overflow(p); t(o.doc <= 0 && !o.bad.length, lang + ' 360 tableau ' + JSON.stringify(o));
    const txt = await p.locator('#qtDlg').innerText();
    t(!/(Tableau de quarts|De quart maintenant|Relève dans|Repos|Sonnerie|Partager|Fermer)/.test(txt), lang + ' : français restant');
    await p.click('#qtDlg [data-a=set]');
    o = await overflow(p); t(o.doc <= 0 && !o.bad.length, lang + ' 360 réglages ' + JSON.stringify(o));
    t((await small(p)).length === 0, lang + ' cibles : ' + await small(p));
    t(!errs.length, lang + ' erreurs : ' + errs.join(' | '));
    await c.close();
  }
  await b.close();
  console.log(`${ok} réussis, ${ko} échoués`); process.exit(ko ? 1 : 0);
})();
