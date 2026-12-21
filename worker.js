// Entry point when the site runs as a Cloudflare Worker with static assets.
// Static files are served by Cloudflare directly; this code only receives requests that match no file (the /api/* routes).
// The handlers are the same ones used as Pages Functions (functions/api/*.js).
import * as health from './functions/api/health.js';
import * as dl from './functions/api/dl.js';
import * as stats from './functions/api/stats.js';
import * as subscribe from './functions/api/subscribe.js';
import * as unsubscribe from './functions/api/unsubscribe.js';
import * as exp from './functions/api/export.js';

const ROUTES = { '/api/health': health, '/api/dl': dl, '/api/stats': stats, '/api/subscribe': subscribe, '/api/unsubscribe': unsubscribe, '/api/export': exp };
const NOT_FOUND = () => new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });

export default {
  async fetch(request, env, ctx) {
    const path = new URL(request.url).pathname.replace(/\/+$/, '') || '/';
    const mod = ROUTES[path];
    if (mod) {
      const m = request.method;
      const name = 'onRequest' + m[0] + m.slice(1).toLowerCase();
      const fn = mod[name] || (m === 'HEAD' && mod.onRequestGet) || mod.onRequest;
      if (!fn) return new Response('Method not allowed', { status: 405, headers: { 'Cache-Control': 'no-store' } });
      try { return await fn({ request, env, waitUntil: p => ctx.waitUntil(p), params: {} }); }
      catch (e) { return new Response('Server error', { status: 500, headers: { 'Cache-Control': 'no-store' } }); }
    }
    if (path.startsWith('/api/')) return NOT_FOUND();
    return env.ASSETS ? env.ASSETS.fetch(request) : NOT_FOUND();
  }
};
