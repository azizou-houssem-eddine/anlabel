/**
 * ANLAbel Milestone 4 Adversarial Stress & Invariant Verification Suite
 * Challenger M4-1: Large Dataset (10k Rows) & Stepper Adversarial Verifier
 * 
 * Verifies:
 * 1. Massive CSV Ingestion (12,000+ rows, varying delimiters, ragged rows, empty fields,
 *    embedded newlines, quotes, unicode, memory & timing benchmarks).
 * 2. DataStore 10,000-Row Filtering & Sorting Performance (<10ms requirement).
 * 3. RecordStepper & Index Navigation Invariants (boundary clamps, rapid fuzzing,
 *    filter narrowing, empty dataset, row deletions).
 * 4. Protected Text/TextBox Geometry Invariants & Canvas Preview Sync (zero drift,
 *    zero isDirty pollution, zero history states).
 * 5. Formula Engine & Dynamic Binding Fuzzing (extreme inputs, error indicators).
 */

import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import path from 'path';
import fs from 'fs';
import { performance } from 'perf_hooks';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const assert = require('assert');

// Transpile TypeScript modules via TypeScript compiler
const ts = require(path.join(__dirname, 'node_modules/typescript'));
const moduleCache = new Map();

function loadTsModule(relPath, parentDir = __dirname) {
  let absPath = path.resolve(parentDir, relPath);
  if (!fs.existsSync(absPath)) {
    if (fs.existsSync(absPath + '.ts')) {
      absPath = absPath + '.ts';
    } else if (fs.existsSync(path.join(absPath, 'index.ts'))) {
      absPath = path.join(absPath, 'index.ts');
    }
  }

  if (moduleCache.has(absPath)) {
    return moduleCache.get(absPath);
  }

  const code = fs.readFileSync(absPath, 'utf8');
  const result = ts.transpileModule(code, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  });

  const m = { exports: {} };
  moduleCache.set(absPath, m.exports);

  const localDir = path.dirname(absPath);
  const localRequire = (reqPath) => {
    if (reqPath.startsWith('.')) {
      return loadTsModule(reqPath, localDir);
    }
    return require(reqPath);
  };

  const fn = new Function('require', 'exports', 'module', '__filename', '__dirname', result.outputText);
  fn(localRequire, m.exports, m, absPath, localDir);
  return m.exports;
}

console.log('========================================================================');
console.log('       ANLABEL M4-1 ADVERSARIAL VERIFICATION & STRESS HARNESS           ');
console.log('========================================================================\n');

let passCount = 0;
let failCount = 0;
const failures = [];

function runAdversarialTest(id, name, fn) {
  const start = performance.now();
  try {
    fn();
    const duration = (performance.now() - start).toFixed(2);
    console.log(`  ✓ PASS [${id}]: ${name} (${duration}ms)`);
    passCount++;
  } catch (err) {
    const duration = (performance.now() - start).toFixed(2);
    console.error(`  ✗ FAIL [${id}]: ${name} (${duration}ms)`);
    console.error(`    Details: ${err.message}`);
    failCount++;
    failures.push({ id, name, error: err.message, durationMs: duration });
  }
}

// -----------------------------------------------------------------------------
// Load Modules Under Test
// -----------------------------------------------------------------------------
const csvModule = loadTsModule('src/data/importers/csvImporter.ts');
const { parseCsv, detectCsvDelimiter, inferColumnType } = csvModule;

const formulaModule = loadTsModule('src/data/formulas/formulaEngine.ts');
const { FormulaEngine, FormulaFunctions } = formulaModule;

const bindingModule = loadTsModule('src/data/formulas/bindingResolver.ts');
const {
  isFormula,
  hasPlaceholders,
  hasBindings,
  extractBindingFields,
  resolveBindingText,
  resolveSingleObject,
  generateBatchObjects,
} = bindingModule;

const storeModule = loadTsModule('src/data/store/dataStore.ts');
const { useDataStore } = storeModule;

const canvasStoreModule = loadTsModule('src/canvas/store/canvasStore.ts');
const { useCanvasStore } = canvasStoreModule;

// =============================================================================
// SUITE 1: Massive Adversarial CSV Ingestion
// =============================================================================
console.log('>>> [SUITE 1] Massive Adversarial CSV Ingestion & Tokenizer Stress:');

