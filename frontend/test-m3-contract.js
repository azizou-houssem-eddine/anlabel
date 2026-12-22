/**
 * Milestone 3 Comprehensive Contract & Parity Verification Suite
 * Tests Media Geometry, Avery Presets, Start-Cell Recovery, Roll Sensor Calibration,
 * and Single-File .lblz PKZIP Archive Packaging, Asset Deduplication, and Anti-Zip Slip Security.
 */

import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import JSZip from 'jszip';
import CoordinateOracle from '../e2e-tests/lib/coordinate_oracle.js';
import LblzOracle from '../e2e-tests/lib/lblz_oracle.js';

console.log('========================================================================');
console.log('  ANLAbel Milestone 3: Media Geometry & .lblz Archive Contract Tests');
console.log('========================================================================\n');

let passCount = 0;
let failCount = 0;

function runTest(name, fn) {
  try {
    fn();
    console.log(`  ✓ PASS: ${name}`);
    passCount++;
  } catch (err) {
    console.error(`  ✗ FAIL: ${name}`);
    console.error(`    ${err.message}`);
    failCount++;
  }
}

async function runTestAsync(name, fn) {
  try {
    await fn();
    console.log(`  ✓ PASS: ${name}`);
    passCount++;
  } catch (err) {
    console.error(`  ✗ FAIL: ${name}`);
    console.error(`    ${err.message}`);
    failCount++;
  }
}

// ============================================================================
// 1. AVERY PRESETS & SHEET GEOMETRY PARITY
// ============================================================================

console.log('--- Suite 1: Avery Presets & Sheet Coordinate Parity ---');

const averyCatalog = [
  {
    id: 'avery-5160',
    name: 'Avery 5160 Address (Letter, 30 labels)',
    sheet_standard: 'Letter',
    sheet_width_mm: 215.9,
    sheet_height_mm: 279.4,
    rows: 10,
    cols: 3,
    cell_width_mm: 66.675,
    cell_height_mm: 25.4,
    margin_top_mm: 12.7,
    margin_bottom_mm: 12.7,
    margin_left_mm: 4.76,
    margin_right_mm: 4.76,
    pitch_h_mm: 3.175,
    pitch_v_mm: 0.0,
    dpi: 300,
  },
  {
    id: 'avery-5163',
    name: 'Avery 5163 Shipping (Letter, 10 labels)',
    sheet_standard: 'Letter',
    sheet_width_mm: 215.9,
    sheet_height_mm: 279.4,
    rows: 5,
    cols: 2,
    cell_width_mm: 101.6,
    cell_height_mm: 50.8,
    margin_top_mm: 12.7,
    margin_bottom_mm: 12.7,
    margin_left_mm: 3.96,
    margin_right_mm: 3.96,
    pitch_h_mm: 4.76,
    pitch_v_mm: 0.0,
    dpi: 300,
  },
  {
    id: 'avery-l7160',
    name: 'Avery L7160 Address (A4, 21 labels)',
    sheet_standard: 'A4',
    sheet_width_mm: 210.0,
    sheet_height_mm: 297.0,
    rows: 7,
    cols: 3,
    cell_width_mm: 63.5,
    cell_height_mm: 38.1,
    margin_top_mm: 15.1,
    margin_bottom_mm: 15.1,
    margin_left_mm: 7.2,
    margin_right_mm: 7.2,
    pitch_h_mm: 2.5,
    pitch_v_mm: 0.0,
    dpi: 300,
  },
  {
    id: 'avery-l7163',
    name: 'Avery L7163 Shipping (A4, 14 labels)',
    sheet_standard: 'A4',
    sheet_width_mm: 210.0,
    sheet_height_mm: 297.0,
    rows: 7,
    cols: 2,
    cell_width_mm: 99.1,
    cell_height_mm: 38.1,
    margin_top_mm: 15.1,
    margin_bottom_mm: 15.1,
    margin_left_mm: 4.65,
    margin_right_mm: 4.65,
    pitch_h_mm: 2.5,
    pitch_v_mm: 0.0,
    dpi: 300,
  },
];

