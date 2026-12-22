/**
 * Protected Text & TextBox Factory and Presets
 * Strict adherence to AGENTS.md Invariants:
 * New TextBox defaults are label-aware and compact:
 * max 32 x 6 mm, adaptive margin 4% clamped to 0.5-2 mm, placeholder 'Text Box',
 * font 9 pt, vertical Center, padding 0.2 mm, no outline.
 * Padding presets: Tight 0, Compact 0.2, Comfort 1.
 */

import { LabelObject } from '../types';

export const TEXT_PADDING_PRESETS = {
  Tight: { mm: 0, label: 'Tight 0mm (100% printable)' },
  Compact: { mm: 0.2, label: 'Compact 0.2mm (>90% printable)' },
  Comfort: { mm: 1.0, label: 'Comfort 1.0mm (Large labels)' },
} as const;

export function createDefaultTextBox(templateWidthMm: number, templateHeightMm: number): LabelObject {
  const marginMm = Math.min(2.0, Math.max(0.5, Math.min(templateWidthMm, templateHeightMm) * 0.04));
  const availableWidthMm = Math.max(1, templateWidthMm - marginMm * 2);
  const availableHeightMm = Math.max(1, templateHeightMm - marginMm * 2);
  const widthMm = Math.min(32, availableWidthMm);
  const heightMm = Math.min(6, availableHeightMm);

  return {
    id: crypto.randomUUID().replace(/-/g, ''),
    type: 'TextBox',
    name: 'Text Box',
    text: 'Text Box',
    bindingExpression: '',
    xMm: Number(marginMm.toFixed(2)),
    yMm: Number(marginMm.toFixed(2)),
    widthMm: Number(widthMm.toFixed(2)),
    heightMm: Number(heightMm.toFixed(2)),
    rotation: 0,
    zIndex: 0,
    isLocked: false,
    isVisible: true,
    barcodeSymbology: 'Code128',
    barcodeApplicationProfile: 'General',
    barcodeHriPlacement: 'Below',
    barcodeTextFontSizePt: 7,
    barcodeCheckDigitPolicy: 'None',
    barcodeHriShowCheckDigit: true,
    barcodeModuleWidthMm: 0,
    barcodeWidthMode: 'FrameOwned',
    qrSizingMode: 'AutoSizeByData',
    qrErrorCorrection: 'M',
    qrFixedVersion: 1,
    qrModuleSizePx: 6,
    qrQuietZoneModules: 2,
    qrDpi: 300,
    bearerBarStyle: 'None',
    bearerBarThicknessMm: 1.0,
    style: {
      fontFamily: 'Arial',
      fontSizePt: 9,
      lineHeightPt: 0,
      bold: false,
      italic: false,
      underline: false,
      alignment: 'Left',
      textDirection: 'Auto',
      textSizing: 'FixedFrame',
      textOverflow: 'Error',
      textFitMinimumFontSizePt: 4,
      textFitMaximumFontSizePt: 9,
      textFitMinimumScale: 0.5,
      textFitMaximumScale: 1.0,
      verticalAlignment: 'Center',
      textPaddingMm: 0.2,
      textPaddingLeftMm: 0.2,
      textPaddingRightMm: 0.2,
      textPaddingTopMm: 0.2,
      textPaddingBottomMm: 0.2,
      borderThicknessMm: 0,
      outlineStyle: 'None',
      fillStyle: 'Solid',
      cornerRadiusMm: 0,
      fillColor: '#FFFFFFFF',
      strokeColor: '#FF1F2937',
    },
  };
}

export function createDefaultText(xMm = 5, yMm = 5): LabelObject {
  return {
    id: crypto.randomUUID().replace(/-/g, ''),
    type: 'Text',
    name: 'Text',
    text: 'Long text can overflow horizontally',
    bindingExpression: '',
    xMm: Number(xMm.toFixed(2)),
    yMm: Number(yMm.toFixed(2)),
    widthMm: 35,
    heightMm: 10,
    rotation: 0,
    zIndex: 0,
    isLocked: false,
    isVisible: true,
    barcodeSymbology: 'Code128',
    barcodeApplicationProfile: 'General',
    barcodeHriPlacement: 'Below',
    barcodeTextFontSizePt: 7,
    barcodeCheckDigitPolicy: 'None',
    barcodeHriShowCheckDigit: true,
    barcodeModuleWidthMm: 0,
    barcodeWidthMode: 'FrameOwned',
    qrSizingMode: 'AutoSizeByData',
    qrErrorCorrection: 'M',
    qrFixedVersion: 1,
    qrModuleSizePx: 6,
    qrQuietZoneModules: 2,
    qrDpi: 300,
    bearerBarStyle: 'None',
    bearerBarThicknessMm: 1.0,
    style: {
      fontFamily: 'Arial',
      fontSizePt: 11,
      lineHeightPt: 0,
      bold: false,
      italic: false,
      underline: false,
      alignment: 'Left',
      textDirection: 'Auto',
      textSizing: 'AutoFit',
      textOverflow: 'AllowOverflow',
      textFitMinimumFontSizePt: 4,
      textFitMaximumFontSizePt: 11,
      textFitMinimumScale: 0.5,
      textFitMaximumScale: 1.0,
      verticalAlignment: 'Center',
      textPaddingMm: 0,
      textPaddingLeftMm: 0,
      textPaddingRightMm: 0,
      textPaddingTopMm: 0,
      textPaddingBottomMm: 0,
      borderThicknessMm: 0,
      outlineStyle: 'None',
      fillStyle: 'Solid',
      cornerRadiusMm: 0,
      fillColor: '#FFFFFFFF',
      strokeColor: '#FF1F2937',
    },
  };
}
