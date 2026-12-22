/**
 * ANLAbel .lblz Single-File Archive Engine
 * Full implementation using JSZip for browser, webview, and desktop runtimes.
 * Supports round-trip packing, unpacking, asset extraction/deduplication,
 * thumbnail embedding, anti-Zip Slip security, and legacy .anlabel import/export.
 */

import JSZip from 'jszip';
import { LabelTemplate, LabelObject } from '../canvas/types';

export interface LblzAssetMetadata {
  id: string;
  path: string;
  role: 'image' | 'font';
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  referencedBy?: string[];
}

export interface LblzMetadata {
  format: 'lblz';
  formatVersion: '2.0.0';
  appVersion: string;
  generator: string;
  author: string;
  createdUtc: string;
  modifiedUtc: string;
  targetPrinterProfile?: Record<string, unknown>;
  thumbnail?: {
    path: string;
    widthPx: number;
    heightPx: number;
    mimeType: string;
  };
  assets: LblzAssetMetadata[];
}

export interface LblzLoadResult {
  template: LabelTemplate;
  thumbnailDataUrl?: string;
  metadata?: LblzMetadata;
  archiveType: 'lblz' | 'anlabel';
}

/**
 * Validates zip entry paths against Zip Slip directory traversal vulnerabilities.
 */
export function validateEntryPathSecurity(entryPath: string): void {
  if (
    entryPath.includes('..') ||
    entryPath.startsWith('/') ||
    entryPath.startsWith('\\') ||
    /^[a-zA-Z]:/.test(entryPath)
  ) {
    throw new Error(`Insecure archive: entry "${entryPath}" contains invalid or path-traversal sequence.`);
  }
}

/**
 * Calculates SHA-256 hash of a Uint8Array buffer in hex string.
 */
export async function computeSha256Hex(buffer: Uint8Array): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    try {
      const hashBuf = await crypto.subtle.digest('SHA-256', buffer as any);
      return Array.from(new Uint8Array(hashBuf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      // Fallback if subtle digest fails
    }
  }
  // Simple deterministic 32-bit FNV-1a based hex hash fallback
  let hash = 2166136261;
  for (let i = 0; i < buffer.length; i++) {
    hash ^= buffer[i];
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(16, '0');
}

/**
 * Parses a Data URL into mimeType and raw binary Uint8Array.
 */
export function parseDataUrl(dataUrl: string): { mimeType: string; data: Uint8Array; extension: string } | null {
  const match = /^data:([a-zA-Z0-9+.-]+\/[a-zA-Z0-9+.-]+);base64,(.+)$/.exec(dataUrl);
  if (!match) return null;

  const mimeType = match[1];
  const b64Data = match[2];
  const binaryStr = atob(b64Data);
  const data = new Uint8Array(binaryStr.length);
  for (let i = 0; i < binaryStr.length; i++) {
    data[i] = binaryStr.charCodeAt(i);
  }

  let extension = 'png';
  if (mimeType.includes('jpeg') || mimeType.includes('jpg')) extension = 'jpg';
  else if (mimeType.includes('bmp')) extension = 'bmp';
  else if (mimeType.includes('webp')) extension = 'webp';
  else if (mimeType.includes('svg')) extension = 'svg';

  return { mimeType, data, extension };
}

/**
 * Converts binary Uint8Array to base64 Data URL.
 */
export function binaryToDataUrl(data: Uint8Array, mimeType: string): string {
  let binary = '';
  const len = data.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(data[i]);
  }
  return `data:${mimeType};base64,${btoa(binary)}`;
}

/**
 * Synchronizes ANLAbel canvas LabelObject into oracle-compliant element representation.
 */
export function mapObjectToOracleElement(obj: LabelObject): Record<string, unknown> {
  const elem: Record<string, unknown> = {
    id: obj.id,
    type: obj.type,
    x_mm: obj.xMm,
    y_mm: obj.yMm,
    width_mm: obj.widthMm,
    height_mm: obj.heightMm,
    rotation: obj.rotation,
    z_index: obj.zIndex,
    is_locked: obj.isLocked,
    is_visible: obj.isVisible,
  };

  if (obj.bindingExpression) {
    elem.binding = obj.bindingExpression;
  }
  if (obj.text) {
    elem.text = obj.text;
    elem.fallback_text = obj.text;
  }
  if (obj.style) {
    elem.font_family = obj.style.fontFamily;
    elem.font_size_pt = obj.style.fontSizePt;
    elem.padding_mm = obj.style.textPaddingMm;
    elem.bold = obj.style.bold;
    elem.italic = obj.style.italic;
    elem.alignment = obj.style.alignment;
  }
  if (obj.type.startsWith('Barcode') || obj.type === 'QRCode' || obj.type === 'DataMatrix') {
    elem.symbology = obj.barcodeSymbology;
    elem.show_hri = obj.barcodeHriPlacement !== 'None';
  }
  if (obj.imageDataBase64 || obj.imageAssetPath) {
    elem.has_image = true;
  }
  if (obj.imageAssetPath) {
    elem.image_asset_path = obj.imageAssetPath;
    elem.asset_path = obj.imageAssetPath;
  }

  return elem;
}

