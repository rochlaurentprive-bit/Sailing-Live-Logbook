'use strict';
/* Test des barres du système Android (plugin natif simulé). Usage : NODE_PATH=$(npm root -g) node test/barre-etat.js
   Ne remplace pas un essai sur un appareil : le code Java n'est pas exécuté ici. */
const { chromium } = require('playwright'), path = require('path'), fs = require('fs');
const URL = 'file://' + path.join(__dirname, '..', 'www', 'index.html');
let ok = 0, ko = 0;
const t = (c, m) => { if (c) ok++; else { ko++; console.log('ECHEC : ' + m); } };
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const java = fs.readFileSync(path.join(__dirname, '..', 'native', 'java', 'BoatLinkPlugin.java'), 'utf8');
  t(/@PluginMethod\s+public void systemBars\(PluginCall call\)/.test(java), 'méthode native systemBars déclarée');
  for (const withMethod of [true, false]) for (const look of ['relief', 'classic']) {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    await c.route(u => /^https?:/.test(u.href), r => r.abort());
    await c.addInitScript(([look, withMethod]) => {
      localStorage.setItem('cfg', JSON.stringify({ src: 'demo', lang: 'fr', look })); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); localStorage.setItem('theme', 'day');
      window.__bars = [];
      const methods = ['addListener', 'removeAllListeners', 'connect', 'disconnect', 'keepAwake'].concat(withMethod ? ['systemBars'] : []).map(name => ({ name }));
      window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', PluginHeaders: [{ name: 'BoatLink', methods }],
        nativePromise: (n, m, o) => { if (m === 'systemBars') window.__bars.push(o); return Promise.resolve({}); },
        nativeCallback: () => Promise.resolve({}) };
    }, [look, withMethod]);
    const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(URL); await p.waitForTimeout(1200);
    const at = look + (withMethod ? '' : ' sans la méthode');
    if (!withMethod) t((await p.evaluate(() => __bars.length)) === 0, at + ' : aucun appel (Mac, navigateur, ancienne appli)');
    else for (const [th, light] of [['day', true], ['night', false], ['red', false], ['day', true]]) {
      await p.evaluate(th => setTheme(th), th); await p.waitForTimeout(150);
      const [last, bg] = await p.evaluate(() => [__bars[__bars.length - 1], getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()]);
      t(last && last.color === bg && /^#[0-9a-f]{6}$/i.test(last.color) && last.light === light, `${at} ${th} : ${JSON.stringify(last)} attendu ${bg}, ${light}`);
    }
    t(!errs.length, at + ' : erreurs ' + errs.join(' | '));
    await c.close();
  }
  await b.close();
  console.log(`${ok} réussis, ${ko} échecs`); process.exit(ko ? 1 : 0);
})();
