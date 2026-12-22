/**
 * Thermal Roll Media Presets & Sensor Calibration Utilities
 * Provides standard industrial roll presets (Continuous, 2mm gap, 3mm gap, black mark, notch)
 * and hardware dot / pitch calculation utilities.
 */

import { RollMediaConfig, RollMediaType, SensorType } from './types';

export const THERMAL_ROLL_PRESETS: RollMediaConfig[] = [
  {
    id: 'preset-standard-100x50',
    name: 'Standard Thermal Label (100 × 50 mm, 2mm Gap)',
    mediaType: 'gap',
    sensorType: 'transmissive',
    widthMm: 100.0,
    heightMm: 50.0,
    linerWidthMm: 104.0,
    feedMarginMm: 1.0,
    gapConfig: { gapHeightMm: 2.0, notchOffsetMm: 0 },
    blackMarkConfig: {
      markHeightMm: 2.0,
      markWidthMm: 0,
      markOffsetMm: 0,
      position: 'bottom',
      sensorPosition: 'center',
      sensorOffsetFromEdgeMm: 50.0,
    },
    postPrintAction: 'tear_off',
    cutterConfig: { mode: 'every_label', everyNCount: 1, cutOffsetMm: 0, retractAfterCut: true },
    headDpi: 300,
    feedDirection: 'TopToBottom',
    directThermal: true,
  },
  {
    id: 'preset-shipping-4x6-203',
    name: 'Shipping 4 × 6" (101.6 × 152.4 mm) - 203 DPI',
    mediaType: 'gap',
    sensorType: 'transmissive',
    widthMm: 101.6,
    heightMm: 152.4,
    linerWidthMm: 105.6,
    feedMarginMm: 1.0,
    gapConfig: { gapHeightMm: 3.0, notchOffsetMm: 0 },
    blackMarkConfig: {
      markHeightMm: 3.0,
      markWidthMm: 0,
      markOffsetMm: 0,
      position: 'bottom',
      sensorPosition: 'center',
      sensorOffsetFromEdgeMm: 50.8,
    },
    postPrintAction: 'tear_off',
    cutterConfig: { mode: 'every_label', everyNCount: 1, cutOffsetMm: 0, retractAfterCut: true },
    headDpi: 203,
    feedDirection: 'TopToBottom',
    directThermal: true,
  },
  {
    id: 'preset-shipping-4x6-300',
    name: 'Logistics 4 × 6" (101.6 × 152.4 mm) - 300 DPI',
    mediaType: 'gap',
    sensorType: 'transmissive',
    widthMm: 101.6,
    heightMm: 152.4,
    linerWidthMm: 106.0,
    feedMarginMm: 1.0,
    gapConfig: { gapHeightMm: 3.0, notchOffsetMm: 0 },
    blackMarkConfig: {
      markHeightMm: 3.0,
      markWidthMm: 0,
      markOffsetMm: 0,
      position: 'bottom',
      sensorPosition: 'center',
      sensorOffsetFromEdgeMm: 50.8,
    },
    postPrintAction: 'tear_off',
    cutterConfig: { mode: 'every_label', everyNCount: 1, cutOffsetMm: 0, retractAfterCut: true },
    headDpi: 300,
    feedDirection: 'TopToBottom',
    directThermal: false, // Thermal Transfer
  },
  {
    id: 'preset-standard-gap-3mm',
    name: 'Standard Die-Cut Roll (100 × 60 mm, 3mm Gap)',
    mediaType: 'gap',
    sensorType: 'transmissive',
    widthMm: 100.0,
    heightMm: 60.0,
    linerWidthMm: 104.0,
    feedMarginMm: 1.0,
    gapConfig: { gapHeightMm: 3.0, notchOffsetMm: 0 },
    blackMarkConfig: {
      markHeightMm: 3.0,
      markWidthMm: 0,
      markOffsetMm: 0,
      position: 'bottom',
      sensorPosition: 'center',
      sensorOffsetFromEdgeMm: 50.0,
    },
    postPrintAction: 'tear_off',
    cutterConfig: { mode: 'every_label', everyNCount: 1, cutOffsetMm: 0, retractAfterCut: true },
    headDpi: 300,
    feedDirection: 'TopToBottom',
    directThermal: true,
  },
  {
    id: 'preset-standard-gap-2mm',
    name: 'Compact Die-Cut Roll (50 × 25 mm, 2mm Gap)',
    mediaType: 'gap',
    sensorType: 'transmissive',
    widthMm: 50.0,
    heightMm: 25.0,
    linerWidthMm: 54.0,
    feedMarginMm: 0.5,
    gapConfig: { gapHeightMm: 2.0, notchOffsetMm: 0 },
    blackMarkConfig: {
      markHeightMm: 2.0,
      markWidthMm: 0,
      markOffsetMm: 0,
      position: 'bottom',
      sensorPosition: 'center',
      sensorOffsetFromEdgeMm: 25.0,
    },
    postPrintAction: 'tear_off',
    cutterConfig: { mode: 'every_label', everyNCount: 1, cutOffsetMm: 0, retractAfterCut: true },
    headDpi: 300,
    feedDirection: 'TopToBottom',
    directThermal: true,
  },
  {
    id: 'preset-pallet-100x150',
    name: 'Pallet & Carton Shipping (100 × 150 mm, 3mm Gap)',
    mediaType: 'gap',
    sensorType: 'transmissive',
    widthMm: 100.0,
    heightMm: 150.0,
    linerWidthMm: 104.0,
    feedMarginMm: 1.0,
    gapConfig: { gapHeightMm: 3.0, notchOffsetMm: 0 },
    blackMarkConfig: {
      markHeightMm: 3.0,
      markWidthMm: 0,
      markOffsetMm: 0,
      position: 'bottom',
      sensorPosition: 'center',
      sensorOffsetFromEdgeMm: 50.0,
    },
    postPrintAction: 'tear_off',
    cutterConfig: { mode: 'every_label', everyNCount: 1, cutOffsetMm: 0, retractAfterCut: true },
    headDpi: 203,
    feedDirection: 'TopToBottom',
    directThermal: true,
  },
  {
    id: 'preset-retail-80x50',
    name: 'Retail & Distribution (80 × 50 mm, 2mm Gap)',
    mediaType: 'gap',
    sensorType: 'transmissive',
    widthMm: 80.0,
    heightMm: 50.0,
    linerWidthMm: 84.0,
    feedMarginMm: 1.0,
    gapConfig: { gapHeightMm: 2.0, notchOffsetMm: 0 },
    blackMarkConfig: {
      markHeightMm: 2.0,
      markWidthMm: 0,
      markOffsetMm: 0,
      position: 'bottom',
      sensorPosition: 'center',
      sensorOffsetFromEdgeMm: 40.0,
    },
    postPrintAction: 'tear_off',
    cutterConfig: { mode: 'every_label', everyNCount: 1, cutOffsetMm: 0, retractAfterCut: true },
    headDpi: 300,
    feedDirection: 'TopToBottom',
    directThermal: true,
  },
  {
    id: 'preset-price-60x40',
    name: 'Barcode & Price Tag (60 × 40 mm, 2mm Gap)',
    mediaType: 'gap',
    sensorType: 'transmissive',
    widthMm: 60.0,
    heightMm: 40.0,
    linerWidthMm: 64.0,
    feedMarginMm: 1.0,
    gapConfig: { gapHeightMm: 2.0, notchOffsetMm: 0 },
    blackMarkConfig: {
      markHeightMm: 2.0,
      markWidthMm: 0,
      markOffsetMm: 0,
      position: 'bottom',
      sensorPosition: 'center',
      sensorOffsetFromEdgeMm: 30.0,
    },
    postPrintAction: 'tear_off',
    cutterConfig: { mode: 'every_label', everyNCount: 1, cutOffsetMm: 0, retractAfterCut: true },
    headDpi: 300,
    feedDirection: 'TopToBottom',
    directThermal: true,
  },
  {
    id: 'preset-scale-58x40',
    name: 'Supermarket Scale Roll (58 × 40 mm, 2mm Gap)',
    mediaType: 'gap',
    sensorType: 'transmissive',
    widthMm: 58.0,
    heightMm: 40.0,
    linerWidthMm: 62.0,
    feedMarginMm: 1.0,
    gapConfig: { gapHeightMm: 2.0, notchOffsetMm: 0 },
    blackMarkConfig: {
      markHeightMm: 2.0,
      markWidthMm: 0,
      markOffsetMm: 0,
      position: 'bottom',
      sensorPosition: 'center',
      sensorOffsetFromEdgeMm: 29.0,
    },
    postPrintAction: 'tear_off',
    cutterConfig: { mode: 'every_label', everyNCount: 1, cutOffsetMm: 0, retractAfterCut: true },
    headDpi: 203,
    feedDirection: 'TopToBottom',
    directThermal: true,
  },
  {
    id: 'preset-parts-40x30',
    name: 'Small Parts Label (40 × 30 mm, 2mm Gap)',
    mediaType: 'gap',
    sensorType: 'transmissive',
    widthMm: 40.0,
    heightMm: 30.0,
    linerWidthMm: 44.0,
    feedMarginMm: 0.5,
    gapConfig: { gapHeightMm: 2.0, notchOffsetMm: 0 },
    blackMarkConfig: {
      markHeightMm: 2.0,
      markWidthMm: 0,
      markOffsetMm: 0,
      position: 'bottom',
      sensorPosition: 'center',
      sensorOffsetFromEdgeMm: 20.0,
    },
    postPrintAction: 'tear_off',
    cutterConfig: { mode: 'every_label', everyNCount: 1, cutOffsetMm: 0, retractAfterCut: true },
    headDpi: 300,
    feedDirection: 'TopToBottom',
    directThermal: true,
  },
  {
    id: 'preset-jewelry-30x20',
    name: 'Jewelry & Mini Tag (30 × 20 mm, 2mm Gap)',
    mediaType: 'gap',
    sensorType: 'transmissive',
    widthMm: 30.0,
    heightMm: 20.0,
    linerWidthMm: 34.0,
    feedMarginMm: 0.5,
    gapConfig: { gapHeightMm: 2.0, notchOffsetMm: 0 },
    blackMarkConfig: {
      markHeightMm: 2.0,
      markWidthMm: 0,
      markOffsetMm: 0,
      position: 'bottom',
      sensorPosition: 'center',
      sensorOffsetFromEdgeMm: 15.0,
    },
    postPrintAction: 'tear_off',
    cutterConfig: { mode: 'every_label', everyNCount: 1, cutOffsetMm: 0, retractAfterCut: true },
    headDpi: 300,
    feedDirection: 'TopToBottom',
    directThermal: true,
  },
  {
    id: 'preset-continuous-80mm',
    name: 'Continuous Thermal Receipt / Tape (80 × 50 mm)',
    mediaType: 'continuous',
    sensorType: 'none',
    widthMm: 80.0,
    heightMm: 50.0,
    linerWidthMm: 80.0,
    feedMarginMm: 0.0,
    gapConfig: { gapHeightMm: 0.0, notchOffsetMm: 0 },
    blackMarkConfig: {
      markHeightMm: 0.0,
      markWidthMm: 0,
      markOffsetMm: 0,
      position: 'bottom',
      sensorPosition: 'center',
      sensorOffsetFromEdgeMm: 0,
    },
    postPrintAction: 'auto_cutter',
    cutterConfig: { mode: 'every_label', everyNCount: 1, cutOffsetMm: 0, retractAfterCut: false },
    headDpi: 203,
    feedDirection: 'TopToBottom',
    directThermal: true,
  },
  {
    id: 'preset-black-mark-75x45',
    name: 'Black Mark Carrier Roll (75 × 45 mm, 2mm Offset)',
    mediaType: 'black_mark',
    sensorType: 'reflective',
    widthMm: 75.0,
    heightMm: 45.0,
    linerWidthMm: 79.0,
    feedMarginMm: 1.0,
    gapConfig: { gapHeightMm: 2.0, notchOffsetMm: 0 },
    blackMarkConfig: {
      markHeightMm: 3.0,
      markWidthMm: 0,
      markOffsetMm: 2.0,
      position: 'bottom',
      sensorPosition: 'left',
      sensorOffsetFromEdgeMm: 5.0,
    },
    postPrintAction: 'tear_off',
    cutterConfig: { mode: 'every_label', everyNCount: 1, cutOffsetMm: 0, retractAfterCut: true },
    headDpi: 300,
    feedDirection: 'TopToBottom',
    directThermal: true,
  },
  {
    id: 'preset-asset-tag-3x2',
    name: 'Asset Tag 3 × 2" (76.2 × 50.8 mm) - 300 DPI',
    mediaType: 'gap',
    sensorType: 'transmissive',
    widthMm: 76.2,
    heightMm: 50.8,
    linerWidthMm: 80.0,
    feedMarginMm: 1.0,
    gapConfig: { gapHeightMm: 3.0, notchOffsetMm: 0 },
    blackMarkConfig: {
      markHeightMm: 3.0,
      markWidthMm: 0,
      markOffsetMm: 0,
      position: 'bottom',
      sensorPosition: 'center',
      sensorOffsetFromEdgeMm: 38.1,
    },
    postPrintAction: 'tear_off',
    cutterConfig: { mode: 'every_label', everyNCount: 1, cutOffsetMm: 0, retractAfterCut: true },
    headDpi: 300,
    feedDirection: 'TopToBottom',
    directThermal: false,
  },
  {
    id: 'preset-high-density-smt-600',
    name: 'Electronics SMT Micro Reel (25 × 10 mm) - 600 DPI',
    mediaType: 'gap',
    sensorType: 'transmissive',
    widthMm: 25.0,
    heightMm: 10.0,
    linerWidthMm: 28.0,
    feedMarginMm: 0.5,
    gapConfig: { gapHeightMm: 2.0, notchOffsetMm: 0 },
    blackMarkConfig: {
      markHeightMm: 2.0,
      markWidthMm: 0,
      markOffsetMm: 0,
      position: 'bottom',
      sensorPosition: 'center',
      sensorOffsetFromEdgeMm: 12.5,
    },
    postPrintAction: 'peel_off',
    cutterConfig: { mode: 'every_label', everyNCount: 1, cutOffsetMm: 0, retractAfterCut: true },
    headDpi: 600,
    feedDirection: 'TopToBottom',
    directThermal: false,
  },
];

