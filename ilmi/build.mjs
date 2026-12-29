// Build the small portfolio entry directly against the local iLmi source tree.
// No Next server, PWA registration, cloud client or private environment at runtime.

import { createHash } from 'node:crypto';
import { copyFile, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';

if (!process.argv[2]) {
  console.error('Usage: bun ilmi/build.mjs <path to the iLmi source tree>');
  process.exit(1);
}
const root = resolve(process.argv[2]);
const here = import.meta.dir;
const fromOS = createRequire(join(root, 'package.json'));
const result = await Bun.build({
  entrypoints: [join(here, 'portfolio.jsx')],
  outdir: here,
  naming: 'desktop.js',
  target: 'browser',
  minify: true,
  define: { 'process.env.NODE_ENV': '"production"' },
  plugins: [
    {
      name: 'portfolio-edition',
      setup(build) {
        build.onResolve({ filter: /^@\/utils\/appComponents$/ }, () => ({
          path: join(here, 'os/registry.jsx')
        }));
        build.onResolve({ filter: /^@\// }, ({ path }) => ({
          path: Bun.resolveSync('./' + path.slice(2), root)
        }));
        build.onResolve({ filter: /^(react|react-dom)(\/.*)?$/ }, ({ path }) => ({
          path: fromOS.resolve(path)
        }));
        build.onResolve({ filter: /^lucide-react$/ }, () => ({
          path: join(root, 'node_modules/lucide-react', fromOS('lucide-react/package.json').module)
        }));
        // A visitor session must never restore or overwrite a personal iLmi desktop.
        build.onResolve({ filter: /^\.\/settings$/ }, ({ importer }) => {
          if (importer.endsWith('windows.ts')) return { path: 'session', namespace: 'portfolio' };
        });
        build.onLoad({ filter: /.*/, namespace: 'portfolio' }, () => ({
          contents: 'export const useSettingsStore={getState:()=>({reopenWindows:false})}',
          loader: 'js'
        }));
      }
    }
  ]
});
if (!result.success) throw new AggregateError(result.logs, 'Build failed');
// Keep resting desktop windows on 2D translate so the embedded monitor iframe
// stays a single GPU compositor layer instead of promoting overlapping children.
const bundlePath = join(here, 'desktop.js');
let bundle = await readFile(bundlePath, 'utf8');
// A dependency update can change how these are written. Fail instead of shipping 3D transforms.
for (const [pattern, replacement] of [
  [/translate3d\(0,\s*28px,\s*0\)/g, 'translate(0, 28px)'],
  [
    /translate3d\(\$\{([^}]+)\}px,\s*\$\{([^}]+)\}px,\s*0\)(?!\s*scale)/g,
    'translate(${$1}px, ${$2}px)'
  ]
]) {
  const patched = bundle.replace(pattern, replacement);
  if (patched === bundle) throw Error('translate3d patch did not match: ' + pattern);
  bundle = patched;
}
await writeFile(bundlePath, bundle);
const postcss = fromOS('postcss');
const tailwind = fromOS('@tailwindcss/postcss');
const from = join(root, 'app/globals.css');
const source =
  (await readFile(from, 'utf8')).replace(
    "@import 'tailwindcss';",
    "@import 'tailwindcss' source(none);"
  ) + '\n@source "../components/Desktop/Window.tsx";\n@source "../components/Desktop/Window";';
const style = await postcss([tailwind({ base: root, optimize: true })]).process(source, { from });
await writeFile(join(here, 'shell.css'), style.css);
// Finder and Terminal are kept here as WebP. Their SVG filters froze the first window on slower GPUs.
for (const icon of [
  'Safari.webp',
  'Contacts.webp',
  'Maps.webp',
  'Note.webp',
  'Gallery.webp',
  'Mail.webp',
  'Settings.webp',
  'macos-tahoe.webp',
  'ios-26-halo.webp'
]) {
  await copyFile(join(root, 'public/media', icon), join(here, 'media', icon));
}
// Stamp content hashes so a new shell.css or desktop.js is never served from an old cache.
const indexPath = join(here, 'index.html');
let index = await readFile(indexPath, 'utf8');
for (const [file, content] of [
  ['shell.css', style.css],
  ['desktop.js', bundle]
]) {
  const link = new RegExp('"' + file.replace('.', '\\.') + '(\\?v=[^"]*)?"');
  if (!link.test(index)) throw Error('index.html does not link ' + file);
  const hash = createHash('sha256').update(content).digest('hex').slice(0, 10);
  index = index.replace(link, '"' + file + '?v=' + hash + '"');
}
await writeFile(indexPath, index);
console.log('Built iLmi Portfolio Edition', result.outputs[0].size, style.css.length);
