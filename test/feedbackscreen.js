'use strict';
/* Écran « Suggestions » : brouillon local, adresse du formulaire avec le texte dans le fragment, rien de personnel, hors ligne. */
// nom de la plateforme « navigateur » dans la langue de l'interface
const PF = { fr: 'navigateur', nl: 'browser', en: 'browser', de: 'Browser', es: 'navegador' };
const { chromium } = require('playwright'), assert = require('assert'), http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '..', 'www'), pause = ms => new Promise(r => setTimeout(r, ms));
let n = 0; const ok = m => { n++; console.log('  ✓ ' + m); };
const LABEL = { fr: 'Signaler un problème ou proposer une idée', nl: 'Een probleem melden of een idee voorstellen', en: 'Report a problem or suggest an idea', de: 'Ein Problem melden oder eine Idee vorschlagen', es: 'Informar de un problema o proponer una idea' };
const SUPPORT = { fr: 'Soutenir le projet', nl: 'Het project steunen', en: 'Support the project', de: 'Das Projekt unterstützen', es: 'Apoyar el proyecto' };
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(WWW, q.url.split('?')[0] === '/' ? 'index.html' : q.url.split('?')[0]); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('Content-Type', f.endsWith('.html') ? 'text/html' : 'text/plain'); r.end(fs.readFileSync(f)); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const U = 'http://127.0.0.1:' + srv.address().port + '/';
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--proxy-server=http://127.0.0.1:9', '--proxy-bypass-list=127.0.0.1'] });
  const errs = [];
  const mk = async (lang, w, extra, ua, h) => {
    const c = await b.newContext({ viewport: { width: w, height: h || 860 }, serviceWorkers: 'block', ...(ua ? { userAgent: ua } : {}) });
    await c.grantPermissions(['clipboard-read', 'clipboard-write']);
    const asked = []; await c.route('https://**', r => { asked.push(r.request().url()); r.fulfill({ contentType: 'text/html', body: 'ok' }); });
    await c.addInitScript(x => { if (!localStorage.getItem('cfg')) localStorage.setItem('cfg', x); localStorage.setItem('ackResp', '1'); }, JSON.stringify({ src: 'demo', lang, boat: 'Nom-Secret', cerbo: '192.168.9.9' }));
    if (extra) await c.addInitScript(extra);
    const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept()); await p.goto(U); await pause(2000);
    return { c, p, asked };
  };
  const ctx = (pf, w) => `NOROHE 4.0 build 40.2-s · ${pf} · ${w} px`;
  const want = (lang, kind, c, text) => `https://norohe.com/feedback?kind=${kind}&lang=${lang}` + (c ? '&ctx=' + encodeURIComponent(c) : '') + (text ? '#m=' + encodeURIComponent(text) : '');
  const TEXT = 'La carte reste noire <b>"test"</b> & javascript:alert(1) # 100 % é\nligne 2';
  const msg = p => p.textContent('#sgMsg');
  for (const lang of Object.keys(LABEL)) {
    const { c, p, asked } = await mk(lang, 412);
    // accès par le menu « Plus »
    await p.click('#navMore'); await p.click('#moreSheet [data-go=sugg]'); await pause(400);
    assert(await p.locator('#v-sugg').isVisible() && await p.evaluate(() => document.querySelector('#navMore').classList.contains('on')));
    if (lang !== 'fr') assert(!/De quoi s|Ton message|Effacer le brouillon|Le brouillon est/.test(await p.textContent('#v-sugg')), 'traduit ' + lang);
    assert.strictEqual(await p.textContent('#sgCtx'), ctx(PF[lang], 412), 'aperçu exact');
    await p.fill('#sgText', 'court'); await p.click('#sgSend'); await pause(300);
    assert((await msg(p)).length > 10 && !asked.some(u => u.includes('norohe.com')), 'trop court : rien ne s’ouvre');
    await p.fill('#sgText', TEXT); await p.click('#v-sugg .sgk label:nth-of-type(2)');
    assert.strictEqual(await p.getAttribute('#sgSend', 'href'), want(lang, 'idea', ctx(PF[lang], 412), TEXT));
    assert(!asked.some(u => u.includes('norohe.com')), 'rien ne part en écrivant');
    // hors ligne
    await c.setOffline(true); await p.click('#sgSend'); await pause(400);
    assert.strictEqual(c.pages().length, 1, 'hors ligne : rien ne s’ouvre'); assert((await msg(p)).length > 20); assert.strictEqual(await p.inputValue('#sgText'), TEXT);
    await c.setOffline(false);
    const [req, pop] = await Promise.all([c.waitForEvent('request', r => r.url().startsWith('https://norohe.com/')), c.waitForEvent('page'), p.click('#sgSend')]);
    assert.strictEqual(req.url(), want(lang, 'idea', ctx(PF[lang], 412)), 'le serveur ne reçoit pas le fragment');
    assert(!req.url().includes('#') && !req.url().includes('javascript'), 'le texte n’est pas envoyé au serveur');
    assert.strictEqual(await pop.evaluate(() => window.opener), null);
    assert(!/Nom-Secret|192\.168/.test(decodeURIComponent(await p.getAttribute('#sgSend', 'href')))); await pop.close();
    assert.strictEqual(await p.inputValue('#sgText'), TEXT, 'brouillon gardé après ouverture');
    await p.uncheck('#sgWith'); assert.strictEqual(await p.getAttribute('#sgSend', 'href'), want(lang, 'idea', '', TEXT));
    // le brouillon survit à la fermeture
    await p.reload(); await pause(1800); await p.evaluate(() => go('sugg'));
    assert.strictEqual(await p.inputValue('#sgText'), TEXT); assert(await p.isChecked('input[value=idea]')); assert(!(await p.isChecked('#sgWith')));
    await p.click('#sgClear'); assert.strictEqual(await p.inputValue('#sgText'), ''); assert.strictEqual(await p.evaluate(() => localStorage.getItem('suggDraft')), null);
    const s = p.locator('#supLink');
    assert.strictEqual((await s.textContent()).trim(), SUPPORT[lang]); assert.strictEqual(await s.getAttribute('href'), 'https://norohe.com/support?lang=' + lang);
    assert.strictEqual(await p.textContent('#sgVer'), 'NOROHE · v4.0 (40.2-s)');
    const pl = p.locator('#privLink');
    assert.strictEqual((await pl.textContent()).trim(), { fr: 'Confidentialité', nl: 'Privacy', en: 'Privacy', de: 'Datenschutz', es: 'Privacidad' }[lang]); assert.strictEqual(await pl.getAttribute('href'), 'https://norohe.com/privacy-app?lang=' + lang);
    // Réglages : un seul lien, qui mène à l'écran
    await p.evaluate(() => go('set')); assert.strictEqual((await p.textContent('#fbGo')).trim(), LABEL[lang]); assert.strictEqual(await p.locator('#v-set a[href*="norohe.com/"]').count(), 0);
    await p.click('#fbGo'); assert(await p.locator('#v-sugg').isVisible());
    ok(lang + ' : menu, traduction, adresse avec fragment, contexte limité, hors ligne, brouillon gardé puis effacé'); await c.close();
  }
  for (const [pf, script, ua] of [['Android', 'window.Capacitor={isNativePlatform:()=>true,getPlatform:()=>"android",Plugins:{}}'], ['Mac', 'window.carnetMac={}'], ['Windows', 'window.carnetMac={}', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130 Safari/537.36'], ['Pi', 'window.PIBOX={has:()=>false}']]) {
    const x = await mk('fr', 412, script, ua);
    assert.strictEqual(await x.p.evaluate(() => feedbackCtx()), ctx(pf, 412)); ok('plateforme ' + pf); await x.c.close();
  }
  { // Windows : une adresse trop longue passe par le presse-papiers
    const x = await mk('fr', 1280, 'window.carnetMac={}', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130 Safari/537.36');
    await x.p.click('nav [data-v=sugg]'); const long = 'é très long '.repeat(150); await x.p.fill('#sgText', long);
    const [req] = await Promise.all([x.c.waitForEvent('request', r => r.url().startsWith('https://norohe.com/')), x.p.click('#sgSend')]);
    assert(req.url().length < 400); const href = await x.p.getAttribute('#sgSend', 'href'); assert(!href.includes('#m=') || href.length > 2000); assert.strictEqual(await x.p.evaluate(() => navigator.clipboard.readText()), long);
    assert((await msg(x.p)).includes('copié')); assert.strictEqual(await x.p.inputValue('#sgText'), long); ok('Windows : message long copié au presse-papiers'); await x.c.close();
  }
  { // démo du site
    const x = await mk('fr', 412, 'window.addEventListener("DOMContentLoaded",()=>{})'); await x.p.goto(U + '?sitedemo=1'); await pause(2200);
    assert(await x.p.evaluate(() => !!window.SITE_DEMO)); await x.p.evaluate(() => go('sugg')); await x.p.fill('#sgText', TEXT);
    const [req] = await Promise.all([x.c.waitForEvent('request', r => r.url().startsWith('https://norohe.com/')), x.p.click('#sgSend')]); assert(req.url().startsWith('https://norohe.com/feedback')); ok('démo du site : ouvre un nouvel onglet'); await x.c.close();
  }
  fs.mkdirSync('/tmp/sugg', { recursive: true });
  for (const [name, w, h] of [['phone', 390, 844], ['tablet', 820, 1180], ['desktop', 1280, 720]]) {
    const x = await mk('fr', w, null, null, h); await x.p.evaluate(() => go('sugg')); await x.p.fill('#sgText', 'Au mouillage, le fond de carte reste noir après avoir perdu le réseau.'); await pause(500);
    assert(await x.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'pas de débordement ' + name);
    if (name === 'desktop') assert(await x.p.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1), 'grand écran : la page tient sans défiler');
    if (name === 'desktop') assert(await x.p.evaluate(() => { const n = document.querySelector('nav'); return n.scrollHeight <= n.clientHeight + 1; }), 'le menu latéral tient à 720 px');
    await x.p.screenshot({ path: `/tmp/sugg/${name}.png`, fullPage: name !== 'desktop' }); ok('capture ' + name); await x.c.close();
  }
  if (errs.length) console.log(errs);
  assert(!errs.length);
  await b.close(); srv.close(); console.log(n + ' contrôles réussis');
})().catch(e => { console.error(e); process.exit(1); });