/**
 * Resolves standard sensor type based on media type.
 */
export function resolveSensorForMediaType(mediaType: RollMediaType): SensorType {
  switch (mediaType) {
    case 'continuous':
      return 'none';
    case 'black_mark':
      return 'reflective';
    case 'gap':
    case 'notch':
      return 'transmissive';
  }
}

/**
 * Calculates physical label repeat pitch in millimeters.
 */
export function calculateRollPitchMm(config: RollMediaConfig): number {
  if (config.mediaType === 'gap' || config.mediaType === 'notch') {
    return Number((config.heightMm + (config.gapConfig?.gapHeightMm || 0)).toFixed(2));
  }
  return Number(config.heightMm.toFixed(2));
}

/**
 * Calculates discrete printer dots per label pitch.
 */
export function calculateDotsForPitch(config: RollMediaConfig): number {
  const pitchMm = calculateRollPitchMm(config);
  return Math.round((pitchMm / 25.4) * (config.headDpi || 300));
}

/**
 * Generates hardware command directives preview (ZPL & TSPL) for inspector.
 */
export function generateCommandPreview(config: RollMediaConfig): { zpl: string; tspl: string } {
  const headDpi = config.headDpi || 300;
  // ZPL generation
  const zplLengthDots = Math.round((config.heightMm / 25.4) * headDpi);
  const zplMediaTracking =
    config.mediaType === 'continuous'
      ? '^MNN' // Continuous
      : config.mediaType === 'black_mark'
      ? '^MNM' // Mark
      : '^MNY'; // Non-continuous (gap)

  let zplPresentation = '^MMT'; // Tear-off
  if (config.postPrintAction === 'peel_off') zplPresentation = '^MMP';
  else if (config.postPrintAction === 'rewind') zplPresentation = '^MMR';
  else if (config.postPrintAction === 'auto_cutter') zplPresentation = '^MMC';

  const zpl = [
    `^XA`,
    `^LL${zplLengthDots}`,
    `^PW${Math.round((config.widthMm / 25.4) * headDpi)}`,
    zplMediaTracking,
    `^MT${config.directThermal ? 'D' : 'T'}`,
    zplPresentation,
    `^LH0,0`,
    `^XZ`,
  ].join('\r\n');

  // TSPL generation
  const tspl = [
    `SIZE ${config.widthMm.toFixed(1)} mm, ${config.heightMm.toFixed(1)} mm`,
    config.mediaType === 'gap' || config.mediaType === 'notch'
      ? `GAP ${(config.gapConfig?.gapHeightMm || 3.0).toFixed(1)} mm, 0 mm`
      : config.mediaType === 'black_mark'
      ? `BLINE ${(config.blackMarkConfig?.markHeightMm || 3.0).toFixed(1)} mm, ${(config.blackMarkConfig?.markOffsetMm || 0.0).toFixed(1)} mm`
      : `GAP 0 mm, 0 mm`,
    config.postPrintAction === 'auto_cutter'
      ? config.cutterConfig?.mode === 'every_label'
        ? `SET CUTTER ON`
        : config.cutterConfig?.mode === 'batch_end'
        ? `SET CUTTER BATCH`
        : `SET CUTTER ${config.cutterConfig?.everyNCount || 1}`
      : `SET CUTTER OFF`,
    `SET PEEL ${config.postPrintAction === 'peel_off' ? 'ON' : 'OFF'}`,
    `SET TEAR ${config.postPrintAction === 'tear_off' ? 'ON' : 'OFF'}`,
    `DIRECTION 1,0`,
    `CLS`,
  ].join('\r\n');

  return { zpl, tspl };
}

