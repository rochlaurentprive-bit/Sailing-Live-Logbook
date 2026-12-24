'use strict';
/* Test du carnet d'escales — Playwright. Usage : NODE_PATH=$(npm root -g) node test/escales.js
   Hors ligne : toute requête non locale est abandonnée ; source « ydwg » sans réponse, données injectées à la main. */
process.env.TZ = 'Europe/Brussels';
const { chromium } = require('playwright'), path = require('path');
/* page servie par interception à une adresse locale fictive (pas de file:// : Chrome y perd parfois le localStorage au rechargement) */
const URL = 'http://norohe.test/index.html', WWW = path.join(__dirname, '..', 'www'), fs = require('fs');
const serve = r => { const u = new globalThis.URL(r.request().url()), f = path.join(WWW, decodeURIComponent(u.pathname)); return u.hostname === 'norohe.test' && f.startsWith(WWW) && fs.existsSync(f) ? r.fulfill({ path: f }) : r.abort(); };
let ok = 0, ko = 0;
const t = (c, m) => { if (c) ok++; else { ko++; console.log('ECHEC : ' + m); } };

async function mk(b, lang, w, h) {
  const c = await b.newContext({ viewport: { width: w || 390, height: h || 844 }, serviceWorkers: 'block', timezoneId: 'Europe/Brussels', acceptDownloads: true });
  await c.addInitScript(l => { if (!localStorage.getItem('cfg')) { localStorage.setItem('cfg', JSON.stringify({ src: 'ydwg', ydHost: '127.0.0.1', ydPort: 9, lang: l })); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); } }, lang || 'fr');
  await c.route(/^https?:/, serve);
  const p = await c.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  await p.goto(URL); await p.waitForTimeout(1200);
  return { c, p, errs };
}
const at = (p, lat, lon, sog) => p.evaluate(([lat, lon, sog]) => { for (const [k, v] of Object.entries({ lat, lon, sog, cog: 90 })) { D[k] = v; T[k] = NOW(); } }, [lat, lon, sog]);
const fill = (p, o) => p.evaluate(o => { for (const [k, v] of Object.entries(o)) document.querySelector('#esc_' + k).value = v; }, o);
const overflow = p => p.evaluate(() => { const bad = []; document.querySelectorAll('#escBox *, #escM [role=dialog] *, #escAsk *, #escSeg *').forEach(e => { const r = e.getBoundingClientRect(); if (r.width && (r.right > innerWidth + 1 || r.left < -1)) bad.push(e.tagName + '.' + e.className); }); return { doc: document.documentElement.scrollWidth - innerWidth, bad: bad.slice(0, 4) }; });
const small = p => p.evaluate(() => [...document.querySelectorAll('#escBox button, #escM button, #escAsk button, #escSeg button, #escM select')].filter(e => { return e.offsetWidth && e.offsetHeight < 44; })   /* taille de mise en page : l'animation d'appui (scale .94, 340 ms) ne la change pas */.map(e => e.textContent.trim() || e.tagName));

