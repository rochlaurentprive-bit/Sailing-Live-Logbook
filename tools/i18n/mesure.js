'use strict';
/* Mesure du démarrage : node tools/i18n/mesure.js <dossier www>[,<autre dossier>…] [langue=fr] [essais=7] [frein processeur=4]
   Chaque essai part d'un contexte neuf (aucun cache), processeur freiné pour approcher un téléphone. Avec plusieurs dossiers,
   les essais sont alternés (A, B, A, B…) pour que la charge de la machine pèse autant sur chacun.
   Affiche les médianes en ms : fin de lecture du fichier, fin d'analyse (scripts exécutés), DOMContentLoaded, load, et le tas JS. */
const { serve, launch } = require('./parcours');
(async () => {
  const [, , dossiers, lang = 'fr', n = '7', frein = '4'] = process.argv, b = await launch(), S = [];
  for (const d of dossiers.split(',')) S.push(Object.assign(await serve(d), { d, R: [] }));
  for (let i = 0; i < +n + 1; i++) for (const s of S) {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    await c.route('**/*', r => r.request().url().startsWith(s.url) ? r.continue() : r.abort());
    await c.addInitScript(`localStorage.setItem('cfg',JSON.stringify({src:'demo',demoSpeed:20,lang:${JSON.stringify(lang)}}));localStorage.setItem('ackResp','1');localStorage.setItem('piInit','1');`);
    const p = await c.newPage(), cdp = await c.newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: +frein });
    await p.goto(s.url, { waitUntil: 'load' }); await p.waitForTimeout(300);
    const m = await p.evaluate(() => { const t = performance.getEntriesByType('navigation')[0]; return { lu: t.responseEnd, analyse: t.domInteractive, dcl: t.domContentLoadedEventEnd, load: t.loadEventEnd, lang: I18N.lang, tr: document.querySelector('nav button') ? document.querySelector('nav button').textContent.trim() : '' }; });
    m.tas = (await cdp.send('Runtime.getHeapUsage')).usedSize / 1048576;
    if (i) s.R.push(m); await c.close();
  }
  for (const s of S) { const med = k => { const v = s.R.map(r => r[k]).sort((a, b) => a - b); return v[v.length >> 1]; }, mn = k => Math.min(...s.R.map(r => r[k]));
    console.log(`${s.d} [${s.R[0].lang}, « ${s.R[0].tr} »] ${s.R.length} essais, processeur ÷${frein} : lecture ${med('lu').toFixed(0)} ms, analyse et scripts ${med('analyse').toFixed(0)} ms (min ${mn('analyse').toFixed(0)}), DOMContentLoaded ${med('dcl').toFixed(0)} ms, load ${med('load').toFixed(0)} ms (min ${mn('load').toFixed(0)}), tas JS ${med('tas').toFixed(1)} Mo`); s.srv.close(); }
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
