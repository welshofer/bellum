import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { build } from 'esbuild';

const rootDir = process.cwd();
const testsDir = path.join(rootDir, 'tests');
const outDir = path.join(rootDir, '.test-dist');

function collectTests(dir) {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectTests(full));
    } else if (entry.isFile() && entry.name.endsWith('.test.ts')) {
      files.push(full);
    }
  }
  return files.sort();
}

const entryPoints = collectTests(testsDir);
if (entryPoints.length === 0) {
  console.error('No test files found in tests/**/*.test.ts');
  process.exit(1);
}

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

await build({
  entryPoints,
  outdir: outDir,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  packages: 'external',
  outExtension: { '.js': '.mjs' },
  sourcemap: 'inline',
  logLevel: 'silent',
});

const builtFiles = [];
function collectBuilt(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collectBuilt(full);
    else if (entry.name.endsWith('.mjs')) builtFiles.push(full);
  }
}
collectBuilt(outDir);
builtFiles.sort();

const res = spawnSync(process.execPath, ['--test', ...builtFiles], {
  stdio: 'inherit',
  cwd: rootDir,
});

fs.rmSync(outDir, { recursive: true, force: true });
process.exit(res.status ?? 1);
