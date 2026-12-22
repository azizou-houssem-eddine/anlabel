/**
 * Challenger M3-2 Empirical Adversarial Test Suite
 * Tests Security (Anti-Zip Slip), Corruption Resistance, and Dual-Schema Round-Tripping.
 */

import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import JSZip from 'jszip';
import {
  packToLblzBlob,
  unpackLblzBlob,
  validateEntryPathSecurity,
  mapObjectToOracleElement,
  mapOracleElementToObject,
  MINIMAL_PNG_BYTES,
} from './src/archive/lblzPackage.js';
import LblzOracle from '../e2e-tests/lib/lblz_oracle.js';
import type { LabelTemplate } from './src/canvas/types.js';

console.log('========================================================================');
console.log('  CHALLENGER M3-2: ADVERSARIAL VERIFICATION HARNESS');
console.log('========================================================================\n');

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;
const failureDetails: string[] = [];

async function challenge(name: string, fn: () => Promise<void> | void) {
  totalTests++;
  try {
    await fn();
    console.log(`  ✓ PASS: ${name}`);
    passedTests++;
  } catch (err: any) {
    console.error(`  ✗ FAIL: ${name}`);
    console.error(`    Error: ${err.message}`);
    failureDetails.push(`${name} -> ${err.message}`);
    failedTests++;
  }
}

// ============================================================================
// SUITE 1: SECURITY & ANTI-ZIP SLIP TRAVERSAL
// ============================================================================
console.log('--- SUITE 1: Security & Anti-Zip Slip Traversal Defense ---');

const traversalPaths = [
  '../../evil.bat',
  'sub/../../file.txt',
  '\\windows\\win.ini',
  '/etc/passwd',
  'C:\\windows\\win.ini',
  'D:\\data\\secret.key',
  'assets/../../escaped.png',
  '..\\..\\windows\\system32\\calc.exe',
  '/var/log/syslog',
  '\\\\unc-server\\share\\exploit.dll',
];

for (const maliciousPath of traversalPaths) {
  await challenge(`1.1: Direct validateEntryPathSecurity rejects "${maliciousPath}"`, () => {
    let threw = false;
    try {
      validateEntryPathSecurity(maliciousPath);
    } catch (err: any) {
      threw = true;
      assert.ok(
        err.message.includes('Insecure archive') || err.message.includes('path-traversal'),
        `Unexpected error message: ${err.message}`
      );
    }
    assert.strictEqual(threw, true, `validateEntryPathSecurity failed to reject: ${maliciousPath}`);
  });
}

for (const maliciousPath of traversalPaths) {
  await challenge(`1.2: unpackLblzBlob unconditionally rejects mock zip containing "${maliciousPath}"`, async () => {
    const zip = new JSZip();
    zip.file('template.json', JSON.stringify({ version: '2.0.0', objects: [] }));
    zip.file(maliciousPath, 'MALICIOUS_PAYLOAD');

    const zipBuffer = await zip.generateAsync({ type: 'nodebuffer' });
    let threw = false;
    try {
      await unpackLblzBlob(zipBuffer);
    } catch (err: any) {
      threw = true;
      assert.ok(
        err.message.includes('Insecure archive') || err.message.includes('path-traversal'),
        `Error did not mention path traversal: ${err.message}`
      );
    }
    assert.strictEqual(threw, true, `unpackLblzBlob failed to reject zip entry: ${maliciousPath}`);
  });
}

await challenge('1.3: unpackLblzBlob rejects malicious imageAssetPath in template.json', async () => {
  const zip = new JSZip();
  const templateWithBadAsset = {
    version: '2.0.0',
    objects: [
      {
        id: 'obj_malicious',
        type: 'Image',
        imageAssetPath: '../../etc/passwd',
      },
    ],
  };
  zip.file('template.json', JSON.stringify(templateWithBadAsset));
  const zipBuffer = await zip.generateAsync({ type: 'nodebuffer' });

  let threw = false;
  try {
    await unpackLblzBlob(zipBuffer);
  } catch (err: any) {
    threw = true;
    assert.ok(
      err.message.includes('Insecure archive') || err.message.includes('path-traversal'),
      `Expected traversal error, got: ${err.message}`
    );
  }
  assert.strictEqual(threw, true, 'unpackLblzBlob failed to reject malicious imageAssetPath');
});

// ============================================================================
// SUITE 2: CORRUPTION RESISTANCE
// ============================================================================
console.log('\n--- SUITE 2: Corruption Resistance & Graceful Error Handling ---');

await challenge('2.1: Rejects truncated zip buffer without hanging or unhandled rejection', async () => {
  // First 8 bytes of ZIP header without payload or central directory
  const truncatedZip = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x00, 0x00, 0x00, 0x00]);
  let threw = false;
  try {
    await unpackLblzBlob(truncatedZip);
  } catch (err: any) {
    threw = true;
    assert.ok(
      err.message.includes('Failed to parse ZIP archive') ||
      err.message.includes('end of data') ||
      err.message.includes('ZIP')
    );
  }
  assert.strictEqual(threw, true, 'Did not reject truncated zip buffer');
});

