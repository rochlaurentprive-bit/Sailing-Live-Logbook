// api/feedback-admin : the author's view of the suggestion box. "Authorization: Bearer <ADMIN_TOKEN>"; 404 when ADMIN_TOKEN is not defined.
//   GET ?cursor=…            newest first, 50 a page
//   GET ?stats=1             counters only: downloads per platform and today, subscribers, messages
//   POST {id, done:boolean}  mark as handled (or not)
//   DELETE {id}              delete
// After FAILS wrong tokens in an hour, the address is refused until the next hour (salted hash of the IP, kept one hour).
import { json, sha256hex, constEq } from '../_lib.js';

const FAILS = 10, PAGE = 50, YEAR = 365 * 86400;
const ID = /^fb:\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z:[0-9a-f]{8}$/;

export async function onRequest({ request, env }) {
  const kv = env.NOROHE_KV;
  if (!env.ADMIN_TOKEN || !kv) return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const rk = 'rla:' + await sha256hex((env.RATE_SALT || 'norohe-salt') + '|' + ip + '|' + new Date().toISOString().slice(0, 13));
  const fails = parseInt(await kv.get(rk), 10) || 0;
  if (fails >= FAILS) return json({ ok: false, error: 'rate' }, 429);
  const m = /^Bearer (.+)$/.exec(request.headers.get('Authorization') || '');
  // digests have one length: the comparison takes the same time whatever was sent
  if (!m || !constEq(await sha256hex(m[1]), await sha256hex(env.ADMIN_TOKEN))) {
    if (m) await kv.put(rk, String(fails + 1), { expirationTtl: 3600 });
    return json({ ok: false, error: 'auth' }, 401, { 'WWW-Authenticate': 'Bearer' });
  }

  if (request.method === 'GET' && new URL(request.url).searchParams.get('stats') === '1') {
    // figures for the author's page: download counters, today's count, number of subscribers and of messages (counts only)
    const dl = {}; for (const k of ['android', 'mac', 'mac-arm64', 'mac-intel', 'windows']) dl[k] = parseInt(await kv.get('dl:' + k), 10) || 0;
    const count = async prefix => { let n = 0, c; do { const l = await kv.list({ prefix, cursor: c }); n += l.keys.length; c = l.list_complete ? undefined : l.cursor; } while (c); return n; };
    const today = parseInt(await kv.get('dl:day:' + new Date().toISOString().slice(0, 10)), 10) || 0;
    return json({ ok: true, downloads: { android: dl.android, mac_arm64: dl.mac + dl['mac-arm64'], mac_intel: dl['mac-intel'], windows: dl.windows, total: dl.android + dl.mac + dl['mac-arm64'] + dl['mac-intel'] + dl.windows, today }, subscribers: await count('sub:'), messages: await count('fb:') });
  }
  if (request.method === 'GET') {
    const cursor = new URL(request.url).searchParams.get('cursor') || '';
    if (cursor && !ID.test(cursor)) return json({ ok: false, error: 'bad_request' }, 400);
    // the storage lists oldest first: read all the names, then take the newest page
    const names = []; let c;
    do {
      const l = await kv.list({ prefix: 'fb:', cursor: c });
      for (const k of l.keys) names.push(k.name);
      c = l.list_complete ? undefined : l.cursor;
    } while (c);
    const all = names.sort().reverse().filter(n => !cursor || n < cursor);
    const page = all.slice(0, PAGE), items = [];
    for (const id of page) {
      try { const v = JSON.parse(await kv.get(id)); if (v) items.push({ id, kind: v.kind, message: v.message, email: v.email, lang: v.lang, ctx: v.ctx, at: v.at, done: v.done === true }); } catch (e) { /* skip a bad entry */ }
    }
    return json({ ok: true, items, total: names.length, cursor: all.length > PAGE ? page[page.length - 1] : null });
  }

  if (request.method !== 'POST' && request.method !== 'DELETE') return json({ ok: false, error: 'method' }, 405, { Allow: 'GET, POST, DELETE' });
  let b;
  try { const raw = await request.text(); if (raw.length > 512) throw 0; b = JSON.parse(raw); } catch (e) { return json({ ok: false, error: 'bad_request' }, 400); }
  if (!b || typeof b.id !== 'string' || !ID.test(b.id) || (request.method === 'POST' && typeof b.done !== 'boolean')) return json({ ok: false, error: 'bad_request' }, 400);
  const old = await kv.get(b.id);
  if (old === null) return json({ ok: false, error: 'not_found' }, 404);
  if (request.method === 'DELETE') await kv.delete(b.id);
  else {
    let v; try { v = JSON.parse(old); } catch (e) { return json({ ok: false, error: 'not_found' }, 404); }
    v.done = b.done;
    // keep the original end of life: one year after the message was sent
    const end = Math.floor(Date.parse(v.at) / 1000) + YEAR, soon = Math.floor(Date.now() / 1000) + 120;
    await kv.put(b.id, JSON.stringify(v), { expiration: Math.max(end || soon, soon) });
  }
  return json({ ok: true });
}