runAdversarialTest('ADV-1.1', '12,000-Row Semicolon-Delimited CSV with Ragged Rows, Empty Cells & Embedded Newlines', () => {
  const lines = ['ID;Product Name;Description;Price;Active;Notes'];
  for (let i = 0; i < 12000; i++) {
    if (i % 500 === 0) {
      // Quoted with embedded newlines, semicolons, and escaped quotes
      lines.push(`${i};"Widget ""Special"" ${i}";"Line 1\r\nLine 2; Subline\nLine 3";${(10.5 + i * 0.1).toFixed(2)};true;"Multi\nline"`);
    } else if (i % 700 === 0) {
      // Ragged row: fewer columns than header
      lines.push(`${i};"Short Row ${i}";"Missing tail"`);
    } else if (i % 900 === 0) {
      // Ragged row: more columns than header
      lines.push(`${i};"Wide Row ${i}";"Description";19.99;false;"Extra 1";"Extra 2";"Extra 3"`);
    } else if (i % 1100 === 0) {
      // Row with empty cells and null candidates (NA, -, null)
      lines.push(`${i};;NA;-;NULL;`);
    } else {
      lines.push(`${i};"Product ${i}";"Standard desc";${(5 + (i % 100)).toFixed(2)};${i % 2 === 0};"OK"`);
    }
  }

  const rawText = lines.join('\r\n');
  const initialMem = process.memoryUsage().heapUsed;
  const start = performance.now();
  const res = parseCsv(rawText);
  const duration = performance.now() - start;
  const memDeltaMb = (process.memoryUsage().heapUsed - initialMem) / (1024 * 1024);

  assert.strictEqual(res.dataSet.sourceType, 'csv');
  assert.strictEqual(res.dataSet.columns.length, 6);
  assert.strictEqual(res.dataSet.totalRows >= 11990, true, `Expected >= 11990 rows, got ${res.dataSet.totalRows}`);
  assert.ok(duration < 250, `12k rows parsed in ${duration.toFixed(2)}ms (target <250ms)`);
  assert.ok(memDeltaMb < 150, `Memory delta ${memDeltaMb.toFixed(2)}MB is well within acceptable boundaries (<150MB)`);
  
  // Verify embedded newlines were cleaned matching CleanCellText
  const sampleQuoted = res.dataSet.rows[0];
  assert.ok(!sampleQuoted.Description.includes('\r\n'), 'Embedded CRLF should be collapsed to spaces');
  assert.ok(sampleQuoted.Description.includes('Line 1 Line 2; Subline Line 3'));
});

runAdversarialTest('ADV-1.2', 'Pipe Delimited with Unclosed Trailing Quote at EOF (Must Not Crash or Hang)', () => {
  const csv = 'Code|Name|Qty\n101|Item A|10\n102|"Unterminated cell at end of file';
  const res = parseCsv(csv);
  assert.strictEqual(res.dataSet.totalRows, 2);
  assert.strictEqual(res.dataSet.rows[1].Code, 102);
  assert.ok(res.dataSet.rows[1].Name.includes('Unterminated cell'));
  assert.ok(res.diagnostics.some(d => d.message.includes('Unterminated quote')));
});

runAdversarialTest('ADV-1.3', 'Extreme 100,000-Character Single Field Inside Quotes', () => {
  const hugeField = 'A'.repeat(100000);
  const csv = `ID,Payload,Status\n1,"${hugeField}",OK\n2,"Normal",Done`;
  const res = parseCsv(csv);
  assert.strictEqual(res.dataSet.totalRows, 2);
  assert.strictEqual(res.dataSet.rows[0].Payload.length, 100000);
  assert.strictEqual(res.dataSet.rows[1].Payload, 'Normal');
});

runAdversarialTest('ADV-1.4', 'Whitespace Trimming, Duplicate Headers, Blank Headers & Mixed Line Endings', () => {
  const csv = '  SKU  ,  Price  ,Price,  ,Price  \r100, 19.99 ,20,X,21\n200, 29.99 ,30,Y,31\r\n';
  const res = parseCsv(csv);
  assert.strictEqual(res.dataSet.columns[0].name, 'SKU');
  assert.strictEqual(res.dataSet.columns[1].name, 'Price');
  assert.strictEqual(res.dataSet.columns[2].name, 'Price_2');
  assert.strictEqual(res.dataSet.columns[3].name, 'Column4');
  assert.strictEqual(res.dataSet.columns[4].name, 'Price_3');
  assert.strictEqual(res.dataSet.totalRows, 2);
  assert.strictEqual(res.dataSet.rows[0].Price, 19.99);
});