await challenge('2.2: Rejects empty buffer (0 bytes) without unhandled rejection', async () => {
  const emptyBuf = Buffer.alloc(0);
  let threw = false;
  try {
    await unpackLblzBlob(emptyBuf);
  } catch (err: any) {
    threw = true;
    // Empty buffer is not zip, attempts legacy JSON, throws SyntaxError cleanly
    assert.ok(err instanceof SyntaxError || err.message.includes('JSON') || err.message.includes('Unexpected'));
  }
  assert.strictEqual(threw, true, 'Did not reject empty buffer');
});

await challenge('2.3: Rejects random binary non-zip payload (garbage bytes)', async () => {
  const garbage = crypto.randomBytes(512);
  // Ensure it doesn't accidentally start with PK\x03\x04
  garbage[0] = 0x00;
  let threw = false;
  try {
    await unpackLblzBlob(garbage);
  } catch (err: any) {
    threw = true;
    assert.ok(err instanceof SyntaxError || err.message.includes('JSON') || err.message.includes('Unexpected'));
  }
  assert.strictEqual(threw, true, 'Did not reject garbage payload');
});

await challenge('2.4: Rejects valid zip missing mandatory template.json', async () => {
  const zip = new JSZip();
  zip.file('thumbnail.png', MINIMAL_PNG_BYTES);
  zip.file('readme.txt', 'This archive is missing template.json');
  const buffer = await zip.generateAsync({ type: 'nodebuffer' });

  let threw = false;
  try {
    await unpackLblzBlob(buffer);
  } catch (err: any) {
    threw = true;
    assert.ok(
      err.message.includes("missing mandatory 'template.json'"),
      `Expected missing template.json message, got: ${err.message}`
    );
  }
  assert.strictEqual(threw, true, 'Did not reject zip missing template.json');
});

await challenge('2.5: Rejects valid zip with malformed template.json (syntax error)', async () => {
  const zip = new JSZip();
  zip.file('template.json', '{ "name": "Unclosed JSON, missing braces');
  const buffer = await zip.generateAsync({ type: 'nodebuffer' });

  let threw = false;
  try {
    await unpackLblzBlob(buffer);
  } catch (err: any) {
    threw = true;
    assert.ok(
      err.message.includes('Malformed template.json'),
      `Expected Malformed template.json message, got: ${err.message}`
    );
  }
  assert.strictEqual(threw, true, 'Did not reject malformed template.json');
});

await challenge('2.6: Handles template.json with empty object or missing fields gracefully', async () => {
  const zip = new JSZip();
  zip.file('template.json', '{}');
  const buffer = await zip.generateAsync({ type: 'nodebuffer' });

  const result = await unpackLblzBlob(buffer);
  assert.ok(result.template, 'Template should be created even with empty template.json');
  assert.strictEqual(result.archiveType, 'lblz');
  assert.strictEqual(result.template.widthMm, 100); // defaults applied
  assert.strictEqual(result.template.heightMm, 50);
  assert.deepStrictEqual(result.template.objects, []);
});

// ============================================================================
// SUITE 3: DUAL-SCHEMA ROUND-TRIP & SYNCHRONIZATION
// ============================================================================
console.log('\n--- SUITE 3: Dual-Schema Round-Trip & Synchronization ---');

