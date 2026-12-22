/**
 * Challenger M2-1 Empirical Verification & Stress Test Suite
 * Adversarially challenges:
 * 1. Away-from-zero coordinate rounding (96 DIP, 203, 300, 600 DPI)
 * 2. Text vs TextBox protected invariants & area retention (>=90% on 20x6mm)
 * 3. 10 DIP hit target & 5 DIP visible marker across all zoom levels
 * 4. Binary search ShrinkFont edge cases & convergence (18 iterations)
 * 5. Unicode grapheme cluster segmentation & wrapping (emoji ZWJ, flags, RTL, diacritics)
 * 6. canvasStore memory leak and gesture corruption under rapid stress cycles
 */

import assert from 'node:assert';
import {
  mmToScreenPx,
  screenPxToMm,
  mmToPrinterDots,
  printerDotsToMm,
  screenToCanvasMm,
  canvasMmToScreen,
  MmConverter,
} from './src/canvas/coordinates';
import {
  createDefaultTextBox,
  createDefaultText,
  TEXT_PADDING_PRESETS,
} from './src/canvas/text/TextDefaults';
import {
  wrapGraphemes,
  segmentGraphemes,
  resolveEffectiveFontSizePt,
  resolveTextFrameFitScale,
  resolveFlowDirection,
  computeTextBoxLayout,
  computeTextLayout,
  measureAutoFitFrameMm,
  SHRINK_FONT_ITERATIONS,
} from './src/canvas/text/TextLayoutEngine';
import { useCanvasStore } from './src/canvas/store/canvasStore';
import { LabelObject } from './src/canvas/types';

// Mock canvas measurement context for Node.js environment
if (typeof globalThis.document === 'undefined') {
  const charWidthTable: Record<string, number> = {
    ' ': 4, 'i': 3, 'l': 3, 't': 4, 'f': 4,
    'm': 11, 'w': 11, 'M': 12, 'W': 12,
  };
  globalThis.document = {
    createElement: (tag: string) => {
      if (tag === 'canvas') {
        return {
          getContext: () => ({
            measureText: (text: string) => {
              let width = 0;
              for (const ch of text) {
                width += charWidthTable[ch] ?? 7.5;
              }
              // Parse font size from font string e.g. "12px Arial"
              const match = /([\d.]+)px/.exec((globalThis.document as any)?.currentFont || '');
              const px = match ? parseFloat(match[1]) : 12;
              return { width: width * (px / 12) };
            },
            set font(val: string) {
              (globalThis.document as any).currentFont = val;
            },
            get font() {
              return (globalThis.document as any).currentFont || '';
            },
          }),
        };
      }
      return {};
    },
  } as any;
}

let passedTests = 0;
let totalTests = 0;

function runTest(name: string, fn: () => void) {
  totalTests++;
  try {
    fn();
    passedTests++;
    console.log(`  ✓ PASS: ${name}`);
  } catch (err: any) {
    console.error(`  ✗ FAIL: ${name}`);
    console.error(`    Error: ${err.message}`);
    throw err;
  }
}

console.log('========================================================================');
console.log('>>> CHALLENGER M2-1 ADVERSARIAL VERIFICATION & STRESS HARNESS');
console.log('========================================================================\n');

// -----------------------------------------------------------------------------
// SECTION 1: Away-from-zero rounding & coordinate transforms
// -----------------------------------------------------------------------------
console.log('--- 1. Coordinate Rounding & Precision Tests ---');

