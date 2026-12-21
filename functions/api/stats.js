import { json } from '../_lib.js';
export async function onRequestGet({ env }) {
  let a = 0, m = 0;
  try { if (env.SAIL360_KV) { a = parseInt(await env.SAIL360_KV.get('dl:android'), 10) || 0; m = parseInt(await env.SAIL360_KV.get('dl:mac'), 10) || 0; } } catch (e) { /* zeros */ }
  return json({ android: a, mac: m, total: a + m }, 200, { 'Cache-Control': 'public, max-age=300' });
}