await challenge('3.1: Packs template with objects, produces valid synchronized elements & media for LblzOracle', async () => {
  const testTemplate: LabelTemplate = {
    id: 'tpl_challenger_001',
    name: 'Full Schema Test Label',
    widthMm: 75.0,
    heightMm: 50.0,
    dpi: 300,
    gapMm: 2.0,
    marginMm: 1.0,
    orientation: 'Portrait',
    guides: [],
    printerProfile: { printMethod: 'PrinterNative' } as any,
    databaseConfig: {} as any,
    objects: [
      {
        id: 'txt_01',
        type: 'Text',
        name: 'Header',
        xMm: 5.0,
        yMm: 5.0,
        widthMm: 40.0,
        heightMm: 8.0,
        rotation: 0,
        zIndex: 0,
        isLocked: false,
        isVisible: true,
        text: 'Adversarial Challenger',
        style: {
          fontFamily: 'Arial',
          fontSizePt: 14,
          bold: true,
          alignment: 'Center',
        } as any,
      } as any,
      {
        id: 'bc_01',
        type: 'BarcodeCode128',
        name: 'Barcode',
        xMm: 5.0,
        yMm: 18.0,
        widthMm: 60.0,
        heightMm: 20.0,
        rotation: 0,
        zIndex: 1,
        isLocked: false,
        isVisible: true,
        text: 'ADV-123456',
        barcodeSymbology: 'Code128',
        barcodeHriPlacement: 'Below',
        style: {} as any,
      } as any,
      {
        id: 'img_01',
        type: 'Image',
        name: 'Logo',
        xMm: 50.0,
        yMm: 5.0,
        widthMm: 15.0,
        heightMm: 15.0,
        rotation: 0,
        zIndex: 2,
        isLocked: false,
        isVisible: true,
        imageDataBase64: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
        style: {} as any,
      } as any,
    ],
  };

  // Pack to Lblz Blob
  const blob = await packToLblzBlob(testTemplate);
  const arrayBuffer = await blob.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  // Validate buffer with LblzOracle (ensures strict compliance)
  const oracleReport = LblzOracle.validateArchiveBuffer(buffer);
  assert.strictEqual(oracleReport.isValid, true, `Oracle validation errors: ${oracleReport.errors.join(', ')}`);

  // Unpack and verify unpacked template
  const unpacked = await unpackLblzBlob(buffer);
  assert.strictEqual(unpacked.archiveType, 'lblz');
  assert.strictEqual(unpacked.template.id, testTemplate.id);
  assert.strictEqual(unpacked.template.widthMm, testTemplate.widthMm);
  assert.strictEqual(unpacked.template.heightMm, testTemplate.heightMm);
  assert.strictEqual(unpacked.template.objects.length, 3);

  // Verify text object properties preserved
  const txtObj = unpacked.template.objects.find((o) => o.id === 'txt_01');
  assert.ok(txtObj, 'txt_01 not found');
  assert.strictEqual(txtObj.text, 'Adversarial Challenger');
  assert.strictEqual(txtObj.style.fontSizePt, 14);
  assert.strictEqual(txtObj.style.bold, true);

  // Verify barcode object properties preserved
  const bcObj = unpacked.template.objects.find((o) => o.id === 'bc_01');
  assert.ok(bcObj, 'bc_01 not found');
  assert.strictEqual(bcObj.text, 'ADV-123456');
  assert.strictEqual(bcObj.barcodeSymbology, 'Code128');

  // Verify image asset rehydration from zip
  const imgObj = unpacked.template.objects.find((o) => o.id === 'img_01');
  assert.ok(imgObj, 'img_01 not found');
  assert.ok(imgObj.imageDataBase64.startsWith('data:image/png;base64,'), 'Image asset was not rehydrated');
});

// Test unpacking all real-world E2E fixtures authored with legacy elements & media
const fixturesDir = path.resolve('..', 'e2e-tests', 'fixtures', 'sample_templates');
const fixtureFiles = [
  'shipping_4x6_zpl.lblz',
  'avery_sheet_price_tag.lblz',
  'chemical_ghs_tspl.lblz',
  'electronics_smt_reel.lblz',
];

for (const fixtureName of fixtureFiles) {
  await challenge(`3.2: Unpacks real-world E2E fixture "${fixtureName}" (elements -> objects conversion)`, async () => {
    const fixturePath = path.join(fixturesDir, fixtureName);
    assert.ok(fs.existsSync(fixturePath), `Fixture file missing: ${fixturePath}`);

    const buffer = fs.readFileSync(fixturePath);
    const result = await unpackLblzBlob(buffer);

    assert.strictEqual(result.archiveType, 'lblz');
    assert.ok(result.template, 'Template missing');
    assert.ok(result.template.widthMm > 0, 'Invalid widthMm');
    assert.ok(result.template.heightMm > 0, 'Invalid heightMm');
    assert.ok(Array.isArray(result.template.objects), 'Objects is not an array');
    assert.ok(result.template.objects.length > 0, 'No objects mapped from elements');

    // Verify mapped objects have valid dimensions and types
    for (const obj of result.template.objects) {
      assert.ok(obj.id, `Object missing id in ${fixtureName}`);
      assert.ok(obj.type, `Object missing type in ${fixtureName}`);
      assert.ok(typeof obj.xMm === 'number', `xMm not a number`);
      assert.ok(typeof obj.yMm === 'number', `yMm not a number`);
      assert.ok(obj.widthMm > 0, `widthMm not positive`);
      assert.ok(obj.heightMm > 0, `heightMm not positive`);
      assert.ok(obj.style, `Object missing style`);
    }
  });
}

// ============================================================================
// SUMMARY
// ============================================================================
console.log('\n========================================================================');
console.log(`  CHALLENGER M3-2 SUMMARY: ${passedTests}/${totalTests} PASSED, ${failedTests} FAILED`);
console.log('========================================================================\n');

if (failedTests > 0) {
  console.error('FAILURES:');
  for (const f of failureDetails) {
    console.error(`  - ${f}`);
  }
  process.exit(1);
} else {
  console.log('ALL ADVERSARIAL CHALLENGES PASSED EMPIRICALLY!');
  process.exit(0);
}