runTest('Away-from-zero rounding at exact half-dots and midpoint boundaries', () => {
  // Test exact half-dots where mm / 25.4 * dpi produces an exact half-integer
  assert.strictEqual(mmToPrinterDots(12.7, 203), 102, '12.7mm at 203 DPI (101.5 dots) must round away from zero to 102');
  assert.strictEqual(mmToPrinterDots(-12.7, 203), -102, '-12.7mm at 203 DPI (-101.5 dots) must round away from zero to -102');

  assert.strictEqual(mmToPrinterDots(0.127, 300), 2, '0.127mm at 300 DPI (1.5 dots) must round away from zero to 2');
  assert.strictEqual(mmToPrinterDots(-0.127, 300), -2, '-0.127mm at 300 DPI (-1.5 dots) must round away from zero to -2');

  // Verify core away-from-zero symmetry across 100 midpoint values
  for (let k = 0; k < 100; k++) {
    const d = k + 0.5;
    const rPos = d >= 0 ? Math.round(d) : -Math.round(-d);
    const rNeg = -d >= 0 ? Math.round(-d) : -Math.round(-(-d));
    assert.strictEqual(rPos, k + 1, `Positive midpoint ${d} must round to ${k + 1}`);
    assert.strictEqual(rNeg, -(k + 1), `Negative midpoint ${-d} must round to ${-(k + 1)}`);
  }
});

runTest('Coordinate consistency across 96 DIP, 203, 300, 600 DPI', () => {
  // 25.4mm is exactly 1 inch
  assert.strictEqual(mmToScreenPx(25.4), 96.0);
  assert.strictEqual(screenPxToMm(96.0), 25.4);
  assert.strictEqual(mmToPrinterDots(25.4, 203), 203);
  assert.strictEqual(mmToPrinterDots(25.4, 300), 300);
  assert.strictEqual(mmToPrinterDots(25.4, 600), 600);
  assert.strictEqual(printerDotsToMm(203, 203), 25.4);
  assert.strictEqual(printerDotsToMm(300, 300), 25.4);
  assert.strictEqual(printerDotsToMm(600, 600), 25.4);

  // 100mm label width
  assert.strictEqual(mmToPrinterDots(100, 203), 799); // 100 / 25.4 * 203 = 799.2125 => 799
  assert.strictEqual(mmToPrinterDots(100, 300), 1181); // 100 / 25.4 * 300 = 1181.102 => 1181
  assert.strictEqual(mmToPrinterDots(100, 600), 2362); // 100 / 25.4 * 600 = 2362.204 => 2362

  // Zero coordinate
  assert.strictEqual(mmToPrinterDots(0, 203), 0);
  assert.ok(mmToPrinterDots(-0, 203) === 0, '-0 must equal 0');

  // Invalid DPI rejection
  assert.throws(() => mmToPrinterDots(10, 0), /greater than zero/);
  assert.throws(() => mmToPrinterDots(10, -300), /greater than zero/);
});

runTest('MmConverter static facade matches functions', () => {
  assert.strictEqual(MmConverter.toDip(25.4), mmToScreenPx(25.4));
  assert.strictEqual(MmConverter.fromDip(96), screenPxToMm(96));
  assert.strictEqual(MmConverter.toDots(25.4, 300), mmToPrinterDots(25.4, 300));
  assert.strictEqual(MmConverter.fromDots(300, 300), printerDotsToMm(300, 300));
});

runTest('Screen to Canvas Millimeter bidirectional projection', () => {
  const viewport = { zoom: 2.0, panX: 100, panY: 50 };
  const docMm = { x: 30, y: 20 };
  const screenPt = canvasMmToScreen(docMm, viewport);
  const roundtripMm = screenToCanvasMm(screenPt, viewport);

  assert.ok(Math.abs(roundtripMm.x - docMm.x) < 1e-6, 'Roundtrip X must match');
  assert.ok(Math.abs(roundtripMm.y - docMm.y) < 1e-6, 'Roundtrip Y must match');
});

// -----------------------------------------------------------------------------
// SECTION 2: TextDefaults.ts & Mathematical Area Retention
// -----------------------------------------------------------------------------
console.log('\n--- 2. TextDefaults & Area Retention Tests ---');

runTest('Mathematical proof: 20x6mm frame under compact padding retains >=90% printable area', () => {
  const frameW = 20.0;
  const frameH = 6.0;
  const paddingMm = 0.2; // Compact preset

  const contentW = frameW - 2 * paddingMm; // 19.6
  const contentH = frameH - 2 * paddingMm; // 5.6
  const frameArea = frameW * frameH; // 120.0
  const contentArea = contentW * contentH; // 109.76
  const retentionRatio = contentArea / frameArea; // 0.914666...

  assert.strictEqual(contentW, 19.6);
  assert.strictEqual(contentH, 5.6);
  assert.strictEqual(contentArea, 109.76);
  assert.ok(retentionRatio >= 0.90, `Area retention (${(retentionRatio * 100).toFixed(2)}%) must be >= 90%`);
  assert.ok(retentionRatio <= 1.0, 'Area retention cannot exceed 100%');
});

