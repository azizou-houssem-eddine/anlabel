/**
 * Protected Text Layout Engine
 * 100% Parity with AGENTS.md Invariants and C# TextBoxOverflowDetector / LabelVisualRenderer
 */

import {
  LabelObject,
  ObjectStyle,
  TextDirectionMode,
  TextLayoutMetrics
} from '../types';

export const DIP_PER_MM = 96.0 / 25.4;
export const DIP_PER_PT = 96.0 / 72.0;
export const HORIZONTAL_OVERFLOW_TOLERANCE_DIP = 0.2;
export const STATIC_TEXT_HORIZONTAL_PADDING_DIP = 2.0;
export const SHRINK_FONT_ITERATIONS = 18;
export const MINIMUM_SHRINK_FONT_SIZE_PT = 4.0;
export const MINIMUM_SCALE_WIDTH_FACTOR = 0.5;

export function mmToDip(mm: number): number {
  return mm * DIP_PER_MM;
}

export function dipToMm(dip: number): number {
  return dip * (25.4 / 96.0);
}

export function ptToDip(pt: number): number {
  return pt * DIP_PER_PT;
}

export function normalizeLineEndings(value: string | null | undefined): string {
  return (value ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n');
}

interface IntlSegmenter {
  segment(input: string): Iterable<{ segment: string }>;
}

const segmenter: IntlSegmenter | null =
  typeof Intl !== 'undefined' && 'Segmenter' in Intl
    ? new (Intl as unknown as { Segmenter: new (locales?: string | string[], options?: { granularity?: string }) => IntlSegmenter }).Segmenter(undefined, { granularity: 'grapheme' })
    : null;

export function segmentGraphemes(value: string): string[] {
  if (!value) return [];
  if (segmenter) {
    return Array.from(segmenter.segment(value), (s) => s.segment);
  }
  return Array.from(value);
}

// Dedicated offscreen measurement canvas
let offscreenCtx: CanvasRenderingContext2D | null = null;
function getMeasureContext(): CanvasRenderingContext2D {
  if (!offscreenCtx) {
    const canvas = document.createElement('canvas');
    offscreenCtx = canvas.getContext('2d')!;
  }
  return offscreenCtx;
}

export function buildFontString(style: ObjectStyle, fontSizePtOverride?: number): string {
  const fontSizePt = fontSizePtOverride ?? style.fontSizePt;
  const fontSizePx = Math.max(1, fontSizePt * DIP_PER_PT);
  const italic = style.italic ? 'italic ' : '';
  const bold = style.bold ? 'bold ' : 'normal ';
  const family = style.fontFamily?.trim() || 'Arial';
  return `${italic}${bold}${fontSizePx}px "${family}", Arial, sans-serif`;
}

export function measureTextWidth(text: string, fontString: string): number {
  if (!text) return 0;
  const ctx = getMeasureContext();
  ctx.font = fontString;
  return ctx.measureText(text).width;
}

export function resolveFlowDirection(mode: TextDirectionMode, value: string): 'ltr' | 'rtl' {
  if (mode === 'LeftToRight') return 'ltr';
  if (mode === 'RightToLeft') return 'rtl';
  for (const char of value) {
    const code = char.codePointAt(0);
    if (!code) continue;
    // RTL character ranges (Hebrew, Arabic, Syriac, Thaana, etc.)
    if (
      (code >= 0x0590 && code <= 0x08ff) ||
      (code >= 0xfb1d && code <= 0xfdff) ||
      (code >= 0xfe70 && code <= 0xfeff) ||
      (code >= 0x10800 && code <= 0x10fff) ||
      (code >= 0x1e800 && code <= 0x1eeff)
    ) {
      return 'rtl';
    }
    if (/[a-zA-Z\u00C0-\u024F]/.test(char)) {
      return 'ltr';
    }
  }
  return 'ltr';
}

export function getLeftPaddingDip(item: LabelObject, constrainToBox: boolean): number {
  const legacy = constrainToBox ? 0 : STATIC_TEXT_HORIZONTAL_PADDING_DIP;
  const paddingMm = Math.min(20, Math.max(0, item.style.textPaddingLeftMm ?? item.style.textPaddingMm ?? 0));
  return legacy + mmToDip(paddingMm);
}

export function getRightPaddingDip(item: LabelObject, constrainToBox: boolean): number {
  const legacy = constrainToBox ? 0 : STATIC_TEXT_HORIZONTAL_PADDING_DIP;
  const paddingMm = Math.min(20, Math.max(0, item.style.textPaddingRightMm ?? item.style.textPaddingMm ?? 0));
  return legacy + mmToDip(paddingMm);
}

export function getTopPaddingDip(item: LabelObject): number {
  const paddingMm = Math.min(20, Math.max(0, item.style.textPaddingTopMm ?? item.style.textPaddingMm ?? 0));
  return mmToDip(paddingMm);
}

export function getBottomPaddingDip(item: LabelObject): number {
  const paddingMm = Math.min(20, Math.max(0, item.style.textPaddingBottomMm ?? item.style.textPaddingMm ?? 0));
  return mmToDip(paddingMm);
}

export function getContentWidthDip(item: LabelObject, frameWidthDip: number, constrainToBox: boolean): number {
  return Math.max(1, frameWidthDip - getLeftPaddingDip(item, constrainToBox) - getRightPaddingDip(item, constrainToBox));
}

export function getContentHeightDip(item: LabelObject, frameHeightDip: number): number {
  return Math.max(1, frameHeightDip - getTopPaddingDip(item) - getBottomPaddingDip(item));
}

export function resolveLineHeightDip(style: ObjectStyle, effectiveFontSizePt: number): number {
  const naturalLineHeight = effectiveFontSizePt * DIP_PER_PT * 1.2;
  const requested = style.lineHeightPt > 0 ? style.lineHeightPt * DIP_PER_PT : 0;
  return Math.max(1, Math.max(naturalLineHeight, requested));
}

export function resolveVerticalOffset(
  item: LabelObject,
  totalTextHeight: number,
  frameHeightDip: number,
  constrainToBox: boolean
): number {
  const top = getTopPaddingDip(item);
  const bottom = getBottomPaddingDip(item);
  const contentHeight = Math.max(1, frameHeightDip - top - bottom);
  const alignment = item.style.verticalAlignment ?? (constrainToBox ? 'Center' : 'Center');
  const remaining = Math.max(0, contentHeight - totalTextHeight);

  let innerOffset = 0;
  if (alignment === 'Center') {
    innerOffset = remaining / 2.0;
  } else if (alignment === 'Bottom') {
    innerOffset = remaining;
  }
  return top + innerOffset;
}

export function resolveHorizontalScaleAnchorFraction(item: LabelObject): number {
  switch (item.style.alignment) {
    case 'Center':
      return 0.5;
    case 'Right':
      return 1.0;
    default:
      return 0.0;
  }
}

export function wrapGraphemes(
  value: string,
  contentWidthDip: number,
  fontString: string
): string[] {
  const normalized = normalizeLineEndings(value);
  if (!normalized) return [''];

  const targetWidth = Math.max(1, contentWidthDip);
  const logicalParagraphs = normalized.split('\n');
  const outputLines: string[] = [];

  for (const paragraph of logicalParagraphs) {
    if (paragraph === '') {
      outputLines.push('');
      continue;
    }

    const clusters = segmentGraphemes(paragraph);
    let currentLine = '';

    for (const cluster of clusters) {
      const candidate = currentLine + cluster;
      if (measureTextWidth(candidate, fontString) <= targetWidth + HORIZONTAL_OVERFLOW_TOLERANCE_DIP) {
        currentLine = candidate;
      } else {
        if (currentLine.length > 0) {
          outputLines.push(currentLine.replace(/\s+$/, ''));
          currentLine = /^\s+$/.test(cluster) ? '' : cluster;
        } else {
          outputLines.push(cluster);
          currentLine = '';
        }
      }
    }

    if (currentLine.length > 0) {
      outputLines.push(currentLine);
    }
  }

  return outputLines.length > 0 ? outputLines : [''];
}

export function trimLineWithEllipsis(
  line: string,
  widthDip: number,
  fontString: string,
  forceEllipsis = false
): string {
  const cleanLine = normalizeLineEndings(line).replace(/\n/g, '');
  if (!forceEllipsis && measureTextWidth(cleanLine, fontString) <= widthDip + HORIZONTAL_OVERFLOW_TOLERANCE_DIP) {
    return cleanLine;
  }

  const ellipsis = '…';
  const ellipsisWidth = measureTextWidth(ellipsis, fontString);
  if (ellipsisWidth > widthDip + HORIZONTAL_OVERFLOW_TOLERANCE_DIP) {
    return '';
  }

  const clusters = segmentGraphemes(cleanLine);
  let result = '';

  for (const cluster of clusters) {
    const candidate = result + cluster + ellipsis;
    if (measureTextWidth(candidate, fontString) > widthDip + HORIZONTAL_OVERFLOW_TOLERANCE_DIP) {
      break;
    }
    result += cluster;
  }

  return result.replace(/\s+$/, '') + ellipsis;
}

export function fitsAtFontSize(
  item: LabelObject,
  value: string,
  frameWidthDip: number,
  frameHeightDip: number,
  candidatePt: number
): boolean {
  const contentWidth = getContentWidthDip(item, frameWidthDip, true);
  const contentHeight = getContentHeightDip(item, frameHeightDip);
  const fontString = buildFontString(item.style, candidatePt);
  const lines = wrapGraphemes(value, contentWidth, fontString);
  const lineHeight = resolveLineHeightDip(item.style, candidatePt);

  let maxWidth = 0;
  for (const line of lines) {
    maxWidth = Math.max(maxWidth, measureTextWidth(line, fontString));
  }

  return (
    maxWidth <= contentWidth + HORIZONTAL_OVERFLOW_TOLERANCE_DIP &&
    lineHeight * lines.length <= contentHeight + lineHeight * 0.2
  );
}

export function resolveEffectiveFontSizePt(
  item: LabelObject,
  value: string,
  frameWidthDip: number,
  frameHeightDip: number
): number {
  const authored = Math.min(200, Math.max(1, item.style.fontSizePt || 10));
  if (item.type !== 'TextBox' || item.style.textSizing !== 'ShrinkFont') {
    return authored;
  }

  const configuredMax = item.style.textFitMaximumFontSizePt > 0 ? item.style.textFitMaximumFontSizePt : authored;
  let minPt = Math.min(item.style.textFitMinimumFontSizePt, configuredMax);
  let maxPt = Math.max(item.style.textFitMinimumFontSizePt, configuredMax);
  minPt = Math.min(200, Math.max(1, minPt));
  maxPt = Math.min(200, Math.max(minPt, maxPt));

  if (!fitsAtFontSize(item, value, frameWidthDip, frameHeightDip, minPt)) {
    return minPt;
  }
  if (fitsAtFontSize(item, value, frameWidthDip, frameHeightDip, maxPt)) {
    return maxPt;
  }

  let low = minPt;
  let high = maxPt;
  for (let i = 0; i < SHRINK_FONT_ITERATIONS; i++) {
    const candidate = (low + high) / 2.0;
    if (fitsAtFontSize(item, value, frameWidthDip, frameHeightDip, candidate)) {
      low = candidate;
    } else {
      high = candidate;
    }
  }

  return Number(low.toFixed(4));
}

export function resolveHorizontalScale(
  item: LabelObject,
  lineValues: string[],
  contentWidthDip: number,
  effectiveFontSizePt: number
): number {
  if (item.type !== 'TextBox' || item.style.textSizing !== 'ScaleWidth' || contentWidthDip <= 0) {
    return 1.0;
  }

  const fontString = buildFontString(item.style, effectiveFontSizePt);
  let widestLine = 0;
  for (const line of lineValues) {
    widestLine = Math.max(widestLine, measureTextWidth(line, fontString));
  }

  let minScale = Math.min(item.style.textFitMinimumScale ?? 0.5, item.style.textFitMaximumScale ?? 1.0);
  let maxScale = Math.max(item.style.textFitMinimumScale ?? 0.5, item.style.textFitMaximumScale ?? 1.0);
  minScale = Math.min(4.0, Math.max(0.1, minScale));
  maxScale = Math.min(4.0, Math.max(minScale, maxScale));

  if (widestLine <= HORIZONTAL_OVERFLOW_TOLERANCE_DIP) {
    return Math.min(maxScale, Math.max(minScale, 1.0));
  }

  return Math.min(maxScale, Math.max(minScale, contentWidthDip / widestLine));
}

export function resolveTextFrameFitScale(
  naturalWidthDip: number,
  naturalHeightDip: number,
  contentWidthDip: number,
  contentHeightDip: number,
  lineHeightDip = 1.0
): { scaleX: number; scaleY: number } {
  const natW = Math.max(0.01, naturalWidthDip);
  const natH = Math.max(0.01, naturalHeightDip);
  const contW = Math.max(1, contentWidthDip);
  const contH = Math.max(1, contentHeightDip);
  const lineH = Math.max(0.01, lineHeightDip);

  let scaleX = 1.0;
  let scaleY = 1.0;

  if (natW > contW + HORIZONTAL_OVERFLOW_TOLERANCE_DIP) {
    scaleX = Math.min(1.0, Math.max(0.01, contW / natW));
  }
  if (natH > contH + lineH * 0.2) {
    scaleY = Math.min(1.0, Math.max(0.01, contH / natH));
  }

  return { scaleX, scaleY };
}

export function measureAutoFitFrameMm(
  item: LabelObject,
  displayText: string
): { widthMm: number; heightMm: number } {
  const minSizeMm = 1.0;
  const slackMm = 0.6;
  if (item.type === 'TextBox') {
    return {
      widthMm: Math.max(minSizeMm, item.widthMm),
      heightMm: Math.max(minSizeMm, item.heightMm),
    };
  }

  const value = displayText || ' ';
  const fontString = buildFontString(item.style);
  const lines = normalizeLineEndings(value).split('\n');
  let maxLineWidth = 0;
  for (const line of lines) {
    maxLineWidth = Math.max(maxLineWidth, measureTextWidth(line, fontString));
  }

  const lineHeightDip = resolveLineHeightDip(item.style, item.style.fontSizePt);
  const totalHeightDip = lineHeightDip * lines.length;

  const horizontalPaddingDip = getLeftPaddingDip(item, false) + getRightPaddingDip(item, false);
  const verticalPaddingDip = getTopPaddingDip(item) + getBottomPaddingDip(item);

  return {
    widthMm: Number((Math.max(minSizeMm, dipToMm(Math.ceil(maxLineWidth) + horizontalPaddingDip) + slackMm)).toFixed(2)),
    heightMm: Number((Math.max(minSizeMm, dipToMm(Math.ceil(totalHeightDip) + verticalPaddingDip) + slackMm)).toFixed(2)),
  };
}

export function computeTextBoxLayout(
  item: LabelObject,
  value: string,
  frameWidthDip: number,
  frameHeightDip: number
): { lines: string[]; metrics: TextLayoutMetrics } {
  const contentWidthDip = getContentWidthDip(item, frameWidthDip, true);
  const contentHeightDip = getContentHeightDip(item, frameHeightDip);
  const effectiveFontSizePt = resolveEffectiveFontSizePt(item, value, frameWidthDip, frameHeightDip);
  const fontString = buildFontString(item.style, effectiveFontSizePt);
  const lineHeightDip = resolveLineHeightDip(item.style, effectiveFontSizePt);

  const scaleWidthEnabled = item.style.textSizing === 'ScaleWidth';
  let lines = scaleWidthEnabled
    ? normalizeLineEndings(value).split('\n')
    : wrapGraphemes(value, contentWidthDip, fontString);

  if (lines.length === 0) lines = [''];

  const horizontalScale = resolveHorizontalScale(item, lines, contentWidthDip, effectiveFontSizePt);
  const unscaledContentWidth = horizontalScale > 0 ? contentWidthDip / horizontalScale : contentWidthDip;

  // Handle Ellipsis overflow policy
  if (item.style.textOverflow === 'Ellipsis') {
    const maxLineCount = Math.max(1, Math.floor(contentHeightDip / lineHeightDip + 0.0001));
    if (lines.length > maxLineCount) {
      lines = lines.slice(0, maxLineCount);
      lines[lines.length - 1] = trimLineWithEllipsis(
        lines[lines.length - 1],
        unscaledContentWidth,
        fontString,
        true
      );
    }
  }

  let maxLineWidth = 0;
  let horizontalOverflow = false;
  for (let i = 0; i < lines.length; i++) {
    if (item.style.textOverflow === 'Ellipsis') {
      lines[i] = trimLineWithEllipsis(lines[i], unscaledContentWidth, fontString, false);
    }
    const naturalW = measureTextWidth(lines[i], fontString);
    const effectiveW = naturalW * horizontalScale;
    if (effectiveW > contentWidthDip + HORIZONTAL_OVERFLOW_TOLERANCE_DIP) {
      horizontalOverflow = true;
    }
    maxLineWidth = Math.max(maxLineWidth, effectiveW);
  }

  const totalHeightDip = lineHeightDip * lines.length;
  const verticalOverflow = totalHeightDip > contentHeightDip + lineHeightDip * 0.2;
  const isOverflowing = (horizontalOverflow || verticalOverflow) && item.style.textOverflow !== 'Ellipsis';

  const verticalOffsetDip = resolveVerticalOffset(item, totalHeightDip, frameHeightDip, true);

  return {
    lines,
    metrics: {
      widthDip: maxLineWidth,
      heightDip: totalHeightDip,
      lineHeightDip,
      lineCount: lines.length,
      contentWidthDip,
      contentHeightDip,
      verticalOffsetDip,
      isOverflowing,
      effectiveFontSizePt,
      horizontalScale,
      verticalScale: 1.0,
      horizontalScaleAnchorFraction: resolveHorizontalScaleAnchorFraction(item),
    },
  };
}

export function computeTextLayout(
  item: LabelObject,
  value: string,
  frameWidthDip: number,
  frameHeightDip: number
): { lines: string[]; metrics: TextLayoutMetrics } {
  const contentWidthDip = getContentWidthDip(item, frameWidthDip, false);
  const contentHeightDip = getContentHeightDip(item, frameHeightDip);
  const fontString = buildFontString(item.style);
  const lineHeightDip = resolveLineHeightDip(item.style, item.style.fontSizePt);

  // Free Text only splits on explicit newlines
  const lines = normalizeLineEndings(value).split('\n');
  if (lines.length === 0) lines.push('');

  let naturalWidth = 0;
  for (const line of lines) {
    naturalWidth = Math.max(naturalWidth, measureTextWidth(line, fontString));
  }
  const naturalHeight = lineHeightDip * lines.length;

  const { scaleX, scaleY } = resolveTextFrameFitScale(
    naturalWidth,
    naturalHeight,
    contentWidthDip,
    contentHeightDip,
    lineHeightDip
  );

  const scaledHeight = naturalHeight * scaleY;
  const verticalOffsetDip = resolveVerticalOffset(item, scaledHeight, frameHeightDip, false);

  return {
    lines,
    metrics: {
      widthDip: naturalWidth * scaleX,
      heightDip: scaledHeight,
      lineHeightDip,
      lineCount: lines.length,
      contentWidthDip,
      contentHeightDip,
      verticalOffsetDip,
      isOverflowing: false, // Text is never marked overflowing solely due to tight frame
      effectiveFontSizePt: item.style.fontSizePt,
      horizontalScale: scaleX,
      verticalScale: scaleY,
      horizontalScaleAnchorFraction: resolveHorizontalScaleAnchorFraction(item),
    },
  };
}
