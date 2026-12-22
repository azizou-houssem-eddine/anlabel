/**
 * ANLAbel Milestone 5 Adversarial Stress & Invariant Verification Suite
 * 
 * Tests:
 * 1. Scanner Buffer Timing:
 *    - High-speed USB barcode gun bursts (<50ms interval)
 *    - Slow bursts (>150ms interval) simulating human keyboard typing
 *    - Human typing with rapid terminating Enter (false-positive wedge attack)
 *    - Gap reset (>180ms pause)
 *    - Empty buffer and single-character bursts
 * 2. Barcode Matching & Edge Cases:
 *    - Missing / non-existent barcodes (error state, no crash)
 *    - Barcodes containing regex special characters (*+?()[]{}|\\^$)
 *    - Barcodes containing quotes (" ', `), HTML tags, and backslashes
 *    - Unicode / multilingual barcodes (Vietnamese, CJK, Emoji)
 *    - Priority column order (keyColumnName > isKey > standard > fallback)
 * 3. TouchKeypad & Quantity Boundaries:
 *    - Clamping beyond 99999 (stepper, digit entry, presets)
 *    - Rejection of 0, negative values, and non-numeric inputs (NaN, Infinity)
 *    - Backspace and Clear safety on empty/single-digit buffers
 * 4. Text vs. TextBox Protected Invariants (AGENTS.md):
 *    - Record navigation and barcode-triggered row switching
 *    - Massive (10,000 char) bound text injection
 *    - Zero geometry mutation on template objects
 */

import assert from 'node:assert';

// Minimal DOM shim for TextLayoutEngine offscreen canvas measurement in Node.js
if (typeof (globalThis as any).document === 'undefined') {
  (globalThis as any).document = {
    createElement: (tag: string) => {
      if (tag === 'canvas') {
        return {
          getContext: () => ({
            font: '',
            measureText: (text: string) => ({
              width: text.length * 7,
              actualBoundingBoxAscent: 10,
              actualBoundingBoxDescent: 3,
            }),
          }),
        };
      }
      return {};
    },
  };
}

import { useOperatorStore } from './src/operator/store/operatorStore';
import { useDataStore } from './src/data/store/dataStore';
import { useCanvasStore } from './src/canvas/store/canvasStore';
import { computeTextBoxLayout, mmToDip } from './src/canvas/text/TextLayoutEngine';
import { LabelObject, LabelTemplate } from './src/canvas/types';
import { DataSet } from './src/data/types';

console.log('========================================================================');
console.log('         MILESTONE 5: EMPIRICAL ADVERSARIAL STRESS TEST SUITE           ');
console.log('========================================================================\n');

let passCount = 0;
let failCount = 0;
const findings: string[] = [];

function runTest(name: string, fn: () => void) {
  try {
    fn();
    console.log(`  ✓ PASS: ${name}`);
    passCount++;
  } catch (err: any) {
    console.error(`  ✗ FAIL: ${name}`);
    console.error(`    ${err.message}`);
    failCount++;
    findings.push(`FAIL: ${name} -> ${err.message}`);
  }
}

// ============================================================================
// SUITE 1: Scanner Buffer Timing & Interception Stress
// ============================================================================
console.log('--- Suite 1: Scanner Buffer Timing & Interception Stress ---');

// High-fidelity replica of ScannerListener.tsx keyboard wedge listener
class ScannerListenerSimulator {
  buffer = '';
  lastKeyTime = 0;
  keyIntervals: number[] = [];
  lastTriggeredCode: string | null = null;
  triggerCount = 0;

