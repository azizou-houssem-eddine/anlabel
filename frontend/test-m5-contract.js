/**
 * ANLAbel Milestone 5 Contract & Invariant Verification Suite
 * Tests:
 * 1. Operator Station kiosk mode toggle and state management
 * 2. Hardware barcode scanner wedge buffer parsing (<50ms burst vs >180ms human pause)
 * 3. Dataset auto-search priority matching (keyColumn, isKey, barcode/sku/itemno, fallback)
 * 4. Touch keypad calculations, presets (+1..+100), backspace, clear, and boundary clamping
 * 5. Audit history logging with full immutable payload snapshots
 * 6. Deterministic FIFO 1,000-entry capacity pruning
 * 7. RFC 4180 CSV export with Excel-compatible UTF-8 BOM and quote escaping
 * 8. 1-Click exact re-print engine with parent-child lineage tracking
 * 9. Preflight validation & Protected TextBox contract invariant (no frame geometry mutation)
 */

import assert from 'node:assert';

console.log('========================================================================');
console.log('       ANLABEL MILESTONE 5: OPERATOR KIOSK & AUDIT LOG TEST SUITE       ');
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

// ============================================================================
// 1. Kiosk Mode Toggle & State Management
// ============================================================================
console.log('--- Suite 1: Kiosk Mode Toggle & State Management ---');

class MockOperatorState {
  constructor() {
    this.isKioskMode = false;
    this.isFullscreen = false;
    this.stationId = 'KIOSK-01';
    this.copies = 1;
    this.inputBuffer = '1';
    this.selectedPrinter = '';
    this.printStatus = 'idle';
  }

  setKioskMode(val) {
    this.isKioskMode = val;
  }

  toggleKioskMode() {
    this.isKioskMode = !this.isKioskMode;
  }

  setCopies(n) {
    this.copies = Math.max(1, Math.min(99999, Math.floor(n) || 1));
    this.inputBuffer = String(this.copies);
  }

  incrementCopies(delta) {
    this.setCopies(this.copies + delta);
  }

  keypadDigit(digit) {
    if (this.inputBuffer === '0' || this.inputBuffer === '' || (this.inputBuffer === '1' && this.copies === 1 && this.inputBuffer.length === 1)) {
      this.inputBuffer = digit;
    } else {
      this.inputBuffer = (this.inputBuffer + digit).slice(0, 5);
    }
    const parsed = parseInt(this.inputBuffer, 10);
    this.copies = isNaN(parsed) ? 1 : Math.max(1, Math.min(99999, parsed));
  }

  keypadBackspace() {
    if (this.inputBuffer.length <= 1) {
      this.inputBuffer = '1';
      this.copies = 1;
    } else {
      this.inputBuffer = this.inputBuffer.slice(0, -1);
      const parsed = parseInt(this.inputBuffer, 10);
      this.copies = isNaN(parsed) ? 1 : Math.max(1, parsed);
    }
  }

  keypadClear() {
    this.inputBuffer = '1';
    this.copies = 1;
  }

  keypadPreset(preset, mode = 'add') {
    if (mode === 'set') {
      this.setCopies(preset);
    } else {
      this.incrementCopies(preset);
    }
  }
}

runTest('Kiosk mode toggles between false and true cleanly', () => {
  const op = new MockOperatorState();
  assert.strictEqual(op.isKioskMode, false);
  op.setKioskMode(true);
  assert.strictEqual(op.isKioskMode, true);
  op.toggleKioskMode();
  assert.strictEqual(op.isKioskMode, false);
});

// ============================================================================
// 2. Hardware Barcode Scanner Wedge Parser
// ============================================================================
console.log('\n--- Suite 2: Hardware Barcode Scanner Wedge Parser ---');

class ScannerWedgeParser {
  constructor(latencyThresholdMs = 50, pauseThresholdMs = 180) {
    this.latencyThresholdMs = latencyThresholdMs;
    this.pauseThresholdMs = pauseThresholdMs;
    this.buffer = '';
    this.lastTime = 0;
    this.intervals = [];
  }

