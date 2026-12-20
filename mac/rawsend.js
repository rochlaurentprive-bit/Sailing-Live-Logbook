'use strict';
// Émission vers la passerelle YDWG-02 (protocole RAW) : validation stricte, débit borné, écriture sur la socket TCP ouverte.
// Module séparé de main.js pour pouvoir être testé sans Electron (test/mac-send.js).
// Format accepté, une trame par ligne (documentation Yacht Devices, annexe « RAW ») : « 19F51323 01 02 » = identifiant CAN (8 chiffres hexa)
// puis 1 à 8 octets hexa ; chaque ligne est terminée par CR LF à l'envoi.
const LINE = /^[0-9A-Fa-f]{8}(?: [0-9A-Fa-f]{2}){1,8}$/;
const MAX_CHARS = 2048;      // longueur totale d'un appel
const MAX_LINES = 32;        // trames par appel (un message « fast packet » de 223 octets en compte 32)
const RATE = 20;             // trames par seconde, au maximum
const WINDOW = 1000;

function parse(text) {
  if (typeof text !== 'string') throw new Error('envoi refusé : texte attendu');
  if (text.length === 0 || text.length > MAX_CHARS) throw new Error('envoi refusé : longueur invalide');
  const lines = text.split('\n').map(l => l.replace(/\r$/, ''));
  while (lines.length && lines[lines.length - 1] === '') lines.pop();
  if (!lines.length) throw new Error('envoi refusé : aucune trame');
  if (lines.length > MAX_LINES) throw new Error('envoi refusé : trop de trames (' + MAX_LINES + ' au plus)');
  for (const l of lines) if (!LINE.test(l)) throw new Error('envoi refusé : trame hors format RAW (« IDENTIFIANT 00 11 … », 1 à 8 octets hexa)');
  return lines.map(l => l.toUpperCase());
}

function createLimiter(rate, now) {
  const clock = now || Date.now, stamps = [];
  return n => {   // true si n trames de plus restent sous le débit maximal (et les compte) ; sinon false, rien n'est compté
    const t = clock();
    while (stamps.length && t - stamps[0] >= WINDOW) stamps.shift();
    if (stamps.length + n > (rate || RATE)) return false;
    for (let i = 0; i < n; i++) stamps.push(t);
    return true;
  };
}

// sock : la socket TCP vers la passerelle (ou null) ; allow : limiteur ; renvoie une promesse {ok, lines, bytes}
function sendRaw(sock, text, allow) {
  return new Promise((resolve, reject) => {
    let lines;
    try { lines = parse(text); } catch (e) { return reject(e); }
    if (!sock || sock.destroyed || sock.pending || sock.connecting || sock.readyState !== 'open' || !sock.writable) return reject(new Error('liaison avec la passerelle fermée : rien envoyé'));
    if (allow && !allow(lines.length)) return reject(new Error('envoi refusé : débit maximal dépassé (' + RATE + ' trames par seconde)'));
    const out = lines.map(l => l + '\r\n').join('');
    sock.write(out, 'latin1', err => err ? reject(new Error('écriture impossible : ' + (err.code || err.message))) : resolve({ ok: true, lines: lines.length, bytes: out.length }));
  });
}

module.exports = { parse, createLimiter, sendRaw, LINE, MAX_CHARS, MAX_LINES, RATE };