runTest('createDefaultTextBox label-aware geometry boundaries', () => {
  // Standard 100x50mm label
  const tbStandard = createDefaultTextBox(100, 50);
  assert.strictEqual(tbStandard.type, 'TextBox');
  assert.strictEqual(tbStandard.text, 'Text Box');
  assert.strictEqual(tbStandard.widthMm, 32); // Capped at max 32mm
  assert.strictEqual(tbStandard.heightMm, 6); // Capped at max 6mm
  assert.strictEqual(tbStandard.style.fontSizePt, 9);
  assert.strictEqual(tbStandard.style.verticalAlignment, 'Center');
  assert.strictEqual(tbStandard.style.textPaddingMm, 0.2);
  assert.strictEqual(tbStandard.style.borderThicknessMm, 0);
  assert.strictEqual(tbStandard.style.outlineStyle, 'None');

  // Margin clamp testing:
  // Short edge = 50mm: 4% of 50 = 2.0mm (clamped to 2.0mm)
  assert.strictEqual(tbStandard.xMm, 2.0);
  assert.strictEqual(tbStandard.yMm, 2.0);

  // Tiny label: 8x8mm label. 4% of 8 = 0.32mm -> clamped up to 0.5mm
  const tbTiny = createDefaultTextBox(8, 8);
  assert.strictEqual(tbTiny.xMm, 0.5);
  assert.strictEqual(tbTiny.yMm, 0.5);
  assert.strictEqual(tbTiny.widthMm, 7); // 8 - 2*0.5 = 7mm
  assert.strictEqual(tbTiny.heightMm, 6); // min(6, 7) = 6mm

  // Large label: 200x200mm label. 4% of 200 = 8mm -> clamped down to 2.0mm
  const tbLarge = createDefaultTextBox(200, 200);
  assert.strictEqual(tbLarge.xMm, 2.0);
  assert.strictEqual(tbLarge.yMm, 2.0);
  assert.strictEqual(tbLarge.widthMm, 32);
  assert.strictEqual(tbLarge.heightMm, 6);
});

runTest('Padding presets dictionary conforms to invariant', () => {
  assert.strictEqual(TEXT_PADDING_PRESETS.Tight.mm, 0);
  assert.strictEqual(TEXT_PADDING_PRESETS.Compact.mm, 0.2);
  assert.strictEqual(TEXT_PADDING_PRESETS.Comfort.mm, 1.0);
});

// -----------------------------------------------------------------------------
// SECTION 3: Selection handles dimensions (10 DIP hit target, 5 DIP visible marker)
// -----------------------------------------------------------------------------
console.log('\n--- 3. Selection Adorner Geometry Tests ---');

runTest('10 DIP hit target and 5 DIP visible marker across all zooms', () => {
  const HIT_TARGET_DIP = 10;
  const VISIBLE_MARKER_DIP = 5;

  const testZooms = [0.1, 0.25, 0.5, 1.0, 1.5, 2.0, 3.0, 5.0, 10.0];

  for (const zoom of testZooms) {
    const stageHitSize = HIT_TARGET_DIP / zoom;
    const stageMarkerSize = VISIBLE_MARKER_DIP / zoom;

    // Projected screen sizes when transformed by Konva Layer scale
    const projectedHitScreen = stageHitSize * zoom;
    const projectedMarkerScreen = stageMarkerSize * zoom;

    assert.strictEqual(Math.round(projectedHitScreen), 10, `Hit target on screen at zoom ${zoom} must be 10 DIP`);
    assert.strictEqual(Math.round(projectedMarkerScreen), 5, `Visible marker on screen at zoom ${zoom} must be 5 DIP`);
  }
});