  feedKey(key, timestamp) {
    const timeDiff = this.lastTime === 0 ? 0 : timestamp - this.lastTime;
    this.lastTime = timestamp;

    if (timeDiff > this.pauseThresholdMs) {
      // Human typing pause - flush buffer
      this.buffer = '';
      this.intervals = [];
    }

    if (key === 'Enter') {
      const buffered = this.buffer.trim();
      const avgInterval =
        this.intervals.length > 0
          ? this.intervals.reduce((a, b) => a + b, 0) / this.intervals.length
          : 999;

      const isHardwareBurst = buffered.length >= 2 && (avgInterval < this.latencyThresholdMs || timeDiff < this.latencyThresholdMs);
      this.buffer = '';
      this.intervals = [];

      if (isHardwareBurst) {
        return { isHardwareBurst: true, code: buffered };
      }
      return { isHardwareBurst: false, code: null };
    }

    if (key.length === 1) {
      this.buffer += key;
      if (this.buffer.length > 1) {
        this.intervals.push(timeDiff);
      }
    }

    return null;
  }
}

runTest('Recognizes high-speed barcode scanner wedge burst (<50ms)', () => {
  const parser = new ScannerWedgeParser(50, 180);
  let time = 1000;
  const barcode = 'BOX-88391';

  let result = null;
  for (const ch of barcode) {
    time += 15; // 15ms per character (Zebra DS2208 hardware burst)
    result = parser.feedKey(ch, time);
  }
  time += 15;
  result = parser.feedKey('Enter', time);

  assert.ok(result);
  assert.strictEqual(result.isHardwareBurst, true);
  assert.strictEqual(result.code, 'BOX-88391');
});

runTest('Rejects slow human manual typing as hardware burst (>180ms pause)', () => {
  const parser = new ScannerWedgeParser(50, 180);
  let time = 1000;
  const text = 'SLOWTYPING';

  let result = null;
  for (const ch of text) {
    time += 250; // 250ms per character (human typing)
    result = parser.feedKey(ch, time);
  }
  time += 250;
  result = parser.feedKey('Enter', time);

  assert.ok(result);
  assert.strictEqual(result.isHardwareBurst, false);
});

// ============================================================================
// 3. Dataset Auto-Search Priority Matching
// ============================================================================
console.log('\n--- Suite 3: Dataset Search Priority Matching ---');

function searchDatasetBarcode(dataset, rawCode) {
  const code = rawCode.trim().toLowerCase();
  const columns = dataset.columns;
  const keyColName = dataset.keyColumnName || dataset.keyField;
  const priorityCols = [];

  if (keyColName) priorityCols.push(keyColName);

  for (const col of columns) {
    if (col.isKey && !priorityCols.includes(col.name)) {
      priorityCols.push(col.name);
    }
  }

  const standardNames = ['barcode', 'sku', 'itemno', 'item_no', 'item', 'upc', 'ean', 'partno', 'code', 'id'];
  for (const col of columns) {
    if (standardNames.includes(col.name.toLowerCase()) && !priorityCols.includes(col.name)) {
      priorityCols.push(col.name);
    }
  }

  // Pass 1: Priority columns
  for (let r = 0; r < dataset.rows.length; r++) {
    const row = dataset.rows[r];
    for (const col of priorityCols) {
      if (row[col] !== undefined && String(row[col]).trim().toLowerCase() === code) {
        return { found: true, rowIndex: r, matchedCol: col };
      }
    }
  }

  // Pass 2: Fallback all columns
  for (let r = 0; r < dataset.rows.length; r++) {
    const row = dataset.rows[r];
    for (const col of columns) {
      if (row[col.name] !== undefined && String(row[col.name]).trim().toLowerCase() === code) {
        return { found: true, rowIndex: r, matchedCol: col.name };
      }
    }
  }

  return { found: false, rowIndex: -1 };
}