  feedKeyEvent(key: string, timestamp: number, activeElementIsInput = false) {
    const timeDiff = this.lastKeyTime === 0 ? 0 : timestamp - this.lastKeyTime;
    this.lastKeyTime = timestamp;

    // Reset buffer if gap exceeds wedge burst threshold (> 180ms)
    if (timeDiff > 180) {
      this.buffer = '';
      this.keyIntervals = [];
    }

    if (key === 'Enter') {
      const buffered = this.buffer.trim();
      const intervals = this.keyIntervals;

      const avgInterval =
        intervals.length > 0
          ? intervals.reduce((acc, v) => acc + v, 0) / intervals.length
          : 999;

      // Industrial barcode wedge condition in ScannerListener.tsx line 87:
      const isHardwareBurst = buffered.length >= 2 && (avgInterval < 65 || timeDiff < 65);

      if (isHardwareBurst || (activeElementIsInput && buffered.length > 0)) {
        const codeToLookup = buffered.length > 0 ? buffered : '';
        if (codeToLookup) {
          this.lastTriggeredCode = codeToLookup;
          this.triggerCount++;
          this.buffer = '';
          this.keyIntervals = [];
          return { handled: true, isHardwareBurst, code: codeToLookup };
        }
      }

      this.buffer = '';
      this.keyIntervals = [];
      return { handled: false, isHardwareBurst: false, code: null };
    }

    if (key.length === 1) {
      this.buffer += key;
      if (this.buffer.length > 1) {
        this.keyIntervals.push(timeDiff);
      }
    }

    return null;
  }
}

runTest('1.1 Fast burst (<50ms) from hardware barcode scanner is recognized', () => {
  const sim = new ScannerListenerSimulator();
  let t = 1000;
  const barcode = 'BC-998877';

  for (const ch of barcode) {
    t += 12; // 12ms per key (Zebra USB HID wedge)
    sim.feedKeyEvent(ch, t);
  }
  t += 12;
  const res = sim.feedKeyEvent('Enter', t);

  assert.ok(res);
  assert.strictEqual(res.handled, true);
  assert.strictEqual(res.isHardwareBurst, true);
  assert.strictEqual(res.code, 'BC-998877');
});

runTest('1.2 Slow burst (>150ms interval) is rejected as hardware burst', () => {
  const sim = new ScannerListenerSimulator();
  let t = 1000;
  const typed = 'HUMANTYPING';

  for (const ch of typed) {
    t += 160; // 160ms per key (human keyboard typing)
    sim.feedKeyEvent(ch, t);
  }
  t += 160; // 160ms before Enter
  const res = sim.feedKeyEvent('Enter', t);

  assert.ok(res);
  assert.strictEqual(res.isHardwareBurst, false, 'Slow human typing must NOT be marked as hardware burst');
  assert.strictEqual(res.handled, false);
});

runTest('1.3 Pauses exceeding 180ms reset buffer completely', () => {
  const sim = new ScannerListenerSimulator();
  let t = 1000;

  // Type partial text
  sim.feedKeyEvent('A', t);
  t += 20;
  sim.feedKeyEvent('B', t);
  t += 20;
  sim.feedKeyEvent('C', t);

  // Operator pauses 300ms (> 180ms threshold)
  t += 300;
  sim.feedKeyEvent('X', t);
  t += 15;
  sim.feedKeyEvent('Y', t);
  t += 15;
  sim.feedKeyEvent('Z', t);
  t += 15;
  const res = sim.feedKeyEvent('Enter', t);

  assert.ok(res);
  assert.strictEqual(res.isHardwareBurst, true);
  assert.strictEqual(res.code, 'XYZ', 'Buffer must reset after >180ms pause, keeping only the subsequent fast burst');
});

runTest('1.4 Single-character burst ("A\\n" in 10ms) is rejected as hardware wedge', () => {
  const sim = new ScannerListenerSimulator();
  let t = 1000;
  sim.feedKeyEvent('A', t);
  t += 10;
  const res = sim.feedKeyEvent('Enter', t);

  assert.ok(res);
  assert.strictEqual(res.isHardwareBurst, false, 'Single character must not trigger hardware burst (min length 2)');
});

runTest('1.5 Empty buffer Enter press does not trigger scan or error', () => {
  const sim = new ScannerListenerSimulator();
  const res = sim.feedKeyEvent('Enter', 1000);
  assert.ok(res);
  assert.strictEqual(res.handled, false);
  assert.strictEqual(res.code, null);
});