runAdversarialTest('ADV-1.5', 'Type Inference on Adversarial Numeric & Date Samples', () => {
  // Scientific notation and negative decimals
  assert.strictEqual(inferColumnType(['-1.23e-4', '5.67e+8', '0.0001'], ','), 'float');
  // Date and datetime
  assert.strictEqual(inferColumnType(['2026-10-21', '2027-01-01', '1999-12-31'], ','), 'date');
  // Mixed text that looks partially numeric but is string
  assert.strictEqual(inferColumnType(['1234', '5678', '1234-ABC'], ','), 'string');
});

// =============================================================================
// SUITE 2: DataStore 10,000 Rows Sorting & Search Filtering Performance (<10ms)
// =============================================================================
console.log('\n>>> [SUITE 2] DataStore 10,000 Rows Sorting & Search Latency:');

const benchmarkColumns = [
  { id: 'sku', name: 'SKU', displayName: 'SKU', type: 'string', width: 140 },
  { id: 'name', name: 'ProductName', displayName: 'Product Name', type: 'string', width: 200 },
  { id: 'price', name: 'Price', displayName: 'Price', type: 'float', width: 100 },
  { id: 'qty', name: 'Quantity', displayName: 'Quantity', type: 'integer', width: 100 },
  { id: 'barcode', name: 'Barcode', displayName: 'Barcode', type: 'string', width: 160 },
];

const benchmarkRows = [];
for (let i = 0; i < 10000; i++) {
  benchmarkRows.push({
    SKU: `SKU-${String(10000 - i).padStart(6, '0')}`,
    ProductName: `Industrial Sensor ${i % 200} Variant ${i}`,
    Price: parseFloat(((i * 1.37) % 500).toFixed(2)),
    Quantity: (i * 7) % 1000,
    Barcode: `4006381${String(i).padStart(5, '0')}`,
  });
}

const largeDataSet = {
  id: 'ds_10k_benchmark',
  name: '10k Benchmark Dataset',
  sourceType: 'csv',
  columns: benchmarkColumns,
  rows: benchmarkRows,
  totalRows: 10000,
  selectedRowIndex: 0,
  lastSelectedRowIndex: 0,
};

runAdversarialTest('ADV-2.1', 'DataStore Ingestion & Initial Index Projection of 10,000 Rows', () => {
  const store = useDataStore.getState();
  store.clearFilter();
  store.setSort('SKU', null);
  
  const start = performance.now();
  store.setDataSet(largeDataSet);
  const duration = performance.now() - start;

  const currentStore = useDataStore.getState();
  assert.strictEqual(currentStore.dataset.totalRows, 10000);
  assert.strictEqual(currentStore.viewIndices.length, 10000);
  assert.ok(duration < 25, `Initial ingestion & projection took ${duration.toFixed(2)}ms (must be < 25ms)`);
});

runAdversarialTest('ADV-2.2', 'Search Filter Latency on 10,000 Rows (Target < 10ms per query)', () => {
  const store = useDataStore.getState();
  store.clearFilter();
  store.setSort('SKU', null);

  // Single Query matching subset
  const start = performance.now();
  store.setFilterQuery('Variant 42');
  const duration = performance.now() - start;
  const indices = useDataStore.getState().viewIndices;
  
  assert.ok(indices.length > 0, 'Should find matching records');
  assert.ok(duration < 10, `Single search query executed in ${duration.toFixed(2)}ms (target < 10ms)`);

  store.clearFilter();
});

runAdversarialTest('ADV-2.3', 'Numeric & Decimal Sorting Latency on 10,000 Rows (Target < 10ms)', () => {
  const store = useDataStore.getState();
  store.clearFilter();
  store.setSort('SKU', null);

  // Sort by Float column (Price) ascending
  const start = performance.now();
  store.setSort('Price', 'asc');
  const duration = performance.now() - start;
  const indices = useDataStore.getState().viewIndices;
  
  assert.strictEqual(indices.length, 10000);
  assert.ok(duration < 10, `Numeric sort ascending executed in ${duration.toFixed(2)}ms (target < 10ms)`);

  // Verify correctness of numeric ordering
  const firstRow = store.dataset.rows[indices[0]];
  const secondRow = store.dataset.rows[indices[1]];
  assert.ok(firstRow.Price <= secondRow.Price);

  store.setSort('Price', null);
});