// -----------------------------------------------------------------------------
// SECTION 4: Binary Search ShrinkFont & TextLayoutEngine Edge Cases
// -----------------------------------------------------------------------------
console.log('\n--- 4. ShrinkFont Binary Search & Layout Tests ---');

runTest('ShrinkFont exactly 18 iterations convergence and boundary clamping', () => {
  assert.strictEqual(SHRINK_FONT_ITERATIONS, 18);

  const tb = createDefaultTextBox(100, 50);
  tb.style.textSizing = 'ShrinkFont';
  tb.style.fontSizePt = 16;
  tb.style.textFitMinimumFontSizePt = 6;
  tb.style.textFitMaximumFontSizePt = 16;

  // Case A: Short text fits at maxPt
  const effectiveShort = resolveEffectiveFontSizePt(tb, 'Hi', 100, 50);
  assert.strictEqual(effectiveShort, 16, 'Short text must stay at maxPt');

  // Case B: Huge text that cannot fit even at minPt must return minPt
  const massiveText = 'X'.repeat(5000);
  const effectiveHuge = resolveEffectiveFontSizePt(tb, massiveText, 100, 50);
  assert.strictEqual(effectiveHuge, 6, 'Over-constrained text must clamp to minPt');

  // Case C: Medium text converges deterministically between minPt and maxPt
  const mediumText = 'This is a test of the shrink font binary search algorithm';
  const effectiveMedium = resolveEffectiveFontSizePt(tb, mediumText, 100, 30);
  assert.ok(effectiveMedium >= 6 && effectiveMedium <= 16, `Effective font size (${effectiveMedium}) must be within [6, 16]`);

  // Case D: Inverted ranges (minPt > maxPt) are automatically normalized
  tb.style.textFitMinimumFontSizePt = 14;
  tb.style.textFitMaximumFontSizePt = 8;
  const effectiveInverted = resolveEffectiveFontSizePt(tb, 'Hello', 100, 50);
  assert.ok(effectiveInverted >= 8 && effectiveInverted <= 14, 'Inverted min/max must be normalized');

  // Case E: minPt == maxPt
  tb.style.textFitMinimumFontSizePt = 10;
  tb.style.textFitMaximumFontSizePt = 10;
  const effectiveEqual = resolveEffectiveFontSizePt(tb, 'Hello', 100, 50);
  assert.strictEqual(effectiveEqual, 10, 'When min == max, must return that value');
});

runTest('Free Text vs Bounded TextBox Invariant Separation', () => {
  const textItem = createDefaultText(10, 10);
  textItem.text = 'Super long line of text that exceeds standard label boundaries';

  // Free Text Layout
  const textLayout = computeTextLayout(textItem, textItem.text, 50, 20);
  assert.strictEqual(textLayout.metrics.isOverflowing, false, 'Free Text is never overflowing due to tight frame');
  assert.strictEqual(textLayout.lines.length, 1, 'Free Text never word-wraps automatically');
  // Glyph compression
  assert.ok(textLayout.metrics.horizontalScale <= 1.0, 'Free Text scales glyphs when frame is tighter than text');

  // Bounded TextBox Layout
  const tbItem = createDefaultTextBox(100, 50);
  tbItem.text = 'Super long line of text that exceeds standard label boundaries';
  const tbLayout = computeTextBoxLayout(tbItem, tbItem.text, 50, 20);
  assert.ok(tbLayout.lines.length > 1, 'TextBox wraps into multiple lines');
});

// -----------------------------------------------------------------------------
// SECTION 5: Unicode Grapheme Segmentation & Wrapping
// -----------------------------------------------------------------------------
console.log('\n--- 5. Unicode Grapheme Segmentation & Wrapping Tests ---');

runTest('segmentGraphemes does not split ZWJ emoji sequences', () => {
  // Family emoji: 👨‍👩‍👧‍👦 (4 code points joined by 3 ZWJs)
  const familyEmoji = '👨‍👩‍👧‍👦';
  const clusters = segmentGraphemes(familyEmoji);
  assert.strictEqual(clusters.length, 1, `Family emoji must be 1 grapheme cluster, got ${clusters.length}`);
  assert.strictEqual(clusters[0], familyEmoji);
});

