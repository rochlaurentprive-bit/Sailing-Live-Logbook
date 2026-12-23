'use strict';
/* Aide commune aux tests identité / VHF / documents / formalités : serveur local + Chrome. */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '..', 'www'); const pause = ms => new Promise(r => setTimeout(r, ms));
async function start(opt = {}) {
  const srv = http.createServer((q, r) => { const f = path.join(WWW, q.url === '/' ? 'index.html' : q.url.split('?')[0]); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.end(fs.readFileSync(f)); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const U = 'http://127.0.0.1:' + srv.address().port + '/';
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const c = await b.newContext({ viewport: opt.vp || { width: 1440, height: 900 }, serviceWorkers: 'block' });
  const cfg = Object.assign({ src: 'demo', demoSpeed: 20, lang: 'fr', boat: 'Albatros', aisMe: '205123456' }, opt.cfg || {});
  await c.addInitScript(([cf, first]) => { if (!localStorage.getItem('cfg')) localStorage.setItem('cfg', JSON.stringify(cf)); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); }, [cfg]);
  const P = await c.newPage(); const errs = []; P.on('pageerror', e => errs.push(e.message)); await P.goto(U); await pause(2500);
  return { P, c, b, srv, errs, U, pause, async stop() { await b.close(); srv.close(); } };
}
let n = 0; const ok = (c, m) => { if (!c) throw new Error('ÉCHEC : ' + m); n++; console.log('  ✓ ' + m); };
module.exports = { start, ok, pause, count: () => n };
