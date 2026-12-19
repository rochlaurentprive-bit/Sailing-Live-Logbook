'use strict';
/* Démarrage avec des réglages déjà enregistrés (batteries / réservoirs par élément, anciens réglages) : aucune erreur, cadrans présents. */
const { chromium } = require('playwright'), assert = require('assert'), path = require('path');
const URL = 'file://' + path.join(__dirname, '..', 'www', 'index.html');
const CASES = {
  'équipements par élément': { src: 'ydwg', lang: 'fr', eq: { b: { House: { n: 'Servitude', f: ['v', 'soc'], a: true, l: 25, lv: 12.2 }, Start: { s: false } }, t: { 'fuel.0': { cap: 150, a: true, l: 15 }, 'freshWater.0': { n: 'Eau', cap: 220 } } }, fuelL: 150, waterL: 220, batAh: 220, solWc: 210 },
  'anciens réglages': { src: 'ydwg', lang: 'fr', logMin: 15, polarOn: true, cruise: 6, name: 'Bateau', dialOff: ['engine'], aisCpa: 0.5, aisTcpa: 20, alSoc: 30 },
  'profil et apparence': { src: 'demo', lang: 'fr', dashProf: 'moteur', dashAuto: true, look: 'classic', wOn: true, wTimer: 15, draft: 2.1 },
  'aucun réglage': null
};
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }); let n = 0;
  for (const [k, cfg] of Object.entries(CASES)) for (const mac of [false, true]) {
    const c = await b.newContext({ viewport: { width: mac ? 1200 : 390, height: 844 }, serviceWorkers: 'block', locale: 'fr-FR' });
    await c.addInitScript(([cfg, mac]) => { if (cfg) localStorage.setItem('cfg', JSON.stringify(cfg)); localStorage.setItem('ackResp', '1'); localStorage.setItem('ancS', JSON.stringify({ on: false })); if (mac) window.carnetMac = { platform: 'mac', connect: async () => {}, disconnect: async () => {}, keepAwake: async () => {}, http: async () => ({ ok: false }), on() {}, off() {} }; }, [cfg, mac]);
    const p = await c.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(URL); await p.waitForTimeout(2500);
    await p.evaluate(() => { go('set'); go('map'); go('trips'); go('energy'); go('live'); }); await p.waitForTimeout(800);
    assert.deepStrictEqual(errs, [], k + (mac ? ' (Mac)' : '') + ' : ' + errs.join(' | '));
    assert(await p.evaluate(() => document.querySelectorAll('.dialbox svg').length > 0), k + ' : cadrans absents');
    n++; console.log('  ✓ ' + k + (mac ? ' (Mac)' : ' (mobile)')); await c.close();
  }
  await b.close(); console.log(n + ' vérifications réussies');
})().catch(e => { console.error('✗ ' + e.message); process.exit(1); });