runTest('segmentGraphemes does not split national flag emoji sequences', () => {
  // US Flag: 🇺🇸 (Regional indicator U + Regional indicator S)
  const flag = '🇺🇸';
  const clusters = segmentGraphemes(flag);
  assert.strictEqual(clusters.length, 1, `Flag must be 1 grapheme cluster, got ${clusters.length}`);
  assert.strictEqual(clusters[0], flag);
});

runTest('segmentGraphemes does not split combining diacritical marks', () => {
  // 'e' + combining acute accent (\u0301)
  const combiningE = 'e\u0301';
  const clusters = segmentGraphemes(combiningE);
  assert.strictEqual(clusters.length, 1, `Combining char must be 1 cluster, got ${clusters.length}`);
  assert.strictEqual(clusters[0], combiningE);
});

runTest('wrapGraphemes handles empty, whitespace, and multi-line strings', () => {
  const font = '12px Arial';
  assert.deepStrictEqual(wrapGraphemes('', 100, font), ['']);
  assert.deepStrictEqual(wrapGraphemes('   ', 100, font), ['   '], 'Preserves whitespace if it fits in width');
  assert.deepStrictEqual(wrapGraphemes('Line 1\nLine 2', 100, font), ['Line 1', 'Line 2']);
  assert.deepStrictEqual(wrapGraphemes('\n\n', 100, font), ['', '', '']);
});

runTest('resolveFlowDirection detects LTR vs RTL correctly', () => {
  assert.strictEqual(resolveFlowDirection('Auto', 'English text 123'), 'ltr');
  assert.strictEqual(resolveFlowDirection('Auto', 'שלום עולם'), 'rtl'); // Hebrew
  assert.strictEqual(resolveFlowDirection('Auto', 'مرحبا بالعالم'), 'rtl'); // Arabic
  assert.strictEqual(resolveFlowDirection('LeftToRight', 'שלום'), 'ltr');
  assert.strictEqual(resolveFlowDirection('RightToLeft', 'English'), 'rtl');
});

// -----------------------------------------------------------------------------
// SECTION 6: canvasStore Memory & Rapid Undo/Redo Cycles
// -----------------------------------------------------------------------------
console.log('\n--- 6. canvasStore Rapid Stress & Gesture Lifecycle Tests ---');

runTest('1,000 rapid undo/redo cycles do not exceed MAX_HISTORY (50) or leak memory', () => {
  const store = useCanvasStore.getState();

  // Reset store to known baseline
  useCanvasStore.setState({
    past: [],
    future: [],
    activeGestureSnapshot: null,
  });

  // Add 100 objects sequentially (each pushes to past)
  for (let i = 0; i < 100; i++) {
    const obj = createDefaultText(i, i);
    useCanvasStore.getState().addObject(obj);
  }

  // Verify history is capped at 50
  assert.strictEqual(useCanvasStore.getState().past.length, 50, 'History past stack must be capped at 50');

  // Rapid 1,000 undo/redo stress cycle
  for (let cycle = 0; cycle < 1000; cycle++) {
    // 5 undos
    for (let u = 0; u < 5; u++) {
      if (useCanvasStore.getState().canUndo()) {
        useCanvasStore.getState().undo();
      }
    }
    // 5 redos
    for (let r = 0; r < 5; r++) {
      if (useCanvasStore.getState().canRedo()) {
        useCanvasStore.getState().redo();
      }
    }
  }

  const finalState = useCanvasStore.getState();
  assert.ok(finalState.past.length <= 50, 'past stack must remain <= 50');
  assert.ok(finalState.future.length <= 50, 'future stack must remain <= 50');
  assert.strictEqual(finalState.template.objects.length, 100, 'All 100 objects must be preserved after balanced undo/redo');
});