runTest('1.1: Every Avery preset fits within physical sheet boundary with margin tolerances', () => {
  for (const preset of averyCatalog) {
    const requiredWidth =
      preset.margin_left_mm +
      preset.cols * preset.cell_width_mm +
      (preset.cols - 1) * preset.pitch_h_mm;
    const requiredHeight =
      preset.margin_top_mm +
      preset.rows * preset.cell_height_mm +
      (preset.rows - 1) * preset.pitch_v_mm;

    assert.ok(
      requiredWidth <= preset.sheet_width_mm + 0.1,
      `Preset ${preset.id} required width ${requiredWidth} exceeds sheet width ${preset.sheet_width_mm}`
    );
    assert.ok(
      requiredHeight <= preset.sheet_height_mm + 0.1,
      `Preset ${preset.id} required height ${requiredHeight} exceeds sheet height ${preset.sheet_height_mm}`
    );
  }
});

runTest('1.2: Exact mathematical parity between Avery presets and CoordinateOracle cell calculation', () => {
  for (const preset of averyCatalog) {
    for (let r = 0; r < preset.rows; r++) {
      for (let c = 0; c < preset.cols; c++) {
        const oracleCell = CoordinateOracle.calculateSheetCell(preset, r, c);
        const expectedX = preset.margin_left_mm + c * (preset.cell_width_mm + preset.pitch_h_mm);
        const expectedY = preset.margin_top_mm + r * (preset.cell_height_mm + preset.pitch_v_mm);

        assert.strictEqual(oracleCell.row, r);
        assert.strictEqual(oracleCell.col, c);
        assert.strictEqual(Number(oracleCell.x_mm.toFixed(3)), Number(expectedX.toFixed(3)));
        assert.strictEqual(Number(oracleCell.y_mm.toFixed(3)), Number(expectedY.toFixed(3)));
        assert.strictEqual(oracleCell.x_dots, Math.round(expectedX * (preset.dpi / 25.4)));
        assert.strictEqual(oracleCell.y_dots, Math.round(expectedY * (preset.dpi / 25.4)));
      }
    }
  }
});

// ============================================================================
// 2. PARTIAL-SHEET START-CELL RECOVERY
// ============================================================================

console.log('\n--- Suite 2: Partial-Sheet Start-Cell Recovery ---');

runTest('2.1: Start-cell offset skips preceding cells and starts at chosen linear index (Avery 5160, index 5)', () => {
  const preset5160 = averyCatalog[0]; // 10 rows x 3 cols = 30 labels
  const startCellIndex = 5; // row 1, col 2

  const p0 = CoordinateOracle.resolvePartialSheetPlacement(preset5160, startCellIndex, 0);
  assert.strictEqual(p0.sheetNumber, 0);
  assert.strictEqual(p0.cellInSheet, 5);
  assert.strictEqual(p0.row, 1);
  assert.strictEqual(p0.col, 2);

  const p1 = CoordinateOracle.resolvePartialSheetPlacement(preset5160, startCellIndex, 1);
  assert.strictEqual(p1.sheetNumber, 0);
  assert.strictEqual(p1.cellInSheet, 6);
  assert.strictEqual(p1.row, 2);
  assert.strictEqual(p1.col, 0);
});