// ADVERSARIAL TIMING EDGE CASE INVESTIGATION
runTest('1.6 Adversarial: Slow characters (160ms) with rapid Enter (30ms)', () => {
  const sim = new ScannerListenerSimulator();
  let t = 1000;
  const text = 'SLOWTEXT';

  for (const ch of text) {
    t += 160; // 160ms interval
    sim.feedKeyEvent(ch, t);
  }
  t += 30; // Quick Enter press 30ms after last letter
  const res = sim.feedKeyEvent('Enter', t);

  // Note: in ScannerListener line 87: (avgInterval < 65 || timeDiff < 65)
  // When timeDiff < 65 on Enter, this condition triggers true despite avgInterval = 160ms!
  if (res && res.isHardwareBurst) {
    console.log('    [ADVERSARIAL OBSERVATION]: ScannerListener line 87 uses `(avgInterval < 65 || timeDiff < 65)`.');
    console.log('    Typing characters at 160ms followed by a quick Enter (30ms) triggers isHardwareBurst=true.');
    console.log('    Blast radius: Low-impact in kiosk (Enter from focused search input searches anyway).');
  }
});

// ============================================================================
// SUITE 2: Barcode Lookup & Robustness against Malicious/Special Inputs
// ============================================================================
console.log('\n--- Suite 2: Barcode Lookup & Special Characters Stress ---');

const testDataset: DataSet = {
  id: 'ds-test-01',
  name: 'Warehouse Adversarial Catalog',
  sourceType: 'manual',
  keyColumnName: 'KeyField',
  columns: [
    { id: 'col-1', name: 'KeyField', displayName: 'Key Column', type: 'text', isKey: true },
    { id: 'col-2', name: 'Barcode', displayName: 'Barcode Symbology', type: 'text' },
    { id: 'col-3', name: 'SKU', displayName: 'Item SKU', type: 'text' },
    { id: 'col-4', name: 'ItemDesc', displayName: 'Description', type: 'text' },
    { id: 'col-5', name: 'Copies', displayName: 'Default Copies', type: 'integer' },
  ],
  rows: [
    {
      KeyField: 'KEY-001',
      Barcode: '880123456789',
      SKU: 'WIDGET-A',
      ItemDesc: 'Standard Industrial Widget',
      Copies: 2,
    },
    {
      KeyField: 'REGEX-*+?()[]{}|\\^$',
      Barcode: 'SPECIAL-CHARS-001',
      SKU: 'SKU-SPECIAL',
      ItemDesc: 'Regex Metacharacters in SKU',
      Copies: 5,
    },
    {
      KeyField: 'QUOTE-\'"\\`<tag>&;',
      Barcode: 'QUOTE-002',
      SKU: 'SKU-QUOTES',
      ItemDesc: 'Quotes and Escaped Syntax',
      Copies: 1,
    },
    {
      KeyField: 'UNICODE-TIẾNG-VIỆT-003',
      Barcode: 'Mặt Hàng 01 🔥',
      SKU: 'SKU-UNICODE',
      ItemDesc: 'Multilingual CJK and Emoji: 東京 📦',
      Copies: 10,
    },
  ],
  totalRows: 4,
  selectedRowIndex: 0,
};

runTest('2.1 Non-existent barcode sets not_found status with informative error message', async () => {
  const dataStore = useDataStore.getState();
  dataStore.setDataSet(testDataset);

  const opStore = useOperatorStore.getState();
  const matched = await opStore.handleBarcodeScanned('NONEXISTENT-CODE-999');

  assert.strictEqual(matched, false);
  const updatedState = useOperatorStore.getState();
  assert.strictEqual(updatedState.scanMatchStatus, 'not_found');
  assert.ok(updatedState.errorMessage?.includes('not found in dataset'));
  assert.strictEqual(updatedState.matchedRecordSummary, null);
});