(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  { const { c, p, errs } = await mk(b, 'fr');
    t(await p.evaluate(() => ESCALES.list().length === 0 && !localStorage.getItem('escales')), 'aucune escale embarquée');
    /* nuits : minuit et changement d'heure (29/03 et 25/10/2026) */
    const n = await p.evaluate(() => { const f = (a, b) => ESCALES.nights({ a: new Date(a).getTime(), d: new Date(b).getTime() }); return [f('2026-07-10T23:50', '2026-07-11T00:10'), f('2026-07-10T08:00', '2026-07-10T22:00'), f('2026-03-28T18:00', '2026-03-30T09:00'), f('2026-10-24T18:00', '2026-10-26T09:00'), f('2026-08-05T12:00', '2026-08-09T10:00')]; });
    t(JSON.stringify(n) === '[1,0,2,2,4]', 'nuits : ' + n);
    /* fin de trajet -> proposition, rien de prérempli */
    await at(p, 47.5, -3.0, 5);
    await p.evaluate(async () => { startTrip(false); const now = NOW(); cur.points.push({ t: now - 60000, lat: 47.49, lon: -3.01, sog: 5 }, { t: now - 30000, lat: 47.5, lon: -3.0, sog: 3 }, { t: now, lat: 47.5, lon: -3.0, sog: 0 }); await endTrip(); });
    t(await p.locator('#escAsk').count() === 1 && /Enregistrer l’escale/.test(await p.locator('#escAsk').innerText()), 'proposition à la fin du trajet');
    await p.click('#escAsk [data-a=yes]');
    t(await p.evaluate(() => [...document.querySelectorAll('#escM [data-k]')].every(i => i.value === '')), 'fiche vide : rien de prérempli');
    t(await p.locator('#escM .escV').count() === 1, 'la visite du trajet est datée');
    await p.click('#escM [data-a=ok]');
    t(await p.locator('#escM').count() === 1 && (await p.locator('#escErr').innerText()).length > 5, 'nom et type exigés');
    await fill(p, { name: 'Test <b>Port</b>', type: 'port', vhf: '9', price: '24 €', access: 'mi-marée', fuel: 'ponton visiteurs', notes: 'Ressac par vent de nord-ouest.' });
    await p.setInputFiles('#escGal', { name: 'a.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64') });
    await p.waitForSelector('#escMPh img');
    t((await small(p)).length === 0, 'cibles de la fiche : ' + await small(p));
    let o = await overflow(p); t(o.doc <= 0 && !o.bad.length, 'fiche 390 sans débordement ' + JSON.stringify(o));
    await p.click('#escM [data-a=ok]');
    t(await p.evaluate(() => { const e = ESCALES.list()[0]; return ESCALES.list().length === 1 && e.visits.length === 1 && !!e.visits[0].trip && e.visits[0].d === null; }), 'escale enregistrée avec sa visite');
    await p.evaluate(() => go('trips')); await p.click('#escSeg [data-s=esc]'); await p.waitForTimeout(500);
    t(await p.locator('#escBox .escCard b').first().innerText() === 'Test <b>Port</b>', 'nom affiché tel quel, sans injection');
    t(await p.locator('#escBox .escPh img').count() === 1, 'photo sur la fiche');
    t(!(await p.locator('#tripList').isVisible()), 'liste des trajets masquée');
    t((await small(p)).length === 0, 'cibles : ' + await small(p));
    o = await overflow(p); t(o.doc <= 0 && !o.bad.length, 'escales 390 sans débordement ' + JSON.stringify(o));
    /* départ : la visite se ferme ; retour : la fiche se propose */
    await p.evaluate(() => { const e = ESCALES.list()[0]; e.visits[0].a -= 2 * 864e5; startTrip(false); });
    await at(p, 47.6, -3.2, 6); await p.evaluate(() => ESCALES.tick());
    t(await p.evaluate(() => ESCALES.list()[0].visits[0].d != null && ESCALES.nights(ESCALES.list()[0].visits[0]) === 2), 'visite close au départ, 2 nuits');
    t(await p.locator('#escAsk').count() === 0, 'rien à proposer au large');
    await at(p, 47.501, -3.0, 4); await p.evaluate(() => ESCALES.tick());
    t(/Tu approches de Test/.test(await p.locator('#escAsk').innerText().catch(() => '')), 'fiche proposée au retour');
    await p.click('#escAsk [data-a=no]'); await p.evaluate(() => ESCALES.tick());
    t(await p.locator('#escAsk').count() === 0, 'pas de relance tant qu’on reste sur place');
    /* arrêt prolongé, seuil réglable */
    await p.evaluate(() => { cfg.escStop = 30; });
    await at(p, 47.5, -3.0, 0); await p.evaluate(() => ESCALES.tick());
    t(await p.evaluate(() => !ESCALES.prop()), 'pas avant le seuil');
    await p.evaluate(() => setClock(1800, true)); await p.waitForTimeout(1200);   // ~36 min simulées
    await p.evaluate(() => setClock(1, false));   // horloge de nouveau à vitesse réelle, sans revenir en arrière
    await at(p, 47.5, -3.0, 0); await p.evaluate(() => ESCALES.tick());
    t(await p.evaluate(() => !!ESCALES.prop() && ESCALES.prop().id === ESCALES.list()[0].id), 'arrêt prolongé : visite proposée sur l’escale connue');
    await p.click('#escAsk [data-a=yes]'); await p.click('#escM [data-a=close]');
    t(await p.evaluate(() => ESCALES.list()[0].visits.length === 2), 'visite ajoutée');
    /* compteurs, tri, carte */
    await p.evaluate(() => { const y = new Date(NOW()).getFullYear(); ESCALES.importBackup([{ id: 'm1', name: 'Anse témoin', type: 'mouillage', lat: 47.3, lon: -3.1, visits: [{ id: 'v', a: new Date(y, 4, 1, 18).getTime(), d: new Date(y, 4, 2, 9).getTime() }], _m: 1 }, { id: 'x', visits: [] }]); });
    t(await p.evaluate(() => ESCALES.list().length === 2), 'import : fiche incomplète refusée');
    const cn = await p.evaluate(() => ESCALES.counts(-Infinity, Infinity)); t(cn.ports === 1 && cn.moor === 1 && cn.nights >= 3, 'compteurs ' + JSON.stringify(cn));
    await p.evaluate(() => { go('trips'); ESCALES.show(true); });
    await p.selectOption('#escSort', 'name');
    t((await p.locator('#escBox .escRow').first().innerText()).startsWith('Anse'), 'tri par nom');
    await p.click('#escBox [data-allmap]'); await p.waitForTimeout(2500);
    t(await p.evaluate(() => document.querySelector('#v-map').classList.contains('on') && Math.abs(MV.lat - 47.4) < 0.11), 'carte cadrée sur les escales');
    t(await p.evaluate(() => { let n = 0; const g = document.createElement('canvas').getContext('2d'), a = g.arc.bind(g); g.arc = (...x) => { n++; a(...x); }; ESCALES.draw(g, q => [50, 50], 390, 600); cfg.escMap = false; const m = n; ESCALES.draw(g, q => [50, 50], 390, 600); cfg.escMap = true; return m === 2 && n === 2; }), 'marques sur la carte, désactivables');
    /* exports et sauvegarde */
    const ex = await p.evaluate(async () => { const tr = (await db.all('trips'))[0], x = new TextDecoder().decode(buildXlsx(tr)), pdf = new TextDecoder('latin1').decode(buildPdf(tr)), all = new TextDecoder('latin1').decode(ESCALES.pdf()); return { x: x.includes('Test &lt;b&gt;Port'), p: pdf.includes('Escale : Test'), a: all.startsWith('%PDF') && all.includes('Anse') }; });
    t(ex.x && ex.p && ex.a, 'exports Excel et PDF ' + JSON.stringify(ex));
    await p.evaluate(() => go('set'));
    const dl = p.waitForEvent('download'); await p.evaluate(() => document.querySelector('#bExport').click());
    const j = JSON.parse(fs.readFileSync(await (await dl).path(), 'utf8'));
    t(j.escales && j.escales.length === 2 && j.photos.some(x => x.entry === j.escales.find(e => e.type === 'port').id), 'sauvegarde : escales et photos');
    await p.evaluate(async () => { await renderStats(); go('stats'); }); await p.waitForTimeout(400);
    t(await p.locator('#escStats .escCnt [data-c=nights] b').count() === 1, 'compteurs dans les statistiques');
    await p.reload(); await p.waitForTimeout(1200);
    t(await p.evaluate(() => ESCALES.list().length === 2), 'conservé après rechargement');
    t(!errs.length, 'erreurs : ' + errs.join(' | '));
    await c.close(); }
  for (const lang of ['nl', 'en', 'de', 'es']) {
    const { c, p, errs } = await mk(b, lang, 360, 780);
    await p.evaluate(() => { ESCALES.importBackup([{ id: 'a', name: 'Mouillage', type: 'mouillage', lat: 47, lon: -3, vhf: '9', price: '10', access: 'x', fuel: 'x', water: 'x', power: 'x', notes: 'note', visits: [{ id: 'v', a: NOW() - 864e5, d: NOW() }], _m: 1 }]); go('trips'); ESCALES.show(true); });
    await p.waitForTimeout(400);
    let o = await overflow(p); t(o.doc <= 0 && !o.bad.length, lang + ' 360 liste ' + JSON.stringify(o));
    const txt = await p.locator('#escBox').innerText();
    t(!/(nuits à bord|Escales précédentes|Nouvelle escale|Trier par|Ouvrir la fiche)/.test(txt), lang + ' : français restant');
    t(txt.includes('Mouillage'), lang + ' : le nom saisi n’est pas traduit');
    await p.evaluate(() => ESCALES.edit('a'));
    o = await overflow(p); t(o.doc <= 0 && !o.bad.length, lang + ' 360 fiche ' + JSON.stringify(o));
    t((await small(p)).length === 0, lang + ' 360 cibles : ' + await small(p));
    t(!errs.length, lang + ' erreurs : ' + errs.join(' | '));
    await c.close();
  }
  await b.close();
  console.log(`${ok} réussis, ${ko} échoués`); process.exit(ko ? 1 : 0);
})();
