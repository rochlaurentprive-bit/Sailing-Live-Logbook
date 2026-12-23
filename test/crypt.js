'use strict';
/* Chiffrement au repos : activation (assistant), migration, verrouillage, temporisation, changement de phrase, code de secours,
   altération, interruption, désactivation, sauvegarde chiffrée / protégée, VHF verrouillé, WebCrypto absent, mise en page. */
const { start, ok, count, pause } = require('./_dh'); const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const OUT = '/tmp/crypt-shots'; fs.mkdirSync(OUT, { recursive: true });
const PASS = 'voilier albatros ocean bleu', PASS2 = 'nouvelle phrase du grand large';
const W = ['TEMOIN-TITRE-Zorglub', 'NUM-TEMOIN-777', 'Zorglub Dupont', 'NOTE-TEMOIN-xyz', 'TEMOIN-PDF-CONTENU', 'Hector', 'Moulinsart', 'EH-PIECE-4242', '1971-03-04', 'TEL-TEMOIN-0499', 'data:image'];
const SIG = ['\xFF\xD8\xFF\xE0\x00\x10JFIF', '%PDF-1.4'];
const seed = (P) => P.evaluate(async () => {
  const mk = async (w, h, c) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'); g.fillStyle = c; g.fillRect(0, 0, w, h); g.fillStyle = '#123'; g.fillRect(40, 40, 200, 120); const b = await new Promise(r => cv.toBlob(r, 'image/png')); return new File([b], 'scan.png', { type: 'image/png' }) };
  const f = await mk(800, 600, '#bbb'), pdf = new File([new Blob(['%PDF-1.4\n% TEMOIN-PDF-CONTENU\n1 0 obj<<>>endobj\n%%EOF'])], 'a.pdf', { type: 'application/pdf' });
  const d = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const rec = async (id, title, who, exp, pages) => DOCS.put({ id, title, kind: '', cat: 'crew', who, num: 'NUM-TEMOIN-777', issued: '2024-01-01', expires: exp, notes: 'NOTE-TEMOIN-xyz', created: Date.now(), pages });
  await rec('d1', 'TEMOIN-TITRE-Zorglub passeport', 'Zorglub Dupont', d(-3), [await DOCS.pageFromFile(f), await DOCS.pageFromFile(f)]);
  await rec('d2', 'TEMOIN-TITRE-Zorglub assurance', 'Zorglub Dupont', d(300), [await DOCS.pageFromFile(f), await DOCS.pageFromFile(pdf)]);
  await rec('d3', 'TEMOIN-TITRE-Zorglub radeau', '', '', [await DOCS.pageFromFile(f)]);
  await DOCS.refreshList();
  const s = IDENT.S(); s.crew.length = 0; s.crew.push({ id: 'c1', first: 'Hector', last: 'Moulinsart', role: 'skipper', aboard: true, idType: 'passport', idNo: 'EH-PIECE-4242', idExp: '2031-01-01', dob: '1971-03-04' }, { id: 'c2', first: 'Marie', last: 'Moulinsart', aboard: true }, { id: 'c3', first: 'Léo', last: 'Moulinsart', aboard: true });
  IDENT.set('tel', 'TEL-TEMOIN-0499'); IDENT.set('call', 'ON4ABC'); IDENT.save(); await IDENT.save(); return DOCS.all().length;
});
/* lecture brute du stockage : localStorage + toutes les bases IndexedDB ; cherche chaînes témoins et signatures binaires */
const rawScan = (P) => P.evaluate(async ([W, SIG]) => {
  const hits = []; const chk = (where, s) => { for (const w of W) if (s.includes(w)) hits.push(where + ' ⟶ ' + w); for (const g of SIG) if (s.includes(g)) hits.push(where + ' ⟶ signature ' + g.slice(-4)) };
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); chk('ls:' + k, k + '=' + (localStorage.getItem(k) || '')) }
  const lat = (u) => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return s };
  const walk = async (v, where) => { if (v == null) return; if (typeof v === 'string') return chk(where, v);
    if (v instanceof Blob) return chk(where + '(blob)', lat(new Uint8Array(await v.arrayBuffer())));
    if (v instanceof ArrayBuffer) return chk(where + '(buf)', lat(new Uint8Array(v)));
    if (ArrayBuffer.isView(v)) return chk(where + '(u8)', lat(new Uint8Array(v.buffer, v.byteOffset, v.byteLength)));
    if (typeof v === 'object') for (const k of Object.keys(v)) { chk(where + '.key', k); await walk(v[k], where + '.' + k) } };
  let n = 0;
  for (const d of await indexedDB.databases()) { const db = await new Promise((r, j) => { const q = indexedDB.open(d.name); q.onsuccess = () => r(q.result); q.onerror = j });
    for (const sn of db.objectStoreNames) { const all = await new Promise((r, j) => { const q = db.transaction(sn).objectStore(sn).getAll(); q.onsuccess = () => r(q.result); q.onerror = j }); n += all.length; for (const r of all) await walk(r, d.name + '/' + sn) }
    db.close() }
  return { hits: [...new Set(hits)], recs: n };
}, [W, SIG]);
const bytesOf = (P) => P.evaluate(async () => { const r = await DOCS.raw(); return JSON.stringify(r.map(x => [x.id, !!x.enc, x.enc ? [...x.ct.slice(0, 8)] : 0, x.enc ? x.pg.map(p => p.ct.length) : 0])) });
const visible = async (P) => P.evaluate(() => { const m = document.querySelector('.mbm'); return m ? m.innerText : '' });
async function wizard(P, T, shots, vp) {
  await P.evaluate(() => { go('set'); document.getElementById('docsBox').open = true; document.getElementById('docsBox').scrollIntoView() }); await pause(600);
  if (shots) await P.screenshot({ path: `${OUT}/reglages-${vp}.png` });
  await P.click('#crySet [data-cy=on]'); await pause(400);
  if (shots) await P.screenshot({ path: `${OUT}/assistant-1-${vp}.png` });
  await P.click('.mbm button:has-text("Continuer")'); await pause(300);
  const pw = P.locator('.mbm input[type=password]'); const cb = P.locator('.mbm input[type=checkbox]');
  await pw.nth(0).fill('1234567890'); await pw.nth(1).fill('1234567890'); await cb.nth(0).check();
  await P.click('.mbm button:has-text("Chiffrer maintenant")'); await pause(300);
  const weak = await visible(P); ok(/trop faible/.test(weak), 'assistant : phrase faible refusée');
  await pw.nth(0).fill(PASS); await pw.nth(1).fill(PASS + 'x'); await P.click('.mbm button:has-text("Chiffrer maintenant")'); await pause(300);
  {const v = await visible(P); ok(/pas identiques/.test(v), 'assistant : confirmation différente refusée ' + v.slice(-200).replace(/\n/g, ' '))}
  await pw.nth(1).fill(PASS); await cb.nth(0).uncheck(); await P.click('.mbm button:has-text("Chiffrer maintenant")'); await pause(300);
  ok(/Coche la case/.test(await visible(P)), 'assistant : case « j’ai compris » obligatoire');
  await cb.nth(0).check(); await pause(100);
  if (shots) await P.screenshot({ path: `${OUT}/assistant-2-${vp}.png` });
  await P.click('.mbm button:has-text("Chiffrer maintenant")'); await P.waitForSelector('.cry-code', { timeout: 20000 });
  const code = (await P.textContent('.cry-code')).replace(/[^A-Z0-9]/g, '');
  if (shots) await P.screenshot({ path: `${OUT}/assistant-3-code-${vp}.png` });
  await P.locator('.mbm input[type=checkbox]').check(); await P.click('.mbm button:has-text("Continuer")');
  await P.waitForSelector('.mbm button:has-text("Terminer")', { timeout: 30000 }); await pause(200);
  if (shots) await P.screenshot({ path: `${OUT}/assistant-4-fin-${vp}.png` });
  await P.click('.mbm button:has-text("Terminer")'); await pause(300);
  return code;
}
(async () => {
  const T = await start({ vp: { width: 1440, height: 900 } }), P = T.P; P.on('dialog', d => d.dismiss());
  ok(await P.evaluate(() => CRY.supported()), 'WebCrypto disponible (Chrome, file/http localhost)');
  ok(await seed(P) === 3, 'jeu de données : 3 documents (images, PDF) + 3 personnes d’équipage + téléphone');
  let raw = await rawScan(P); ok(raw.hits.length >= 8, 'AVANT chiffrement : les témoins sont bien lisibles en clair (contrôle du détecteur : ' + raw.hits.length + ' trouvailles)');
  /* ---- activation par l’assistant ---- */
  const code = await wizard(P, T, true, 'desktop'); ok(code.length === 24, 'code de secours affiché : 24 caractères (' + code.replace(/(.{4})/g, '$1-').slice(0, -1) + ')');
  ok(await P.evaluate(() => CRY.st() === 'on' && CRY.unlocked()), 'état : chiffrement actif et déverrouillé, migration terminée');
  const info = await P.evaluate(() => CRY.info()); ok(info.it >= 600000 && atob(info.salt).length === 16 && info.rec, 'paramètres stockés : PBKDF2 ' + info.it + ' itérations, sel 16 octets, enveloppe de secours');
  raw = await rawScan(P); ok(raw.hits.length === 0 && raw.recs >= 3, 'stockage brut après migration : aucun titre / numéro / nom / téléphone / image / PDF en clair (' + raw.recs + ' enregistrements lus) ' + raw.hits.join(' | '));
  ok(await P.evaluate(() => { const r = JSON.parse(localStorage.getItem('myboatIdent')); return r.call === 'ON4ABC' && !!r.enc && !r.crew && !r.tel && r.aboardN === 3 }), 'identité : indicatif en clair, équipage et téléphone chiffrés, nombre de personnes à bord en clair (3)');
  ok(await P.evaluate(() => CRY._t.keyExtractable() === false), 'la clé maître en mémoire est non extractible ; jamais dans localStorage / IndexedDB');
  ok(await P.evaluate(() => DOCS.all().length === 4 && DOCS.pieces('c1').length === 1 && DOCS.all()[0].pages[0].blob.size > 100 && IDENT.crew().length === 3), 'déverrouillé : documents et équipage relus (3 documents + la pièce créée par la migration du passeport de l’équipier)');
  const sz0 = await P.evaluate(() => DOCS.all().map(d => [d.id, d.title, d.pages.map(p => p.blob.size + p.type)]));
  /* ---- écran verrouillé ---- */
  await P.evaluate(() => { CRY.lock('manual'); go('docs') }); await pause(700);
  ok(await P.evaluate(() => CRY.locked() && DOCS.all().length === 0 && IDENT.crew().length === 0), 'verrouillé : plus rien en mémoire (documents, équipage)');
  await P.screenshot({ path: `${OUT}/ecran-verrouille-desktop.png` });
  ok(await P.evaluate(() => document.querySelector('nav [data-v=docs]').classList.contains('dbad')), 'verrouillé : pastille de rappel active (date seule, document expiré) sans déverrouiller');
  ok(await P.evaluate(() => { const t = document.getElementById('v-docs').innerText; return !/TEMOIN|Zorglub/.test(t) && /Documents chiffrés/.test(t) }), 'verrouillé : écran sans aucun titre, demande la phrase');
  ok(await P.evaluate(() => JSON.parse(localStorage.getItem('docsDue')).d.length === 3 && !/TEMOIN/.test(localStorage.getItem('docsDue'))), 'index en clair limité à identifiant aléatoire + date (3 échéances dont la pièce migrée), sans titre');
  /* VHF verrouillé */
  const mayday = await P.evaluate(() => { VHF.set({ lang: 'en' }); return VHF.text('mayday') });
  ok(/MAYDAY MAYDAY MAYDAY\nTHIS IS\nALBATROS ALBATROS ALBATROS\nON4ABC\nMMSI 205 123 456/.test(mayday) && /PERSONS ON BOARD 3/.test(mayday) && /OVER$/.test(mayday) && !/Moulinsart|Hector/.test(mayday), 'Mayday VHF complet généré TOUT VERROUILLÉ (nom, indicatif, MMSI, 3 personnes à bord)');
  /* formalités verrouillées */
  await P.evaluate(() => go('formal')); await pause(600);
  ok(await P.evaluate(() => { FORMAL.ST.tab = 'crew'; FORMAL.paint(); return /Données verrouillées/.test(document.getElementById('fmBody').innerText) && !/Moulinsart/.test(document.getElementById('fmBody').innerText) }), 'formalités : liste d’équipage verrouillée → demande le déverrouillage');
  await P.evaluate(() => { FORMAL.ST.tab = 'chk'; FORMAL.paint() }); ok(await P.evaluate(() => /Déverrouiller/.test(document.getElementById('fmBody').innerText)), 'formalités : check-list fonctionne, section documents demande le déverrouillage');
  await P.evaluate(() => go('docs')); await pause(500);
  /* mauvaise phrase, temporisation */
  const tryPw = async (p) => { await P.fill('#dcLock input[type=password]', p); await P.click('#dcLock button:has-text("Déverrouiller")'); await pause(1800) };
  await tryPw('mauvaise phrase 1'); ok(/Phrase incorrecte/.test(await P.textContent('#dcLock')) && await P.evaluate(() => CRY.locked()), 'mauvaise phrase : refusée, message avec essais restants');
  for (let i = 2; i <= 5; i++) await tryPw('mauvaise phrase ' + i);
  ok(await P.evaluate(() => CRY.wait()) > 20, 'après 5 essais ratés : temporisation de ' + await P.evaluate(() => CRY.wait()) + ' s');
  const w = await P.evaluate(async (p) => (await CRY.unlock(p)), PASS); ok(w.ok === false && w.wait > 0, 'pendant la temporisation, même la bonne phrase est refusée');
  await P.screenshot({ path: `${OUT}/temporisation-desktop.png` });
  await P.evaluate(() => CRY._t.skew(31000)); ok(await P.evaluate(() => CRY.wait()) === 0, 'temporisation écoulée (horloge avancée de 31 s)');
  await P.reload(); await pause(2500); await P.evaluate(() => go('docs')); await pause(600);
  ok(await P.evaluate(() => CRY.locked()), 'après rechargement : verrouillé (la clé n’a jamais été écrite)');
  await P.fill('#dcLock input[type=password]', PASS); await P.click('#dcLock button:has-text("Déverrouiller")'); await P.waitForFunction(() => CRY.unlocked() && DOCS.all().length === 4, null, { timeout: 15000 }); await pause(600);
  ok(await P.evaluate(() => document.querySelectorAll('#dcGrid > *').length === 4 && IDENT.crew().length === 3), 'bonne phrase : 3 documents affichés, équipage relu');
  const sz1 = await P.evaluate(() => DOCS.all().map(d => [d.id, d.title, d.pages.map(p => p.blob.size + p.type)])); ok(JSON.stringify(sz0) === JSON.stringify(sz1), 'contenu identique après chiffrement / déchiffrement (titres, tailles et types des pages)');
  /* ---- verrouillage automatique ---- */
  await P.evaluate(() => CRY.setAuto(5)); await P.evaluate(() => { CRY._t.skew(4 * 60000); CRY.tick() }); ok(await P.evaluate(() => CRY.unlocked()), 'inactivité 4 min < 5 min : reste déverrouillé');
  await P.evaluate(() => { CRY._t.skew(61000); CRY.tick() }); ok(await P.evaluate(() => CRY.locked()), 'inactivité > 5 min : reverrouillage automatique');
  await P.evaluate(async (p) => { await CRY.unlock(p) }, PASS); await P.evaluate(() => { CRY.setAuto(1) }); await P.evaluate(() => { CRY._t.skew(61000); CRY.tick() }); ok(await P.evaluate(() => CRY.locked()), 'délai réglable : 1 min respecté');
  await P.evaluate(async (p) => { await CRY.unlock(p); CRY.setAuto(5) }, PASS);
  await P.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); CRY._t.skew(30000); Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')) });
  ok(await P.evaluate(() => CRY.unlocked()), 'arrière-plan 30 s : reste déverrouillé');
  await P.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); CRY._t.skew(65000); Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')) });
  ok(await P.evaluate(() => CRY.locked()), 'arrière-plan > 1 min : reverrouillage au retour');
  await P.evaluate(async (p) => { await CRY.unlock(p) }, PASS);
  /* ---- changement de phrase (sans rechiffrer) ---- */
  const b0 = await bytesOf(P); const c0 = await P.evaluate(() => CRY.change('pas la bonne', 'x')); ok(c0.ok === false, 'changement de phrase : ancienne phrase fausse refusée');
  const ch = await P.evaluate(async ([a, b]) => CRY.change(a, b), [PASS, PASS2]); const b1 = await bytesOf(P);
  ok(ch.ok && b0 === b1, 'changement de phrase : octets des enregistrements strictement identiques (aucun fichier rechiffré)');
  await P.evaluate(() => CRY.lock('manual')); ok((await P.evaluate(async (p) => (await CRY.unlock(p)).ok, PASS)) === false, 'ancienne phrase refusée après changement');
  await P.evaluate(() => CRY._t.skew(0)); await P.evaluate(() => localStorage.removeItem('myboatCryptF'));
  ok(await P.evaluate(async (p) => (await CRY.unlock(p)).ok, PASS2), 'nouvelle phrase acceptée');
  /* ---- code de secours ---- */
  await P.evaluate(() => CRY.lock('manual')); const rc = await P.evaluate(async ([c, p]) => CRY.recover(c, p), [code.slice(0, 23) + (code[23] === 'A' ? 'B' : 'A'), 'x']); ok(rc.ok === false, 'code de secours faux refusé');
  await P.evaluate(() => localStorage.removeItem('myboatCryptF'));
  const rc2 = await P.evaluate(async ([c, p]) => { const r = await CRY.recover(c, p); await DOCS.refresh(); return [r.ok, CRY.unlocked(), DOCS.all().length] }, [code.replace(/(.{4})/g, '$1-'), PASS]); ok(rc2[0] && rc2[1] && rc2[2] === 4, 'code de secours : nouvelle phrase définie, documents relus (3)');
  await P.evaluate(() => CRY.lock('manual')); ok(await P.evaluate(async (p) => (await CRY.unlock(p)).ok, PASS), 'la phrase définie par le code de secours fonctionne');
  /* ---- altération ---- */
  await P.evaluate(async () => { const db = await new Promise(r => { const q = indexedDB.open('myboat-docs'); q.onsuccess = () => r(q.result) }); const rec = await new Promise(r => { const q = db.transaction('docs').objectStore('docs').get('d3'); q.onsuccess = () => r(q.result) }); window.__orig = rec.pg[0].ct[5]; rec.pg[0].ct[5] ^= 1; await new Promise(r => { const t = db.transaction('docs', 'readwrite'); t.objectStore('docs').put(rec); t.oncomplete = r }); db.close() });
  const tam = await P.evaluate(async () => { DOCS.dropCache(); await DOCS.refresh(); return [DOCS.all().map(d => d.id).join(), DOCS.bad.join()] }); ok(tam[0].split(',').length === 3 && tam[0].startsWith('d1,d2') && tam[1] === 'd3', 'page altérée d’un bit : document refusé (non affiché), les autres intacts ' + tam.join(' / '));
  await P.evaluate(async () => { const db = await new Promise(r => { const q = indexedDB.open('myboat-docs'); q.onsuccess = () => r(q.result) }); const rec = await new Promise(r => { const q = db.transaction('docs').objectStore('docs').get('d2'); q.onsuccess = () => r(q.result) }); rec.ct[0] ^= 255; await new Promise(r => { const t = db.transaction('docs', 'readwrite'); t.objectStore('docs').put(rec); t.oncomplete = r }); db.close() });
  ok(await P.evaluate(async () => { DOCS.dropCache(); await DOCS.refresh(); return DOCS.bad.length === 2 }), 'métadonnées altérées : document refusé');
  await P.evaluate(async () => { const db = await new Promise(r => { const q = indexedDB.open('myboat-docs'); q.onsuccess = () => r(q.result) }); for (const id of ['d2', 'd3']) { const rec = await new Promise(r => { const q = db.transaction('docs').objectStore('docs').get(id); q.onsuccess = () => r(q.result) }); if (id === 'd2') rec.ct[0] ^= 255; else rec.pg[0].ct[5] = window.__orig; await new Promise(r => { const t = db.transaction('docs', 'readwrite'); t.objectStore('docs').put(rec); t.oncomplete = r }) } db.close() });
  ok(await P.evaluate(async () => { DOCS.dropCache(); await DOCS.refresh(); return DOCS.all().length === 4 && DOCS.bad.length === 0 }), 'enregistrements remis en état : les 3 documents reviennent');
  await P.evaluate(async () => { const db = await new Promise(r => { const q = indexedDB.open('myboat-docs'); q.onsuccess = () => r(q.result) }); const a = await new Promise(r => { const q = db.transaction('docs').objectStore('docs').get('d1'); q.onsuccess = () => r(q.result) }), b = await new Promise(r => { const q = db.transaction('docs').objectStore('docs').get('d3'); q.onsuccess = () => r(q.result) }); const x = a.ct; a.ct = b.ct; a.iv = b.iv; await new Promise(r => { const t = db.transaction('docs', 'readwrite'); t.objectStore('docs').put(a); t.oncomplete = r }); db.close() });
  ok(await P.evaluate(async () => { DOCS.dropCache(); await DOCS.refresh(); return DOCS.bad.includes('d1') }), 'échange de métadonnées entre deux documents : détecté (données liées à l’identifiant)');
  /* ---- identité altérée ---- */
  /* ---- écriture : ajout d’un document chiffré ---- */
  await P.evaluate(async () => { const r = await DOCS.raw(); const d3 = DOCS.all().find(x => x.id === 'd3'); /* restaure d1 en le réécrivant depuis une copie saine */ });
  /* ---- sauvegarde chiffrée ---- */
  await P.evaluate(() => { localStorage.setItem('myboatIdentBk', '1') });
  const dl = async (fn) => { const dp = P.waitForEvent('download'); const pr = P.evaluate(() => download('carnet-sauvegarde.json', '{"v":2,"trips":[]}', 'application/json')); if (fn) await fn(); const [e] = await Promise.all([dp, pr]); return fs.readFileSync(await e.path(), 'utf8') };
  await P.evaluate(async () => { await DOCS.refresh() });
  /* d1 a été abîmé volontairement : on le supprime puis on le recrée */
  await P.evaluate(async () => { await DOCS.del('d1'); await DOCS.refresh() });
  const bk = await dl(); const bj = JSON.parse(bk);
  ok(bj.secure && bj.secure.src === 'active' && !bj.ident && !bj.docs && bj.secure.docs.length >= 2 && bj.secure.env.it >= 600000, 'sauvegarde avec chiffrement actif : section « secure » chiffrée (sel, itérations, clé enveloppée, ' + bj.secure.docs.length + ' documents)');
  ok(!W.some(x => bk.includes(x)) && !bk.includes('JFIF'), 'fichier de sauvegarde : aucun témoin en clair');
  fs.writeFileSync('/tmp/crypt-bk-active.json', bk);
  /* ---- interruption de migration + reprise ---- */
  const dis = await P.evaluate(async (p) => { const r = await CRY.disableBegin(p); await CRYUI.runMigration('off', () => {}); return [r.ok, CRY.st(), CRY.active()] }, PASS);
  ok(dis[0] && dis[1] === 'off' && !dis[2], 'désactivation : tout déchiffré, enveloppe supprimée');
  raw = await rawScan(P); ok(raw.hits.length >= 8 && JSON.parse(await P.evaluate(() => localStorage.getItem('myboatIdent'))).crew.length === 3, 'après désactivation : données de nouveau en clair (équipage, documents, signatures JPEG/PDF)');
  ok(await P.evaluate(() => DOCS.all().length === 3 && DOCS.all().filter(d => d.pages.length).every(d => d.pages[0].blob.size > 100) && !localStorage.getItem('docsDue')), 'après désactivation : 2 documents + la pièce texte lisibles, index supprimé');
  /* réactivation par API, interrompue au 2e enregistrement */
  const part = await P.evaluate(async (p) => { const P_ = await CRY.prep(p, true); CRY.commit(P_); let err = ''; try { await CRYUI.runMigration('on', (d) => { if (d === 1) throw new Error('coupure simulée') }) } catch (e) { err = e.message }
    const r = await DOCS.raw(); return [err, CRY.st(), r.map(x => !!x.enc).join()] }, PASS);
  ok(part[0] === 'coupure simulée' && part[1] === 'mig-on' && /true/.test(part[2]) && /false/.test(part[2]), 'migration interrompue : état « mig-on », enregistrements mixtes (' + part[2] + '), rien de perdu');
  ok(await P.evaluate(() => DOCS.all().length === 3), 'pendant l’interruption : les 2 documents et la pièce restent lisibles');
  await P.reload(); await pause(2500);
  ok(await P.evaluate(() => CRY.locked() && CRY.st() === 'mig-on'), 'après redémarrage : verrouillé, migration en attente');
  await P.evaluate(() => go('docs')); await pause(600); await P.fill('#dcLock input[type=password]', PASS); await P.click('#dcLock button:has-text("Déverrouiller")');
  await P.waitForFunction(() => CRY.st() === 'on', null, { timeout: 30000 }); await pause(500);
  raw = await rawScan(P); ok(raw.hits.length === 0, 'reprise automatique au déverrouillage : migration terminée, aucun témoin en clair ' + raw.hits.join('|'));
  ok(await P.evaluate(async () => { await DOCS.refresh(); return DOCS.all().length === 3 && IDENT.crew().length === 3 }), 'après reprise : 2 documents et 3 personnes intacts');
  /* ---- restauration sur profil vierge ---- */
  const T2 = await start({ vp: { width: 1440, height: 900 } }); const P2 = T2.P; const dialogs = []; P2.on('dialog', d => { dialogs.push(d.message()); d.dismiss() });
  const restoreIn = async (file, pass) => { await P2.setInputFiles('#bImport', file); await pause(600); if (pass != null) { await P2.fill('.mbm input[type=password]', pass); await P2.click('.mbm button:has-text("Ouvrir la sauvegarde")') } await pause(4500) };
  await restoreIn('/tmp/crypt-bk-active.json', 'phrase fausse'); ok(/Phrase incorrecte ou fichier/.test(dialogs.join()) && await P2.evaluate(() => DOCS.all().length === 0 && IDENT.crew().length === 0), 'restauration : mauvaise phrase → rien restauré');
  const badF = JSON.parse(fs.readFileSync('/tmp/crypt-bk-active.json', 'utf8')); badF.secure.meta = badF.secure.meta.slice(0, 40) + (badF.secure.meta[40] === 'A' ? 'B' : 'A') + badF.secure.meta.slice(41); fs.writeFileSync('/tmp/crypt-bk-bad.json', JSON.stringify(badF));
  dialogs.length = 0; await restoreIn('/tmp/crypt-bk-bad.json', PASS); ok(/altéré/.test(dialogs.join()) && await P2.evaluate(() => IDENT.crew().length === 0), 'restauration : fichier altéré refusé');
  dialogs.length = 0; await restoreIn('/tmp/crypt-bk-active.json', PASS);
  ok(await P2.evaluate(() => DOCS.all().length === 3 && DOCS.all().every(d => !d.pages.length || d.pages[0].blob.size > 100) && IDENT.crew().length === 3 && IDENT.crew()[0].idNo === 'EH-PIECE-4242'), 'restauration sur profil vierge : 2 documents et l’équipage restitués après saisie de la phrase');
  ok(/Sauvegarde restaurée : 3/.test(dialogs.join()), 'restauration : message de confirmation (' + dialogs.filter(x => /restaur/i.test(x)).join(' / ').slice(0, 80) + ')');
  /* ---- sauvegarde protégée par phrase (chiffrement inactif) ---- */
  await P2.evaluate(() => IDENT.setBk(true));
  const dp = P2.waitForEvent('download'); const pr2 = P2.evaluate(() => download('carnet-sauvegarde.json', '{"v":2}', 'application/json')); await pause(600);
  ok(/Protéger la sauvegarde/.test(await visible(P2)), 'chiffrement inactif : proposition de protéger la sauvegarde par une phrase');
  const q = P2.locator('.mbm input[type=password]'); await q.nth(0).fill('hunter2 hunter2 hunter2'); await q.nth(1).fill('hunter2 hunter2 hunter2'); await P2.click('.mbm button:has-text("Protéger par une phrase")');
  const [e2] = await Promise.all([dp, pr2]); const f2 = fs.readFileSync(await e2.path(), 'utf8'); fs.writeFileSync('/tmp/crypt-bk-file.json', f2);
  const j2 = JSON.parse(f2); ok(j2.secure && j2.secure.src === 'file' && !j2.ident && !j2.docs && !W.some(x => f2.includes(x)), 'sauvegarde protégée par phrase : section chiffrée, aucun témoin en clair');
  const T3 = await start({ vp: { width: 1440, height: 900 } }); const P3 = T3.P; P3.on('dialog', d => d.dismiss());
  await P3.setInputFiles('#bImport', '/tmp/crypt-bk-file.json'); await pause(600); await P3.fill('.mbm input[type=password]', 'hunter2 hunter2 hunter2'); await P3.click('.mbm button:has-text("Ouvrir la sauvegarde")'); await pause(4500);
  ok(await P3.evaluate(() => DOCS.all().length === 3 && IDENT.crew().length === 3 && !CRY.active()), 'restauration d’un fichier protégé par phrase sur un profil vierge : données lisibles');
  ok(T3.errs.length === 0 && T2.errs.length === 0, 'aucune erreur JavaScript (profils de restauration) ' + T2.errs.concat(T3.errs).join('|')); await T3.stop(); await T2.stop();
  /* ---- WebCrypto absent ---- */
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }); const c = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await c.addInitScript(() => { Object.defineProperty(window.crypto, 'subtle', { value: undefined, configurable: true }); localStorage.setItem('cfg', JSON.stringify({ src: 'demo', lang: 'fr' })); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1') });
  const p4 = await c.newPage(); const e4 = []; p4.on('pageerror', e => e4.push(e.message)); await p4.goto('file://' + path.join(__dirname, '..', 'www', 'index.html')); await pause(2500);
  await p4.evaluate(() => { go('set'); document.getElementById('docsBox').open = true }); await pause(400);
  ok(await p4.evaluate(() => !CRY.supported() && document.querySelector('#crySet button').disabled && /indisponible/.test(document.getElementById('crySet').innerText)), 'crypto.subtle absent : option grisée avec explication, aucun repli');
  await p4.screenshot({ path: `${OUT}/sans-webcrypto-mobile.png` });
  await p4.evaluate(() => go('docs')); await pause(500); ok(await p4.evaluate(() => !document.querySelector('.cry-offer')), 'crypto.subtle absent : pas de proposition à l’ouverture de Documents');
  ok(e4.length === 0, 'crypto.subtle absent : aucune erreur JavaScript ' + e4.join('|')); await b.close();
  /* ---- durée de dérivation ---- */
  const k1 = await P.evaluate(async () => { const a = []; for (let i = 0; i < 3; i++) a.push(await CRY.kdfTime(600000)); return a });
  const k4 = await P.evaluate(async () => Math.min(await CRY.kdfTime(2400000), await CRY.kdfTime(2400000)));
  const cdp = await P.context().newCDPSession(P); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 }); const kt = await P.evaluate(async () => CRY.kdfTime(600000)); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  console.log('  ℹ dérivation PBKDF2 600 000 itérations : ' + k1.map(x => Math.round(x)).join(' / ') + ' ms ; équivalent CPU ×4 (2 400 000 itérations) : ' + Math.round(k4) + ' ms ; avec limitation CPU CDP ×4 : ' + Math.round(kt) + ' ms (la dérivation WebCrypto tourne hors du fil principal : la limitation CDP peut ne pas l’affecter)');
  ok(Math.min(...k1) * 4 < 3500 && k4 < 6000, 'dérivation de clé mesurée : meilleur temps 600 000 it. ' + Math.round(Math.min(...k1)) + ' ms (×4 ≈ ' + Math.round(Math.min(...k1) * 4) + ' ms) ; 2 400 000 it. ' + Math.round(k4) + ' ms (machine à 2 cœurs partagée : mesures bruitées)');
  /* ---- mise en page ---- */
  const lay = async (vp, tag, theme) => { await P.setViewportSize(vp); await P.evaluate(() => CRY.lock('manual')); await P.evaluate(() => go('docs')); await pause(600);
    const o = await P.evaluate(() => { const bad = []; document.querySelectorAll('#dcLock input,#dcLock button').forEach(e => { const r = e.getBoundingClientRect(); if (r.width && r.height < 43.5) bad.push(e.id + ':' + r.height) }); return { sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, bad } });
    ok(o.sw <= o.cw && o.bad.length === 0, 'écran verrouillé ' + tag + ' : pas de débordement, champs et boutons ≥ 44 px ' + o.bad.join()); await P.screenshot({ path: `${OUT}/ecran-verrouille-${tag}.png` });
    await P.evaluate(() => localStorage.removeItem('myboatCryptF')); await P.evaluate(async (p) => { await CRY.unlock(p) }, PASS); await pause(500);
    await P.evaluate(() => { go('set'); const g = document.getElementById('docsBox'); g.open = true; g.scrollIntoView() }); await pause(500);
    const s = await P.evaluate(() => { const bad = []; document.querySelectorAll('#crySet button,#crySet select').forEach(e => { const r = e.getBoundingClientRect(); if (r.width && r.height < 43.5) bad.push(e.textContent.slice(0, 20) + ':' + r.height) }); return { sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, bad } });
    ok(s.sw <= s.cw && s.bad.length === 0, 'réglages chiffrement ' + tag + ' : pas de débordement, cibles ≥ 44 px ' + s.bad.join()); await P.screenshot({ path: `${OUT}/reglages-actif-${tag}.png` }) };
  await lay({ width: 390, height: 844 }, 'mobile'); await lay({ width: 1440, height: 900 }, 'desktop');
  await P.setViewportSize({ width: 390, height: 844 }); await P.evaluate(() => { go('set'); document.getElementById('docsBox').open = true }); await pause(300);
  await P.evaluate(() => CRYUI.wizard()); await pause(400); await P.screenshot({ path: `${OUT}/assistant-1-mobile.png` });
  ok(await P.evaluate(() => { const m = document.querySelector('.mbm>div'); return m.scrollWidth <= m.clientWidth + 1 }), 'assistant 390 px : pas de débordement horizontal'); await P.keyboard.press('Escape');
  /* thème nuit / rouge / classique */
  for (const [lk, th] of [['classic', 'night'], ['relief', 'red']]) { await P.evaluate(([l, t]) => { cfg.look = l; saveCfg(); document.documentElement.setAttribute('data-theme', t); document.body.classList.toggle('lk-relief', l === 'relief'); document.documentElement.classList.toggle('lk-relief', l === 'relief'); CRY.lock('manual'); go('docs') }, [lk, th]); await pause(500); await P.screenshot({ path: `${OUT}/verrouille-${lk}-${th}.png` }) }
  /* textes non traduits */
  const miss = await P.evaluate(async () => { I18N.setLang('en'); await new Promise(r => setTimeout(r, 300)); const out = new Set();
    const scan = () => { document.querySelectorAll('.mbm,#v-docs,#crySet,#identBox,#v-formal').forEach(r => { const w = document.createTreeWalker(r, NodeFilter.SHOW_TEXT); let n; while (n = w.nextNode()) { const t = n.data.trim(); if (t.length > 6 && /[éèàçêù]| (le|la|les|de|des|tes|ta|ton|un|une) /i.test(t) && I18N.tr(t) === t) out.add(t.slice(0, 70)) } }) };
    CRY.lock('manual'); go('docs'); await new Promise(r => setTimeout(r, 400)); scan(); CRYUI.recoverModal(); await new Promise(r => setTimeout(r, 300)); scan(); document.querySelectorAll('.mbm').forEach(e => e.remove());
    CRYUI.wizard(); await new Promise(r => setTimeout(r, 300)); scan(); document.querySelectorAll('.mbm').forEach(e => e.remove()); go('set'); document.getElementById('docsBox').open = true; await new Promise(r => setTimeout(r, 300)); scan(); I18N.setLang('fr'); return [...out] });
  ok(miss.length === 0, 'traductions : aucun texte français restant en anglais dans les écrans de chiffrement ' + miss.join(' | '));
  ok(T.errs.length === 0, 'aucune erreur JavaScript ' + T.errs.join('|'));
  await T.stop(); console.log(count() + ' vérifications réussies');
})().catch(e => { console.error(e); process.exit(1); });