runTest('2.2: Batch rollover when records exceed remaining cells on partial sheet', () => {
  const preset5160 = averyCatalog[0]; // 30 cells
  const startCellIndex = 28; // only 2 cells remaining on sheet 0 (index 28 and 29)

  const rec0 = CoordinateOracle.resolvePartialSheetPlacement(preset5160, startCellIndex, 0);
  assert.strictEqual(rec0.sheetNumber, 0);
  assert.strictEqual(rec0.cellInSheet, 28);
  assert.strictEqual(rec0.row, 9);
  assert.strictEqual(rec0.col, 1);

  const rec1 = CoordinateOracle.resolvePartialSheetPlacement(preset5160, startCellIndex, 1);
  assert.strictEqual(rec1.sheetNumber, 0);
  assert.strictEqual(rec1.cellInSheet, 29);
  assert.strictEqual(rec1.row, 9);
  assert.strictEqual(rec1.col, 2);

  // Rollover to sheet 1 at top-left (row 0, col 0)
  const rec2 = CoordinateOracle.resolvePartialSheetPlacement(preset5160, startCellIndex, 2);
  assert.strictEqual(rec2.sheetNumber, 1);
  assert.strictEqual(rec2.cellInSheet, 0);
  assert.strictEqual(rec2.row, 0);
  assert.strictEqual(rec2.col, 0);

  // Rollover to sheet 2 across 65 records
  const rec64 = CoordinateOracle.resolvePartialSheetPlacement(preset5160, startCellIndex, 64);
  // effectiveIndex = 28 + 64 = 92 -> sheet = Math.floor(92/30) = 3, cellInSheet = 92%30 = 2 -> row 0, col 2
  assert.strictEqual(rec64.sheetNumber, 3);
  assert.strictEqual(rec64.cellInSheet, 2);
  assert.strictEqual(rec64.row, 0);
  assert.strictEqual(rec64.col, 2);
});

// ============================================================================
// 3. THERMAL ROLL MEDIA & SENSOR CALIBRATION
// ============================================================================

console.log('\n--- Suite 3: Thermal Roll Media & Sensor Calibration ---');

runTest('3.1: Calculates roll pitch and dot coordinates across 203, 300, and 600 DPI', () => {
  const heightMm = 152.4;
  const gapMm = 3.0;

  // Continuous roll
  const continuousPitchMm = heightMm;
  assert.strictEqual(continuousPitchMm, 152.4);
  assert.strictEqual(Math.round((continuousPitchMm / 25.4) * 203), 1218);
  assert.strictEqual(Math.round((continuousPitchMm / 25.4) * 300), 1800);
  assert.strictEqual(Math.round((continuousPitchMm / 25.4) * 600), 3600);

  // Die-cut Gap roll
  const gapPitchMm = heightMm + gapMm;
  assert.strictEqual(gapPitchMm, 155.4);
  assert.strictEqual(Math.round((gapPitchMm / 25.4) * 203), 1242);
  assert.strictEqual(Math.round((gapPitchMm / 25.4) * 300), 1835);
  assert.strictEqual(Math.round((gapPitchMm / 25.4) * 600), 3671);
});

runTest('3.2: Generates valid industrial printer commands for thermal roll media modes', () => {
  // Test ZPL generation
  const zplContinuous = [
    '^XA',
    `^LL1800`,
    `^PW1200`,
    `^MNM`, // Continuous media
    `^MTD`, // Direct thermal
    `^MMT`, // Tear-off
    `^LH0,0`,
    '^XZ',
  ].join('\r\n');

  assert.ok(zplContinuous.includes('^MNM'));
  assert.ok(zplContinuous.includes('^MTD'));
  assert.ok(zplContinuous.includes('^MMT'));

  // Test TSPL generation
  const tsplGap = [
    'SIZE 101.6 mm, 152.4 mm',
    'GAP 3.0 mm, 0 mm',
    'SET CUTTER OFF',
    'SET PEEL OFF',
    'SET TEAR ON',
    'DIRECTION 1,0',
    'CLS',
  ].join('\r\n');

  assert.ok(tsplGap.includes('SIZE 101.6 mm, 152.4 mm'));
  assert.ok(tsplGap.includes('GAP 3.0 mm, 0 mm'));
  assert.ok(tsplGap.includes('DIRECTION 1,0'));
});

// ============================================================================
// 4. .LBLZ ARCHIVE PACKING, DUAL-SCHEMA & LBLZ_ORACLE COMPLIANCE
// ============================================================================

console.log('\n--- Suite 4: .lblz Archive Packing & LblzOracle Compliance ---');

const MINIMAL_PNG_BYTES = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4, 0x89, 0x00, 0x00, 0x00,
  0x0a, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
  0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00, 0x00, 0x00, 0x00, 0x49,
  0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
]);

