/**
 * ANLAbel Canvas Core Types & Domain Models
 * 100% Parity with ANLAbel.Core models and AGENTS.md protected invariants.
 */

export type ObjectType =
  | 'Text'
  | 'TextBox'
  | 'Rectangle'
  | 'Ellipse'
  | 'Line'
  | 'BarcodeCode128'
  | 'QRCode'
  | 'DataMatrix'
  | 'Image';

export type TextSizingMode =
  | 'AutoFit'
  | 'FixedFrame'
  | 'ShrinkFont'
  | 'ScaleWidth'
  | 'AdjustHeight';

export type TextOverflowMode =
  | 'Error'
  | 'Clip'
  | 'Ellipsis'
  | 'AllowOverflow';

export type TextAlignmentMode = 'Left' | 'Center' | 'Right' | 'Justify';
export type TextVerticalAlignmentMode = 'Top' | 'Center' | 'Bottom';
export type TextDirectionMode = 'Auto' | 'LeftToRight' | 'RightToLeft';
export type OutlineStyle = 'Solid' | 'Dash' | 'Dot' | 'DashDot' | 'None';
export type FillStyle = 'Solid' | 'None';

export type BarcodeSymbology =
  | 'Code128'
  | 'QRCode'
  | 'DataMatrix'
  | 'Code39'
  | 'Code93'
  | 'Ean13'
  | 'Ean8'
  | 'UpcA'
  | 'UpcE'
  | 'ITF'
  | 'Codabar'
  | 'Pdf417'
  | 'Aztec'
  | 'MSI'
  | 'Plessey';

export type BarcodeHriPlacement = 'None' | 'Below' | 'Above';
export type BarcodeApplicationProfile = 'General' | 'Industrial' | 'Gs1';
export type BarcodeCheckDigitPolicy = 'None' | 'Auto' | 'Verify';
export type BearerBarStyle = 'None' | 'TopBottom' | 'Rectangle';
export type BarcodeWidthMode = 'FrameOwned' | 'ModuleOwned';
export type QrSizingMode = 'AutoSizeByData' | 'FixedVersionAndModuleSize';
export type QrErrorCorrection = 'L' | 'M' | 'Q' | 'H';
export type ImageRasterMode = 'DriverManaged' | 'Threshold' | 'FloydSteinberg' | 'Halftone' | 'Grayscale';

export interface ObjectStyle {
  fontFamily: string;
  fontSizePt: number;
  lineHeightPt: number;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  alignment: TextAlignmentMode;
  textDirection: TextDirectionMode;
  textSizing: TextSizingMode;
  textOverflow: TextOverflowMode;
  textFitMinimumFontSizePt: number;
  textFitMaximumFontSizePt: number;
  textFitMinimumScale: number;
  textFitMaximumScale: number;
  verticalAlignment?: TextVerticalAlignmentMode | null;
  textPaddingMm: number;
  textPaddingLeftMm: number;
  textPaddingRightMm: number;
  textPaddingTopMm: number;
  textPaddingBottomMm: number;
  borderThicknessMm: number;
  outlineStyle: OutlineStyle;
  fillStyle: FillStyle;
  cornerRadiusMm: number;
  fillColor: string;
  strokeColor: string;
}

export interface LabelObject {
  id: string;
  type: ObjectType;
  name: string;
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
  lineEndXMm?: number;
  lineEndYMm?: number;
  rotation: 0 | 90 | 180 | 270;
  zIndex: number;
  isLocked: boolean;
  isVisible: boolean;
  bindingExpression: string;
  text: string;

  // Barcode specific
  barcodeSymbology: BarcodeSymbology;
  barcodeApplicationProfile: BarcodeApplicationProfile;
  barcodeHriPlacement: BarcodeHriPlacement;
  barcodeTextFontSizePt: number;
  barcodeCheckDigitPolicy: BarcodeCheckDigitPolicy;
  barcodeHriShowCheckDigit: boolean;
  barcodeModuleWidthMm: number;
  barcodeWidthMode: BarcodeWidthMode;
  qrSizingMode: QrSizingMode;
  qrErrorCorrection: QrErrorCorrection;
  qrFixedVersion: number;
  qrModuleSizePx: number;
  qrQuietZoneModules: number;
  qrDpi: number;
  bearerBarStyle: BearerBarStyle;
  bearerBarThicknessMm: number;

  // Shapes & Images
  style: ObjectStyle;
  imageDataBase64?: string;
  imageAssetPath?: string;
  imageRasterMode?: ImageRasterMode;
  imagePixelWidth?: number;
  imagePixelHeight?: number;
}

export interface LabelGuide {
  id: string;
  orientation: 'Horizontal' | 'Vertical';
  positionMm: number;
}

export interface LabelTemplate {
  id: string;
  name: string;
  widthMm: number;
  heightMm: number;
  dpi: number;
  gapMm: number;
  marginMm: number;
  orientation: 'Portrait' | 'Landscape';
  objects: LabelObject[];
  guides: LabelGuide[];
  printerProfile?: Record<string, unknown>;
  databaseConfig?: Record<string, unknown>;
}

export interface TextLayoutMetrics {
  widthDip: number;
  heightDip: number;
  lineHeightDip: number;
  lineCount: number;
  contentWidthDip: number;
  contentHeightDip: number;
  verticalOffsetDip: number;
  isOverflowing: boolean;
  effectiveFontSizePt: number;
  horizontalScale: number;
  verticalScale: number;
  horizontalScaleAnchorFraction: number;
}

export interface ViewportTransform {
  panX: number;
  panY: number;
  zoom: number; // 0.1 to 10.0 (10% to 1000%)
}
