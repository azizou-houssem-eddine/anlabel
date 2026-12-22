/**
 * Media Geometry & Thermal Roll / Sheet Media Domain Models
 * Full mathematical parity with CoordinateOracle.js, ANLAbel.Core, and e2e test suite.
 */

export type MediaMode = 'sheet' | 'roll';

// ============================================================================
// SHEET MEDIA & AVERY PRESET DOMAIN MODELS
// ============================================================================

export type SheetStandard = 'Letter' | 'A4' | 'Legal' | 'A3' | 'Custom';

/**
 * Physical dimensions for standard paper formats in millimeters.
 */
export const SHEET_STANDARD_DIMENSIONS: Record<
  Exclude<SheetStandard, 'Custom'>,
  { widthMm: number; heightMm: number }
> = {
  Letter: { widthMm: 215.9, heightMm: 279.4 },
  A4: { widthMm: 210.0, heightMm: 297.0 },
  Legal: { widthMm: 215.9, heightMm: 355.6 },
  A3: { widthMm: 297.0, heightMm: 420.0 },
};

/**
 * Multi-label sheet geometry configuration.
 * Field naming supports both camelCase (UI/TS) and snake_case (e2e JSON / CoordinateOracle parity).
 */
export interface SheetMediaConfig {
  type: 'avery_sheet' | 'custom_sheet';
  sheet_preset?: string;
  sheet_standard: SheetStandard;
  sheet_width_mm: number;
  sheet_height_mm: number;
  rows: number;
  cols: number;
  cell_width_mm: number;
  cell_height_mm: number;
  margin_top_mm: number;
  margin_bottom_mm?: number;
  margin_left_mm: number;
  margin_right_mm?: number;
  /** Horizontal gap between adjacent label columns (matches CoordinateOracle.js pitch_h_mm) */
  pitch_h_mm: number;
  /** Vertical gap between adjacent label rows (matches CoordinateOracle.js pitch_v_mm) */
  pitch_v_mm: number;
  dpi: number;
  description?: string;
}

/**
 * Avery Standard Preset definition.
 */
export interface AveryPreset {
  id: string;
  name: string;
  category: 'Address' | 'Shipping' | 'Return Address' | 'Filing' | 'Heavy Duty' | 'Multipurpose';
  sheet_standard: 'Letter' | 'A4';
  sheet_width_mm: number;
  sheet_height_mm: number;
  rows: number;
  cols: number;
  cell_width_mm: number;
  cell_height_mm: number;
  margin_top_mm: number;
  margin_bottom_mm: number;
  margin_left_mm: number;
  margin_right_mm: number;
  pitch_h_mm: number; // Gap between columns
  pitch_v_mm: number; // Gap between rows
  description: string;
}

/**
 * Cell coordinate resolved on a physical sheet.
 */
export interface SheetCellCoordinate {
  row: number;
  col: number;
  x_mm: number;
  y_mm: number;
  x_dots: number;
  y_dots: number;
  width_dots: number;
  height_dots: number;
}

/**
 * Partial-sheet start cell resolution and placement for a given record.
 */
export interface PartialSheetPlacement extends SheetCellCoordinate {
  sheetNumber: number;
  cellInSheet: number;
}

/**
 * Active partial sheet start cell state in the UI.
 */
export interface PartialSheetStartCell {
  startCellIndex: number; // 0-based linear cell index (0 .. rows*cols - 1)
  row: number;           // 0-based row index
  col: number;           // 0-based col index
}

// ============================================================================
// THERMAL ROLL MEDIA DOMAIN MODELS
// ============================================================================

export type RollMediaType = 'continuous' | 'gap' | 'black_mark' | 'notch';

export type SensorType =
  | 'none'          // Continuous roll, optical sensors disabled
  | 'transmissive'  // Inter-label gap, punch-hole, or edge notch
  | 'reflective';   // Black mark printed on backing liner / tag back

export type SensorPosition = 'left' | 'center' | 'right' | 'custom';

export type MarkPosition = 'bottom' | 'top';

export type PostPrintAction =
  | 'tear_off'       // Advance gap to tear bar, backfeed on next print
  | 'peel_off'       // Present label over peel bar, wait for label taken sensor
  | 'rewind'         // Rewind onto internal motorized spindle
  | 'auto_cutter';   // Engage mechanical guillotine or rotary cutter

export type CutterMode =
  | 'every_label'    // Cut after each label
  | 'batch_end'      // Cut only after final record in batch
  | 'every_n_labels'; // Cut after N labels (e.g. 5)

export type HeadDpi = 203 | 300 | 600;

export type FeedDirection = 'TopToBottom' | 'BottomToTop' | 'LeftToRight' | 'RightToLeft';

export interface GapConfig {
  gapHeightMm: number;        // Standard: 2.0 to 4.0 mm (default: 3.0 mm)
  notchOffsetMm: number;      // Distance from edge to notch center (0 if standard gap)
  notchWidthMm?: number;      // Width of hole/notch aperture (default: 3.0 mm)
}

export interface BlackMarkConfig {
  markHeightMm: number;       // Height of black mark in feed direction (default: 3.0 mm)
  markWidthMm: number;        // Width of mark in mm (0 for full liner width)
  markOffsetMm: number;       // Distance from mark leading edge to label die cut (default: 0.0 mm)
  position: MarkPosition;     // 'bottom' (liner back) or 'top' (face)
  sensorPosition: SensorPosition; // 'left' | 'center' | 'right' | 'custom'
  sensorOffsetFromEdgeMm: number; // Lateral distance from left guide (mm)
}

export interface CutterConfig {
  mode: CutterMode;
  everyNCount: number;        // e.g. 5
  cutOffsetMm: number;        // Fine cut offset adjustment in mm (-10.0 to +10.0 mm)
  retractAfterCut: boolean;   // Retract web slightly after cut
}

export interface RollMediaConfig {
  id: string;
  name: string;
  mediaType: RollMediaType;
  sensorType: SensorType;
  widthMm: number;            // Physical label width in mm (e.g. 101.6 mm / 4")
  heightMm: number;           // Physical label height or cut length in mm (e.g. 152.4 mm / 6")
  linerWidthMm: number;       // Carrier liner web width in mm (e.g. widthMm + 4 mm)
  feedMarginMm: number;       // Feed / unprinted leading edge margin in mm (default: 1.0 mm)
  gapConfig: GapConfig;
  blackMarkConfig: BlackMarkConfig;
  postPrintAction: PostPrintAction;
  cutterConfig: CutterConfig;
  headDpi: HeadDpi;
  feedDirection: FeedDirection;
  directThermal: boolean;     // true = Direct Thermal, false = Thermal Transfer (ribbon)
  backfeedSpeedPercent?: number; // Backfeed speed 10-100%
}

// ============================================================================
// ORACLE & PARITY TYPES
// ============================================================================

export interface ContinuousRollConfig {
  type: 'continuous_roll';
  width_mm: number;
  height_mm: number;
  gap_mm: 0;
  dpi: number;
}

export interface GapRollConfig {
  type: 'gap_roll';
  width_mm: number;
  height_mm: number;
  gap_mm: number;
  dpi: number;
}

export interface BlackMarkRollConfig {
  type: 'black_mark_roll';
  width_mm: number;
  height_mm: number;
  mark_offset_mm: number;
  dpi: number;
}

export type AnyMediaConfig =
  | ContinuousRollConfig
  | GapRollConfig
  | BlackMarkRollConfig
  | SheetMediaConfig;