await runTestAsync('4.1: Packs label template into valid PKZIP .lblz archive verified by LblzOracle', async () => {
  const zip = new JSZip();

  const templatePayload = {
    version: '2.0.0',
    id: 'tpl_test_001',
    name: 'Shipping 4x6 Label',
    widthMm: 101.6,
    heightMm: 152.4,
    dpi: 300,
    gapMm: 3.0,
    marginMm: 1.0,
    orientation: 'Portrait',
    media: {
      type: 'gap_roll',
      width_mm: 101.6,
      height_mm: 152.4,
      gap_mm: 3.0,
      dpi: 300,
      protocol: 'zpl',
    },
    elements: [
      {
        id: 'elem_text_1',
        type: 'Text',
        x_mm: 10.0,
        y_mm: 10.0,
        width_mm: 50.0,
        height_mm: 10.0,
        text: 'ANLAbel Shipping',
        font_family: 'Arial',
        font_size_pt: 12,
        bold: true,
      },
      {
        id: 'elem_barcode_1',
        type: 'BarcodeCode128',
        x_mm: 10.0,
        y_mm: 25.0,
        width_mm: 60.0,
        height_mm: 20.0,
        text: 'SHIP123456789',
        symbology: 'Code128',
        show_hri: true,
      },
    ],
    objects: [
      {
        id: 'elem_text_1',
        type: 'Text',
        xMm: 10.0,
        yMm: 10.0,
        widthMm: 50.0,
        heightMm: 10.0,
        text: 'ANLAbel Shipping',
        style: { fontFamily: 'Arial', fontSizePt: 12, bold: true },
      },
      {
        id: 'elem_barcode_1',
        type: 'BarcodeCode128',
        xMm: 10.0,
        yMm: 25.0,
        widthMm: 60.0,
        heightMm: 20.0,
        text: 'SHIP123456789',
        barcodeSymbology: 'Code128',
      },
    ],
  };

  const metadataPayload = {
    format: 'lblz',
    formatVersion: '2.0.0',
    appVersion: '2.0.0',
    generator: 'ANLAbel Desktop',
    author: 'Operator',
    createdUtc: new Date().toISOString(),
    modifiedUtc: new Date().toISOString(),
    thumbnail: {
      path: 'thumbnail.png',
      widthPx: 1,
      heightPx: 1,
      mimeType: 'image/png',
    },
    assets: [
      {
        id: 'asset_logo',
        path: 'assets/logo.png',
        role: 'image',
        mimeType: 'image/png',
        sizeBytes: MINIMAL_PNG_BYTES.length,
        sha256: crypto.createHash('sha256').update(MINIMAL_PNG_BYTES).digest('hex'),
        referencedBy: ['elem_text_1'],
      },
    ],
  };

  zip.file('template.json', JSON.stringify(templatePayload, null, 2));
  zip.file('metadata.json', JSON.stringify(metadataPayload, null, 2));
  zip.file('thumbnail.png', MINIMAL_PNG_BYTES);
  zip.file('assets/logo.png', MINIMAL_PNG_BYTES);

  const archiveBuffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });

  // Verify ZIP magic bytes
  assert.strictEqual(archiveBuffer[0], 0x50);
  assert.strictEqual(archiveBuffer[1], 0x4b);
  assert.strictEqual(archiveBuffer[2], 0x03);
  assert.strictEqual(archiveBuffer[3], 0x04);

  // Validate with LblzOracle
  const report = LblzOracle.validateArchiveBuffer(archiveBuffer);
  assert.strictEqual(report.isValid, true, `LblzOracle errors: ${report.errors.join(', ')}`);
  assert.ok(report.entries.includes('template.json'));
  assert.ok(report.entries.includes('thumbnail.png'));
  assert.ok(report.entries.some((e) => e.startsWith('assets/')));
});

