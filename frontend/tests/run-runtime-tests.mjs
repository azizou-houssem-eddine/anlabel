import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const outFile = path.join(import.meta.dirname, `.tmp-runtime-test-${process.pid}.mjs`);

await build({
  entryPoints: [path.resolve(import.meta.dirname, 'ship-readiness.test.mjs')],
  bundle: true,
  platform: 'node',
  format: 'esm',
  outfile: outFile,
  external: ['node:*', 'jszip', 'zustand', '@tauri-apps/*'],
});

try {
  const res = spawnSync(process.execPath, ['--test', outFile], { stdio: 'inherit' });
  process.exitCode = res.status ?? 1;
} finally {
  fs.rmSync(outFile, { force: true });
}
