/**
 * Avery Standard Sheet Presets Catalog
 * Millimeter-accurate geometry for US Letter and ISO A4 multi-label sheets.
 * Complete parity with CoordinateOracle.js and e2e test suite.
 */

import { AveryPreset, SheetMediaConfig } from './types';

export const AVERY_PRESETS: AveryPreset[] = [
  // -------------------------------------------------------------
  // US Letter Presets (8.5" x 11" = 215.9 x 279.4 mm)
  // -------------------------------------------------------------
  {
    id: 'Avery_5160',
    name: 'Avery 5160 (30-up)',
    category: 'Address',
    sheet_standard: 'Letter',
    sheet_width_mm: 215.9,
    sheet_height_mm: 279.4,
    rows: 10,
    cols: 3,
    cell_width_mm: 66.68, // 2-5/8"
    cell_height_mm: 25.4,  // 1"
    margin_top_mm: 12.7,   // 0.5"
    margin_bottom_mm: 12.7,// 0.5"
    margin_left_mm: 4.76,  // 3/16"
    margin_right_mm: 4.76,
    pitch_h_mm: 3.18,      // 1/8" gap
    pitch_v_mm: 0.0,
    description: 'Standard 30-up address labels (2⅝" × 1")',
  },
  {
    id: 'Avery_5161',
    name: 'Avery 5161 (20-up)',
    category: 'Address',
    sheet_standard: 'Letter',
    sheet_width_mm: 215.9,
    sheet_height_mm: 279.4,
    rows: 10,
    cols: 2,
    cell_width_mm: 101.6, // 4"
    cell_height_mm: 25.4,  // 1"
    margin_top_mm: 12.7,
    margin_bottom_mm: 12.7,
    margin_left_mm: 3.97,  // 5/32"
    margin_right_mm: 3.97,
    pitch_h_mm: 4.76,      // 3/16" gap
    pitch_v_mm: 0.0,
    description: '20-up address and file folder labels (4" × 1")',
  },
  {
    id: 'Avery_5162',
    name: 'Avery 5162 (14-up)',
    category: 'Address',
    sheet_standard: 'Letter',
    sheet_width_mm: 215.9,
    sheet_height_mm: 279.4,
    rows: 7,
    cols: 2,
    cell_width_mm: 101.6, // 4"
    cell_height_mm: 33.87, // 1-1/3"
    margin_top_mm: 21.17, // 5/6"
    margin_bottom_mm: 21.17,
    margin_left_mm: 3.97,
    margin_right_mm: 3.97,
    pitch_h_mm: 4.76,
    pitch_v_mm: 0.0,
    description: '14-up address & barcode labels (4" × 1⅓")',
  },
  {
    id: 'Avery_5163',
    name: 'Avery 5163 (10-up)',
    category: 'Shipping',
    sheet_standard: 'Letter',
    sheet_width_mm: 215.9,
    sheet_height_mm: 279.4,
    rows: 5,
    cols: 2,
    cell_width_mm: 101.6, // 4"
    cell_height_mm: 50.8,  // 2"
    margin_top_mm: 12.7,
    margin_bottom_mm: 12.7,
    margin_left_mm: 3.97,
    margin_right_mm: 3.97,
    pitch_h_mm: 4.76,
    pitch_v_mm: 0.0,
    description: '10-up shipping and parcel labels (4" × 2")',
  },
  {
    id: 'Avery_5164',
    name: 'Avery 5164 (6-up)',
    category: 'Shipping',
    sheet_standard: 'Letter',
    sheet_width_mm: 215.9,
    sheet_height_mm: 279.4,
    rows: 3,
    cols: 2,
    cell_width_mm: 101.6, // 4"
    cell_height_mm: 84.67, // 3-1/3"
    margin_top_mm: 12.7,
    margin_bottom_mm: 12.7,
    margin_left_mm: 3.97,
    margin_right_mm: 3.97,
    pitch_h_mm: 4.76,
    pitch_v_mm: 0.0,
    description: '6-up large shipping and carton labels (4" × 3⅓")',
  },
  {
    id: 'Avery_5167',
    name: 'Avery 5167 (80-up)',
    category: 'Return Address',
    sheet_standard: 'Letter',
    sheet_width_mm: 215.9,
    sheet_height_mm: 279.4,
    rows: 20,
    cols: 4,
    cell_width_mm: 44.45, // 1-3/4"
    cell_height_mm: 12.7,  // 0.5"
    margin_top_mm: 12.7,
    margin_bottom_mm: 12.7,
    margin_left_mm: 7.62,  // 0.3"
    margin_right_mm: 7.62,
    pitch_h_mm: 7.62,      // 0.3" gap
    pitch_v_mm: 0.0,
    description: '80-up return address and asset mini tags (1¾" × ½")',
  },
  {
    id: 'Avery_5168',
    name: 'Avery 5168 (4-up)',
    category: 'Shipping',
    sheet_standard: 'Letter',
    sheet_width_mm: 215.9,
    sheet_height_mm: 279.4,
    rows: 2,
    cols: 2,
    cell_width_mm: 88.9,  // 3-1/2"
    cell_height_mm: 127.0, // 5"
    margin_top_mm: 12.7,
    margin_bottom_mm: 12.7,
    margin_left_mm: 12.7,
    margin_right_mm: 12.7,
    pitch_h_mm: 12.7,
    pitch_v_mm: 0.0,
    description: '4-up large format signs and parcel tags (3½" × 5")',
  },

  // -------------------------------------------------------------
  // ISO A4 Presets (210.0 x 297.0 mm)
  // -------------------------------------------------------------
  {
    id: 'Avery_L7160',
    name: 'Avery L7160 (21-up)',
    category: 'Address',
    sheet_standard: 'A4',
    sheet_width_mm: 210.0,
    sheet_height_mm: 297.0,
    rows: 7,
    cols: 3,
    cell_width_mm: 63.5,
    cell_height_mm: 38.1,
    margin_top_mm: 15.1,
    margin_bottom_mm: 15.1,
    margin_left_mm: 7.2,
    margin_right_mm: 7.2,
    pitch_h_mm: 2.5,
    pitch_v_mm: 0.0,
    description: 'European standard 21-up address labels (63.5 × 38.1 mm)',
  },
  {
    id: 'Avery_L7161',
    name: 'Avery L7161 (18-up)',
    category: 'Address',
    sheet_standard: 'A4',
    sheet_width_mm: 210.0,
    sheet_height_mm: 297.0,
    rows: 6,
    cols: 3,
    cell_width_mm: 63.5,
    cell_height_mm: 46.6,
    margin_top_mm: 8.7,
    margin_bottom_mm: 8.7,
    margin_left_mm: 7.2,
    margin_right_mm: 7.2,
    pitch_h_mm: 2.5,
    pitch_v_mm: 0.0,
    description: '18-up address and archive labels (63.5 × 46.6 mm)',
  },
  {
    id: 'Avery_L7162',
    name: 'Avery L7162 (16-up)',
    category: 'Address',
    sheet_standard: 'A4',
    sheet_width_mm: 210.0,
    sheet_height_mm: 297.0,
    rows: 8,
    cols: 2,
    cell_width_mm: 99.1,
    cell_height_mm: 33.9,
    margin_top_mm: 12.9,
    margin_bottom_mm: 12.9,
    margin_left_mm: 4.65,
    margin_right_mm: 4.65,
    pitch_h_mm: 2.5,
    pitch_v_mm: 0.0,
    description: '16-up product and barcode labels (99.1 × 33.9 mm)',
  },
  {
    id: 'Avery_L7163',
    name: 'Avery L7163 (14-up)',
    category: 'Shipping',
    sheet_standard: 'A4',
    sheet_width_mm: 210.0,
    sheet_height_mm: 297.0,
    rows: 7,
    cols: 2,
    cell_width_mm: 99.1,
    cell_height_mm: 38.1,
    margin_top_mm: 15.1,
    margin_bottom_mm: 15.1,
    margin_left_mm: 4.65,
    margin_right_mm: 4.65,
    pitch_h_mm: 2.5,
    pitch_v_mm: 0.0,
    description: '14-up parcel and shipping labels (99.1 × 38.1 mm)',
  },
  {
    id: 'Avery_L7165',
    name: 'Avery L7165 (8-up)',
    category: 'Shipping',
    sheet_standard: 'A4',
    sheet_width_mm: 210.0,
    sheet_height_mm: 297.0,
    rows: 4,
    cols: 2,
    cell_width_mm: 99.1,
    cell_height_mm: 67.7,
    margin_top_mm: 13.1,
    margin_bottom_mm: 13.1,
    margin_left_mm: 4.65,
    margin_right_mm: 4.65,
    pitch_h_mm: 2.5,
    pitch_v_mm: 0.0,
    description: '8-up parcel and carton shipping labels (99.1 × 67.7 mm)',
  },
  {
    id: 'Avery_L7169',
    name: 'Avery L7169 (4-up)',
    category: 'Shipping',
    sheet_standard: 'A4',
    sheet_width_mm: 210.0,
    sheet_height_mm: 297.0,
    rows: 2,
    cols: 2,
    cell_width_mm: 139.0,
    cell_height_mm: 99.1,
    margin_top_mm: 49.4,
    margin_bottom_mm: 49.4,
    margin_left_mm: 16.0,
    margin_right_mm: 16.0,
    pitch_h_mm: 0.0,
    pitch_v_mm: 0.0,
    description: '4-up large format pallet and box labels (139 × 99.1 mm)',
  },
];