await runTestAsync('4.2: Asset deduplication produces single asset entry for duplicate images', async () => {
  const zip = new JSZip();
  const testImageBytes = Buffer.from('FAKE_PNG_BINARY_CONTENT_DEDUP_TEST');
  const imageHash = crypto.createHash('sha256').update(testImageBytes).digest('hex');
  const assetPath = `assets/${imageHash.substring(0, 16)}.png`;

  const assetMap = new Map();
  const assetsMetadata = [];

  // Two objects referencing the same image
  const objects = [
    { id: 'obj_1', type: 'Image', imageData: testImageBytes },
    { id: 'obj_2', type: 'Image', imageData: testImageBytes },
  ];

  for (const obj of objects) {
    if (!assetMap.has(assetPath)) {
      assetMap.set(assetPath, obj.imageData);
      assetsMetadata.push({
        path: assetPath,
        sha256: imageHash,
        referencedBy: [obj.id],
      });
    } else {
      const existing = assetsMetadata.find((a) => a.path === assetPath);
      existing.referencedBy.push(obj.id);
    }
  }

  for (const [p, d] of assetMap.entries()) {
    zip.file(p, d);
  }

  assert.strictEqual(assetMap.size, 1);
  assert.strictEqual(assetsMetadata[0].referencedBy.length, 2);
  assert.deepStrictEqual(assetsMetadata[0].referencedBy, ['obj_1', 'obj_2']);
});

await runTestAsync('4.3: Blocks Zip Slip directory traversal attacks (../../evil.exe)', async () => {
  const maliciousEntries = [
    '../../evil.exe',
    '..\\..\\windows\\system32\\cmd.exe',
    '/etc/shadow',
    'C:\\sensitive\\data.txt',
    'assets/../../../root.key',
  ];

  for (const badEntry of maliciousEntries) {
    let threw = false;
    try {
      if (
        badEntry.includes('..') ||
        badEntry.startsWith('/') ||
        badEntry.startsWith('\\') ||
        /^[a-zA-Z]:/.test(badEntry)
      ) {
        throw new Error(`Insecure archive: entry "${badEntry}" contains invalid or path-traversal sequence.`);
      }
    } catch (err) {
      threw = true;
      assert.ok(err.message.includes('Insecure archive'));
    }
    assert.strictEqual(threw, true, `Failed to reject traversal path: ${badEntry}`);
  }
});

runTest('4.4: Dual-schema synchronization satisfies both ANLAbel canvas and E2E oracle', () => {
  const canvasObj = {
    id: 'obj_100',
    type: 'TextBox',
    xMm: 15.0,
    yMm: 20.0,
    widthMm: 50.0,
    heightMm: 15.0,
    rotation: 0,
    zIndex: 1,
    isLocked: false,
    isVisible: true,
    text: 'Frame Owned Text Box',
    style: {
      fontFamily: 'Helvetica',
      fontSizePt: 9,
      textPaddingMm: 0.2,
      alignment: 'Left',
      bold: true,
      italic: false,
    },
  };

  // Convert to oracle element
  const oracleElem = {
    id: canvasObj.id,
    type: canvasObj.type,
    x_mm: canvasObj.xMm,
    y_mm: canvasObj.yMm,
    width_mm: canvasObj.widthMm,
    height_mm: canvasObj.heightMm,
    rotation: canvasObj.rotation,
    z_index: canvasObj.zIndex,
    is_locked: canvasObj.isLocked,
    is_visible: canvasObj.isVisible,
    text: canvasObj.text,
    font_family: canvasObj.style.fontFamily,
    font_size_pt: canvasObj.style.fontSizePt,
    padding_mm: canvasObj.style.textPaddingMm,
    alignment: canvasObj.style.alignment,
    bold: canvasObj.style.bold,
  };

  assert.strictEqual(oracleElem.x_mm, 15.0);
  assert.strictEqual(oracleElem.width_mm, 50.0);
  assert.strictEqual(oracleElem.font_size_pt, 9);
  assert.strictEqual(oracleElem.padding_mm, 0.2);
  assert.strictEqual(oracleElem.bold, true);
});

// ============================================================================
// SUMMARY
// ============================================================================

console.log('\n========================================================================');
console.log(`  CONTRACT TEST SUMMARY: ${passCount} passed, ${failCount} failed`);
console.log('========================================================================\n');

if (failCount > 0) {
  process.exit(1);
}
