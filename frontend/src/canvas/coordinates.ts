/**
 * Millimeter to Screen (DIP) and Printer Dots Coordinate System
 * Direct parity with ANLAbel.Core.Geometry.MmConverter and e2e-tests/lib/coordinate_oracle.js
 */

import { ViewportTransform } from './types';

export const MM_PER_INCH = 25.4;
export const SCREEN_DPI = 96.0;
export const SCREEN_PX_PER_MM = SCREEN_DPI / MM_PER_INCH; // ~3.779527559055118 DIP/mm

/**
 * Converts physical millimeters to screen display pixels (CSS DIP at 96 DPI).
 */
export function mmToScreenPx(mm: number): number {
  return (mm / MM_PER_INCH) * SCREEN_DPI;
}

/**
 * Converts screen display pixels (CSS DIP at 96 DPI) to physical millimeters.
 */
export function screenPxToMm(px: number): number {
  return (px / SCREEN_DPI) * MM_PER_INCH;
}

/**
 * Converts physical millimeters to integer printer dots at given hardware DPI (e.g. 203, 300, 600).
 * Matches C# MidpointRounding.AwayFromZero and CoordinateOracle.mmToDots.
 */
export function mmToPrinterDots(mm: number, dpi: number): number {
  if (dpi <= 0) throw new Error('Printer DPI must be greater than zero.');
  const dots = (mm / MM_PER_INCH) * dpi;
  return dots >= 0 ? Math.round(dots) : -Math.round(-dots);
}

/**
 * Converts integer printer dots back to physical millimeters.
 */
export function printerDotsToMm(dots: number, dpi: number): number {
  if (dpi <= 0) throw new Error('Printer DPI must be greater than zero.');
  return (dots * MM_PER_INCH) / dpi;
}

/**
 * Transforms screen client pointer (relative to canvas container) to Document Millimeters.
 */
export function screenToCanvasMm(
  screenPoint: { x: number; y: number },
  viewport: ViewportTransform
): { x: number; y: number } {
  const stagePxX = (screenPoint.x - viewport.panX) / viewport.zoom;
  const stagePxY = (screenPoint.y - viewport.panY) / viewport.zoom;
  return {
    x: screenPxToMm(stagePxX),
    y: screenPxToMm(stagePxY),
  };
}

/**
 * Transforms Document Millimeters to screen client coordinates.
 */
export function canvasMmToScreen(
  docMm: { x: number; y: number },
  viewport: ViewportTransform
): { x: number; y: number } {
  const stagePxX = mmToScreenPx(docMm.x);
  const stagePxY = mmToScreenPx(docMm.y);
  return {
    x: stagePxX * viewport.zoom + viewport.panX,
    y: stagePxY * viewport.zoom + viewport.panY,
  };
}

/**
 * MmConverter helper class matching C# MmConverter
 */
export class MmConverter {
  static toDip(mm: number): number {
    return mmToScreenPx(mm);
  }

  static fromDip(dip: number): number {
    return screenPxToMm(dip);
  }

  static toDots(mm: number, dpi: number): number {
    return mmToPrinterDots(mm, dpi);
  }

  static fromDots(dots: number, dpi: number): number {
    return printerDotsToMm(dots, dpi);
  }
}