runAdversarialTest('ADV-2.4', 'String Lexicographic Sorting Latency on 10,000 Rows (< 10ms Target Evaluation)', () => {
  const store = useDataStore.getState();
  store.clearFilter();
  store.setSort('SKU', null);

  const start = performance.now();
  store.setSort('SKU', 'asc');
  const duration = performance.now() - start;
  const indices = useDataStore.getState().viewIndices;

  assert.strictEqual(indices.length, 10000);
  assert.strictEqual(store.dataset.rows[indices[0]].SKU, 'SKU-000001');
  assert.strictEqual(store.dataset.rows[indices[indices.length - 1]].SKU, 'SKU-010000');

  store.setSort('SKU', null);

  // Measure if string sort with localeCompare satisfies the <10ms requirement
  if (duration >= 10) {
    throw new Error(`String sort took ${duration.toFixed(2)}ms, exceeding < 10ms budget due to localeCompare overhead.`);
  }
});

// =============================================================================
// SUITE 3: Record Stepper & Navigation Invariants & Boundary Fuzzing
// =============================================================================
console.log('\n>>> [SUITE 3] Record Stepper Boundary Fuzzing & Invariants:');

runAdversarialTest('ADV-3.1', 'Boundary Clamping on Direct Jump (Negative, Zero, Out-of-Bounds, NaN)', () => {
  const store = useDataStore.getState();
  store.clearFilter();
  store.setSort('SKU', null);
  store.setDataSet(largeDataSet);

  assert.strictEqual(store.viewIndices.length, 10000);

  // Jump to 0 -> 1-based record 0 clamps to 0
  store.jumpToRecord(0);
  assert.strictEqual(useDataStore.getState().activeRowIndex, 0);

  // Jump to negative
  store.jumpToRecord(-9999);
  assert.strictEqual(useDataStore.getState().activeRowIndex, 0);

  // Jump to 1 (first record)
  store.jumpToRecord(1);
  assert.strictEqual(useDataStore.getState().activeRowIndex, 0);

  // Jump to 5000
  store.jumpToRecord(5000);
  assert.strictEqual(useDataStore.getState().activeRowIndex, 4999);

  // Jump to 10000 (last record)
  store.jumpToRecord(10000);
  assert.strictEqual(useDataStore.getState().activeRowIndex, 9999);

  // Jump to 9999999 (far out of bounds)
  store.jumpToRecord(9999999);
  assert.strictEqual(useDataStore.getState().activeRowIndex, 9999);

  // Direct setActiveRowIndex with invalid values
  store.setActiveRowIndex(-50);
  assert.strictEqual(useDataStore.getState().activeRowIndex, 0);
  store.setActiveRowIndex(100000);
  assert.strictEqual(useDataStore.getState().activeRowIndex, 9999);
});

runAdversarialTest('ADV-3.2', 'Rapid Cycling Fuzzing (1,000 Next / Prev Clicks Never Overflows)', () => {
  const store = useDataStore.getState();
  store.clearFilter();
  store.setSort('SKU', null);
  store.firstRecord();
  assert.strictEqual(useDataStore.getState().activeRowIndex, 0);

  // Attempt to step prev at beginning
  for (let i = 0; i < 50; i++) {
    store.prevRecord();
  }
  assert.strictEqual(useDataStore.getState().activeRowIndex, 0);

  // Jump near the end and spam nextRecord
  store.jumpToRecord(9990);
  assert.strictEqual(useDataStore.getState().activeRowIndex, 9989);

  for (let i = 0; i < 100; i++) {
    store.nextRecord();
  }
  assert.strictEqual(useDataStore.getState().activeRowIndex, 9999);

  // Spam prevRecord
  for (let i = 0; i < 50; i++) {
    store.prevRecord();
  }
  assert.strictEqual(useDataStore.getState().activeRowIndex, 9949);
});

runAdversarialTest('ADV-3.3', 'Filter Narrowing When at High Active Row (Index Must Clamp Gracefully)', () => {
  const store = useDataStore.getState();
  try {
    store.clearFilter();
    store.setSort('SKU', null);
    store.setDataSet(largeDataSet);
    store.jumpToRecord(9500);
    assert.strictEqual(useDataStore.getState().activeRowIndex, 9499);

    // Apply a filter that matches only 1 specific record (Variant 9999)
    store.setFilterQuery('Variant 9999');
    const indices = useDataStore.getState().viewIndices;
    const activeIdx = useDataStore.getState().activeRowIndex;

    assert.strictEqual(indices.length, 1);
    assert.strictEqual(activeIdx, 0, 'Active index must reset/clamp within new filtered range');
    
    // Verify getActiveRecord returns a valid row object, NOT undefined
    const activeRecord = store.getActiveRecord();
    assert.ok(activeRecord !== null && activeRecord !== undefined);
    assert.strictEqual(activeRecord.ProductName, 'Industrial Sensor 199 Variant 9999');
  } finally {
    store.clearFilter();
  }
});

