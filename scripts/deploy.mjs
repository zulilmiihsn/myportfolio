// Deploys the site to Cloudflare Pages from a clean staging copy, so tooling state
// and source files the browser never requests stay out of production.
// Flags: --stage prepares the copy only; --skip-verify skips `bun run verify` before deploy.
import { cpSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, sep } from 'node:path';

const root = join(import.meta.dir, '..');
const stage = join(tmpdir(), 'portfolio-zulilmi-deploy');
const project = 'zulilmiihsan';
const args = new Set(process.argv.slice(2));
const stageOnly = args.has('--stage');

// Root-relative paths (POSIX separators) that never ship. `ilmi/os` is excluded
// on purpose; other folders named `os` stay in the deploy.
const skippedPaths = new Set([
  '.wrangler',
  '.git',
  'node_modules',
  'blender',
  'scripts',
  'README.md',
  'package.json',
  'bun.lock',
  'biome.json',
  '.editorconfig',
  '.gitignore',
  '.gitattributes',
  'v1.html',
  'styles',
  'ilmi/styles',
  'ilmi/os'
]);
// Junk files excluded at any depth.
const skippedNames = new Set(['.DS_Store', 'Thumbs.db']);

function shouldCopy(src) {
  const rel = relative(root, src).split(sep).join('/');
  if (rel === '') return true;
  if (skippedPaths.has(rel) || skippedNames.has(rel.split('/').pop())) return false;
  return !/\.(?:mjs|jsx)$/.test(rel);
}

async function run(cmd) {
  const proc = Bun.spawn(cmd, { cwd: root, stdout: 'inherit', stderr: 'inherit' });
  return proc.exited;
}

rmSync(stage, { recursive: true, force: true });
if (!stageOnly && !args.has('--skip-verify')) {
  const verified = await run([process.execPath, 'run', 'verify']);
  if (verified !== 0) process.exit(verified);
}
cpSync(root, stage, { recursive: true, filter: shouldCopy });

// `bun scripts/deploy.mjs --stage` only prepares the copy, for checking what would be published.
if (stageOnly) {
  console.log(stage);
  process.exit();
}

let status;
try {
  status = await run([
    'wrangler',
    'pages',
    'deploy',
    stage,
    '--project-name=' + project,
    '--commit-dirty=true'
  ]);
} finally {
  rmSync(stage, { recursive: true, force: true });
}
process.exit(status);
