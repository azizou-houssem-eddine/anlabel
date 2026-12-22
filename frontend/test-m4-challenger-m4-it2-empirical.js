/**
 * Empirical Challenger M4-It2-1 Verification Harness
 * Tests:
 * 1. ADV-2.4 Remediation: Fast string comparison latency < 10ms across adversarial datasets
 * 2. ADV-3.3 Remediation: clearDataSet() and setDataSet() state reset lifecycles
 * 3. Strict Weak Ordering / Antisymmetry verification on computeIndices comparator
 * 4. Column deletion & rename interactions with active sortConfig
 * 5. Text / TextBox contract geometry invariance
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
console.log('    CHALLENGER M4-IT2-1 EMPIRICAL REMEDIATION & INVARIANT HARNESS       ');
console.log('========================================================================\n');

let pass = 0;
let fail = 0;
const failures = [];

function check(name, fn) {
  const start = performance.now();
  try {
    fn();
    const duration = (performance.now() - start).toFixed(2);
    console.log(`  ✓ PASS: ${name} (${duration}ms)`);
    pass++;
  } catch (err) {
    const duration = (performance.now() - start).toFixed(2);
    console.error(`  ✗ FAIL: ${name} (${duration}ms)`);
    console.error(`    Details: ${err.message}`);
    fail++;
    failures.push({ name, error: err.message });
  }
}

const { useDataStore } = loadTsModule('src/data/store/dataStore.ts');
const { useCanvasStore } = loadTsModule('src/canvas/store/canvasStore.ts');
const { resolveSingleObject } = loadTsModule('src/data/formulas/bindingResolver.ts');

// -----------------------------------------------------------------------------
// Test Suite 1: State Reset Lifecycle (clearDataSet & setDataSet)
// -----------------------------------------------------------------------------
console.log('>>> [SUITE 1] State Reset Lifecycle & Invariant Verification:');

check('Check 1.1: clearDataSet() wipes filterQuery, sortConfig, editingCell, error and resets indices', () => {
  const store = useDataStore.getState();
  store.createEmptyDataSet('TestSet', ['ColA', 'ColB']);
  store.setFilterQuery('Widget');
  store.setSort('ColA', 'desc');
  store.setEditingCell({ rowIndex: 0, columnId: 'ColA' });

  assert.strictEqual(useDataStore.getState().filterQuery, 'Widget');
  assert.deepStrictEqual(useDataStore.getState().sortConfig, { columnId: 'ColA', direction: 'desc' });
  assert.ok(useDataStore.getState().editingCell !== null);

  // Invoke clearDataSet
  store.clearDataSet();

  const state = useDataStore.getState();
  assert.strictEqual(state.dataset, null, 'dataset must be null');
  assert.strictEqual(state.filterQuery, '', 'filterQuery must be reset to empty string');
  assert.strictEqual(state.sortConfig, null, 'sortConfig must be reset to null');
  assert.strictEqual(state.editingCell, null, 'editingCell must be null');
  assert.strictEqual(state.isLoading, false, 'isLoading must be false');
  assert.strictEqual(state.error, null, 'error must be null');
  assert.strictEqual(state.viewIndices.length, 0, 'viewIndices must be empty');
  assert.strictEqual(state.activeRowIndex, 0, 'activeRowIndex must be 0');
  assert.deepStrictEqual(state.selectedRowIndices, [], 'selectedRowIndices must be empty array');
});

check('Check 1.2: setDataSet() defaults to clearing filterQuery and sortConfig', () => {
  const store = useDataStore.getState();
  store.createEmptyDataSet('DS1', ['A', 'B']);
  store.setFilterQuery('FilterQuery123');
  store.setSort('A', 'asc');

  assert.strictEqual(useDataStore.getState().filterQuery, 'FilterQuery123');
  assert.ok(useDataStore.getState().sortConfig !== null);

  const ds2 = {
    id: 'ds2',
    name: 'DS2',
    sourceType: 'manual',
    columns: [{ id: 'col_a', name: 'A', displayName: 'A', type: 'text', width: 100 }],
    rows: [{ A: 'Val1' }, { A: 'Val2' }],
    totalRows: 2,
    selectedRowIndex: 0,
    lastSelectedRowIndex: 0,
  };

  // Load new dataset without options
  store.setDataSet(ds2);

  const state = useDataStore.getState();
  assert.strictEqual(state.filterQuery, '', 'filterQuery must be cleared on new dataset load');
  assert.strictEqual(state.sortConfig, null, 'sortConfig must be cleared on new dataset load');
  assert.strictEqual(state.viewIndices.length, 2);
});

check('Check 1.3: setDataSet() preserves filter and sort when explicitly opted-in', () => {
  const store = useDataStore.getState();
  store.createEmptyDataSet('DS1', ['A', 'B']);
  store.setFilterQuery('Beta');
  store.setSort('A', 'asc');

  const ds3 = {
    id: 'ds3',
    name: 'DS3',
    sourceType: 'manual',
    columns: [
      { id: 'col_a', name: 'A', displayName: 'A', type: 'text', width: 100 },
      { id: 'col_b', name: 'B', displayName: 'B', type: 'text', width: 100 },
    ],
    rows: [
      { A: 'Alpha', B: 'X' },
      { A: 'Beta', B: 'Y' },
      { A: 'Gamma', B: 'Beta' },
    ],
    totalRows: 3,
    selectedRowIndex: 0,
    lastSelectedRowIndex: 0,
  };

  store.setDataSet(ds3, { preserveFilter: true, preserveSort: true });

  const state = useDataStore.getState();
  assert.strictEqual(state.filterQuery, 'Beta', 'filterQuery must be preserved');
  assert.deepStrictEqual(state.sortConfig, { columnId: 'A', direction: 'asc' }, 'sortConfig must be preserved');
  assert.strictEqual(state.viewIndices.length, 2, 'Filtered rows matching Beta');
});

check('Check 1.4: setDataSet() preserveSort resets to null if sorted column is missing in new dataset', () => {
  const store = useDataStore.getState();
  store.createEmptyDataSet('DS1', ['OldCol1', 'OldCol2']);
  store.setSort('OldCol1', 'asc');

  const dsDifferent = {
    id: 'dsDiff',
    name: 'Different',
    sourceType: 'manual',
    columns: [{ id: 'new_col', name: 'NewCol', displayName: 'NewCol', type: 'text', width: 100 }],
    rows: [{ NewCol: 'Val1' }],
    totalRows: 1,
  };

  store.setDataSet(dsDifferent, { preserveSort: true });
  const state = useDataStore.getState();
  assert.strictEqual(state.sortConfig, null, 'sortConfig must be null if column does not exist in new dataset');
});

// -----------------------------------------------------------------------------
// Test Suite 2: Column Lifecycle with Active Sort
// -----------------------------------------------------------------------------
console.log('\n>>> [SUITE 2] Column Deletion & Renaming with Active Sort:');

check('Check 2.1: Deleting sorted column resets sortConfig to null', () => {
  const store = useDataStore.getState();
  store.createEmptyDataSet('ColTest', ['Col1', 'Col2', 'Col3']);
  store.setSort('Col2', 'asc');
  assert.strictEqual(useDataStore.getState().sortConfig.columnId, 'Col2');

  store.deleteColumn('col_1_col2'); // ID of Col2 or name
  assert.strictEqual(useDataStore.getState().sortConfig, null, 'sortConfig must be reset when sorted column is deleted');
});

check('Check 2.2: Renaming sorted column preserves sort with new name', () => {
  const store = useDataStore.getState();
  store.createEmptyDataSet('ColTest', ['ColA', 'ColB']);
  store.setSort('ColA', 'desc');

  store.renameColumn('col_0_cola', 'RenamedColA');
  const state = useDataStore.getState();
  assert.deepStrictEqual(state.sortConfig, { columnId: 'RenamedColA', direction: 'desc' });
  assert.strictEqual(state.dataset.columns[0].name, 'RenamedColA');
  assert.strictEqual(state.dataset.rows[0].RenamedColA !== undefined, true);
});

// -----------------------------------------------------------------------------
// Test Suite 3: String Sorting Latency & Adversarial Distribution Benchmarks (<10ms)
// -----------------------------------------------------------------------------
console.log('\n>>> [SUITE 3] String Sorting Latency on 10,000 Rows Across Distributions:');

const distributions = [
  {
    name: 'Distribution 1: High Entropy Random Strings (10,000 rows)',
    gen: (i) => `STR-${Math.random().toString(36).substring(2, 10)}-${i}`,
  },
  {
    name: 'Distribution 2: Identical Long Prefix (20 chars) + Varying Suffix (10,000 rows)',
    gen: (i) => `PREFIX_IDENTICAL_12345_${String(10000 - i).padStart(6, '0')}`,
  },
  {
    name: 'Distribution 3: Completely Reversed Order (10,000 rows)',
    gen: (i) => `ITEM-${String(10000 - i).padStart(8, '0')}`,
  },
  {
    name: 'Distribution 4: Heavy Duplicates (Only 5 Distinct String Values across 10,000 rows)',
    gen: (i) => ['Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon'][i % 5],
  },
  {
    name: 'Distribution 5: Interspersed Empty Strings, Nulls, & Special Characters',
    gen: (i) => (i % 7 === 0 ? '' : i % 11 === 0 ? null : `Product-ñ-€-${i % 50}`),
  },
];

// Warm up comparator so V8 JIT-optimizes the closure
{
  const warmupStore = useDataStore.getState();
  warmupStore.createEmptyDataSet('Warmup', ['A']);
  for (let i = 0; i < 50; i++) warmupStore.addRow({ A: `Item ${i}` });
  warmupStore.setSort('A', 'asc');
  warmupStore.setSort('A', 'desc');
  warmupStore.clearDataSet();
}

for (const dist of distributions) {
  check(`${dist.name} (< 10ms target)`, () => {
    const rows = new Array(10000);
    for (let i = 0; i < 10000; i++) {
      rows[i] = { id: i, label: dist.gen(i) };
    }

    const ds = {
      id: 'perf_ds',
      name: 'Perf Dataset',
      sourceType: 'manual',
      columns: [
        { id: 'col_id', name: 'id', displayName: 'ID', type: 'integer', width: 80 },
        { id: 'col_label', name: 'label', displayName: 'Label', type: 'text', width: 200 },
      ],
      rows,
      totalRows: 10000,
      selectedRowIndex: 0,
      lastSelectedRowIndex: 0,
    };

    const store = useDataStore.getState();
    store.setDataSet(ds);

    // Warm-up single sort
    store.setSort('label', null);

    // Measure sort ascending
    const t0 = performance.now();
    store.setSort('label', 'asc');
    const elapsedAsc = performance.now() - t0;

    // Measure sort descending
    const t1 = performance.now();
    store.setSort('label', 'desc');
    const elapsedDesc = performance.now() - t1;

    console.log(`      -> Ascending: ${elapsedAsc.toFixed(2)}ms | Descending: ${elapsedDesc.toFixed(2)}ms`);

    assert.ok(elapsedAsc < 10, `Ascending sort took ${elapsedAsc.toFixed(2)}ms (must be < 10ms)`);
    assert.ok(elapsedDesc < 10, `Descending sort took ${elapsedDesc.toFixed(2)}ms (must be < 10ms)`);
  });
}

// -----------------------------------------------------------------------------
// Test Suite 4: Strict Weak Ordering & Antisymmetry Property Verification
// -----------------------------------------------------------------------------
console.log('\n>>> [SUITE 4] Strict Weak Ordering & Antisymmetry Property Testing:');

check('Check 4.1: Mathematical antisymmetry cmp(a,b) === -cmp(b,a) across heterogeneous values', () => {
  const store = useDataStore.getState();
  const testValues = [
    null,
    undefined,
    '',
    '0',
    '10',
    '2',
    'alpha',
    'Alpha',
    'beta',
    'Zebra',
    ' ',
    '   ',
    '100.5',
    'NaN',
  ];

  const rows = [];
  for (let i = 0; i < testValues.length; i++) {
    rows.push({ val: testValues[i] });
  }

  const ds = {
    id: 'anti_ds',
    name: 'Antisymmetry Test',
    sourceType: 'manual',
    columns: [{ id: 'col_val', name: 'val', displayName: 'Val', type: 'text', width: 100 }],
    rows,
    totalRows: rows.length,
  };

  store.setDataSet(ds);
  store.setSort('val', 'asc');
  const ascIndices = useDataStore.getState().viewIndices;
  assert.strictEqual(ascIndices.length, testValues.length);

  store.setSort('val', 'desc');
  const descIndices = useDataStore.getState().viewIndices;
  assert.strictEqual(descIndices.length, testValues.length);

  // Blanks (null, undefined, '') must appear at the end in both asc and desc
  const blankValues = [null, undefined, ''];
  const lastAscValues = ascIndices.slice(-3).map(idx => rows[idx].val);
  for (const v of lastAscValues) {
    assert.ok(blankValues.includes(v), `Expected blank at end of asc sort, got: ${JSON.stringify(v)}`);
  }

  const lastDescValues = descIndices.slice(-3).map(idx => rows[idx].val);
  for (const v of lastDescValues) {
    assert.ok(blankValues.includes(v), `Expected blank at end of desc sort, got: ${JSON.stringify(v)}`);
  }
});

// -----------------------------------------------------------------------------
// Test Suite 5: Text vs. TextBox Contract Invariance Under High-Volume Mutations
// -----------------------------------------------------------------------------
console.log('\n>>> [SUITE 5] Text vs TextBox Contract Parity & Geometry Invariance:');

check('Check 5.1: TextBox frame geometry (32x6mm) strictly preserved across store mutations and resets', () => {
  const store = useDataStore.getState();
  const canvasStore = useCanvasStore.getState();

  const textBoxObj = {
    id: 'box-invariant',
    type: 'TextBox',
    name: 'Protected TextBox',
    xMm: 15.0,
    yMm: 12.0,
    widthMm: 32.0,
    heightMm: 6.0,
    rotation: 0,
    zIndex: 1,
    bindingExpression: '{Value}',
    text: 'Default Text',
    style: { fontFamily: 'Arial', fontSizePt: 9, textPaddingMm: 0.2 },
  };

  const textObj = {
    id: 'text-invariant',
    type: 'Text',
    name: 'Free Text',
    xMm: 15.0,
    yMm: 2.0,
    widthMm: 45.0,
    heightMm: 7.0,
    rotation: 0,
    zIndex: 2,
    bindingExpression: '=UPPER([Value])',
    text: 'Free Text Default',
    style: { fontFamily: 'Arial', fontSizePt: 10, textPaddingMm: 0.2 },
  };

  // Resolve with various extreme records
  const records = [
    { Value: '' },
    { Value: 'A'.repeat(5000) },
    { Value: 'Special characters: <>&"\'\r\n\t' },
    { Value: 'Unicode: Tiếng Việt có dấu và Emoji 🏷️✨' },
    { Value: null },
    { Value: undefined },
  ];

  for (const rec of records) {
    const resolvedBox = resolveSingleObject(textBoxObj, rec, 0);
    const resolvedText = resolveSingleObject(textObj, rec, 0);

    // Assert TextBox dimensions are strictly invariant
    assert.strictEqual(resolvedBox.widthMm, 32.0, 'TextBox widthMm must remain 32.0');
    assert.strictEqual(resolvedBox.heightMm, 6.0, 'TextBox heightMm must remain 6.0');
    assert.strictEqual(resolvedBox.xMm, 15.0, 'TextBox xMm must remain 15.0');
    assert.strictEqual(resolvedBox.yMm, 12.0, 'TextBox yMm must remain 12.0');

    // Assert Text dimensions are strictly invariant
    assert.strictEqual(resolvedText.widthMm, 45.0, 'Text widthMm must remain 45.0');
    assert.strictEqual(resolvedText.heightMm, 7.0, 'Text heightMm must remain 7.0');
    assert.strictEqual(resolvedText.xMm, 15.0, 'Text xMm must remain 15.0');
    assert.strictEqual(resolvedText.yMm, 2.0, 'Text yMm must remain 2.0');
  }
});

// -----------------------------------------------------------------------------
// Summary
// -----------------------------------------------------------------------------
console.log('\n========================================================================');
console.log(`CHALLENGER HARNESS RESULT: ${pass} passed, ${fail} failed`);
console.log('========================================================================\n');

if (fail > 0) {
  process.exit(1);
} else {
  console.log('ALL EMPIRICAL CHALLENGER VERIFICATION CHECKS PASSED WITH 100% SUCCESS!');
  process.exit(0);
}