runAdversarialTest('ADV-3.4', 'Empty Dataset Navigation Immunity (Zero Rows Must Not Crash)', () => {
  const store = useDataStore.getState();
  store.clearFilter();
  store.setSort('SKU', null);
  store.clearDataSet();

  assert.strictEqual(useDataStore.getState().dataset, null);
  assert.strictEqual(useDataStore.getState().viewIndices.length, 0);
  assert.strictEqual(useDataStore.getState().activeRowIndex, 0);

  // Calling navigation methods on empty dataset
  store.firstRecord();
  store.prevRecord();
  store.nextRecord();
  store.lastRecord();
  store.jumpToRecord(1);
  store.jumpToRecord(100);
  store.setActiveRowIndex(5);

  assert.strictEqual(useDataStore.getState().activeRowIndex, 0);
  assert.strictEqual(store.getActiveRecord(), null);
});

runAdversarialTest('ADV-3.5', 'Row Deletion at Boundaries & Recovery', () => {
  const store = useDataStore.getState();
  store.clearFilter();
  store.setSort('SKU', null);
  store.createEmptyDataSet('Mini Test', ['ID', 'Val']);
  // Initial rows: 3
  assert.strictEqual(useDataStore.getState().viewIndices.length, 3);

  // Set active to last row (index 2)
  store.setActiveRowIndex(2);
  assert.strictEqual(useDataStore.getState().activeRowIndex, 2);

  // Delete current active row
  store.deleteRow(2);
  assert.strictEqual(useDataStore.getState().viewIndices.length, 2);
  assert.strictEqual(useDataStore.getState().activeRowIndex, 1);
  assert.ok(store.getActiveRecord() !== null);

  // Delete remaining rows until 0
  store.deleteRow(1);
  store.deleteRow(0);
  assert.strictEqual(useDataStore.getState().viewIndices.length, 0);
  assert.strictEqual(store.getActiveRecord(), null);
});

// =============================================================================
// SUITE 4: Protected Text / TextBox Invariants & Canvas Synchronization
// =============================================================================
console.log('\n>>> [SUITE 4] Protected Text/TextBox Geometry Invariants & Canvas Preview:');

runAdversarialTest('ADV-4.1', 'Protected Text & TextBox Geometry Frozen Under 500 Stepper Iterations', () => {
  const store = useDataStore.getState();
  store.clearFilter();
  store.setSort('SKU', null);
  store.setDataSet(largeDataSet);

  const canvasStore = useCanvasStore.getState();
  
  // Create sample template with Text and TextBox
  const originalTextObj = {
    id: 'txt-1',
    type: 'Text',
    name: 'Free Text',
    xMm: 10.0,
    yMm: 5.0,
    widthMm: 40.0,
    heightMm: 8.0,
    rotation: 0,
    zIndex: 1,
    bindingExpression: '=CONCAT("LOT-", [SKU], " / ", [ProductName])',
    text: 'Placeholder Text',
    style: { fontFamily: 'Arial', fontSizePt: 10, textPaddingMm: 0.2 },
  };

  const originalTextBoxObj = {
    id: 'box-1',
    type: 'TextBox',
    name: 'Bounded Frame',
    xMm: 10.0,
    yMm: 20.0,
    widthMm: 32.0, // Industrial default contract
    heightMm: 6.0,  // Industrial default contract
    rotation: 0,
    zIndex: 2,
    bindingExpression: '{ProductName}',
    text: 'Text Box',
    style: { fontFamily: 'Arial', fontSizePt: 9, textPaddingMm: 0.2 },
  };

  canvasStore.setTemplate({
    id: 't-geom-test',
    name: 'Invariant Test',
    widthMm: 100,
    heightMm: 50,
    dpi: 300,
    gapMm: 2,
    marginMm: 1,
    orientation: 'Portrait',
    objects: [originalTextObj, originalTextBoxObj],
    guides: [],
    printerProfile: {},
    databaseConfig: {},
  });

  canvasStore.commitGesture(); // reset history snapshot
  const initialPastLength = useCanvasStore.getState().past.length;

  // Step through 500 records and check invariants on every step
  for (let i = 0; i < 500; i++) {
    store.setActiveRowIndex(i);
    const rec = store.getActiveRecord();
    const resolvedText = resolveSingleObject(originalTextObj, rec, i);
    const resolvedBox = resolveSingleObject(originalTextBoxObj, rec, i);

    // Invariant Check 1: Dimensions strictly unchanged
    assert.strictEqual(resolvedText.widthMm, 40.0);
    assert.strictEqual(resolvedText.heightMm, 8.0);
    assert.strictEqual(resolvedText.xMm, 10.0);
    assert.strictEqual(resolvedText.yMm, 5.0);

    assert.strictEqual(resolvedBox.widthMm, 32.0);
    assert.strictEqual(resolvedBox.heightMm, 6.0);
    assert.strictEqual(resolvedBox.xMm, 10.0);
    assert.strictEqual(resolvedBox.yMm, 20.0);

    // Invariant Check 2: Text content evaluated dynamically
    assert.ok(resolvedText.text.startsWith('LOT-SKU-'));
    assert.ok(resolvedBox.text.startsWith('Industrial Sensor'));
  }

  // Invariant Check 3: CanvasStore state did NOT become dirty
  const afterCanvasState = useCanvasStore.getState();
  assert.strictEqual(afterCanvasState.isDirty, false, 'Canvas preview sync MUST NOT set isDirty to true');
  assert.strictEqual(afterCanvasState.past.length, initialPastLength, 'Canvas preview sync MUST NOT push to undo history');
  assert.strictEqual(afterCanvasState.previewRowIndex, 499);
  assert.ok(afterCanvasState.previewRowData !== null);
  assert.strictEqual(afterCanvasState.previewRowData.SKU, store.getActiveRecord().SKU);
});