/**
 * Converts an AveryPreset into a runtime SheetMediaConfig with the specified DPI.
 */
export function presetToSheetConfig(preset: AveryPreset, dpi: number = 300): SheetMediaConfig {
  return {
    type: 'avery_sheet',
    sheet_preset: preset.id,
    sheet_standard: preset.sheet_standard,
    sheet_width_mm: preset.sheet_width_mm,
    sheet_height_mm: preset.sheet_height_mm,
    rows: preset.rows,
    cols: preset.cols,
    cell_width_mm: preset.cell_width_mm,
    cell_height_mm: preset.cell_height_mm,
    margin_top_mm: preset.margin_top_mm,
    margin_bottom_mm: preset.margin_bottom_mm,
    margin_left_mm: preset.margin_left_mm,
    margin_right_mm: preset.margin_right_mm,
    pitch_h_mm: preset.pitch_h_mm,
    pitch_v_mm: preset.pitch_v_mm,
    dpi,
    description: preset.description,
  };
}

/**
 * Look up an Avery Preset by ID.
 */
export function findAveryPreset(id: string): AveryPreset | undefined {
  return AVERY_PRESETS.find((p) => p.id.toLowerCase() === id.toLowerCase());
}

/**
 * Filter presets by sheet standard (Letter or A4).
 */
