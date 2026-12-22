/**
 * Real Runtime Behavioral & Fail-Closed Use-Case Tests for ANLAbel v2.0.0 Frontend
 * Directly imports and executes TypeScript application modules on Node 24+.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';

import { createPinRecord, verifyPinRecord } from '../src/operator/pinSecurity.ts';
import { packFontsIntoZip, loadEmbeddedFontsFromZip } from '../src/archive/fontEmbedder.ts';
import {
  packToLblzBlob,
  unpackLblzBlob,
  validateEntryPathSecurity,
} from '../src/archive/lblzPackage.ts';
import { PrintService } from '../src/printing/printService.ts';

const FRONTEND_ROOT = path.resolve(import.meta.dirname, '..');
const REPO_ROOT = path.resolve(FRONTEND_ROOT, '..');

const sampleTemplate = {
  id: 'tpl-real-test-1',
  name: 'Runtime Test Label',
  widthMm: 50,
  heightMm: 30,
  dpi: 203,
  gapMm: 2,
  marginMm: 1,
  objects: [
    {
      id: 'obj-1',
      type: 'Text',
      name: 'Title',
      text: 'ANLAbel 2.0',
      bindingExpression: '',
      xMm: 4,
      yMm: 4,
      widthMm: 40,
      heightMm: 8,
      rotation: 0,
      zIndex: 1,
      isLocked: false,
      isVisible: true,
    },
  ],
};

test('1. [Runtime] Supervisor PIN PBKDF2-SHA256 rejects short PINs, accepts exact PIN, rejects wrong PIN', async () => {
  await assert.rejects(() => createPinRecord('12'), /4 to 12 digits/);
  const record = await createPinRecord('48291');
  assert.equal(await verifyPinRecord('48291', record), true);
  assert.equal(await verifyPinRecord('48292', record), false);
});

test('2. [Runtime] .lblz pack -> unpack round-trip preserves template + thumbnail + rejects Zip Slip', async () => {
  const fakePng = new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])], {
    type: 'image/png',
  });
  const blob = await packToLblzBlob(sampleTemplate, fakePng);
  const buffer = await blob.arrayBuffer();
  const loaded = await unpackLblzBlob(buffer);

  assert.equal(loaded.archiveType, 'lblz');
  assert.equal(loaded.template.name, 'Runtime Test Label');
  assert.equal(loaded.template.widthMm, 50);
  assert.equal(loaded.template.objects.length, 1);
  assert.ok(loaded.thumbnailDataUrl?.startsWith('data:image/png;base64,'));

  assert.throws(() => validateEntryPathSecurity('../evil.txt'), /Insecure archive/);
  assert.throws(() => validateEntryPathSecurity('C:\\Windows\\system.ini'), /Insecure archive/);
});

test('3. [Runtime] Custom font embedding packs into fonts/ and unpacks via loadEmbeddedFontsFromZip', async () => {
  const zip = new JSZip();
  const paths = packFontsIntoZip(zip, [
    { familyName: 'IndustrialMono', fileName: 'IndustrialMono.ttf', data: new Uint8Array([0, 1, 0, 0]) },
  ]);
  assert.deepEqual(paths, ['fonts/IndustrialMono.ttf']);

  const loadedFamilies = await loadEmbeddedFontsFromZip(zip);
  assert.deepEqual(loadedFamilies, ['IndustrialMono']);
});

test('4. [Runtime] Legacy WPF .anlabel envelope unpacks via unpackLblzBlob', async () => {
  const legacyJson = JSON.stringify({
    format: 'anlabel',
    schemaVersion: '0.266',
    template: {
      id: 'legacy-wpf-001',
      name: 'WPF Warehouse Label',
      widthMm: 100,
      heightMm: 50,
      objects: [{ id: 't1', type: 'Text', name: 'Title', text: 'LOT-42', xMm: 5, yMm: 5, widthMm: 40, heightMm: 10 }],
    },
  });
  const bytes = new TextEncoder().encode(legacyJson);
  const loaded = await unpackLblzBlob(bytes);
  assert.equal(loaded.archiveType, 'anlabel');
  assert.equal(loaded.template.name, 'WPF Warehouse Label');
  assert.equal(loaded.template.widthMm, 100);
});

test('5. [Runtime Fail-Closed] Desktop PrintService rejects on sidecar failure and NEVER returns mocks or SpoolAccepted', async () => {
  const prevWindow = globalThis.window;
  globalThis.window = {
    __TAURI_INTERNALS__: {
      invoke: async () => {
        throw new Error('Injected sidecar crash');
      },
    },
  };

  try {
    const svc = new PrintService();

    // 5a. discoverPrinters must reject (never fall back to MOCK_BROWSER_PRINTERS)
    await assert.rejects(() => svc.discoverPrinters(), /Injected sidecar crash/);

    // 5b. validatePreflight must return blocking failure (never pass via client fallback)
    const preflight = await svc.validatePreflight(sampleTemplate, [{ Title: 'Row 1' }], 'Zebra-1');
    assert.equal(preflight.isSuccess, false);
    assert.ok(preflight.issues.some((i) => i.isBlocking && i.message.includes('Injected sidecar crash')));

    // 5c. executePrint must return outcome === 'Failed' (never 'SpoolAccepted')
    const execRes = await svc.executePrint({
      template: sampleTemplate,
      rows: [{ Title: 'Row 1' }],
      printerName: 'Zebra-1',
      copies: 1,
      skipAuditLogging: true,
    });
    assert.equal(execRes.outcome, 'Failed');
    assert.ok(execRes.errorMessage?.includes('Injected sidecar crash'));

    // 5d. triggerBrowserPrintDialog must throw in desktop mode
    await assert.rejects(
      () => svc.triggerBrowserPrintDialog(sampleTemplate, []),
      /disabled in desktop mode/
    );
  } finally {
    globalThis.window = prevWindow;
  }
});

test('6. [Contract] Version 2.0.0 synced & zero raw TSPL/socket/get_system_printers calls remain', () => {
  const rootPkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8'));
  const fePkg = JSON.parse(fs.readFileSync(path.join(FRONTEND_ROOT, 'package.json'), 'utf8'));
  const tauriConf = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'src-tauri', 'tauri.conf.json'), 'utf8'));
  const cargoToml = fs.readFileSync(path.join(REPO_ROOT, 'src-tauri', 'Cargo.toml'), 'utf8');
  const appSrc = fs.readFileSync(path.join(FRONTEND_ROOT, 'src', 'App.tsx'), 'utf8');

  assert.equal(rootPkg.version, '2.0.0');
  assert.equal(fePkg.version, '2.0.0');
  assert.equal(tauriConf.version, '2.0.0');
  assert.ok(cargoToml.includes('version = "2.0.0"'));
  assert.ok(!appSrc.includes('print_raw_spool'));
  assert.ok(!appSrc.includes('print_raw_socket'));
  assert.ok(!appSrc.includes('get_system_printers'));
});