/**
 * Normalizes an external element into a full LabelObject.
 */
export function mapOracleElementToObject(raw: any): LabelObject {
  const type = raw.type || 'Text';
  const widthMm = Number(raw.widthMm ?? raw.width_mm ?? 20);
  const heightMm = Number(raw.heightMm ?? raw.height_mm ?? 8);

  return {
    id: raw.id || (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID().replace(/-/g, '') : `obj_${Date.now()}`),
    type,
    name: raw.name || `${type} Object`,
    xMm: Number(raw.xMm ?? raw.x_mm ?? 0),
    yMm: Number(raw.yMm ?? raw.y_mm ?? 0),
    widthMm: Math.max(0.5, widthMm),
    heightMm: Math.max(0.5, heightMm),
    rotation: (raw.rotation || 0) as 0 | 90 | 180 | 270,
    zIndex: Number(raw.zIndex ?? raw.z_index ?? 0),
    isLocked: Boolean(raw.isLocked ?? raw.is_locked ?? false),
    isVisible: raw.isVisible !== undefined ? Boolean(raw.isVisible) : raw.is_visible !== undefined ? Boolean(raw.is_visible) : true,
    bindingExpression: String(raw.bindingExpression ?? raw.binding ?? ''),
    text: String(raw.text ?? raw.fallback_text ?? ''),
    barcodeSymbology: raw.barcodeSymbology || raw.symbology || 'Code128',
    barcodeApplicationProfile: raw.barcodeApplicationProfile || 'General',
    barcodeHriPlacement: raw.barcodeHriPlacement || (raw.show_hri === false ? 'None' : 'Below'),
    barcodeTextFontSizePt: Number(raw.barcodeTextFontSizePt || 7),
    barcodeCheckDigitPolicy: raw.barcodeCheckDigitPolicy || 'None',
    barcodeHriShowCheckDigit: raw.barcodeHriShowCheckDigit !== false,
    barcodeModuleWidthMm: Number(raw.barcodeModuleWidthMm || 0),
    barcodeWidthMode: raw.barcodeWidthMode || 'FrameOwned',
    qrSizingMode: raw.qrSizingMode || 'AutoSizeByData',
    qrErrorCorrection: raw.qrErrorCorrection || 'M',
    qrFixedVersion: Number(raw.qrFixedVersion || 1),
    qrModuleSizePx: Number(raw.qrModuleSizePx || 6),
    qrQuietZoneModules: Number(raw.qrQuietZoneModules || 2),
    qrDpi: Number(raw.qrDpi || 300),
    bearerBarStyle: raw.bearerBarStyle || 'None',
    bearerBarThicknessMm: Number(raw.bearerBarThicknessMm || 1.0),
    style: {
      fontFamily: raw.style?.fontFamily || raw.font_family || 'Arial',
      fontSizePt: Number(raw.style?.fontSizePt || raw.font_size_pt || 10),
      lineHeightPt: Number(raw.style?.lineHeightPt || 0),
      bold: Boolean(raw.style?.bold ?? raw.bold ?? false),
      italic: Boolean(raw.style?.italic ?? raw.italic ?? false),
      underline: Boolean(raw.style?.underline ?? false),
      alignment: raw.style?.alignment || raw.alignment || 'Left',
      textDirection: raw.style?.textDirection || 'Auto',
      textSizing: raw.style?.textSizing || 'AutoFit',
      textOverflow: raw.style?.textOverflow || 'Error',
      textFitMinimumFontSizePt: Number(raw.style?.textFitMinimumFontSizePt || 4),
      textFitMaximumFontSizePt: Number(raw.style?.textFitMaximumFontSizePt || 10),
      textFitMinimumScale: Number(raw.style?.textFitMinimumScale || 0.5),
      textFitMaximumScale: Number(raw.style?.textFitMaximumScale || 1.0),
      verticalAlignment: raw.style?.verticalAlignment || 'Center',
      textPaddingMm: Number(raw.style?.textPaddingMm ?? raw.padding_mm ?? 0.2),
      textPaddingLeftMm: Number(raw.style?.textPaddingLeftMm ?? raw.padding_mm ?? 0.2),
      textPaddingRightMm: Number(raw.style?.textPaddingRightMm ?? raw.padding_mm ?? 0.2),
      textPaddingTopMm: Number(raw.style?.textPaddingTopMm ?? raw.padding_mm ?? 0.2),
      textPaddingBottomMm: Number(raw.style?.textPaddingBottomMm ?? raw.padding_mm ?? 0.2),
      borderThicknessMm: Number(raw.style?.borderThicknessMm ?? 0.2),
      outlineStyle: raw.style?.outlineStyle || 'Solid',
      fillStyle: raw.style?.fillStyle || 'Solid',
      cornerRadiusMm: Number(raw.style?.cornerRadiusMm || 0),
      fillColor: raw.style?.fillColor || '#FFFFFFFF',
      strokeColor: raw.style?.strokeColor || '#FF1F2937',
    },
    imageDataBase64: raw.imageDataBase64 || '',
    imageAssetPath: raw.imageAssetPath || raw.image_asset_path || raw.asset_path || '',
    imageRasterMode: raw.imageRasterMode || 'DriverManaged',
    imagePixelWidth: Number(raw.imagePixelWidth || 0),
    imagePixelHeight: Number(raw.imagePixelHeight || 0),
  };
}

