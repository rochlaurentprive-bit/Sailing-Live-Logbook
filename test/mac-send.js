'use strict';
/* Émission RAW vers la YDWG-02 côté Mac : mac/rawsend.js contre un faux serveur TCP (octets reçus, CRLF, ordre, refus, débit). Sans Electron. */
const net = require('net'), assert = require('assert'), raw = require('../mac/rawsend');
let n = 0; const ok = m => { n++; console.log('  ✓ ' + m); };
const pause = ms => new Promise(r => setTimeout(r, ms));
const rejects = async (p, re, m) => { try { await p; } catch (e) { assert(re.test(e.message), m + ' : message inattendu « ' + e.message + ' »'); return; } assert.fail(m + ' : aurait dû être refusé'); };

(async () => {
  const got = []; const conns = [];
  const srv = net.createServer(c => { conns.push(c); c.on('data', d => got.push(d)); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const sock = new net.Socket(); await new Promise(r => sock.connect(srv.address().port, '127.0.0.1', r));
  const bytes = () => Buffer.concat(got).toString('latin1');
  let t = 1000, allow = raw.createLimiter(20, () => t);

  const L1 = '0DEDCC00 40 11 01 63 FF 00 F8 04', L2 = '0DEDCC00 41 01 3B 07 03 04 04 00', L3 = '0DEDCC00 42 00 05 FF FF FF FF FF';
  const r = await raw.sendRaw(sock, [L1, L2, L3].map(l => l + '\r\n').join(''), allow); await pause(60);
  assert.deepStrictEqual(r, { ok: true, lines: 3, bytes: bytes().length });
  assert.strictEqual(bytes(), L1 + '\r\n' + L2 + '\r\n' + L3 + '\r\n'); ok('3 lignes reçues telles quelles, dans l’ordre, chacune terminée par CRLF');

  got.length = 0; t += 2000;
  await raw.sendRaw(sock, '19f51323 01 02\n19f51323 03\n', allow); await pause(60);
  assert.strictEqual(bytes(), '19F51323 01 02\r\n19F51323 03\r\n'); ok('LF seul accepté en entrée, sortie normalisée : majuscules + CRLF');

  got.length = 0; t += 2000;
  await raw.sendRaw(sock, '19F51323 01 02 03 04 05 06 07 08', allow); await pause(60);
  assert.strictEqual(bytes(), '19F51323 01 02 03 04 05 06 07 08\r\n'); ok('trame de 8 octets, sans fin de ligne en entrée : CRLF ajouté');

  // refus : rien ne part
  got.length = 0;
  const bad = ['', '\r\n', 'bonjour', '19F51323', '19F51323 1 2', '19F5132 01', '19F51323 01 02 03 04 05 06 07 08 09', '19F51323  01', ' 19F51323 01', '19F51323 0G',
    '12:00:00.000 T 19F51323 01', '19F51323 01\r\nPOUBELLE\r\n', '19F51323 01; rm', '19F51323 01\0', 'ÿÿÿÿÿÿÿÿ 01', '19F51323 01\r\r\n'];
  for (const b of bad) await rejects(raw.sendRaw(sock, b, allow), /refusé/, JSON.stringify(b));
  for (const b of [null, undefined, 42, {}, ['19F51323 01']]) await rejects(raw.sendRaw(sock, b, allow), /texte attendu/, String(b));
  await rejects(raw.sendRaw(sock, ('19F51323 01\r\n').repeat(33), allow), /trop de trames/, '33 trames');
  await rejects(raw.sendRaw(sock, 'A'.repeat(3000), allow), /longueur/, 'trop long');
  await pause(60); assert.strictEqual(bytes(), ''); ok('lignes invalides (' + (bad.length + 7) + ' cas : format, octets, trop long, mauvais type) : refusées, 0 octet envoyé — un seul mauvais en lot annule tout le lot');

  // débit : 20 trames par seconde
  got.length = 0; t = 50000; allow = raw.createLimiter(20, () => t);
  const one = '19F51323 01\r\n';
  await raw.sendRaw(sock, one.repeat(10), allow); await raw.sendRaw(sock, one.repeat(10), allow);
  await rejects(raw.sendRaw(sock, one, allow), /débit maximal/, '21e trame');
  t += 999; await rejects(raw.sendRaw(sock, one, allow), /débit maximal/, 'encore dans la seconde');
  t += 1; await raw.sendRaw(sock, one.repeat(5), allow); await pause(60);
  assert.strictEqual(bytes().split('\r\n').length - 1, 25); ok('débit : 20 trames/s acceptées, la 21e refusée (sans rien envoyer), de nouveau permis après 1 s');
  t += 5000; await rejects(raw.sendRaw(sock, one.repeat(21), allow), /trop de trames|débit/, '21 d’un coup'); ok('un appel de 21 trames est refusé en bloc, rien n’est compté');
  await raw.sendRaw(sock, one.repeat(20), allow); ok('…et les 20 trames suivantes passent quand même');

  // liaison fermée
  await rejects(raw.sendRaw(null, one, allow), /fermée/, 'sans socket');
  const closed = new net.Socket(); await rejects(raw.sendRaw(closed, one, raw.createLimiter()), /fermée/, 'socket jamais connectée');
  const pending = new net.Socket(); pending.connect(srv.address().port, '127.0.0.1'); await rejects(raw.sendRaw(pending, one, raw.createLimiter()), /fermée/, 'en cours de connexion'); pending.destroy();
  sock.destroy(); await pause(30); await rejects(raw.sendRaw(sock, one, raw.createLimiter()), /fermée/, 'socket détruite');
  ok('liaison fermée / jamais ouverte / en cours de connexion : erreur claire « liaison avec la passerelle fermée », rien envoyé');

  // validation avant la liaison : une trame invalide est signalée comme invalide même si la liaison est fermée
  await rejects(raw.sendRaw(null, 'xx', raw.createLimiter()), /hors format/, 'format prioritaire'); ok('format vérifié avant l’état de la liaison');

  for (const c of conns) c.destroy(); srv.close();
  console.log('\n' + n + ' vérifications réussies'); process.exit(0);
})().catch(e => { console.error('ÉCHEC', e); process.exit(1); });