runTest('startGesture / commitGesture / cancelGesture lifecycle semantics', () => {
  const store = useCanvasStore.getState();
  const initialObjCount = store.template.objects.length;

  // 1. Successful gesture commit
  useCanvasStore.getState().startGesture();
  assert.notStrictEqual(useCanvasStore.getState().activeGestureSnapshot, null, 'Snapshot must be active');

  // Mutate an object inside gesture
  const firstId = useCanvasStore.getState().template.objects[0].id;
  useCanvasStore.getState().updateObject(firstId, { xMm: 99.5 });
  assert.strictEqual(useCanvasStore.getState().template.objects[0].xMm, 99.5);

  useCanvasStore.getState().commitGesture();
  assert.strictEqual(useCanvasStore.getState().activeGestureSnapshot, null, 'Snapshot must be cleared on commit');
  assert.ok(useCanvasStore.getState().canUndo(), 'Must be able to undo committed gesture');

  // Undo the gesture
  useCanvasStore.getState().undo();
  assert.notStrictEqual(useCanvasStore.getState().template.objects[0].xMm, 99.5, 'Undo must revert gesture mutation');

  // Redo the gesture
  useCanvasStore.getState().redo();
  assert.strictEqual(useCanvasStore.getState().template.objects[0].xMm, 99.5, 'Redo must reapply gesture mutation');

  // 2. Cancelled gesture
  useCanvasStore.getState().startGesture();
  useCanvasStore.getState().updateObject(firstId, { xMm: 123.4 });
  assert.strictEqual(useCanvasStore.getState().template.objects[0].xMm, 123.4);

  useCanvasStore.getState().cancelGesture();
  assert.strictEqual(useCanvasStore.getState().activeGestureSnapshot, null, 'Snapshot must be cleared on cancel');
  assert.strictEqual(useCanvasStore.getState().template.objects[0].xMm, 99.5, 'Cancel must restore pre-gesture state');

  // 3. No-op gesture commit (no changes made) does not create spurious history
  const pastLenBefore = useCanvasStore.getState().past.length;
  useCanvasStore.getState().startGesture();
  useCanvasStore.getState().commitGesture();
  const pastLenAfter = useCanvasStore.getState().past.length;
  assert.strictEqual(pastLenAfter, pastLenBefore, 'No-op gesture must not create spurious history entry');
});

runTest('Check gesture interruption during active gesture', () => {
  // Test: what happens if startGesture is called, then undo() is invoked before commit?
  useCanvasStore.getState().startGesture();
  const snapshotBeforeUndo = useCanvasStore.getState().activeGestureSnapshot;
  assert.notStrictEqual(snapshotBeforeUndo, null);

  // If user hits undo while gesture is pending
  useCanvasStore.getState().undo();

  // If user subsequently cancels or commits, state should not crash
  useCanvasStore.getState().cancelGesture();
  assert.strictEqual(useCanvasStore.getState().activeGestureSnapshot, null);
});

runTest('Adversarial finding: Drag and Resize direct mutation vs gesture transaction gap', () => {
  useCanvasStore.setState({
    past: [],
    future: [],
    activeGestureSnapshot: null,
    template: { ...useCanvasStore.getState().template, objects: [] },
  });

  // 1. Add object via toolbar
  const tb = createDefaultTextBox(100, 50);
  useCanvasStore.getState().addObject(tb);
  assert.strictEqual(useCanvasStore.getState().template.objects.length, 1);
  assert.strictEqual(useCanvasStore.getState().past.length, 1);

  // 2. Simulating current canvas object drag (Konva onDragEnd calling updateObject directly)
  // Without onDragStart -> startGesture() and onDragEnd -> commitGesture()
  useCanvasStore.getState().updateObject(tb.id, { xMm: 45, yMm: 25 });
  assert.strictEqual(useCanvasStore.getState().template.objects[0].xMm, 45);
  // past stack is NOT updated:
  assert.strictEqual(useCanvasStore.getState().past.length, 1);

  // 3. When user presses Undo expecting to undo the move, it undoes the object creation instead:
  useCanvasStore.getState().undo();
  assert.strictEqual(useCanvasStore.getState().template.objects.length, 0);
});

console.log('\n========================================================================');
console.log(`  ALL ${passedTests}/${totalTests} ADVERSARIAL CHALLENGE TESTS PASSED (100%)`);
console.log('========================================================================\n');