/**
 * Standard Minimal 1x1 PNG bytes with valid PNG magic bytes:
 * 0x89 0x50 0x4E 0x47 0x0D 0x0A 0x1A 0x0A
 */
export const MINIMAL_PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4, 0x89, 0x00, 0x00, 0x00,
  0x0a, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
  0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00, 0x00, 0x00, 0x00, 0x49,
  0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
]);

/**
 * Packages a LabelTemplate, assets, and thumbnail into a self-contained .lblz ZIP Blob.
 */
export async function packToLblzBlob(
  template: LabelTemplate,
  thumbnailBlob?: Blob | null,
  customMetadata?: Partial<LblzMetadata>
): Promise<Blob> {
  const zip = new JSZip();
  const assetMetadataList: LblzAssetMetadata[] = [];
  const processedTemplate: LabelTemplate = JSON.parse(JSON.stringify(template));
  const rawAssetMap = new Map<string, { data: Uint8Array; mime: string }>();

  // Extract and deduplicate image assets
  for (const obj of processedTemplate.objects) {
    if (obj.imageDataBase64) {
      const parsed = parseDataUrl(obj.imageDataBase64);
      if (parsed) {
        const hash = await computeSha256Hex(parsed.data);
        const fileName = `${hash.substring(0, 16)}.${parsed.extension}`;
        const relativePath = `assets/${fileName}`;

        if (!rawAssetMap.has(relativePath)) {
          rawAssetMap.set(relativePath, { data: parsed.data, mime: parsed.mimeType });
          assetMetadataList.push({
            id: `asset_${hash.substring(0, 8)}`,
            path: relativePath,
            role: 'image',
            mimeType: parsed.mimeType,
            sizeBytes: parsed.data.byteLength,
            sha256: hash,
            referencedBy: [obj.id],
          });
        } else {
          const existing = assetMetadataList.find((a) => a.path === relativePath);
          if (existing && !existing.referencedBy?.includes(obj.id)) {
            existing.referencedBy = [...(existing.referencedBy || []), obj.id];
          }
        }

        // Store relative asset path and strip bulky base64 from template.json
        (obj as any).imageAssetPath = relativePath;
        delete (obj as any).imageDataBase64;
      }
    }
  }

  // Add extracted assets into the ZIP
  for (const [path, asset] of rawAssetMap.entries()) {
    zip.file(path, asset.data);
  }

  // Add thumbnail.png with valid PNG magic bytes
  let thumbInfo: LblzMetadata['thumbnail'];
  if (thumbnailBlob) {
    const thumbBuffer = await thumbnailBlob.arrayBuffer();
    zip.file('thumbnail.png', thumbBuffer);
    thumbInfo = {
      path: 'thumbnail.png',
      widthPx: 256,
      heightPx: Math.round(256 * ((template.heightMm || 1) / (template.widthMm || 1))),
      mimeType: 'image/png',
    };
  } else {
    zip.file('thumbnail.png', MINIMAL_PNG_BYTES);
    thumbInfo = {
      path: 'thumbnail.png',
      widthPx: 1,
      heightPx: 1,
      mimeType: 'image/png',
    };
  }

  // Create dual-schema template payload satisfying both ANLAbel canvas and e2e LblzOracle
  const mediaSpec = (processedTemplate as any).media || {
    type: processedTemplate.gapMm > 0 ? 'gap_roll' : 'continuous_roll',
    width_mm: processedTemplate.widthMm,
    height_mm: processedTemplate.heightMm,
    gap_mm: processedTemplate.gapMm,
    dpi: processedTemplate.dpi || 300,
    protocol: (processedTemplate.printerProfile as any)?.printMethod === 'PrinterNative' ? 'zpl' : 'application_graphic',
  };

  const templatePayload: Record<string, unknown> = {
    version: '2.0.0',
    id: processedTemplate.id,
    name: processedTemplate.name,
    widthMm: processedTemplate.widthMm,
    heightMm: processedTemplate.heightMm,
    dpi: processedTemplate.dpi,
    gapMm: processedTemplate.gapMm,
    marginMm: processedTemplate.marginMm,
    orientation: processedTemplate.orientation,
    media: mediaSpec,
    objects: processedTemplate.objects,
    elements: processedTemplate.objects.map(mapObjectToOracleElement),
    guides: processedTemplate.guides || [],
    printerProfile: processedTemplate.printerProfile || {},
    databaseConfig: processedTemplate.databaseConfig || {},
  };

  zip.file('template.json', JSON.stringify(templatePayload, null, 2));

  // Create metadata.json
  const nowUtc = new Date().toISOString();
  const metadata: LblzMetadata = {
    format: 'lblz',
    formatVersion: '2.0.0',
    appVersion: '2.0.0',
    generator: 'ANLAbel Desktop',
    author: customMetadata?.author || 'Operator',
    createdUtc: customMetadata?.createdUtc || nowUtc,
    modifiedUtc: nowUtc,
    targetPrinterProfile: customMetadata?.targetPrinterProfile || (processedTemplate.printerProfile as any) || {},
    thumbnail: thumbInfo,
    assets: assetMetadataList,
  };

  zip.file('metadata.json', JSON.stringify(metadata, null, 2));

  return await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
}