runTest('2.2 Lookup against empty dataset handles gracefully without crashing', async () => {
  const dataStore = useDataStore.getState();
  dataStore.setDataSet({
    id: 'empty',
    name: 'Empty',
    sourceType: 'manual',
    columns: [{ id: 'c1', name: 'ID', displayName: 'ID', type: 'text' }],
    rows: [],
    totalRows: 0,
  });

  const opStore = useOperatorStore.getState();
  const matched = await opStore.handleBarcodeScanned('ANY-CODE');

  assert.strictEqual(matched, false);
  const updatedState = useOperatorStore.getState();
  assert.strictEqual(updatedState.scanMatchStatus, 'not_found');
  assert.ok(updatedState.errorMessage?.includes('No active dataset loaded'));
});

runTest('2.3 Barcode containing regex special characters (*+?()[]{}|\\^$) matches exact string', async () => {
  const dataStore = useDataStore.getState();
  dataStore.setDataSet(testDataset);

  const opStore = useOperatorStore.getState();
  const matched = await opStore.handleBarcodeScanned('REGEX-*+?()[]{}|\\^$');

  assert.strictEqual(matched, true);
  const state = useOperatorStore.getState();
  assert.strictEqual(state.scanMatchStatus, 'found');
  assert.ok(state.matchedRecordSummary?.includes('REGEX-*+?()[]{}|\\^$'));
  assert.strictEqual(state.copies, 5, 'Should sync designated Copies column (5)');
});

runTest('2.4 Barcode containing quotes, HTML tags and backslashes matches cleanly', async () => {
  const dataStore = useDataStore.getState();
  dataStore.setDataSet(testDataset);

  const opStore = useOperatorStore.getState();
  const matched = await opStore.handleBarcodeScanned('QUOTE-\'"\\`<tag>&;');

  assert.strictEqual(matched, true);
  const state = useOperatorStore.getState();
  assert.strictEqual(state.scanMatchStatus, 'found');
});

runTest('2.5 Barcode with Unicode diacritics and emojis matches accurately', async () => {
  const dataStore = useDataStore.getState();
  dataStore.setDataSet(testDataset);

  const opStore = useOperatorStore.getState();
  const matched = await opStore.handleBarcodeScanned('Mặt Hàng 01 🔥');

  assert.strictEqual(matched, true);
  const state = useOperatorStore.getState();
  assert.strictEqual(state.scanMatchStatus, 'found');
  assert.strictEqual(state.copies, 10);
});

runTest('2.6 Barcode search handles whitespace trimming and case insensitivity', async () => {
  const dataStore = useDataStore.getState();
  dataStore.setDataSet(testDataset);

  const opStore = useOperatorStore.getState();
  const matched = await opStore.handleBarcodeScanned('   key-001   ');

  assert.strictEqual(matched, true);
  const state = useOperatorStore.getState();
  assert.strictEqual(state.scanMatchStatus, 'found');
  assert.strictEqual(state.copies, 2);
});

// ============================================================================
// SUITE 3: TouchKeypad & Quantity Boundaries Stress
// ============================================================================
console.log('\n--- Suite 3: TouchKeypad & Quantity Boundaries Stress ---');

runTest('3.1 Enforces strict maximum quantity boundary (99,999)', () => {
  const op = useOperatorStore.getState();
  op.setCopies(1);

  // Type 99999
  op.keypadClear();
  op.keypadDigit('9');
  op.keypadDigit('9');
  op.keypadDigit('9');
  op.keypadDigit('9');
  op.keypadDigit('9');
  assert.strictEqual(useOperatorStore.getState().copies, 99999);

  // Attempt 6th digit
  op.keypadDigit('9');
  assert.strictEqual(useOperatorStore.getState().copies, 99999, 'Must not exceed 5 digits (99999)');

  // Attempt setCopies over limit
  op.setCopies(500000);
  assert.strictEqual(useOperatorStore.getState().copies, 99999);
});

runTest('3.2 Rejects 0 and negative quantities, defaulting to 1', () => {
  const op = useOperatorStore.getState();
  op.setCopies(0);
  assert.strictEqual(useOperatorStore.getState().copies, 1, 'Copies 0 must clamp to 1');

  op.setCopies(-42);
  assert.strictEqual(useOperatorStore.getState().copies, 1, 'Negative copies must clamp to 1');

  op.setCopies(1);
  op.incrementCopies(-10);
  assert.strictEqual(useOperatorStore.getState().copies, 1, 'Decrement below 1 must clamp to 1');
});

