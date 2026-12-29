// Automated repository quality gate: checks code hygiene, strict CSP, assets, headers, and versions.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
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

const hostModules = readdirSync(join(root, 'host'))
  .filter((f) => f.endsWith('.js'))
  .map((f) => `host/${f}`);
const studioModules = readdirSync(join(root, 'studio'))
  .filter((f) => f.endsWith('.js'))
  .map((f) => `studio/${f}`);
const rootStylePartials = readdirSync(join(root, 'styles'))
  .filter((f) => f.endsWith('.css'))
  .map((f) => `styles/${f}`);
const ilmiStylePartials = readdirSync(join(root, 'ilmi/styles'))
  .filter((f) => f.endsWith('.css'))
  .map((f) => `ilmi/styles/${f}`);
const ilmiModules = readdirSync(join(root, 'ilmi/os'))
  .filter((f) => /\.(?:js|jsx)$/.test(f))
  .map((f) => `ilmi/os/${f}`);

const runtimeSources = [
  'index.html',
  ...rootStylePartials,
  'assets/brands/brands.css',
  'portfolio.js',
  ...hostModules,
  'studio.js',
  ...studioModules,
  'desk-canvas.js',
  'ilmi/index.html',
  'ilmi/boot.js',
  ...ilmiStylePartials,
  'ilmi/portfolio.jsx',
  ...ilmiModules
];

const allCodeText = [
  ...runtimeSources,
  'styles.css',
  'ilmi/portfolio.css',
  'ilmi/desktop.js',
  'ilmi/shell.css',
  'ilmi/build.mjs',
  'ilmi/export.mjs',
  'ilmi/opening.mjs',
  ...walk(join(root, 'assets/vendor'))
    .filter((f) => f.rel.endsWith('.js'))
    .map((f) => `assets/vendor/${f.rel}`)
]
  .map((rel) => readFileSync(join(root, rel), 'utf8'))
  .join('\n');

// 1. Hygiene, security sinks, external link rel, and comment language checks.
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
  for (const match of src.matchAll(/<a\b[^>]*target=["']?_blank["']?[^>]*>/gi)) {
    if (!/noopener/i.test(match[0])) {
      failures.push(`${rel}: target=_blank missing noopener (${match[0].slice(0, 60)})`);
    }
  }
}

// 2. Strict CSP & security headers check on _headers and HTML documents.
const headersRaw = readFileSync(join(root, '_headers'), 'utf8');
if (headersRaw.includes('\r\n')) failures.push('_headers: contains CRLF line endings');
for (const required of [
  'X-Content-Type-Options: nosniff',
  'Referrer-Policy:',
  'Permissions-Policy:',
  "script-src 'self';",
  '/host/*'
]) {
  if (!headersRaw.includes(required)) failures.push(`_headers: missing "${required}"`);
}
for (const htmlFile of ['index.html', 'ilmi/index.html']) {
  const markup = readFileSync(join(root, htmlFile), 'utf8');
  for (const match of markup.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) {
    if (match[1].trim()) failures.push(`${htmlFile}: contains inline <script> body`);
  }
  if (/<style\b/i.test(markup)) failures.push(`${htmlFile}: contains inline <style> tag`);
  if (/\son[a-z]+\s*=/i.test(markup)) failures.push(`${htmlFile}: contains inline on* handler`);
}

// 3. Cache-bust version consistency across entrypoints, host/, studio/, and ilmi/.
const versionSources = [
  'index.html',
  'portfolio.js',
  ...hostModules,
  'studio.js',
  ...studioModules
];
const versionPattern =
  /(?:styles\.css|brands\.css|portfolio\.js|studio\.js|desk-canvas\.js|(?:host|studio)\/[\w-]+\.js|\.\/*[\w-]+\.js|ilmi\/index\.html)\?v=(\d+)/g;
const allVersions = new Set();
for (const rel of versionSources) {
  const src = readFileSync(join(root, rel), 'utf8');
  for (const match of src.matchAll(versionPattern)) {
    if (match[0].includes('vendor/')) continue;
    allVersions.add(match[1]);
  }
}
if (allVersions.size !== 1) {
  failures.push(`Inconsistent cache-bust versions found: ${[...allVersions].join(', ')}`);
}
const bootHead = readFileSync(join(root, 'host/boot-head.js'), 'utf8');
for (const match of bootHead.matchAll(/'((?:studio|assets\/vendor)\/[^'?]+)(?:\?v=\d+)?'/g)) {
  if (!existsSync(join(root, match[1]))) {
    failures.push(`host/boot-head.js: preload target missing on disk (${match[1]})`);
  }
}
const ilmiHtml = readFileSync(join(root, 'ilmi/index.html'), 'utf8');
for (const asset of ['shell.css', 'portfolio.css', 'desktop.js', 'boot.js']) {
  if (!new RegExp(`${asset.replace('.', '\\.')}\\?v=`).test(ilmiHtml)) {
    failures.push(`ilmi/index.html: ${asset} missing ?v= hash`);
  }
}

// 4. SVG hygiene check: forbid embedded C2PA manifests and script tags.
for (const dir of ['assets', 'ilmi/media']) {
  for (const file of walk(join(root, dir)).filter((f) => f.rel.endsWith('.svg'))) {
    const svg = readFileSync(file.path, 'utf8');
    if (/c2pa:|<metadata\b/i.test(svg)) {
      failures.push(`${dir}/${file.rel}: contains embedded metadata/C2PA manifest`);
    }
    if (/<script\b/i.test(svg)) {
      failures.push(`${dir}/${file.rel}: contains inline <script>`);
    }
  }
}

// 5. Orphan asset check (excluding vendor licenses).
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

// 6. Legacy V1 check.
if (existsSync(join(root, 'v1.html'))) {
  failures.push('Legacy v1.html should remain removed');
}

if (failures.length) {
  console.error('AUDIT FAILED:\n- ' + failures.join('\n- '));
  process.exit(1);
}

console.log(
  `AUDIT PASSED: ${runtimeSources.length} runtime files, version v=${[...allVersions][0]}, strict CSP, 0 inline scripts, 0 var, 0 unsafe sinks, 0 mixed comments, 0 C2PA SVGs, 0 orphan assets.`
);
