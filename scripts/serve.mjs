// Serve only portfolio files, with enough concurrent connections for the 3D scene and iLmi.
import { join } from 'node:path';

const root = join(import.meta.dir, '..');
const files = new Map();
const patterns = [
  '{assets,ilmi,studio}/**/*',
  '{index.html,v1.html,styles.css,portfolio.js,studio.js,desk-canvas.js}'
];
for (const pattern of patterns) {
  for (const file of new Bun.Glob(pattern).scanSync({ cwd: root, onlyFiles: true })) {
    if (/\.(?:jsx|mjs)$/.test(file)) continue;
    files.set('/' + file.replaceAll('\\', '/'), join(root, file));
  }
}
const server = Bun.serve({
  hostname: '127.0.0.1',
  port: 8765,
  fetch(request) {
    const url = new URL(request.url);
    if (!['127.0.0.1', 'localhost'].includes(url.hostname))
      return new Response(null, { status: 403 });
    if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405 });
    const path = files.get(url.pathname === '/' ? '/index.html' : url.pathname);
    if (!path) return new Response('Not found', { status: 404 });
    return new Response(Bun.file(path), { headers: { 'Cache-Control': 'no-cache' } });
  }
});
console.log(server.url.href);
