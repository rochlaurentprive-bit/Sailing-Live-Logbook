// Files that live in the repository but must never be served publicly (see _routes.json: only these paths reach this code).
const BLOCKED = ['/etat.md', '/deploiement-cloudflare.md'];
export async function onRequest(context) {
  const p = new URL(context.request.url).pathname.toLowerCase();
  if (BLOCKED.includes(p) || p.startsWith('/functions/')) return new Response('Not found', { status: 404 });
  return context.next();
}
