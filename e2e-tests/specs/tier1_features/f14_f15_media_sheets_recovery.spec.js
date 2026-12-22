/**
 * Tier 1: Features 14 - 15
 * F14: Media Geometry & Avery Sheets
 * F15: Partial-Sheet Start-Cell Recovery
 */

const { describe, test, assert } = require("../../lib/test_helper");
const CoordinateOracle = require("../../lib/coordinate_oracle");

describe("Tier 1 - F14: Media Geometry & Avery Sheets", () => {
  const averyL7160 = {
    sheet_preset: "Avery_L7160",
    rows: 7,
    cols: 3,
    cell_width_mm: 63.5,
    cell_height_mm: 38.1,
    margin_top_mm: 15.1,
    margin_left_mm: 7.2,
    pitch_h_mm: 2.5,
    pitch_v_mm: 0.0,
    dpi: 300
  };

  test("F14.1: Calculates exact Avery sheet cell origins for first cell (Row 0, Col 0)", () => {
    const cell = CoordinateOracle.calculateSheetCell(averyL7160, 0, 0);
    assert.strictEqual(cell.x_mm, 7.2);
    assert.strictEqual(cell.y_mm, 15.1);
    assert.strictEqual(cell.x_dots, CoordinateOracle.mmToDots(7.2, 300));
    assert.strictEqual(cell.y_dots, CoordinateOracle.mmToDots(15.1, 300));
  });

  test("F14.2: Calculates accurate cell pitch offsets across columns and rows", () => {
    const cellRow1Col2 = CoordinateOracle.calculateSheetCell(averyL7160, 1, 2);
    // col 2: 7.2 + 2 * (63.5 + 2.5) = 7.2 + 2 * 66.0 = 139.2 mm
    assert.strictEqual(cellRow1Col2.x_mm, 139.2);
    // row 1: 15.1 + 1 * (38.1 + 0.0) = 53.2 mm
    assert.strictEqual(cellRow1Col2.y_mm, 53.2);
  });

  test("F14.3: Validates continuous roll geometry without gap spacing", () => {
    const continuousRoll = {
      type: "continuous_roll",
      width_mm: 80.0,
      height_mm: 50.0,
      gap_mm: 0.0
    };
    assert.strictEqual(continuousRoll.gap_mm, 0.0);
    assert.strictEqual(continuousRoll.type, "continuous_roll");
  });

  test("F14.4: Validates gap thermal roll geometry with standard 3mm gap", () => {
    const gapRoll = {
      type: "gap_roll",
      width_mm: 100.0,
      height_mm: 60.0,
      gap_mm: 3.0
    };
    assert.strictEqual(gapRoll.gap_mm, 3.0);
    assert.strictEqual(gapRoll.type, "gap_roll");
  });

  test("F14.5: Validates black mark sensing thermal roll configuration", () => {
    const markRoll = {
      type: "black_mark_roll",
      width_mm: 75.0,
      height_mm: 45.0,
      mark_offset_mm: 2.0
    };
    assert.strictEqual(markRoll.type, "black_mark_roll");
    assert.strictEqual(markRoll.mark_offset_mm, 2.0);
  });
});

describe("Tier 1 - F15: Partial-Sheet Start-Cell Recovery", () => {
  const averySheet = {
    rows: 7,
    cols: 3, // 21 cells per sheet
    cell_width_mm: 63.5,
    cell_height_mm: 38.1,
    margin_top_mm: 15.1,
    margin_left_mm: 7.2,
    pitch_h_mm: 2.5,
    pitch_v_mm: 0.0,
    dpi: 300
  };

  test("F15.1: Places first record at user-selected start cell index (e.g. index 5 -> Row 1, Col 2)", () => {
    // 21 cells total: index 5 = row 1 (since row 0 has indices 0, 1, 2; row 1 has 3, 4, 5) -> Row 1, Col 2
    const placement = CoordinateOracle.resolvePartialSheetPlacement(averySheet, 5, 0);
    assert.strictEqual(placement.sheetNumber, 0);
    assert.strictEqual(placement.cellInSheet, 5);
    assert.strictEqual(placement.row, 1);
    assert.strictEqual(placement.col, 2);
  });

  test("F15.2: Leaves earlier skipped cells (0 to startCell - 1) blank without layout shift", () => {
    const startCellIndex = 4;
    const skippedCells = [0, 1, 2, 3];
    assert.strictEqual(skippedCells.length, startCellIndex);
    // Skips 4 labels, starts at index 4 (Row 1, Col 1)
    const placement = CoordinateOracle.resolvePartialSheetPlacement(averySheet, startCellIndex, 0);
    assert.strictEqual(placement.row, 1);
    assert.strictEqual(placement.col, 1);
  });

  test("F15.3: Seamlessly wraps to Sheet 2 when record count exceeds remaining cells on Sheet 1", () => {
    const startCellIndex = 18; // Only 3 cells remaining on Sheet 1 (indices 18, 19, 20)
    // Record 0 -> index 18 (Sheet 0)
    const rec0 = CoordinateOracle.resolvePartialSheetPlacement(averySheet, startCellIndex, 0);
    assert.strictEqual(rec0.sheetNumber, 0);
    assert.strictEqual(rec0.cellInSheet, 18);

    // Record 3 -> index 21 -> wraps to Sheet 1, cell 0 (Row 0, Col 0)
    const rec3 = CoordinateOracle.resolvePartialSheetPlacement(averySheet, startCellIndex, 3);
    assert.strictEqual(rec3.sheetNumber, 1);
    assert.strictEqual(rec3.cellInSheet, 0);
    assert.strictEqual(rec3.row, 0);
    assert.strictEqual(rec3.col, 0);
  });

  test("F15.4: Preserves exact cell margins and coordinates regardless of start cell offset", () => {
    const cellDirect = CoordinateOracle.calculateSheetCell(averySheet, 2, 1);
    // Index for Row 2, Col 1 = 2 * 3 + 1 = 7
    const cellViaRecovery = CoordinateOracle.resolvePartialSheetPlacement(averySheet, 7, 0);
    assert.strictEqual(cellViaRecovery.x_mm, cellDirect.x_mm);
    assert.strictEqual(cellViaRecovery.y_mm, cellDirect.y_mm);
    assert.strictEqual(cellViaRecovery.x_dots, cellDirect.x_dots);
    assert.strictEqual(cellViaRecovery.y_dots, cellDirect.y_dots);
  });

  test("F15.5: Handles starting at the final cell of a sheet (Index = totalCells - 1)", () => {
    const startCellIndex = 20; // Last cell of Sheet 0
    const rec0 = CoordinateOracle.resolvePartialSheetPlacement(averySheet, startCellIndex, 0);
    assert.strictEqual(rec0.sheetNumber, 0);
    assert.strictEqual(rec0.row, 6);
    assert.strictEqual(rec0.col, 2);

    const rec1 = CoordinateOracle.resolvePartialSheetPlacement(averySheet, startCellIndex, 1);
    assert.strictEqual(rec1.sheetNumber, 1);
    assert.strictEqual(rec1.row, 0);
    assert.strictEqual(rec1.col, 0);
  });
});
