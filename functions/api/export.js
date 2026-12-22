// GET api/export : CSV of subscribers, only with "Authorization: Bearer <ADMIN_TOKEN>". 404 when ADMIN_TOKEN is not defined.
import { constEq, sha256hex } from '../_lib.js';
const FAILS = 10;
const cell = s => { s = String(s == null ? '' : s); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
export async function onRequestGet({ request, env }) {
  if (!env.ADMIN_TOKEN || !env.NOROHE_KV) return new Response('Not found', { status: 404 });
  // same guard as api/feedback-admin (and the same counter): after FAILS wrong tokens in an hour the address is refused until the next hour
  const kv = env.NOROHE_KV, ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const rk = 'rla:' + await sha256hex((env.RATE_SALT || 'norohe-salt') + '|' + ip + '|' + new Date().toISOString().slice(0, 13));
  const fails = parseInt(await kv.get(rk), 10) || 0;
  if (fails >= FAILS) return new Response('Too many attempts', { status: 429, headers: { 'Cache-Control': 'no-store' } });
  const m = /^Bearer (.+)$/.exec(request.headers.get('Authorization') || '');
  if (!m || !constEq(await sha256hex(m[1]), await sha256hex(env.ADMIN_TOKEN))) {
    if (m) await kv.put(rk, String(fails + 1), { expirationTtl: 3600 });
    return new Response('Unauthorized', { status: 401, headers: { 'WWW-Authenticate': 'Bearer', 'Cache-Control': 'no-store' } });
  }
  const rows = ['email,lang,subscribed_at']; let cursor;
  do {
    const l = await env.NOROHE_KV.list({ prefix: 'sub:', cursor });
    for (const k of l.keys) { try { const s = JSON.parse(await env.NOROHE_KV.get(k.name)); rows.push([cell(s.email), cell(s.lang), cell(s.at)].join(',')); } catch (e) { /* skip bad entry */ } }
    cursor = l.list_complete ? undefined : l.cursor;
  } while (cursor);
  return new Response(rows.join('\r\n') + '\r\n', { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="norohe-subscribers.csv"', 'Cache-Control': 'no-store' } });
}
