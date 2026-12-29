// Build the small portfolio entry directly against the local iLmi source tree.
// No Next server, PWA registration, cloud client or private environment at runtime.

import { copyFile, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';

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
const bundle = (await readFile(bundlePath, 'utf8'))
  .replace(/translate3d\(0,\s*28px,\s*0\)/g, 'translate(0, 28px)')
  .replace(
    /translate3d\(\$\{([^}]+)\}px,\s*\$\{([^}]+)\}px,\s*0\)(?!\s*scale)/g,
    'translate(${$1}px, ${$2}px)'
  );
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
console.log('Built iLmi Portfolio Edition', result.outputs[0].size, style.css.length);