export function getPresetsByStandard(standard: 'Letter' | 'A4'): AveryPreset[] {
  return AVERY_PRESETS.filter((p) => p.sheet_standard === standard);
}

/**
 * Search presets by keyword query (name, description, dimensions, or category).
 */
export function searchAveryPresets(query: string): AveryPreset[] {
  const clean = query.trim().toLowerCase();
  if (!clean) return AVERY_PRESETS;
  return AVERY_PRESETS.filter(
    (p) =>
      p.id.toLowerCase().includes(clean) ||
      p.name.toLowerCase().includes(clean) ||
      p.description.toLowerCase().includes(clean) ||
      p.category.toLowerCase().includes(clean) ||
      `${p.rows}x${p.cols}`.includes(clean)
  );
}

/**
 * Resolves cell placement on a sheet given startCellIndex and recordIndex.
 * 100% parity with CoordinateOracle.resolvePartialSheetPlacement.
 */
export function resolvePartialSheetPlacement(
  sheetConfig: SheetMediaConfig,
  startCellIndex: number,
  recordIndex: number
) {
  const totalCellsPerSheet = sheetConfig.rows * sheetConfig.cols;
  const effectiveIndex = startCellIndex + recordIndex;
  const sheetNumber = Math.floor(effectiveIndex / totalCellsPerSheet);
  const cellInSheet = effectiveIndex % totalCellsPerSheet;
  const row = Math.floor(cellInSheet / sheetConfig.cols);
  const col = cellInSheet % sheetConfig.cols;

  const x_mm = sheetConfig.margin_left_mm + col * (sheetConfig.cell_width_mm + sheetConfig.pitch_h_mm);
  const y_mm = sheetConfig.margin_top_mm + row * (sheetConfig.cell_height_mm + sheetConfig.pitch_v_mm);

  const dpi = sheetConfig.dpi || 300;
  const mmToDots = (mm: number) => Math.round(mm * (dpi / 25.4));

  return {
    sheetNumber,
    cellInSheet,
    row,
    col,
    x_mm,
    y_mm,
    x_dots: mmToDots(x_mm),
    y_dots: mmToDots(y_mm),
    width_dots: mmToDots(sheetConfig.cell_width_mm),
    height_dots: mmToDots(sheetConfig.cell_height_mm),
  };
}