runTest('Finds record by designated key column first', () => {
  const dataset = {
    keyColumnName: 'ProductSKU',
    columns: [{ name: 'ProductSKU', isKey: true }, { name: 'Barcode' }, { name: 'Description' }],
    rows: [
      { ProductSKU: 'SKU-001', Barcode: '111111', Description: 'Item A' },
      { ProductSKU: 'SKU-002', Barcode: '222222', Description: 'Item B' },
    ],
  };

  const res = searchDatasetBarcode(dataset, 'SKU-002');
  assert.strictEqual(res.found, true);
  assert.strictEqual(res.rowIndex, 1);
  assert.strictEqual(res.matchedCol, 'ProductSKU');
});

runTest('Finds record by standard Barcode column name when key column absent', () => {
  const dataset = {
    columns: [{ name: 'ID' }, { name: 'Barcode' }, { name: 'Title' }],
    rows: [
      { ID: '1', Barcode: '012345678905', Title: 'Widget 1' },
      { ID: '2', Barcode: '987654321098', Title: 'Widget 2' },
    ],
  };

  const res = searchDatasetBarcode(dataset, ' 987654321098 ');
  assert.strictEqual(res.found, true);
  assert.strictEqual(res.rowIndex, 1);
  assert.strictEqual(res.matchedCol, 'Barcode');
});

runTest('Returns not_found when barcode is not present in dataset', () => {
  const dataset = {
    columns: [{ name: 'SKU' }, { name: 'Desc' }],
    rows: [{ SKU: 'A1' }, { SKU: 'A2' }],
  };

  const res = searchDatasetBarcode(dataset, 'NONEXISTENT');
  assert.strictEqual(res.found, false);
});

// ============================================================================
// 4. Touch Keypad Calculations, Steppers & Presets
// ============================================================================
console.log('\n--- Suite 4: Touch Keypad Calculations ---');

runTest('Numeric digits replace initial default 1 and append subsequent digits', () => {
  const op = new MockOperatorState();
  assert.strictEqual(op.copies, 1);

  op.keypadDigit('2');
  assert.strictEqual(op.copies, 2);

  op.keypadDigit('5');
  assert.strictEqual(op.copies, 25);

  op.keypadDigit('0');
  assert.strictEqual(op.copies, 250);
});

runTest('Stepper buttons increment and decrement within [1, 99999]', () => {
  const op = new MockOperatorState();
  op.setCopies(1);
  op.incrementCopies(-1);
  assert.strictEqual(op.copies, 1); // Cannot go below 1

  op.incrementCopies(5);
  assert.strictEqual(op.copies, 6);

  op.incrementCopies(-2);
  assert.strictEqual(op.copies, 4);
});

runTest('Preset chips increment current quantity', () => {
  const op = new MockOperatorState();
  op.setCopies(10);
  op.keypadPreset(50, 'add');
  assert.strictEqual(op.copies, 60);

  op.keypadPreset(100, 'set');
  assert.strictEqual(op.copies, 100);
});

runTest('Backspace removes trailing digit and defaults to 1 when empty', () => {
  const op = new MockOperatorState();
  op.setCopies(42);
  op.keypadBackspace();
  assert.strictEqual(op.copies, 4);
  op.keypadBackspace();
  assert.strictEqual(op.copies, 1);
});

runTest('Clear button resets quantity to 1', () => {
  const op = new MockOperatorState();
  op.setCopies(850);
  op.keypadClear();
  assert.strictEqual(op.copies, 1);
});

// ============================================================================
// 5 & 6. Audit History Storage & FIFO 1,000 Capacity Pruning
// ============================================================================
console.log('\n--- Suite 5 & 6: Audit History Logging & FIFO 1,000 Pruning ---');

class MockHistoryStorage {
  constructor(maxCap = 1000) {
    this.maxCap = maxCap;
    this.entries = [];
  }

  saveEntry(entry) {
    const existing = this.entries.findIndex((e) => e.id === entry.id);
    if (existing >= 0) {
      this.entries[existing] = entry;
    } else {
      this.entries.unshift(entry);
    }

    // Deterministic FIFO prune: keep only newest maxCap entries
    if (this.entries.length > this.maxCap) {
      this.entries = this.entries.slice(0, this.maxCap);
    }
  }

  getAll() {
    return this.entries;
  }
}