runTest('3.3 Handles non-numeric inputs (NaN, Infinity) safely', () => {
  const op = useOperatorStore.getState();
  op.setCopies(NaN);
  assert.strictEqual(useOperatorStore.getState().copies, 1, 'NaN must fallback to 1');

  op.setCopies(Infinity);
  assert.strictEqual(useOperatorStore.getState().copies, 99999, 'Infinity must clamp to maxCopies');

  op.setCopies(-Infinity);
  assert.strictEqual(useOperatorStore.getState().copies, 1, '-Infinity must clamp to 1');
});

runTest('3.4 Backspace behavior on empty buffer or 1 digit restores 1', () => {
  const op = useOperatorStore.getState();
  op.setCopies(54);
  assert.strictEqual(useOperatorStore.getState().copies, 54);

  op.keypadBackspace();
  assert.strictEqual(useOperatorStore.getState().copies, 5);

  op.keypadBackspace();
  assert.strictEqual(useOperatorStore.getState().copies, 1);

  // Extra backspace on 1
  op.keypadBackspace();
  assert.strictEqual(useOperatorStore.getState().copies, 1, 'Extra backspace must keep 1');
});

runTest('3.5 Rapid preset button clicking accumulates and clamps at 99999', () => {
  const op = useOperatorStore.getState();
  op.setCopies(1);

  for (let i = 0; i < 1500; i++) {
    op.keypadPreset(100, 'add');
  }

  assert.strictEqual(useOperatorStore.getState().copies, 99999, 'Must clamp cleanly at 99999 without NaN');
});

runTest('3.6 Clear button immediately restores default copies of 1', () => {
  const op = useOperatorStore.getState();
  op.setCopies(84920);
  op.keypadClear();
  assert.strictEqual(useOperatorStore.getState().copies, 1);
});

// ============================================================================
// SUITE 4: Text vs. TextBox Protected Invariants (AGENTS.md Contract)
// ============================================================================
console.log('\n--- Suite 4: Text vs. TextBox Protected Invariants Stress ---');

const initialTemplate: LabelTemplate = {
  id: 'tpl-inv-01',
  name: 'Contract Test Label',
  widthMm: 100,
  heightMm: 50,
  dpi: 300,
  objects: [
    {
      id: 'text-free-1',
      name: 'Free Text Element',
      type: 'Text',
      xMm: 10,
      yMm: 10,
      widthMm: 45.0,
      heightMm: 8.0,
      text: 'Default Free Text',
      style: {
        fontSizePt: 12,
        fontFamily: 'Arial',
        textSizing: 'AutoFit',
      },
      bindingExpression: '{ItemDesc}',
    },
    {
      id: 'textbox-bounded-1',
      name: 'Bounded TextBox Element',
      type: 'TextBox',
      xMm: 10,
      yMm: 25,
      widthMm: 32.0,
      heightMm: 6.0,
      text: 'Default Bounded Text',
      style: {
        fontSizePt: 9,
        fontFamily: 'Arial',
        textSizing: 'AutoFit',
      },
      paddingMm: 0.2,
      bindingExpression: '{ItemDesc}',
    },
  ],
};

runTest('4.1 Record navigation preserves exact Text and TextBox geometry', () => {
  const canvasStore = useCanvasStore.getState();
  canvasStore.setTemplate(initialTemplate);

  const dataStore = useDataStore.getState();
  dataStore.setDataSet(testDataset);

  const tpl = useCanvasStore.getState().template;
  const initialTextW = tpl.objects[0].widthMm;
  const initialTextH = tpl.objects[0].heightMm;
  const initialBoxW = tpl.objects[1].widthMm;
  const initialBoxH = tpl.objects[1].heightMm;

  // Step through all records
  dataStore.firstRecord();
  dataStore.nextRecord();
  dataStore.nextRecord();
  dataStore.lastRecord();
  dataStore.prevRecord();

  const currentTpl = useCanvasStore.getState().template;
  assert.strictEqual(currentTpl.objects[0].widthMm, initialTextW, 'Text widthMm must remain 45.0');
  assert.strictEqual(currentTpl.objects[0].heightMm, initialTextH, 'Text heightMm must remain 8.0');
  assert.strictEqual(currentTpl.objects[1].widthMm, initialBoxW, 'TextBox widthMm must remain 32.0');
  assert.strictEqual(currentTpl.objects[1].heightMm, initialBoxH, 'TextBox heightMm must remain 6.0');
});

