// GET api/export : CSV of subscribers, only with "Authorization: Bearer <ADMIN_TOKEN>". 404 when ADMIN_TOKEN is not defined.
import { constEq } from '../_lib.js';
const cell = s => { s = String(s == null ? '' : s); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
export async function onRequestGet({ request, env }) {
  if (!env.ADMIN_TOKEN || !env.SAIL360_KV) return new Response('Not found', { status: 404 });
  const m = /^Bearer (.+)$/.exec(request.headers.get('Authorization') || '');
  if (!m || !constEq(m[1], env.ADMIN_TOKEN)) return new Response('Unauthorized', { status: 401, headers: { 'WWW-Authenticate': 'Bearer', 'Cache-Control': 'no-store' } });
  const rows = ['email,lang,subscribed_at']; let cursor;
  do {
    const l = await env.SAIL360_KV.list({ prefix: 'sub:', cursor });
    for (const k of l.keys) { try { const s = JSON.parse(await env.SAIL360_KV.get(k.name)); rows.push([cell(s.email), cell(s.lang), cell(s.at)].join(',')); } catch (e) { /* skip bad entry */ } }
    cursor = l.list_complete ? undefined : l.cursor;
  } while (cursor);
  return new Response(rows.join('\r\n') + '\r\n', { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="sail360-subscribers.csv"', 'Cache-Control': 'no-store' } });
}