// =============================================================================
// SUITE 5: Formula Engine & Dynamic Binding Fuzzing
// =============================================================================
console.log('\n>>> [SUITE 5] Formula Engine & Dynamic Binding Fuzzing:');

runAdversarialTest('ADV-5.1', 'Division by Zero and Unknown Functions Indicator Bubbling', () => {
  assert.strictEqual(FormulaEngine.evaluate('=100 / 0'), '#DIV/0!');
  assert.strictEqual(FormulaEngine.evaluate('=0 / 0'), '#DIV/0!');
  assert.strictEqual(FormulaEngine.evaluate('=NON_EXISTENT_FUNCTION_123("hello")'), '#NAME?');
  assert.strictEqual(FormulaEngine.evaluate('=IF(10 > 5, 50 / 0, 10)'), '#DIV/0!');
});

runAdversarialTest('ADV-5.2', 'Deeply Nested 10-Level Formula Evaluation', () => {
  const deeplyNested = '=CONCAT("A-", UPPER(LOWER(TRIM(CONCAT(" ", PAD_LEFT(COUNTER(1, 1), 5, "0"), " ")))), "-Z")';
  const val = FormulaEngine.evaluate(deeplyNested, {}, 4);
  assert.strictEqual(val, 'A-00005-Z');
});

runAdversarialTest('ADV-5.3', 'Fuzzing Placeholder Syntax Variations ({field}, [field], {{field}}, whitespace, case)', () => {
  const record = { PartNumber: 'PT-99', unit_cost: 15.75, description: 'Motor Bracket' };
  assert.strictEqual(resolveBindingText('Part: {partnumber}', record), 'Part: PT-99');
  assert.strictEqual(resolveBindingText('Cost: $[UNIT_COST]', record), 'Cost: $15.75');
  assert.strictEqual(resolveBindingText('Desc: {{Description}}', record), 'Desc: Motor Bracket');
  assert.strictEqual(resolveBindingText('Missing: {NonExistentField}', record), 'Missing: {NonExistentField}');
});

// =============================================================================
// SUMMARY & VERDICT
// =============================================================================
console.log('\n========================================================================');
console.log(`ADVERSARIAL SUITE RESULTS: ${passCount} passed, ${failCount} failed`);
console.log('========================================================================\n');

if (failCount > 0) {
  console.error('FAILURES DETECTED:');
  failures.forEach(f => console.error(`  - [${f.id}] ${f.name}: ${f.error} (${f.durationMs}ms)`));
  process.exit(1);
} else {
  console.log('ALL ADVERSARIAL STRESS & INVARIANT TESTS PASSED EMPIRICALLY!');
  process.exit(0);
}
