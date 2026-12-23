// GET api/dl?p=android|mac-arm64|mac-intel|windows (mac = old links, same as mac-arm64): counts one download anonymously, then redirects (302). Stores only counters.
// Abuse limits (the free storage plan allows about 1,000 writes a day, shared with the subscriptions and the suggestions):
//  - one count per visitor, per platform and per day (short salted hash of the IP, kept for the day only; the IP itself is never stored);
//  - ONE write per counted download, none for a repeat (all counters live in one record, see readDl);
//  - at most DAY_CAP counted downloads a day; beyond that the download still works but is no longer counted.
import { RELEASES, safeUrl, sha256hex, readDl } from '../_lib.js';

const DAY_CAP = 500;
const PLATFORMS = { android: 'DL_ANDROID_URL', 'mac-arm64': 'DL_MAC_ARM64_URL', 'mac-intel': 'DL_MAC_INTEL_URL', windows: 'DL_WINDOWS_URL' };

export async function onRequestGet({ request, env }) {
  const q = new URL(request.url).searchParams.get('p'), p = q === 'mac' ? 'mac-arm64' : q;
  if (!Object.hasOwn(PLATFORMS, p)) return new Response('Bad request', { status: 400, headers: { 'Cache-Control': 'no-store' } });
  const dest = safeUrl(env[PLATFORMS[p]], RELEASES);
  try {
    const kv = env.NOROHE_KV;
    if (kv) {
      const day = new Date().toISOString().slice(0, 10), d = await readDl(kv);
      if (d.day !== day) { d.day = day; d.n = 0; d.seen = []; }
      if (d.n < DAY_CAP) {
        const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
        const h = (await sha256hex((env.RATE_SALT || 'norohe-salt') + '|' + ip + '|' + day + '|' + p)).slice(0, 12);
        if (!d.seen.includes(h)) {
          d.seen.push(h); d.n++; d.tot[p]++;   // not atomic: two downloads in the same instant may count as one, which is fine for a public counter
          await kv.put('dlc', JSON.stringify(d));
        }
      }
    }
  } catch (e) { /* counting must never block a download */ }
  return new Response(null, { status: 302, headers: { Location: dest, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });
}
