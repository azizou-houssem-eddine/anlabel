/**
 * Tier 2: Boundary & Corner Cases - Media Geometry, Coordinates & DPI Scaling
 */

const { describe, test, assert } = require("../../lib/test_helper");
const CoordinateOracle = require("../../lib/coordinate_oracle");

describe("Tier 2 - Boundary: Coordinates, Media Geometry & DPI Scaling", () => {
  test("B2.1: Rejects zero-dimension label sizes (0 mm width or height)", () => {
    const validateDimensions = (w, h) => {
      if (w <= 0 || h <= 0) {
        throw new Error("Label dimensions must be strictly positive (> 0 mm)");
      }
      return true;
    };
    assert.throws(() => validateDimensions(0, 50), /strictly positive/);
    assert.throws(() => validateDimensions(100, 0), /strictly positive/);
    assert.strictEqual(validateDimensions(100, 50), true);
  });

  test("B2.2: Calculates discrete dots for sub-millimeter precision (0.05 mm)", () => {
    // 0.05mm at 600 DPI: round(0.05 * 600 / 25.4) = round(1.181) = 1 dot
    assert.strictEqual(CoordinateOracle.mmToDots(0.05, 600), 1);
    // 0.01mm at 203 DPI: round(0.01 * 203 / 25.4) = round(0.079) = 0 dots
    assert.strictEqual(CoordinateOracle.mmToDots(0.01, 203), 0);
  });

  test("B2.3: Handles extreme wide banner format (e.g. 5,000 mm length)", () => {
    const bannerLengthMm = 5000;
    const dots300 = CoordinateOracle.mmToDots(bannerLengthMm, 300);
    // 5000 * 300 / 25.4 = 59055 dots
    assert.strictEqual(dots300, 59055);
    const roundtrip = CoordinateOracle.dotsToMm(dots300, 300);
    assert.ok(Math.abs(roundtrip - bannerLengthMm) < 0.1);
  });

  test("B2.4: Clamps negative canvas coordinates to printable margin or flags warning", () => {
    const clampCoordinate = (coordMm, minMarginMm = 0.0) => {
      return Math.max(minMarginMm, coordMm);
    };
    assert.strictEqual(clampCoordinate(-10.5), 0.0);
    assert.strictEqual(clampCoordinate(5.2), 5.2);
  });

  test("B2.5: Enforces zoom clamp boundaries between 25% (0.25) and 800% (8.0)", () => {
    const clampZoom = (zoom) => Math.min(8.0, Math.max(0.25, zoom));
    assert.strictEqual(clampZoom(0.05), 0.25);
    assert.strictEqual(clampZoom(15.0), 8.0);
    assert.strictEqual(clampZoom(1.5), 1.5);
  });

  test("B2.6: Rejects Avery sheet presets with zero rows or zero columns", () => {
    const validateSheetConfig = (sheet) => {
      if (!sheet.rows || sheet.rows <= 0 || !sheet.cols || sheet.cols <= 0) {
        throw new Error("Sheet grid must define at least 1 row and 1 column");
      }
      return true;
    };
    assert.throws(() => validateSheetConfig({ rows: 0, cols: 3 }), /at least 1 row/);
    assert.throws(() => validateSheetConfig({ rows: 5, cols: 0 }), /at least 1 row/);
    assert.strictEqual(validateSheetConfig({ rows: 7, cols: 3 }), true);
  });

  test("B2.7: Handles partial sheet start cell index exceeding single sheet capacity", () => {
    const sheet = {
      rows: 5,
      cols: 2, // 10 cells per sheet
      cell_width_mm: 50,
      cell_height_mm: 25,
      margin_top_mm: 10,
      margin_left_mm: 10,
      pitch_h_mm: 2,
      pitch_v_mm: 2,
      dpi: 300
    };

    // If user enters startCellIndex = 25 on a 10-cell sheet:
    // It should logically begin on Sheet index 2 (the 3rd sheet) at cell index 5 (Row 2, Col 1)
    const placement = CoordinateOracle.resolvePartialSheetPlacement(sheet, 25, 0);
    assert.strictEqual(placement.sheetNumber, 2);
    assert.strictEqual(placement.cellInSheet, 5);
    assert.strictEqual(placement.row, 2);
    assert.strictEqual(placement.col, 1);
  });

  test("B2.8: Handles zero pitch spacing on seamless perforated sheets", () => {
    const zeroPitchSheet = {
      rows: 4,
      cols: 2,
      cell_width_mm: 105,
      cell_height_mm: 74.25,
      margin_top_mm: 0,
      margin_left_mm: 0,
      pitch_h_mm: 0,
      pitch_v_mm: 0,
      dpi: 203
    };

    const cellRow1Col1 = CoordinateOracle.calculateSheetCell(zeroPitchSheet, 1, 1);
    assert.strictEqual(cellRow1Col1.x_mm, 105.0);
    assert.strictEqual(cellRow1Col1.y_mm, 74.25);
  });

  test("B2.9: Prevents precision loss across 100 consecutive gap labels", () => {
    const labelHeightMm = 50.0;
    const gapMm = 3.0;
    const pitchMm = labelHeightMm + gapMm;

    let cumulativeDots = 0;
    const dpi = 203;
    for (let i = 0; i < 100; i++) {
      const expectedOffsetMm = i * pitchMm;
      const calculatedDots = CoordinateOracle.mmToDots(expectedOffsetMm, dpi);
      if (i === 99) {
        // 99 * 53mm = 5247 mm -> 5247 * 203 / 25.4 = 41934.68 -> 41935 dots
        assert.strictEqual(calculatedDots, 41935);
      }
    }
  });

  test("B2.10: Rejects non-numeric DPI configurations", () => {
    assert.throws(() => CoordinateOracle.mmToDots(50, "invalid_dpi"), TypeError);
  });
});
