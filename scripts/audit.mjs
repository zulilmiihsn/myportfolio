// Automated repository quality gate: checks code hygiene, security, assets, and versions.

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dir, '..');
const failures = [];

function walk(dir, rel = '') {
  const results = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '.git' || entry.name === 'node_modules') continue;
    const full = join(dir, entry.name);
    const nextRel = rel ? `${rel}/${entry.name}` : entry.name;
    if (entry.isDirectory()) results.push(...walk(full, nextRel));
    else results.push({ path: full, rel: nextRel, size: statSync(full).size });
  }
  return results;
}

const runtimeSources = [
  'index.html',
  'styles.css',
  'assets/brands/brands.css',
  'portfolio.js',
  'studio.js',
  'desk-canvas.js',
  'ilmi/index.html',
  'ilmi/portfolio.css',
  'ilmi/portfolio.jsx',
  ...readdirSync(join(root, 'ilmi/os')).map((f) => `ilmi/os/${f}`),
  ...readdirSync(join(root, 'studio'))
    .filter((f) => f.endsWith('.js'))
    .map((f) => `studio/${f}`)
];

const allCodeText = [
  ...runtimeSources,
  'ilmi/desktop.js',
  'ilmi/shell.css',
  'ilmi/build.mjs',
  'ilmi/export.mjs',
  'v1.html',
  ...walk(join(root, 'assets/vendor'))
    .filter((f) => f.rel.endsWith('.js'))
    .map((f) => `assets/vendor/${f.rel}`)
]
  .map((rel) => readFileSync(join(root, rel), 'utf8'))
  .join('\n');

// 1. Hygiene & security checks on runtime sources.
const idCommentPattern =
  /\b(meja|tali|layar|karya|kamera|warna|tema|interaksi|pindah|bagian|belakang|depan|tombol|tulisan)\b/i;

for (const rel of runtimeSources) {
  const src = readFileSync(join(root, rel), 'utf8');
  if (/\bvar\s+/.test(src)) failures.push(`${rel}: contains var declaration`);
  if (/\b(innerHTML|outerHTML|insertAdjacentHTML|eval\()/.test(src)) {
    failures.push(`${rel}: contains unsafe DOM/eval sink`);
  }
  const comments = src.match(/\/\*[\s\S]*?\*\/|\/\/.*/g) || [];
  for (const comment of comments) {
    if (idCommentPattern.test(comment)) {
      failures.push(`${rel}: Indonesian comment found (${comment.slice(0, 48)})`);
    }
  }
}

// 2. External link security check in index.html.
const html = readFileSync(join(root, 'index.html'), 'utf8');
for (const match of html.matchAll(/<a\b[^>]*target=["']?_blank["']?[^>]*>/gi)) {
  if (!/noopener/i.test(match[0])) {
    failures.push(`index.html: target=_blank missing noopener (${match[0].slice(0, 60)})`);
  }
}

// 3. Cache-bust version consistency across entrypoints and studio modules.
const versionMatches = [
  ...html.matchAll(/(?:styles\.css|brands\.css|portfolio\.js|studio(?:\/[\w-]+)?\.js)\?v=(\d+)/g)
].map((m) => m[1]);
const studioVer = readFileSync(join(root, 'portfolio.js'), 'utf8').match(
  /studio\.js\?v=(\d+)/
)?.[1];
const ilmiCssVer = readFileSync(join(root, 'ilmi/index.html'), 'utf8').match(
  /portfolio\.css\?v=(\d+)/
)?.[1];
const studioFile = readFileSync(join(root, 'studio.js'), 'utf8');
const studioImports = [...studioFile.matchAll(/(?:studio\/[\w-]+|desk-canvas)\.js\?v=(\d+)/g)].map(
  (m) => m[1]
);
const allVersions = new Set([...versionMatches, studioVer, ilmiCssVer, ...studioImports]);
if (allVersions.size !== 1) {
  failures.push(`Inconsistent cache-bust versions found: ${[...allVersions].join(', ')}`);
}

// 4. Orphan asset check (excluding intentional V1/vendor licenses and Blender sources).
const dynamicPrefixes = ['desk-parts-', 'room-', 'start-'];
for (const file of walk(join(root, 'assets'))) {
  if (file.rel.endsWith('LICENSE.txt')) continue;
  const base = file.rel.split('/').pop();
  const dynamicPrefix = dynamicPrefixes.find((p) => base.startsWith(p));
  const modelStem = base.endsWith('.glb') ? base.slice(0, -4) : null;
  const referenced =
    allCodeText.includes(base) ||
    (dynamicPrefix && allCodeText.includes(`assets/${dynamicPrefix}`)) ||
    (modelStem && allCodeText.includes(`'${modelStem}'`));
  if (!referenced) failures.push(`Orphan asset: assets/${file.rel}`);
}

if (failures.length) {
  console.error('AUDIT FAILED:\n- ' + failures.join('\n- '));
  process.exit(1);
}

console.log(
  `AUDIT PASSED: ${runtimeSources.length} runtime files, version v=${[...allVersions][0]}, 0 var, 0 unsafe sinks, 0 mixed comments, 0 orphan assets.`
);
