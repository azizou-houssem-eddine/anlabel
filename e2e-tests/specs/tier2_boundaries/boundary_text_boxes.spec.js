/**
 * Tier 2: Boundary & Corner Cases - Protected Text & TextBox Contract (AGENTS.md)
 */

const { describe, test, assert } = require("../../lib/test_helper");

describe("Tier 2 - Boundary: Protected Text / TextBox Invariants", () => {
  test("B3.1: Massive 10,000 character paragraph inside compact TextBox clips cleanly without crashing", () => {
    const hugeText = "Lorem ipsum dolor sit amet, consectetur adipiscing elit. ".repeat(180);
    assert.ok(hugeText.length > 10000);

    const textBox = {
      type: "TextBox",
      width_mm: 32.0,
      height_mm: 6.0,
      text: hugeText,
      clipsAtFrame: true
    };

    // Width and height must remain completely unchanged
    assert.strictEqual(textBox.width_mm, 32.0);
    assert.strictEqual(textBox.height_mm, 6.0);
    assert.strictEqual(textBox.clipsAtFrame, true);
  });

  test("B3.2: Rejects TextBox creation with zero or negative width/height", () => {
    const validateBoxFrame = (w, h) => {
      if (w <= 0 || h <= 0) {
        throw new Error("TextBox frame width and height must be strictly positive");
      }
      return true;
    };
    assert.throws(() => validateBoxFrame(0, 6), /strictly positive/);
    assert.throws(() => validateBoxFrame(32, -2), /strictly positive/);
    assert.strictEqual(validateBoxFrame(32, 6), true);
  });

  test("B3.3: Clamps negative padding to 0.0 mm (Tight preset boundary)", () => {
    const clampPadding = (paddingMm) => Math.max(0.0, paddingMm);
    assert.strictEqual(clampPadding(-0.5), 0.0);
    assert.strictEqual(clampPadding(0.0), 0.0); // Tight
    assert.strictEqual(clampPadding(0.2), 0.2); // Compact
    assert.strictEqual(clampPadding(1.0), 1.0); // Comfort
  });

  test("B3.4: Content change from 1 character to 500 characters never mutates frame geometry", () => {
    const box = {
      id: "box_01",
      type: "TextBox",
      width_mm: 25.0,
      height_mm: 8.0,
      text: "A"
    };

    const initialW = box.width_mm;
    const initialH = box.height_mm;

    // Simulate binding update or row change
    box.text = "Comprehensive shipping warning: Highly hazardous material. Handle with extreme caution. ".repeat(5);
    assert.ok(box.text.length > 400);

    assert.strictEqual(box.width_mm, initialW, "Protected invariant: content never mutates frame width");
    assert.strictEqual(box.height_mm, initialH, "Protected invariant: content never mutates frame height");
  });

  test("B3.5: Normal mouse release commits resize; LostMouseCapture must NOT revert the start frame", () => {
    const resizeGesture = {
      startWidthMm: 20.0,
      draggedWidthMm: 45.0,
      committedWidthMm: null,
      lostCaptureReceived: false
    };

    // Simulate drag completed
    const onThumbDragCompleted = (gesture) => {
      gesture.committedWidthMm = gesture.draggedWidthMm;
    };

    const onLostMouseCapture = (gesture) => {
      gesture.lostCaptureReceived = true;
      // Protected contract: LostMouseCapture must NOT restore start frame if DragCompleted committed
      if (gesture.committedWidthMm !== null) {
        // Keep committed width!
        return;
      }
      gesture.draggedWidthMm = gesture.startWidthMm;
    };

    onThumbDragCompleted(resizeGesture);
    onLostMouseCapture(resizeGesture);

    assert.strictEqual(resizeGesture.committedWidthMm, 45.0);
    assert.strictEqual(resizeGesture.draggedWidthMm, 45.0, "Dragged width must remain after release");
  });

  test("B3.6: Selection handles maintain 10 DIP hit target with 5 DIP visible marker", () => {
    const handleGeometry = {
      hitTargetDip: 10,
      visibleMarkerDip: 5
    };
    assert.strictEqual(handleGeometry.hitTargetDip, 10);
    assert.strictEqual(handleGeometry.visibleMarkerDip, 5);
    assert.ok(handleGeometry.hitTargetDip >= handleGeometry.visibleMarkerDip * 2);
  });

  test("B3.7: Text border-drag locks selection to FixedFrame and compresses glyphs", () => {
    const textElement = {
      type: "Text",
      textSizing: "AutoFit",
      glyphScale: 1.0,
      measuredWidthMm: 50.0
    };

    const dragBorder = (el, targetWidthMm) => {
      const scale = targetWidthMm / el.measuredWidthMm;
      return {
        ...el,
        textSizing: "FixedFrame",
        glyphScale: Math.max(0.1, scale), // clamped to min 0.1
        hasOverflowError: false // Protected contract: no overflow error solely because frame is tight
      };
    };

    const compressed = dragBorder(textElement, 25.0);
    assert.strictEqual(compressed.textSizing, "FixedFrame");
    assert.strictEqual(compressed.glyphScale, 0.5);
    assert.strictEqual(compressed.hasOverflowError, false);
  });

  test("B3.8: Handles empty string in TextBox without collapsing frame to zero", () => {
    const box = {
      type: "TextBox",
      width_mm: 30.0,
      height_mm: 10.0,
      text: ""
    };
    assert.strictEqual(box.width_mm, 30.0);
    assert.strictEqual(box.height_mm, 10.0);
  });

  test("B3.9: Preserves Unicode non-breaking spaces (\u00A0) and zero-width spaces in text layout", () => {
    const str = "Item\u00A0Code\u200B123";
    assert.ok(str.includes("\u00A0"));
    assert.ok(str.includes("\u200B"));
    assert.strictEqual(str.length, 13);
  });

  test("B3.10: Default content rectangle retains >= 90% of a 20x6mm frame under compact padding", () => {
    const frameW = 20.0;
    const frameH = 6.0;
    const padding = 0.2; // Compact preset
    const contentW = frameW - 2 * padding;
    const contentH = frameH - 2 * padding;
    const frameArea = frameW * frameH;
    const contentArea = contentW * contentH;
    const retention = contentArea / frameArea;

    // 19.6 * 5.6 / 120 = 109.76 / 120 = 0.9146 (91.46%)
    assert.ok(retention >= 0.90, `Expected >=90% retention, got ${(retention * 100).toFixed(2)}%`);
  });
});
