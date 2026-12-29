// Serves only portfolio files on loopback, with enough concurrent connections for the 3D scene and iLmi.
// Paths resolve on every request, so files written by export.mjs or opening.mjs appear without a restart.
import { relative, resolve, sep } from 'node:path';

const root = resolve(import.meta.dir, '..');
const port = 8765;
// Top-level entries that may be served. Anything else, including scripts/, blender/, .git/,
// .wrangler/ and node_modules/, is refused without touching the disk.
const allowedTop = new Set([
  'assets',
  'host',
  'ilmi',
  'studio',
  'index.html',
  'styles.css',
  'portfolio.js',
  'studio.js',
  'desk-canvas.js'
]);
const blockedExtension = /\.(?:jsx|mjs)$/i;

// Maps a request path to a file inside root, or null when the request must be refused.
function resolveRequest(pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (decoded === '/') decoded = '/index.html';
  else if (decoded === '/ilmi' || decoded === '/ilmi/') decoded = '/ilmi/index.html';
  if (decoded.includes('\0') || decoded.includes('\\')) return null;
  const target = resolve(root, '.' + decoded);
  const rel = relative(root, target);
  if (!rel || rel.split(sep)[0] === '..' || !allowedTop.has(rel.split(sep)[0])) return null;
  if (blockedExtension.test(rel)) return null;
  return target;
}

const server = Bun.serve({
  hostname: '127.0.0.1',
  port,
  async fetch(request) {
    const url = new URL(request.url);
    if (!['127.0.0.1', 'localhost'].includes(url.hostname))
      return new Response(null, { status: 403 });
    if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405 });
    const target = resolveRequest(url.pathname);
    if (!target) return new Response('Not found', { status: 404 });
    const file = Bun.file(target);
    if (!(await file.exists())) return new Response('Not found', { status: 404 });
    return new Response(file, { headers: { 'Cache-Control': 'no-cache' } });
  }
});
console.log(server.url.href);