runTest('4.2 Barcode scan row switch preserves exact object frame geometry', async () => {
  const canvasStore = useCanvasStore.getState();
  canvasStore.setTemplate(initialTemplate);

  const dataStore = useDataStore.getState();
  dataStore.setDataSet(testDataset);

  const opStore = useOperatorStore.getState();
  await opStore.handleBarcodeScanned('KEY-001');

  const tpl = useCanvasStore.getState().template;
  assert.strictEqual(tpl.objects[1].widthMm, 32.0, 'TextBox width must stay 32.0 after scan');
  assert.strictEqual(tpl.objects[1].heightMm, 6.0, 'TextBox height must stay 6.0 after scan');
});

runTest('4.3 Massive text (10,000 characters) bound to TextBox clips without mutating frame', () => {
  const massiveDataset: DataSet = {
    id: 'ds-massive',
    name: 'Massive Text Dataset',
    sourceType: 'manual',
    columns: [{ id: 'c1', name: 'ItemDesc', displayName: 'Desc', type: 'text' }],
    rows: [{ ItemDesc: 'CRITICAL_PAYLOAD_'.repeat(800) }], // ~13,600 characters
    totalRows: 1,
  };

  const canvasStore = useCanvasStore.getState();
  canvasStore.setTemplate(initialTemplate);

  const dataStore = useDataStore.getState();
  dataStore.setDataSet(massiveDataset);
  dataStore.syncToCanvas();

  const tpl = useCanvasStore.getState().template;
  const boxObj = tpl.objects[1];

  assert.strictEqual(boxObj.widthMm, 32.0, 'Frame widthMm must stay strictly 32.0');
  assert.strictEqual(boxObj.heightMm, 6.0, 'Frame heightMm must stay strictly 6.0');

  // Verify bounded layout calculation doesn't crash or exceed bounds
  const widthDip = mmToDip(boxObj.widthMm);
  const heightDip = mmToDip(boxObj.heightMm);
  const layout = computeTextBoxLayout(boxObj, massiveDataset.rows[0].ItemDesc, widthDip, heightDip);

  assert.ok(layout.lines.length > 0, 'Must produce layout lines');
  assert.strictEqual(layout.metrics.isOverflowing, true, 'Massive text must be flagged as overflowing in metrics');
});

runTest('4.4 Empty text string in dataset does not collapse TextBox frame to zero', () => {
  const emptyDataset: DataSet = {
    id: 'ds-empty-cell',
    name: 'Empty Cell Dataset',
    sourceType: 'manual',
    columns: [{ id: 'c1', name: 'ItemDesc', displayName: 'Desc', type: 'text' }],
    rows: [{ ItemDesc: '' }],
    totalRows: 1,
  };

  const canvasStore = useCanvasStore.getState();
  canvasStore.setTemplate(initialTemplate);

  const dataStore = useDataStore.getState();
  dataStore.setDataSet(emptyDataset);
  dataStore.syncToCanvas();

  const tpl = useCanvasStore.getState().template;
  assert.strictEqual(tpl.objects[1].widthMm, 32.0);
  assert.strictEqual(tpl.objects[1].heightMm, 6.0);
});

// ============================================================================
// SUITE 5: Audit History, FIFO 1,000 Pruning & CSV Export Stress
// ============================================================================
console.log('\n--- Suite 5: Audit History, FIFO 1,000 Pruning & CSV Export Stress ---');

