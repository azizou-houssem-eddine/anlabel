/**
 * Coordinate & Media Geometry Oracle
 * Authoritative mathematical reference for DPI scaling and Avery sheet layout calculations.
 */

class CoordinateOracle {
  /**
   * Converts millimeters to discrete printer dots at the specified DPI.
   * Standard: dots = round(mm * (DPI / 25.4))
   */
  static mmToDots(mm, dpi) {
    if (typeof mm !== "number" || typeof dpi !== "number") {
      throw new TypeError("mm and dpi must be numbers");
    }
    return Math.round(mm * (dpi / 25.4));
  }

  /**
   * Converts discrete printer dots to millimeters.
   */
  static dotsToMm(dots, dpi) {
    return (dots * 25.4) / dpi;
  }

  /**
   * Calculates cell origin (x, y in mm and dots) on a multi-label sheet.
   */
  static calculateSheetCell(sheetConfig, row, col) {
    const {
      margin_left_mm = 0,
      margin_top_mm = 0,
      cell_width_mm,
      cell_height_mm,
      pitch_h_mm = 0,
      pitch_v_mm = 0,
      dpi = 300
    } = sheetConfig;

    const x_mm = margin_left_mm + col * (cell_width_mm + pitch_h_mm);
    const y_mm = margin_top_mm + row * (cell_height_mm + pitch_v_mm);

    return {
      row,
      col,
      x_mm,
      y_mm,
      x_dots: this.mmToDots(x_mm, dpi),
      y_dots: this.mmToDots(y_mm, dpi),
      width_dots: this.mmToDots(cell_width_mm, dpi),
      height_dots: this.mmToDots(cell_height_mm, dpi)
    };
  }

  /**
   * Computes placement on partially used sheets when starting at cell index startCellIndex.
   * Returns sheet number, row, col, and absolute sheet coordinates for the given record index.
   */
  static resolvePartialSheetPlacement(sheetConfig, startCellIndex, recordIndex) {
    const totalCellsPerSheet = sheetConfig.rows * sheetConfig.cols;
    const effectiveIndex = startCellIndex + recordIndex;
    const sheetNumber = Math.floor(effectiveIndex / totalCellsPerSheet);
    const cellInSheet = effectiveIndex % totalCellsPerSheet;
    const row = Math.floor(cellInSheet / sheetConfig.cols);
    const col = cellInSheet % sheetConfig.cols;

    const cellGeom = this.calculateSheetCell(sheetConfig, row, col);
    return {
      sheetNumber,
      cellInSheet,
      row,
      col,
      ...cellGeom
    };
  }
}

module.exports = CoordinateOracle;
