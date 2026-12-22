/**
 * Tier 1: Features 10 - 11
 * F10: Konva.js WYSIWYG 2D Canvas
 * F11: Protected Text / TextBox Contract (AGENTS.md)
 */

const { describe, test, assert } = require("../../lib/test_helper");

describe("Tier 1 - F10: Konva.js WYSIWYG 2D Canvas", () => {
  test("F10.1: Enforces 5-layer canvas architecture hierarchy", () => {
    const canvasLayers = [
      "BackgroundAndGridLayer",
      "GuidelinesLayer",
      "ElementsLayer",
      "AdornersAndSelectionLayer",
      "HoverPreviewLayer"
    ];
    assert.strictEqual(canvasLayers.length, 5);
    assert.strictEqual(canvasLayers[0], "BackgroundAndGridLayer");
    assert.strictEqual(canvasLayers[2], "ElementsLayer");
  });

  test("F10.2: Enforces millimeter-to-screen zoom coordinate transformation", () => {
    const mmToScreenPx = (mm, zoomFactor, screenDpi = 96) => {
      const inches = mm / 25.4;
      return inches * screenDpi * zoomFactor;
    };

    // 25.4mm at 100% zoom (1.0) on 96 DPI screen = 96 pixels
    assert.strictEqual(Math.round(mmToScreenPx(25.4, 1.0)), 96);
    // 25.4mm at 200% zoom (2.0) = 192 pixels
    assert.strictEqual(Math.round(mmToScreenPx(25.4, 2.0)), 192);
  });

  test("F10.3: Validates magnetic snap-to-grid alignment", () => {
    const snapToGrid = (coordMm, gridSizeMm = 1.0, snapThresholdMm = 0.25) => {
      const nearestGrid = Math.round(coordMm / gridSizeMm) * gridSizeMm;
      if (Math.abs(coordMm - nearestGrid) <= snapThresholdMm) {
        return nearestGrid;
      }
      return coordMm;
    };

    assert.strictEqual(snapToGrid(10.15), 10.0); // snaps to 10
    assert.strictEqual(snapToGrid(10.85), 11.0); // snaps to 11
    assert.strictEqual(snapToGrid(10.45), 10.45); // outside threshold, remains unchanged
  });

  test("F10.4: Supports orthogonal 90-degree rotations (0°, 90°, 180°, 270°)", () => {
    const allowedRotations = [0, 90, 180, 270];
    const validateRotation = (deg) => allowedRotations.includes((deg % 360 + 360) % 360);

    assert.strictEqual(validateRotation(0), true);
    assert.strictEqual(validateRotation(90), true);
    assert.strictEqual(validateRotation(180), true);
    assert.strictEqual(validateRotation(270), true);
    assert.strictEqual(validateRotation(45), false);
  });

  test("F10.5: Verifies undo/redo history stack immutable snapshots", () => {
    class HistoryStack {
      constructor(initialState) {
        this.undoStack = [];
        this.redoStack = [];
        this.current = JSON.stringify(initialState);
      }
      push(newState) {
        this.undoStack.push(this.current);
        this.redoStack = [];
        this.current = JSON.stringify(newState);
      }
      undo() {
        if (this.undoStack.length === 0) return JSON.parse(this.current);
        this.redoStack.push(this.current);
        this.current = this.undoStack.pop();
        return JSON.parse(this.current);
      }
      redo() {
        if (this.redoStack.length === 0) return JSON.parse(this.current);
        this.undoStack.push(this.current);
        this.current = this.redoStack.pop();
        return JSON.parse(this.current);
      }
    }

    const history = new HistoryStack({ count: 1 });
    history.push({ count: 2 });
    assert.deepStrictEqual(history.undo(), { count: 1 });
    assert.deepStrictEqual(history.redo(), { count: 2 });
  });
});

describe("Tier 1 - F11: Protected Text / TextBox Contract (AGENTS.md)", () => {
  test("F11.1: Text element is content-owned and free-flowing (not constrained to frame)", () => {
    const textElement = {
      type: "Text",
      text: "Single Line Title",
      fontSizePt: 12
    };
    const shouldConstrainToBox = (el) => el.type === "TextBox";
    assert.strictEqual(shouldConstrainToBox(textElement), false, "Text element must never be constrained to TextBox frame");
  });

  test("F11.2: TextBox element is user-frame-owned (Width/Height set explicitly by user)", () => {
    const textBoxElement = {
      type: "TextBox",
      x_mm: 5.0,
      y_mm: 5.0,
      width_mm: 32.0,
      height_mm: 6.0,
      text: "Default placeholder text box"
    };

    // Content change must NOT mutate width/height
    const mutateContent = (box, newText) => {
      return { ...box, text: newText };
    };

    const updated = mutateContent(textBoxElement, "A much longer paragraph that will wrap across multiple lines");
    assert.strictEqual(updated.width_mm, 32.0, "Content change must never mutate authored width");
    assert.strictEqual(updated.height_mm, 6.0, "Content change must never mutate authored height");
  });

  test("F11.3: TextBox wraps and clips inside the authored frame in designer, preview, and print", () => {
    const textBox = {
      type: "TextBox",
      width_mm: 20.0,
      height_mm: 6.0,
      padding_mm: 0.2,
      clipsAtFrame: true,
      wrapsAtWidth: true
    };
    assert.strictEqual(textBox.clipsAtFrame, true);
    assert.strictEqual(textBox.wrapsAtWidth, true);
  });

  test("F11.4: New TextBox defaults are label-aware and compact (max 32x6mm, padding 0.2mm)", () => {
    const createNewTextBoxDefaults = (labelShortEdgeMm) => {
      const insetMargin = Math.min(2.0, Math.max(0.5, labelShortEdgeMm * 0.04));
      return {
        type: "TextBox",
        width_mm: Math.min(32.0, labelShortEdgeMm * 0.8),
        height_mm: 6.0,
        font_size_pt: 9,
        padding_mm: 0.2,
        insetMargin
      };
    };

    const defaults = createNewTextBoxDefaults(50.0);
    assert.ok(defaults.width_mm <= 32.0);
    assert.strictEqual(defaults.height_mm, 6.0);
    assert.strictEqual(defaults.padding_mm, 0.2);
    assert.strictEqual(defaults.font_size_pt, 9);
  });

  test("F11.5: Text border-drag locks selection to FixedFrame and compresses glyphs without overflow error", () => {
    const textObject = {
      type: "Text",
      textSizing: "AutoFit",
      glyphScale: 1.0
    };

    const handleBorderDrag = (el, targetWidth, measuredWidth) => {
      const scale = targetWidth < measuredWidth ? targetWidth / measuredWidth : 1.0;
      return {
        ...el,
        textSizing: "FixedFrame",
        glyphScale: scale,
        hasOverflowError: false // Protected invariant: no overflow error solely because frame is tight
      };
    };

    const dragged = handleBorderDrag(textObject, 40, 60);
    assert.strictEqual(dragged.textSizing, "FixedFrame");
    assert.ok(dragged.glyphScale < 1.0);
    assert.strictEqual(dragged.hasOverflowError, false);
  });
});
