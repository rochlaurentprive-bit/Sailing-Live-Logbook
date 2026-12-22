// POST api/subscribe {email, lang, consent:true, website:"" (decoy), turnstile?}
// Stores sub:<sha256(email)> = {email, lang, at, token} and tok:<token> = <sub key> (needed to unsubscribe from a link that carries only the token).
// Sends no e-mail: no mailing service is configured.
import { json, sha256hex, randomHex, validEmail, LANGS } from '../_lib.js';

const MAX_PER_HOUR = 5;

export async function onRequestPost({ request, env }) {
  const kv = env.NOROHE_KV;
  if (!kv) return json({ ok: false, error: 'unavailable' }, 503);
  if (!(request.headers.get('Content-Type') || '').includes('application/json')) return json({ ok: false, error: 'bad_request' }, 415);
  if (+(request.headers.get('Content-Length') || 0) > 2048) return json({ ok: false, error: 'bad_request' }, 413);
  let raw; try { raw = await request.text(); } catch (e) { return json({ ok: false, error: 'bad_request' }, 400); }
  if (raw.length > 2048) return json({ ok: false, error: 'bad_request' }, 413);
  let b; try { b = JSON.parse(raw); } catch (e) { return json({ ok: false, error: 'bad_request' }, 400); }
  if (!b || typeof b !== 'object') return json({ ok: false, error: 'bad_request' }, 400);

  if (typeof b.website === 'string' && b.website !== '') return json({ ok: true });          // decoy field filled: pretend success, store nothing
  if (b.consent !== true) return json({ ok: false, error: 'consent' }, 400);
  const email = typeof b.email === 'string' ? b.email.trim() : '';
  if (!validEmail(email)) return json({ ok: false, error: 'email' }, 400);
  const lang = LANGS.includes(b.lang) ? b.lang : 'en';

  // rate limit: salted hash of the IP and of the current hour, kept at most one hour; the IP itself is never stored
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const hour = new Date().toISOString().slice(0, 13);
  const rk = 'rl:' + await sha256hex((env.RATE_SALT || 'norohe-salt') + '|' + ip + '|' + hour);
  const n = parseInt(await kv.get(rk), 10) || 0;
  if (n >= MAX_PER_HOUR) return json({ ok: false, error: 'rate' }, 429);

  if (env.TURNSTILE_SECRET) {
    const t = typeof b.turnstile === 'string' ? b.turnstile : '';
    if (!t || t.length > 2048) return json({ ok: false, error: 'captcha' }, 400);
    try {
      const fd = new FormData(); fd.append('secret', env.TURNSTILE_SECRET); fd.append('response', t);
      const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: fd });
      const d = await r.json();
      if (!d.success) return json({ ok: false, error: 'captcha' }, 400);
    } catch (e) { return json({ ok: false, error: 'captcha' }, 400); }
  }

  await kv.put(rk, String(n + 1), { expirationTtl: 3600 });   // counted only once the anti-robot check has passed: a refused robot costs no write
  const key = 'sub:' + await sha256hex(email.toLowerCase());
  if (!(await kv.get(key))) {                       // already subscribed: answer the same way, do not reveal it
    const token = randomHex(24);
    await kv.put(key, JSON.stringify({ email, lang, at: new Date().toISOString(), token }));
    await kv.put('tok:' + token, key);
  }
  return json({ ok: true });
}
export async function onRequest({ request }) {   // any other method
  return json({ ok: false, error: 'method' }, 405, { Allow: 'POST' });
}
