import { json, readDl } from '../_lib.js';
export async function onRequestGet({ env }) {
  let n = { android: 0, mac: 0, 'mac-arm64': 0, 'mac-intel': 0, windows: 0 };
  try { if (env.NOROHE_KV) n = (await readDl(env.NOROHE_KV)).tot; } catch (e) { /* zeros */ }
  const mac = n.mac + n['mac-arm64'] + n['mac-intel'];
  return json({ android: n.android, mac, mac_arm64: n.mac + n['mac-arm64'], mac_intel: n['mac-intel'], windows: n.windows, total: n.android + mac + n.windows }, 200, { 'Cache-Control': 'public, max-age=300' });
}
