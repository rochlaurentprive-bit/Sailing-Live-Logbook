// Entry point when the site runs as a Cloudflare Worker with static assets.
// Every request comes here first (run_worker_first in wrangler.jsonc), because what may be served depends on the host name:
//   demo.norohe.com : the demo copy of the app (app/) and nothing else
//   any other host  : the site and /api/*, but not the app (it must never run with the site's origin)
// The headers of _headers are applied by the assets binding to what it returns.
// The handlers are the same ones used as Pages Functions (functions/api/*.js).
import * as health from './functions/api/health.js';
import * as dl from './functions/api/dl.js';
import * as stats from './functions/api/stats.js';
import * as subscribe from './functions/api/subscribe.js';
import * as unsubscribe from './functions/api/unsubscribe.js';
import * as exp from './functions/api/export.js';
import * as feedback from './functions/api/feedback.js';
import * as feedbackAdmin from './functions/api/feedback-admin.js';

const ROUTES = { '/api/health': health, '/api/dl': dl, '/api/stats': stats, '/api/subscribe': subscribe, '/api/unsubscribe': unsubscribe, '/api/export': exp, '/api/feedback': feedback, '/api/feedback-admin': feedbackAdmin };
const NOT_FOUND = () => new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });

const TRANSLATED = new Set(['fr', 'nl', 'de', 'es', 'da', 'sv', 'nb', 'fi', 'it', 'el', 'pt']);

const DEMO_HOST = 'demo.norohe.com';
const DEMO_FILES = new Set(['/app/', '/app/index.html', '/app/manifest.webmanifest', '/app/icon-512.png']);
const GO = location => new Response(null, { status: 302, headers: { Location: location, 'Cache-Control': 'no-store' } });

// The path as the assets would read it: decoded, single slashes, lower case. null = not decodable.
function plain(pathname) {
  try { return decodeURIComponent(pathname).replace(/\\/g, '/').replace(/\/{2,}/g, '/').toLowerCase(); } catch (e) { return null; }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.hostname === DEMO_HOST) {
      if (url.pathname === '/' || url.pathname === '/app') return GO('/app/' + url.search);
      return DEMO_FILES.has(url.pathname) && env.ASSETS ? env.ASSETS.fetch(request) : NOT_FOUND();
    }

    const p = plain(url.pathname);
    if (p === null) return NOT_FOUND();
    // no hidden file is ever served (a stray .env or .dev.vars must not leak), except the standard /.well-known/ folder
    if (/(^|\/)\.(?!well-known\/)/.test(p)) return NOT_FOUND();
    if (p === '/app' || p.startsWith('/app/') || p.includes('/app/..') || /(^|\/)\.\.(\/|$)/.test(p)) {
      // local tests have no subdomain: on localhost the app answers to ?sitedemo=1 (never reachable in production)
      const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
      if (!local || (p === '/app/' && url.searchParams.get('sitedemo') !== '1')) return GO('https://norohe.com/demo');
    }

    // Links made before each language had its own address (the app's "?lang=fr"): sent to that language's page. The other parameters
    // are kept; the browser keeps the #fragment across the redirect by itself. /admin has one address for all languages.
    const lang = url.searchParams.get('lang'), page = /^\/(?:([a-z-]+)(?:\.html)?)?$/.exec(url.pathname);
    if ((request.method === 'GET' || request.method === 'HEAD') && TRANSLATED.has(lang) && page && !['admin', 'app', 'api', ...TRANSLATED].includes(page[1])) {
      url.searchParams.delete('lang');
      return GO('/' + lang + '/' + (page[1] && page[1] !== 'index' ? page[1] : '') + url.search);
    }

    const path = url.pathname.replace(/\/+$/, '') || '/';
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
