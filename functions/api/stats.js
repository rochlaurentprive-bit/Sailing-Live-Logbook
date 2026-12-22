import { json } from '../_lib.js';
export async function onRequestGet({ env }) {
  const n = { android: 0, mac: 0, 'mac-arm64': 0, 'mac-intel': 0, windows: 0 };   // 'mac' = the counter from before the two Mac downloads
  try { if (env.SAIL360_KV) for (const k of Object.keys(n)) n[k] = parseInt(await env.SAIL360_KV.get('dl:' + k), 10) || 0; } catch (e) { /* zeros */ }
  const mac = n.mac + n['mac-arm64'] + n['mac-intel'];
  return json({ android: n.android, mac, mac_arm64: n.mac + n['mac-arm64'], mac_intel: n['mac-intel'], windows: n.windows, total: n.android + mac + n.windows }, 200, { 'Cache-Control': 'public, max-age=300' });
}
