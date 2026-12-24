'use strict';
/* Version iOS : la copie adaptée par scripts/ios-web.js ne contient plus d'AES écrit en JavaScript, et le déchiffrement des
   annonces Victron Energy passe par crypto.subtle avec le même résultat que l'appli d'origine. */
const { chromium } = require('playwright'), assert = require('assert'), http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const WWW = path.join(__dirname, '..', 'www'); let n = 0; const ok = m => { n++; console.log('  ✓ ' + m); };
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'iosweb-')), copie = path.join(dir, 'index.html');
  fs.copyFileSync(path.join(WWW, 'index.html'), copie);
  cp.execFileSync('node', [path.join(__dirname, '..', 'scripts', 'ios-web.js'), copie], { stdio: 'pipe' });
  const html = fs.readFileSync(copie, 'utf8'), src = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
  for (const mot of ['expandKey', 'encBlock', 'FIPS-197', 'SubBytes']) { assert(src.includes(mot), 'repère absent de la source : ' + mot); assert(!html.includes(mot), 'reste dans la copie iOS : ' + mot); }
  ok('la copie iOS ne contient plus l\'AES en JavaScript');
  assert(html.includes('crypto.subtle.importKey') && html.includes('const aesJs=null;') && html.includes('const decryptJs=null;')); ok('crypto.subtle conservé, repli remplacé');
  const srv = http.createServer((q, r) => { const f = q.url.startsWith('/ios') ? copie : path.join(WWW, 'index.html'); r.setHeader('content-type', 'text/html; charset=utf-8'); r.end(fs.readFileSync(f)); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + srv.address().port;
  const b = await chromium.launch(); const errs = [];
  const run = async url => { const p = await b.newPage(); p.on('pageerror', e => errs.push(String(e))); await p.goto(base + url, { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => typeof VBLE !== 'undefined' && VBLE.VC);
    const r = await p.evaluate(async () => { const V = VBLE.VC, H = s => Uint8Array.from(s.match(/../g).map(x => parseInt(x, 16))), X = a => Array.from(a, v => v.toString(16).padStart(2, '0')).join('');
      const d = await V.decrypt(H('000102030405060708090a0b0c0d0e0f'), 0xABCD, H('a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3'));
      return { out: X(d), used: V.AES.used, js: V.aesJs === null, secure: isSecureContext, eng: V.engine() }; }); await p.close(); return r; };
  const A = await run('/'), I = await run('/ios');
  assert(A.secure && I.secure && A.used === 'webcrypto' && I.used === 'webcrypto'); ok('les deux versions déchiffrent avec crypto.subtle');
  assert.strictEqual(I.out, A.out); ok('même résultat que l\'appli d\'origine (' + I.out.slice(0, 12) + '…)');
  assert(I.js === true && A.js === false); ok('aesJs absent de la copie iOS, présent dans l\'appli d\'origine');
  const p = await b.newPage(); await p.goto(base + '/ios', { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => typeof VBLE !== 'undefined' && VBLE.VC);
  const st = await p.evaluate(async () => { const V = VBLE.VC; V.AES.mode = 'js'; try { await V.decrypt(new Uint8Array(16), 1, new Uint8Array(4)); return 'pas d\'erreur'; } catch (e) { return 'erreur'; } });
  assert.strictEqual(st, 'erreur'); ok('sans crypto.subtle la copie iOS signale une erreur au lieu de chiffrer elle-même');
  assert.deepStrictEqual(errs, []); ok('aucune erreur JavaScript');
  await b.close(); srv.close(); console.log(n + ' vérifications réussies');
})().catch(e => { console.error('ÉCHEC', e); process.exit(1); });
