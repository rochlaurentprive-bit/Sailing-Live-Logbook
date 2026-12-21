// GET api/dl?p=android|mac : counts one download anonymously, then redirects (302). Stores only counters.
import { RELEASES, safeUrl } from '../_lib.js';

async function bump(kv, key) {
  const n = parseInt(await kv.get(key), 10) || 0;   // not atomic: totals are approximate, which is fine for a public counter
  await kv.put(key, String(n + 1));
}

export async function onRequestGet({ request, env }) {
  const p = new URL(request.url).searchParams.get('p');
  if (p !== 'android' && p !== 'mac') return new Response('Bad request', { status: 400, headers: { 'Cache-Control': 'no-store' } });
  const dest = safeUrl(p === 'android' ? env.DL_ANDROID_URL : env.DL_MAC_URL, RELEASES);
  try {
    if (env.SAIL360_KV) {
      const day = new Date().toISOString().slice(0, 10);
      await bump(env.SAIL360_KV, 'dl:' + p);
      await bump(env.SAIL360_KV, 'dl:' + p + ':' + day);
    }
  } catch (e) { /* counting must never block a download */ }
  return new Response(null, { status: 302, headers: { Location: dest, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });
}