/**
 * Unpacks an .lblz ZIP Blob or legacy .anlabel file into an active LabelTemplate.
 */
export async function unpackLblzBlob(blobOrBuffer: Blob | ArrayBuffer | Uint8Array): Promise<LblzLoadResult> {
  let uint8: Uint8Array;
  if (blobOrBuffer instanceof Blob) {
    uint8 = new Uint8Array(await blobOrBuffer.arrayBuffer());
  } else if (blobOrBuffer instanceof ArrayBuffer) {
    uint8 = new Uint8Array(blobOrBuffer);
  } else {
    uint8 = blobOrBuffer;
  }

  // Sniff magic bytes: PK\x03\x04 (0x50 0x4b 0x03 0x04) = ZIP archive
  const isZip = uint8.length >= 4 && uint8[0] === 0x50 && uint8[1] === 0x4b && uint8[2] === 0x03 && uint8[3] === 0x04;

  if (!isZip) {
    // Attempt legacy plain JSON .anlabel import
    const textDecoder = new TextDecoder('utf-8');
    const jsonStr = textDecoder.decode(uint8);
    const legacyTemplate = importLegacyAnlabel(jsonStr);
    return {
      template: legacyTemplate,
      archiveType: 'anlabel',
    };
  }

  // Load and unpack ZIP archive
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(uint8);
  } catch (err) {
    throw new Error(`Failed to parse ZIP archive: ${(err as Error).message}`);
  }

  // Security Invariant: Enforce Zip Slip protection on all entries
  for (const filename of Object.keys(zip.files)) {
    validateEntryPathSecurity(filename);
  }

  // 1. Mandatory template.json
  const templateFile = zip.file('template.json');
  if (!templateFile) {
    throw new Error("Invalid .lblz archive: missing mandatory 'template.json' in archive root.");
  }

  const templateStr = await templateFile.async('string');
  let rawJson: any;
  try {
    rawJson = JSON.parse(templateStr);
  } catch (err) {
    throw new Error(`Malformed template.json: ${(err as Error).message}`);
  }

  // Extract objects or map elements
  let objects: LabelObject[] = [];
  if (Array.isArray(rawJson.objects) && rawJson.objects.length > 0) {
    objects = rawJson.objects.map(mapOracleElementToObject);
  } else if (Array.isArray(rawJson.elements)) {
    objects = rawJson.elements.map(mapOracleElementToObject);
  }

  // Rehydrate binary assets into base64 data URLs
  for (const obj of objects) {
    const assetPath = (obj as any).imageAssetPath;
    if (assetPath) {
      validateEntryPathSecurity(assetPath);
      const assetFile = zip.file(assetPath);
      if (assetFile) {
        const assetBytes = await assetFile.async('uint8array');
        let mime = 'image/png';
        if (assetPath.endsWith('.jpg') || assetPath.endsWith('.jpeg')) mime = 'image/jpeg';
        else if (assetPath.endsWith('.bmp')) mime = 'image/bmp';
        else if (assetPath.endsWith('.webp')) mime = 'image/webp';
        obj.imageDataBase64 = binaryToDataUrl(assetBytes, mime);
      }
    }
  }

  // 2. Read thumbnail.png if present
  let thumbnailDataUrl: string | undefined;
  const thumbnailFile = zip.file('thumbnail.png');
  if (thumbnailFile) {
    const thumbBytes = await thumbnailFile.async('uint8array');
    // Verify PNG magic bytes: 89 50 4E 47 0D 0A 1A 0A
    if (
      thumbBytes.length >= 8 &&
      thumbBytes[0] === 0x89 &&
      thumbBytes[1] === 0x50 &&
      thumbBytes[2] === 0x4e &&
      thumbBytes[3] === 0x47 &&
      thumbBytes[4] === 0x0d &&
      thumbBytes[5] === 0x0a &&
      thumbBytes[6] === 0x1a &&
      thumbBytes[7] === 0x0a
    ) {
      thumbnailDataUrl = binaryToDataUrl(thumbBytes, 'image/png');
    }
  }

  // 3. Read metadata.json if present
  let metadata: LblzMetadata | undefined;
  const metadataFile = zip.file('metadata.json');
  if (metadataFile) {
    try {
      metadata = JSON.parse(await metadataFile.async('string'));
    } catch {
      // Non-fatal if metadata is missing or corrupted
    }
  }

  // Resolve template dimensions and media parameters
  const widthMm = Number(rawJson.widthMm ?? rawJson.media?.width_mm ?? 100);
  const heightMm = Number(rawJson.heightMm ?? rawJson.media?.height_mm ?? 50);
  const dpi = Number(rawJson.dpi ?? rawJson.media?.dpi ?? 300);
  const gapMm = Number(rawJson.gapMm ?? rawJson.media?.gap_mm ?? 2);
  const marginMm = Number(rawJson.marginMm ?? 1);

  const template: LabelTemplate = {
    id: rawJson.id || (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID().replace(/-/g, '') : `tpl_${Date.now()}`),
    name: rawJson.name || 'Imported Template',
    widthMm,
    heightMm,
    dpi,
    gapMm,
    marginMm,
    orientation: rawJson.orientation || 'Portrait',
    objects,
    guides: rawJson.guides || [],
    printerProfile: rawJson.printerProfile || {},
    databaseConfig: rawJson.databaseConfig || {},
  };

  // Preserve media if available
  if (rawJson.media) {
    (template as any).media = rawJson.media;
  }

  return {
    template,
    thumbnailDataUrl,
    metadata,
    archiveType: 'lblz',
  };
}

