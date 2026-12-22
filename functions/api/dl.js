// GET api/dl?p=android|mac-arm64|mac-intel|windows (mac = old links, same as mac-arm64): counts one download anonymously, then redirects (302). Stores only counters.
// Abuse limits (the free storage plan allows about 1,000 writes a day, shared with the subscriptions):
//  - one count per visitor, per platform and per day (salted hash of the IP, kept 25 hours; the IP itself is never stored);
//  - at most DAY_CAP counted downloads a day; beyond that the download still works but is no longer counted.
import { RELEASES, safeUrl, sha256hex } from '../_lib.js';

const DAY_CAP = 250;
const PLATFORMS = { android: 'DL_ANDROID_URL', 'mac-arm64': 'DL_MAC_ARM64_URL', 'mac-intel': 'DL_MAC_INTEL_URL', windows: 'DL_WINDOWS_URL' };

export async function onRequestGet({ request, env }) {
  const q = new URL(request.url).searchParams.get('p'), p = q === 'mac' ? 'mac-arm64' : q;
  if (!Object.hasOwn(PLATFORMS, p)) return new Response('Bad request', { status: 400, headers: { 'Cache-Control': 'no-store' } });
  const dest = safeUrl(env[PLATFORMS[p]], RELEASES);
  try {
    const kv = env.SAIL360_KV;
    if (kv) {
      const day = new Date().toISOString().slice(0, 10), dayKey = 'dl:day:' + day;
      const today = parseInt(await kv.get(dayKey), 10) || 0;
      if (today < DAY_CAP) {
        const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
        const seen = 'dls:' + await sha256hex((env.RATE_SALT || 'sail360-salt') + '|' + ip + '|' + day + '|' + p);
        if (!(await kv.get(seen))) {
          await kv.put(seen, '1', { expirationTtl: 90000 });
          const n = parseInt(await kv.get('dl:' + p), 10) || 0;   // not atomic: totals are approximate, which is fine for a public counter
          await kv.put('dl:' + p, String(n + 1));
          await kv.put(dayKey, String(today + 1), { expirationTtl: 172800 });
        }
      }
    }
  } catch (e) { /* counting must never block a download */ }
  return new Response(null, { status: 302, headers: { Location: dest, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });
}