/**
 * Converts a RollMediaConfig to a default/fallback object.
 */
export function getDefaultRollConfig(): RollMediaConfig {
  return { ...THERMAL_ROLL_PRESETS[0] };
}

/**
 * Defensively normalizes a partial or malformed RollMediaConfig to prevent
 * runtime property access errors and crashes during render or calibration.
 */
export function normalizeRollConfig(cfg?: Partial<RollMediaConfig> | null): RollMediaConfig {
  const fallback = THERMAL_ROLL_PRESETS[0];
  if (!cfg) return { ...fallback };

  const widthMm = typeof cfg.widthMm === 'number' && cfg.widthMm > 0 ? cfg.widthMm : fallback.widthMm;
  const heightMm = typeof cfg.heightMm === 'number' && cfg.heightMm > 0 ? cfg.heightMm : fallback.heightMm;
  const linerWidthMm =
    typeof cfg.linerWidthMm === 'number' && cfg.linerWidthMm > 0
      ? cfg.linerWidthMm
      : Number((widthMm + 4).toFixed(1));

  return {
    id: cfg.id || fallback.id,
    name: cfg.name || fallback.name,
    mediaType: cfg.mediaType || fallback.mediaType,
    sensorType: cfg.sensorType || fallback.sensorType,
    widthMm,
    heightMm,
    linerWidthMm,
    feedMarginMm: typeof cfg.feedMarginMm === 'number' ? cfg.feedMarginMm : fallback.feedMarginMm,
    gapConfig: {
      gapHeightMm: typeof cfg.gapConfig?.gapHeightMm === 'number' ? cfg.gapConfig.gapHeightMm : 3.0,
      notchOffsetMm: typeof cfg.gapConfig?.notchOffsetMm === 'number' ? cfg.gapConfig.notchOffsetMm : 0,
      notchWidthMm: typeof cfg.gapConfig?.notchWidthMm === 'number' ? cfg.gapConfig.notchWidthMm : 3.0,
    },
    blackMarkConfig: {
      markHeightMm: typeof cfg.blackMarkConfig?.markHeightMm === 'number' ? cfg.blackMarkConfig.markHeightMm : 3.0,
      markWidthMm: typeof cfg.blackMarkConfig?.markWidthMm === 'number' ? cfg.blackMarkConfig.markWidthMm : 0,
      markOffsetMm: typeof cfg.blackMarkConfig?.markOffsetMm === 'number' ? cfg.blackMarkConfig.markOffsetMm : 0,
      position: cfg.blackMarkConfig?.position === 'top' ? 'top' : 'bottom',
      sensorPosition: cfg.blackMarkConfig?.sensorPosition || 'center',
      sensorOffsetFromEdgeMm:
        typeof cfg.blackMarkConfig?.sensorOffsetFromEdgeMm === 'number'
          ? cfg.blackMarkConfig.sensorOffsetFromEdgeMm
          : widthMm / 2,
    },
    postPrintAction: cfg.postPrintAction || fallback.postPrintAction,
    cutterConfig: {
      mode: cfg.cutterConfig?.mode || 'every_label',
      everyNCount:
        typeof cfg.cutterConfig?.everyNCount === 'number' && cfg.cutterConfig.everyNCount > 0
          ? cfg.cutterConfig.everyNCount
          : 1,
      cutOffsetMm: typeof cfg.cutterConfig?.cutOffsetMm === 'number' ? cfg.cutterConfig.cutOffsetMm : 0,
      retractAfterCut:
        typeof cfg.cutterConfig?.retractAfterCut === 'boolean' ? cfg.cutterConfig.retractAfterCut : true,
    },
    headDpi: cfg.headDpi === 203 || cfg.headDpi === 300 || cfg.headDpi === 600 ? cfg.headDpi : fallback.headDpi,
    feedDirection: cfg.feedDirection || fallback.feedDirection,
    directThermal: typeof cfg.directThermal === 'boolean' ? cfg.directThermal : true,
    backfeedSpeedPercent: cfg.backfeedSpeedPercent ?? 100,
  };
}