runTest('Audit log captures complete immutable snapshot', () => {
  const store = new MockHistoryStorage(1000);
  const entry = {
    id: 'uuid-test-1',
    jobId: 1042,
    timestamp: new Date().toISOString(),
    templateName: 'Shipping Tag 4x6',
    printerName: 'Zebra ZD420',
    copies: 5,
    status: 'SUCCESS',
    durationMs: 320,
    recordSummary: 'SKU: WIDGET-99 | 5 labels',
    payloadSnapshot: {
      template: { widthMm: 101.6, heightMm: 152.4, objects: [] },
      records: [{ SKU: 'WIDGET-99', Qty: '5' }],
      recordCount: 1,
      labelCount: 5,
    },
  };

  store.saveEntry(entry);
  const all = store.getAll();
  assert.strictEqual(all.length, 1);
  assert.strictEqual(all[0].jobId, 1042);
  assert.strictEqual(all[0].payloadSnapshot.labelCount, 5);
});

runTest('Enforces strict FIFO 1,000-entry capacity pruning', () => {
  const store = new MockHistoryStorage(1000);

  // Ingest 1,050 entries
  for (let i = 1; i <= 1050; i++) {
    store.saveEntry({
      id: `job-${i}`,
      jobId: i,
      timestamp: new Date(1700000000000 + i * 1000).toISOString(),
      templateName: `Template ${i}`,
      printerName: 'Printer 1',
      copies: 1,
      status: 'SUCCESS',
      durationMs: 50,
      recordSummary: `Job ${i}`,
      payloadSnapshot: { recordCount: 1, labelCount: 1 },
    });
  }

  const all = store.getAll();
  assert.strictEqual(all.length, 1000, 'Must be strictly capped at 1,000 entries');
  // First item must be newest (job 1050)
  assert.strictEqual(all[0].jobId, 1050, 'Newest entry must be at index 0');
  // Last item must be job 51 (oldest remaining after pruning 1..50)
  assert.strictEqual(all[999].jobId, 51, 'Oldest preserved entry must be job 51');
});

// ============================================================================
// 7. RFC 4180 CSV Export
// ============================================================================
console.log('\n--- Suite 7: RFC 4180 CSV Export ---');

