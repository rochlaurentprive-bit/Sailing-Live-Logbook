// GET api/health : says the light server is up, and which parts of its configuration it sees (presence only, never a value).
import { json } from '../_lib.js';
export async function onRequestGet({ env }) {
  return json({ ok: true, kv: !!env.NOROHE_KV, admin: !!env.ADMIN_TOKEN, turnstile: !!env.TURNSTILE_SECRET, salt: !!env.RATE_SALT, email: !!env.EMAIL });
}
