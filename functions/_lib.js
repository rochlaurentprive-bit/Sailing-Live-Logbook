// Shared helpers for the NOROHE Pages Functions. No personal data is logged or kept beyond what each route documents.
export const RELEASES = 'https://github.com/rochlaurentprive-bit/Sailing-Live-Logbook/releases/latest';
export const LANGS = ['en', 'fr', 'nl', 'de', 'es'];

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