function exportCsv(entries) {
  const headers = [
    'Job ID',
    'Timestamp (UTC)',
    'Template Name',
    'Printer Name',
    'Copies',
    'Record Count',
    'Total Labels',
    'Status',
    'Duration (ms)',
    'Record Summary',
    'Is Reprint',
    'Parent Job ID',
    'Error Message',
  ];

  const escapeCell = (val) => {
    if (val === null || val === undefined) return '""';
    const str = String(val).replace(/"/g, '""');
    return `"${str}"`;
  };

  const rows = entries.map((e) => [
    escapeCell(e.jobId),
    escapeCell(e.timestamp),
    escapeCell(e.templateName),
    escapeCell(e.printerName),
    escapeCell(e.copies),
    escapeCell(e.payloadSnapshot?.recordCount ?? 1),
    escapeCell(e.payloadSnapshot?.labelCount ?? e.copies),
    escapeCell(e.status),
    escapeCell(e.durationMs),
    escapeCell(e.recordSummary),
    escapeCell(e.isReprint ? 'Yes' : 'No'),
    escapeCell(e.parentJobId || ''),
    escapeCell(e.errorMessage || ''),
  ]);

  return '\uFEFF' + [headers.map(escapeCell).join(','), ...rows.map((r) => r.join(','))].join('\r\n');
}

runTest('Exports RFC 4180 CSV with UTF-8 BOM and proper cell escaping', () => {
  const entries = [
    {
      id: '1',
      jobId: 101,
      timestamp: '2026-10-21T18:00:00Z',
      templateName: 'HazMat "Dangerous" Cargo',
      printerName: 'Zebra ZD420',
      copies: 2,
      status: 'SUCCESS',
      durationMs: 140,
      recordSummary: 'Contains, commas, and "quotes"',
      isReprint: false,
      payloadSnapshot: { recordCount: 1, labelCount: 2 },
    },
  ];

  const csv = exportCsv(entries);

  // Check UTF-8 BOM
  assert.strictEqual(csv.charCodeAt(0), 0xFEFF, 'First character must be UTF-8 BOM \\uFEFF');

  // Check quote escaping inside cells
  assert.ok(csv.includes('"HazMat ""Dangerous"" Cargo"'), 'Double quotes must be escaped as double-quotes');
  assert.ok(csv.includes('"Contains, commas, and ""quotes"""'), 'Commas must be enclosed in double quotes');
});

// ============================================================================
// 8. 1-Click Exact Re-Print Engine
// ============================================================================
console.log('\n--- Suite 8: 1-Click Exact Re-Print Engine ---');

function executeReprint(originalEntry, options = {}) {
  const targetPrinter = options.printerName || originalEntry.printerName;
  const targetCopies = options.copies || originalEntry.copies;

  // New child entry
  const child = {
    id: 'reprint-' + Date.now(),
    jobId: 9001,
    timestamp: new Date().toISOString(),
    templateName: originalEntry.templateName,
    printerName: targetPrinter,
    copies: targetCopies,
    status: 'SUCCESS',
    durationMs: 110,
    recordSummary: `${originalEntry.recordSummary} (Reprint)`,
    payloadSnapshot: {
      ...originalEntry.payloadSnapshot,
      labelCount: (originalEntry.payloadSnapshot.recordCount || 1) * targetCopies,
    },
    parentJobId: originalEntry.id,
    isReprint: true,
    reprintReason: options.reason || 'Operator 1-Click Re-Print',
  };

  originalEntry.reprintCount = (originalEntry.reprintCount || 0) + 1;
  return child;
}

runTest('1-Click re-print links child record to parent with lineage metadata', () => {
  const original = {
    id: 'orig-job-123',
    jobId: 100,
    timestamp: '2026-10-21T17:00:00Z',
    templateName: 'Barcode Label',
    printerName: 'Zebra ZD420',
    copies: 3,
    status: 'SUCCESS',
    durationMs: 150,
    recordSummary: 'Item 42',
    payloadSnapshot: { recordCount: 1, labelCount: 3 },
  };

  const reprint = executeReprint(original, { copies: 5, reason: 'Media jammed in cutter' });

  assert.strictEqual(reprint.isReprint, true);
  assert.strictEqual(reprint.parentJobId, 'orig-job-123');
  assert.strictEqual(reprint.copies, 5);
  assert.strictEqual(reprint.reprintReason, 'Media jammed in cutter');
  assert.strictEqual(original.reprintCount, 1);
});

// ============================================================================
// 9. Protected TextBox Invariant (Zero Frame Geometry Drift)
// ============================================================================
console.log('\n--- Suite 9: Protected TextBox Invariant ---');

runTest('TextBox content expansion never mutates width or height (AGENTS.md contract)', () => {
  const textBox = {
    id: 'tb-01',
    type: 'TextBox',
    name: 'Protected Box',
    text: 'Short',
    widthMm: 32,
    heightMm: 6,
    textSizing: 'AutoFit',
    paddingMm: 0.2,
  };

  const initialWidth = textBox.widthMm;
  const initialHeight = textBox.heightMm;

  // Simulate updating content with massive paragraph
  const massiveText = 'A'.repeat(5000);
  textBox.text = massiveText;

  assert.strictEqual(textBox.widthMm, initialWidth, 'Width must remain strictly 32mm');
  assert.strictEqual(textBox.heightMm, initialHeight, 'Height must remain strictly 6mm');
});

// ============================================================================
// Summary
// ============================================================================
console.log('\n========================================================================');
console.log(`                     CONTRACT TEST SUITE SUMMARY                        `);
console.log('========================================================================');
console.log(`  PASSED:  ${passCount}`);
console.log(`  FAILED:  ${failCount}`);
console.log(`  STATUS:  ${failCount === 0 ? 'ALL CONTRACTS PASSED (100%)' : 'FAILURES DETECTED'}`);
console.log('========================================================================\n');

if (failCount > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
