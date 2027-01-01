import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { build, stop } from 'esbuild';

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

let exitCode = 0;
try {
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });

  try {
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
  } finally {
    await stop();
  }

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

  const TIMING_SENSITIVE_SUITES = new Set([
    'perfBenchmark.test.mjs',
    'securityFuzz.test.mjs',
  ]);

  const parallelFiles = [];
  const isolatedFiles = [];
  for (const file of builtFiles) {
    if (TIMING_SENSITIVE_SUITES.has(path.basename(file))) {
      isolatedFiles.push(file);
    } else {
      parallelFiles.push(file);
    }
  }

  if (parallelFiles.length > 0) {
    const parallelRes = spawnSync(
      process.execPath,
      ['--test', '--test-concurrency=4', ...parallelFiles],
      {
        stdio: 'inherit',
        cwd: rootDir,
      }
    );
    if ((parallelRes.status ?? 1) !== 0) {
      exitCode = parallelRes.status ?? 1;
    }
  }

  if (isolatedFiles.length > 0) {
    const isolatedRes = spawnSync(
      process.execPath,
      ['--test', '--test-concurrency=1', ...isolatedFiles],
      {
        stdio: 'inherit',
        cwd: rootDir,
      }
    );
    if ((isolatedRes.status ?? 1) !== 0 && exitCode === 0) {
      exitCode = isolatedRes.status ?? 1;
    }
  }
} finally {
  fs.rmSync(outDir, { recursive: true, force: true });
}

process.exit(exitCode);
