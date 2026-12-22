// POST api/feedback {kind:'bug'|'idea'|'question', message, email?, lang, ctx?, consent:true, website:"" (decoy), turnstile?}
// A private suggestion box: plain text only, read by the author alone (api/feedback-admin). Nothing is ever published.
// When the EMAIL binding exists, a plain-text copy is mailed to contact@norohe.com (Reply-To = the visitor's address if given).
// Stores fb:<ISO time>:<random> = {kind, message, email, lang, ctx, at} for one year. The IP address is never stored.
// Free storage plan (about 1,000 writes a day, shared): one write per message plus the rate-limit counter,
// nothing is written for a refused anti-robot check, at most 3 messages an hour per visitor and DAY_CAP a day in all.
import { json, sha256hex, randomHex, validEmail, LANGS } from '../_lib.js';

const MAX_PER_HOUR = 3, DAY_CAP = 60, MAX_BODY = 4096, YEAR = 365 * 86400;
const KINDS = ['bug', 'idea', 'question'];
const FIELDS = ['kind', 'message', 'email', 'lang', 'ctx', 'consent', 'website', 'turnstile'];
const bad = (error, status = 400) => json({ ok: false, error }, status);

// plain text: control characters (and the ones that reorder text on screen) are removed; only line feeds stay
export const clean = s => s.replace(/\r\n?/g, '\n').replace(/\t/g, ' ').replace(/[\u0000-\u0009\u000B-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]/g, '').trim();

export async function onRequestPost({ request, env }) {
  const kv = env.NOROHE_KV;
  if (!kv) return bad('unavailable', 503);
  if (!(request.headers.get('Content-Type') || '').toLowerCase().startsWith('application/json')) return bad('bad_request', 415);
  if (+(request.headers.get('Content-Length') || 0) > MAX_BODY) return bad('size', 413);
  let raw; try { raw = await request.text(); } catch (e) { return bad('bad_request'); }
  if (new TextEncoder().encode(raw).length > MAX_BODY) return bad('size', 413);
  let b; try { b = JSON.parse(raw); } catch (e) { return bad('bad_request'); }
  if (!b || typeof b !== 'object' || Array.isArray(b) || Object.keys(b).some(k => !FIELDS.includes(k))) return bad('bad_request');

  if (b.website !== undefined && b.website !== '') return json({ ok: true });              // decoy field filled: pretend success, store nothing
  if (b.consent !== true) return bad('consent');
  if (!KINDS.includes(b.kind)) return bad('kind');
  if (typeof b.message !== 'string') return bad('bad_request');
  const message = clean(b.message);
  if (message.length < 10) return bad('short');
  if (message.length > 2000) return bad('long');
  if (b.email !== undefined && typeof b.email !== 'string') return bad('email');
  const email = (b.email || '').trim();
  if (email && !validEmail(email)) return bad('email');
  if (b.ctx !== undefined && typeof b.ctx !== 'string') return bad('bad_request');
  const ctx = clean(b.ctx || '').replace(/\n/g, ' ');
  if (ctx.length > 160) return bad('bad_request');
  const lang = LANGS.includes(b.lang) ? b.lang : 'en';

  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const at = new Date().toISOString();
  const rk = 'rlf:' + await sha256hex((env.RATE_SALT || 'norohe-salt') + '|' + ip + '|' + at.slice(0, 13));
  const n = parseInt(await kv.get(rk), 10) || 0;
  if (n >= MAX_PER_HOUR) return bad('rate', 429);

  if (env.TURNSTILE_SECRET) {
    const t = typeof b.turnstile === 'string' ? b.turnstile : '';
    if (!t || t.length > 2048) return bad('captcha');
    try {
      const fd = new FormData(); fd.append('secret', env.TURNSTILE_SECRET); fd.append('response', t);
      const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: fd });
      if (!(await r.json()).success) return bad('captcha');
    } catch (e) { return bad('captcha'); }
  }

  // daily cap, counted from the stored keys themselves (no extra counter to write; approximate within a minute)
  const today = await kv.list({ prefix: 'fb:' + at.slice(0, 10), limit: DAY_CAP });
  if (today.keys.length >= DAY_CAP) return bad('day', 429);

  // the storage has a daily write quota shared with the counters: if it refuses, the message must still reach the author by mail
  let stored = false, mailed = false;
  try {
    await kv.put(rk, String(n + 1), { expirationTtl: 3600 });
    await kv.put('fb:' + at + ':' + randomHex(4), JSON.stringify({ kind: b.kind, message, email, lang, ctx, at }), { expirationTtl: YEAR });
    stored = true;
  } catch (e) { console.log('feedback not stored'); }
  // A copy to the author's mailbox (binding EMAIL, one fixed recipient). The stored message stays the reference: a failed mail never fails the request.
  if (env.EMAIL) {
    const label = { bug: 'Problem', idea: 'Idea', question: 'Question' }[b.kind];
    const mail = {
      from: { email: 'feedback@norohe.com', name: 'NOROHE feedback' },
      to: 'contact@norohe.com',
      subject: '[NOROHE] ' + label + ' (' + lang + ') ' + at.slice(0, 16).replace('T', ' '),
      text: message + '\n\n--\nType: ' + label + '\nLanguage: ' + lang + '\nContext: ' + (ctx || '-') + '\nReply to: ' + (email || '(no address given)') + '\nSent: ' + at + '\nhttps://norohe.com/admin\n'
    };
    if (email) mail.replyTo = email;
    try { await env.EMAIL.send(mail); mailed = true; } catch (e) { console.log('feedback mail failed: ' + ((e && e.code) || 'error')); }
  }
  if (!stored && !mailed) return bad('unavailable', 503);
  return json({ ok: true });
}
export async function onRequest() {   // any other method
  return json({ ok: false, error: 'method' }, 405, { Allow: 'POST' });
}
