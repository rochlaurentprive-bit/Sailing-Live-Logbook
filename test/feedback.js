'use strict';
/* Écran « Suggestions » : lien vers le formulaire du site, sans aucune donnée personnelle ; et lien « Soutenir le projet ». */
// nom de la plateforme « navigateur » dans la langue de l'interface
const PF = { fr: 'navigateur', nl: 'browser', en: 'browser', de: 'Browser', es: 'navegador' };
const { chromium } = require('playwright'), assert = require('assert'), http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '..', 'www'), pause = ms => new Promise(r => setTimeout(r, ms));
let n = 0; const ok = m => { n++; console.log('  ✓ ' + m); };
const LABEL = { fr: 'Signaler un problème ou proposer une idée', nl: 'Een probleem melden of een idee voorstellen', en: 'Report a problem or suggest an idea', de: 'Ein Problem melden oder eine Idee vorschlagen', es: 'Informar de un problema o proponer una idea' };
const SUPPORT = { fr: 'Soutenir le projet', nl: 'Het project steunen', en: 'Support the project', de: 'Das Projekt unterstützen', es: 'Apoyar el proyecto' };
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(WWW, q.url === '/' ? 'index.html' : q.url.split('?')[0]); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('Content-Type', f.endsWith('.html') ? 'text/html' : 'text/plain'); r.end(fs.readFileSync(f)); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const U = 'http://127.0.0.1:' + srv.address().port + '/';
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--proxy-server=http://127.0.0.1:9', '--proxy-bypass-list=127.0.0.1'] });
  const errs = [];
  const mk = async (lang, w, extra) => {
    const c = await b.newContext({ viewport: { width: w, height: 860 }, serviceWorkers: 'block' });
    const asked = []; await c.route('https://**', r => { asked.push(r.request().url()); r.fulfill({ contentType: 'text/html', body: 'ok' }); });
    await c.addInitScript(x => { localStorage.setItem('cfg', x); localStorage.setItem('ackResp', '1'); }, JSON.stringify({ src: 'demo', lang, boat: 'Nom-Secret', cerbo: '192.168.9.9' }));
    if (extra) await c.addInitScript(extra);
    const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(U); await pause(2000);
    await p.evaluate(() => go('sugg')); await pause(500); return { c, p, asked };
  };
  const want = (lang, pf, w) => `https://norohe.com/feedback?kind=bug&lang=${lang}&ctx=` + encodeURIComponent(`NOROHE 4.0 build 40.3-o · ${pf} · ${w} px`);
  for (const lang of Object.keys(LABEL)) {
    const { c, p, asked } = await mk(lang, 412);
    const a = p.locator('#sgSend');
    assert(await a.isVisible()); await p.fill('#sgText', 'Un message de test assez long'); await p.click('#sgText');
    assert.strictEqual(await a.getAttribute('href'), want(lang, PF[lang], 412) + '#m=' + encodeURIComponent('Un message de test assez long'));
    assert(!asked.some(u => u.includes('norohe.com/feedback')), 'rien ne part tant qu’on ne touche pas le lien');
    // la page demandée par le nouvel onglet (le réseau est coupé : on lit la demande, pas la réponse)
    const [req, pop] = await Promise.all([c.waitForEvent('request', r => r.url().startsWith('https://norohe.com/')), c.waitForEvent('page'), a.click()]);
    assert.strictEqual(req.url(), want(lang, PF[lang], 412));                 // sans le fragment assert.strictEqual(await pop.evaluate(() => window.opener), null);
    assert(!/Nom-Secret|192\.168/.test(decodeURIComponent(req.url())));
    const s = p.locator('#supLink');
    assert.strictEqual((await s.textContent()).trim(), SUPPORT[lang]); assert.strictEqual(await s.getAttribute('href'), 'https://norohe.com/support?lang=' + lang);
    assert.strictEqual(await s.getAttribute('target'), '_blank');
    ok(lang + ' : bouton traduit, adresse exacte, nouvel onglet, rien de personnel ; lien de soutien traduit'); await c.close();
  }
  let x = await mk('fr', 1280);
  await x.p.setViewportSize({ width: 900, height: 800 }); await x.p.locator('#sgSend').focus();
  assert.strictEqual(await x.p.locator('#sgSend').getAttribute('href'), want('fr', 'navigateur', 900)); ok('largeur recalculée au moment de l’usage');
  await x.c.close();
  for (const [pf, script] of [['Android', 'window.Capacitor={isNativePlatform:()=>true,getPlatform:()=>"android",Plugins:{}}'], ['Mac', 'window.carnetMac={}'], ['Pi', 'window.PIBOX={has:()=>false}']]) {
    x = await mk('fr', 412, script);
    assert.strictEqual(await x.p.evaluate(() => feedbackUrl('bug', '', true)), want('fr', pf, 412)); ok('plateforme ' + pf); await x.c.close();
  }
  if (errs.length) console.log(errs);
  await b.close(); srv.close(); console.log(n + ' contrôles réussis');
})().catch(e => { console.error(e); process.exit(1); });
