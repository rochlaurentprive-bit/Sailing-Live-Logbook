'use strict';
/* Mesure du démarrage : node tools/i18n/mesure.js <dossier www> [langue=fr] [essais=7] [frein processeur=4]
   Chaque essai part d'un contexte neuf (aucun cache), processeur freiné pour approcher un téléphone.
   Affiche les médianes en ms : fin de lecture du fichier, fin d'analyse (scripts exécutés), DOMContentLoaded, load, et la mémoire JS. */
const { serve, launch } = require('./parcours');
(async () => {
  const [, , www, lang = 'fr', n = '7', frein = '4'] = process.argv, { srv, url } = await serve(www), b = await launch(), R = [];
  for (let i = 0; i < +n + 1; i++) {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    await c.route('**/*', r => r.request().url().startsWith(url) ? r.continue() : r.abort());
    await c.addInitScript(`localStorage.setItem('cfg',JSON.stringify({src:'demo',demoSpeed:20,lang:${JSON.stringify(lang)}}));localStorage.setItem('ackResp','1');localStorage.setItem('piInit','1');`);
    const p = await c.newPage(), cdp = await c.newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: +frein });
    await p.goto(url, { waitUntil: 'load' }); await p.waitForTimeout(400);
    const m = await p.evaluate(() => { const t = performance.getEntriesByType('navigation')[0]; return { lu: t.responseEnd, analyse: t.domInteractive, dcl: t.domContentLoadedEventEnd, load: t.loadEventEnd, lang: I18N.lang, tr: document.querySelector('nav button') ? document.querySelector('nav button').textContent.trim() : '' }; });
    const h = await cdp.send('Runtime.getHeapUsage'); m.tas = h.usedSize / 1048576;
    if (i) R.push(m); await c.close();
  }
  const med = k => { const v = R.map(r => r[k]).sort((a, b) => a - b); return v[v.length >> 1]; };
  console.log(`${www} [${R[0].lang}, « ${R[0].tr} »] médianes sur ${R.length} essais, processeur ÷${frein} : lecture ${med('lu').toFixed(0)} ms, analyse et scripts ${med('analyse').toFixed(0)} ms, DOMContentLoaded ${med('dcl').toFixed(0)} ms, load ${med('load').toFixed(0)} ms, tas JS ${med('tas').toFixed(1)} Mo`);
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
