// Shared helpers for the NOROHE Pages Functions. No personal data is logged or kept beyond what each route documents.
export const RELEASES = 'https://github.com/rochlaurentprive-bit/Sailing-Live-Logbook/releases/latest';
export const LANGS = ['en', 'fr', 'nl', 'de', 'es', 'da', 'sv', 'nb', 'fi', 'it', 'el', 'pt'];

export function json(obj, status = 200, extra = {}) {
  return new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...extra } });
}
export async function sha256hex(s) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}
export function randomHex(n) {
  const a = new Uint8Array(n); crypto.getRandomValues(a);
  return [...a].map(x => x.toString(16).padStart(2, '0')).join('');
}
// Strict address check: one @, sane lengths, no consecutive dots, a dotted domain, ASCII only.
const EMAIL = /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;
export function validEmail(e) {
  if (typeof e !== 'string' || e.length < 6 || e.length > 254) return false;
  const at = e.lastIndexOf('@'); if (at < 1 || at > 64) return false;
  return EMAIL.test(e);
}
export function safeUrl(u, fallback) { return typeof u === 'string' && /^https:\/\/[^\s]+$/.test(u) ? u : fallback; }
export function constEq(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0;
}

// Download counters: ONE stored record, so a counted download costs one write (the free storage plan allows about 1,000 a day).
// { tot: {platform: n}, day: 'YYYY-MM-DD', n: counted today, seen: [short salted hashes of today's visitor+platform] }
export const DL_KEYS = ['android', 'mac', 'mac-arm64', 'mac-intel', 'windows'];   // 'mac' = the counter from before the two Mac downloads
export async function readDl(kv) {
  let d = null;
  try { d = JSON.parse(await kv.get('dlc')); } catch (e) { d = null; }
  if (!d || typeof d !== 'object' || !d.tot || typeof d.tot !== 'object') {
    // first use: take over the totals of the former one-key-per-platform counters
    d = { tot: {}, day: '', n: 0, seen: [] };
    for (const k of DL_KEYS) d.tot[k] = parseInt(await kv.get('dl:' + k), 10) || 0;
  }
  for (const k of DL_KEYS) d.tot[k] = Number.isFinite(+d.tot[k]) && +d.tot[k] > 0 ? Math.floor(+d.tot[k]) : 0;
  if (!Array.isArray(d.seen)) d.seen = [];
  d.n = Number.isFinite(+d.n) && +d.n > 0 ? Math.floor(+d.n) : 0;
  return d;
}