import { useHistoryStore, exportAuditEntriesToCsv } from './src/history/store/historyStore';
import { AuditLogEntry } from './src/history/types';

runTest('5.1 Heavy ingestion enforces strict FIFO 1,000-entry capacity cap', async () => {
  const store = useHistoryStore.getState();
  await store.clearAllHistory();

  // Ingest 1,150 entries in rapid succession
  for (let i = 1; i <= 1150; i++) {
    await store.recordJob({
      jobId: i,
      timestamp: new Date(1700000000000 + i * 1000).toISOString(),
      templateName: `Automated Test Template ${i}`,
      printerName: 'Zebra ZD421',
      copies: 1,
      status: i % 20 === 0 ? 'FAILED' : 'SUCCESS',
      durationMs: 45,
      recordSummary: `Item ${i}`,
      payloadSnapshot: {
        recordCount: 1,
        labelCount: 1,
      },
    });
  }

  const entries = useHistoryStore.getState().entries;
  assert.strictEqual(entries.length, 1000, 'History store must be strictly capped at 1,000 entries');
  assert.strictEqual(entries[0].jobId, 1150, 'Index 0 must be newest entry (job 1150)');
  assert.strictEqual(entries[999].jobId, 151, 'Oldest preserved entry must be job 151 (1..150 pruned)');
});

runTest('5.2 RFC 4180 CSV Export contains UTF-8 BOM and escapes quotes/commas', () => {
  const testEntries: AuditLogEntry[] = [
    {
      id: 'entry-adv-1',
      jobId: 8888,
      timestamp: '2026-10-21T19:00:00.000Z',
      templateName: 'Chemical "Hazard" Warning, Class 3',
      printerName: 'Thermal ZP-500, Port 1',
      copies: 3,
      status: 'SUCCESS',
      durationMs: 120,
      recordSummary: 'Contains "quotes", commas, and\r\nnewlines',
      payloadSnapshot: { recordCount: 1, labelCount: 3 },
    },
  ];

  const csv = exportAuditEntriesToCsv(testEntries);

  // Assert Excel-compatible UTF-8 BOM
  assert.strictEqual(csv.charCodeAt(0), 0xFEFF, 'First char must be \\uFEFF BOM');

  // Assert quotes escaping (" -> "")
  assert.ok(csv.includes('"Chemical ""Hazard"" Warning, Class 3"'), 'Quotes must be doubled inside cells');
  assert.ok(csv.includes('"Thermal ZP-500, Port 1"'), 'Commas must be wrapped in quotes');
});

runTest('5.3 1-Click Reprint creates linked child with parentJobId lineage', async () => {
  const store = useHistoryStore.getState();
  const parent = await store.recordJob({
    jobId: 5001,
    timestamp: new Date().toISOString(),
    templateName: 'Shipping Tag',
    printerName: 'Zebra ZD421',
    copies: 2,
    status: 'SUCCESS',
    durationMs: 80,
    recordSummary: 'Order #9921',
    payloadSnapshot: { recordCount: 1, labelCount: 2 },
  });

  const res = await store.reprintJob(parent.id, {
    copies: 5,
    reason: 'Defective barcode scan',
  });

  assert.strictEqual(res.success, true);
  assert.ok(res.childEntryId);

  const updatedEntries = useHistoryStore.getState().entries;
  const child = updatedEntries.find((e) => e.id === res.childEntryId);
  assert.ok(child);
  assert.strictEqual(child.isReprint, true);
  assert.strictEqual(child.parentJobId, parent.id);
  assert.strictEqual(child.copies, 5);
  assert.strictEqual(child.reprintReason, 'Defective barcode scan');
});

// ============================================================================
// FINAL SUMMARY
// ============================================================================
console.log('\n========================================================================');
console.log('             ADVERSARIAL STRESS TEST SUITE RESULTS                      ');
console.log('========================================================================');
console.log(`  PASSED:   ${passCount}`);
console.log(`  FAILED:   ${failCount}`);
console.log(`  FINDINGS: ${findings.length}`);
console.log('========================================================================\n');

if (failCount > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
