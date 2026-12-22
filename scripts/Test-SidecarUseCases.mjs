/**
 * Real End-to-End Use-Case Verification for ANLAbel.PrintEngine Sidecar
 * Spawns the actual compiled win-x64 sidecar binary over stdin/stdout JSON-RPC 2.0
 * and exercises real production workflows with zero mocks.
 */

import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const SIDECAR_PATH =
  process.env.ANLABEL_PRINT_ENGINE_PATH ||
  path.join(REPO_ROOT, 'src-tauri', 'binaries', 'ANLAbel.PrintEngine-x86_64-pc-windows-msvc.exe');

assert.ok(fs.existsSync(SIDECAR_PATH), `Sidecar binary not found: ${SIDECAR_PATH}`);

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'anlabel-e2e-'));
const auditPath = path.join(tempDir, 'audit.json');
const csvPath = path.join(tempDir, 'products.csv');
fs.writeFileSync(csvPath, 'SKU,Name,Price\nSKU-001,Thermal Label Roll,12.50\nSKU-002,Shipping Box,24.00\n', 'utf8');

const child = spawn(SIDECAR_PATH, [], {
  env: { ...process.env, ANLABEL_AUDIT_PATH: auditPath },
  stdio: ['pipe', 'pipe', 'pipe'],
});

const stderrLines = [];
child.stderr.on('data', (chunk) => stderrLines.push(chunk.toString('utf8')));

const rl = readline.createInterface({ input: child.stdout });
const pending = new Map();
let nextId = 1;

rl.on('line', (line) => {
  if (!line.trim()) return;
  const msg = JSON.parse(line);
  const resolver = pending.get(msg.id);
  if (resolver) {
    pending.delete(msg.id);
    resolver(msg);
  }
});

function rpc(method, params = {}) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`RPC timeout for ${method}`));
    }, 30_000);
    pending.set(id, (msg) => {
      clearTimeout(timer);
      resolve(msg);
    });
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
  });
}

const sampleTemplate = {
  id: 'tpl-e2e-1',
  name: 'UseCase Shipping Label',
  widthMm: 50,
  heightMm: 30,
  marginMm: 2,
  objects: [
    {
      id: 'obj-text-1',
      type: 'Text',
      name: 'ProductName',
      text: '{Name}',
      bindingExpression: '{Name}',
      xMm: 4,
      yMm: 4,
      widthMm: 42,
      heightMm: 8,
      fontFamily: 'Arial',
      fontSizePt: 10,
      isVisible: true,
    },
    {
      id: 'obj-bc-1',
      type: 'BarcodeCode128',
      name: 'SkuBarcode',
      text: '{SKU}',
      bindingExpression: '{SKU}',
      xMm: 4,
      yMm: 14,
      widthMm: 42,
      heightMm: 12,
      isVisible: true,
    },
  ],
};

let passed = 0;
async function test(name, fn) {
  await fn();
  passed++;
  console.log(`  PASS: ${name}`);
}

try {
  console.log(`Running real sidecar use-case tests against: ${SIDECAR_PATH}`);

  await test('1. system.ping & system.info return v2.0.0 and capabilities', async () => {
    const ping = await rpc('system.ping');
    assert.equal(ping.error ?? null, null);
    assert.equal(ping.result.status, 'ok');

    const info = await rpc('system.info');
    assert.equal(info.error ?? null, null);
    assert.equal(info.result.version, '2.0.0');
    assert.ok(Array.isArray(info.result.capabilities));
    assert.ok(info.result.capabilities.includes('print.previewRaster'));
    assert.ok(info.result.capabilities.includes('history.reprint'));
  });

  await test('2. printer.discover queries real Windows print queues', async () => {
    const res = await rpc('printer.discover');
    assert.equal(res.error ?? null, null);
    assert.ok(Array.isArray(res.result.printers));
  });

  await test('3. data.loadSheet + data.watchFile + data.pollChanges detects disk edits', async () => {
    const load = await rpc('data.loadSheet', { filePath: csvPath });
    assert.equal(load.error ?? null, null);
    assert.ok(Array.isArray(load.result.rows));
    assert.equal(load.result.rows.length, 2);
    assert.equal(load.result.rows[0].SKU, 'SKU-001');

    const watch = await rpc('data.watchFile', { filePath: csvPath });
    assert.equal(watch.error ?? null, null);

    const poll1 = await rpc('data.pollChanges', { filePath: csvPath });
    assert.equal(poll1.error ?? null, null);
    assert.equal(poll1.result.changed, false);

    // Mutate CSV on disk
    fs.appendFileSync(csvPath, 'SKU-003,Pallet Tag,5.00\n', 'utf8');
    const poll2 = await rpc('data.pollChanges', { filePath: csvPath });
    assert.equal(poll2.error ?? null, null);
    assert.equal(poll2.result.changed, true);

    await rpc('data.unwatchFile', { filePath: csvPath });
  });

  await test('4. print.preflight validates real template + data rows', async () => {
    const res = await rpc('print.preflight', {
      template: sampleTemplate,
      rows: [{ SKU: 'SKU-001', Name: 'Thermal Label Roll', Price: '12.50' }],
    });
    assert.equal(res.error ?? null, null);
    assert.equal(res.result.isSuccess, true);
  });

  await test('5. print.previewRaster renders real 300 DPI PNG + contract hashes', async () => {
    const res = await rpc('print.previewRaster', {
      template: sampleTemplate,
      row: { SKU: 'SKU-001', Name: 'Thermal Label Roll' },
      pageNumber: 1,
    });
    assert.equal(res.error ?? null, null);
    assert.ok(res.result.pngBase64 && res.result.pngBase64.length > 100);
    const pngBytes = Buffer.from(res.result.pngBase64, 'base64');
    // Verify PNG magic signature: 89 50 4E 47
    assert.equal(pngBytes[0], 0x89);
    assert.equal(pngBytes[1], 0x50);
    assert.equal(pngBytes[2], 0x4e);
    assert.equal(pngBytes[3], 0x47);
    assert.ok(res.result.pixelWidth > 0 && res.result.pixelHeight > 0);
    assert.ok(res.result.pngSha256 && res.result.pngByteLength > 0);
  });

  await test('6. history.query + unknown method error mapping (-32601)', async () => {
    const hist = await rpc('history.query', { page: 1, pageSize: 20 });
    assert.equal(hist.error ?? null, null);
    const list = hist.result.items ?? hist.result.entries;
    assert.ok(Array.isArray(list));

    const bad = await rpc('nonexistent.method');
    assert.ok(bad.error);
    assert.equal(bad.error.code, -32601);
  });

  await test('7. system.shutdown exits cleanly', async () => {
    const res = await rpc('system.shutdown');
    assert.equal(res.error ?? null, null);
  });

  console.log(`\nALL ${passed} REAL SIDECAR USE-CASE TESTS PASSED.`);
} finally {
  child.kill();
  fs.rmSync(tempDir, { recursive: true, force: true });
}