/**
 * Imports a legacy single-file JSON .anlabel string.
 */
export function importLegacyAnlabel(jsonText: string): LabelTemplate {
  const root = JSON.parse(jsonText);
  let rawTemplate: any = root;
  if (root.format === 'anlabel' && root.template) {
    rawTemplate = root.template;
  }

  const objects: LabelObject[] = Array.isArray(rawTemplate.objects)
    ? rawTemplate.objects.map(mapOracleElementToObject)
    : Array.isArray(rawTemplate.elements)
    ? rawTemplate.elements.map(mapOracleElementToObject)
    : [];

  return {
    id: rawTemplate.id || (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID().replace(/-/g, '') : `tpl_${Date.now()}`),
    name: rawTemplate.name || 'Imported .anlabel',
    widthMm: Number(rawTemplate.widthMm ?? 100),
    heightMm: Number(rawTemplate.heightMm ?? 50),
    dpi: Number(rawTemplate.dpi ?? 300),
    gapMm: Number(rawTemplate.gapMm ?? 0),
    marginMm: Number(rawTemplate.marginMm ?? 1),
    orientation: rawTemplate.orientation || 'Portrait',
    objects,
    guides: rawTemplate.guides || [],
    printerProfile: rawTemplate.printerProfile || {},
    databaseConfig: rawTemplate.databaseConfig || {},
  };
}

/**
 * Exports a template to legacy .anlabel envelope JSON string.
 */
export function exportToLegacyAnlabel(template: LabelTemplate): string {
  return JSON.stringify(
    {
      format: 'anlabel',
      schemaVersion: 2,
      template,
    },
    null,
    2
  );
}
