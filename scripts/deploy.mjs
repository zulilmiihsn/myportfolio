// Deploys the site to Cloudflare Pages from a clean staging copy, so tooling state
// and source files the browser never requests stay out of production.
import { cpSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = join(import.meta.dir, '..');
const stage = join(tmpdir(), 'portfolio-zulilmi-deploy');
const project = 'zulilmiihsan';
const skipped = new Set([
  '.wrangler',
  '.git',
  'node_modules',
  'blender',
  'scripts',
  'os',
  'README.md',
  'package.json',
  'biome.json',
  '.editorconfig'
]);

rmSync(stage, { recursive: true, force: true });
cpSync(root, stage, {
  recursive: true,
  filter: (src) => {
    const name = src.split(/[\\/]/).pop();
    return !skipped.has(name) && !/\.(mjs|jsx)$/.test(name);
  }
});

// `bun scripts/deploy.mjs --stage` only prepares the copy, for checking what would be published.
if (process.argv.includes('--stage')) {
  console.log(stage);
  process.exit();
}

const proc = Bun.spawn(
  ['wrangler', 'pages', 'deploy', stage, '--project-name=' + project, '--commit-dirty=true'],
  { cwd: root, stdout: 'inherit', stderr: 'inherit' }
);
process.exit(await proc.exited);
