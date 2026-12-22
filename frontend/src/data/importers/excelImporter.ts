/**
 * ANLAbel Milestone 4 — Excel Importer (.xlsx, .xls, .xlsm)
 * 
 * Multi-Tier Architecture:
 * 1. Tier 1 (Desktop Sidecar IPC - Primary):
 *    Directly invokes ANLAbel.PrintEngine via Tauri IPC ('data.loadSheet', 'data.getSheetsWithPreview').
 *    Reuses existing C# ANLAbel.Data.Excel.ExcelDataService streaming ExcelDataReader.
 *    Full support for .xlsx, .xlsm, and legacy binary .xls (BIFF8) with zero memory overhead.
 * 
 * 2. Tier 2 (Client-Side OpenXML Reader - In-Browser / Standalone Fallback):
 *    Zero-additional-dependency pure TypeScript parser using 'jszip' (already installed in package.json).
 *    Unpacks workbook.xml, sharedStrings.xml, and sheet.xml directly in browser/memory.
 */

import JSZip from 'jszip';
import { invoke } from '@tauri-apps/api/core';
import {
  ColumnType,
  DataColumn,
  DataDiagnostic,
  DataParseResult,
  DataRow,
  DataSet,
  ExcelSheetPreview,
  ImportOptions,
} from '../types';
import { inferColumnType } from './csvImporter';

export function isTauriEnvironment(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

/**
 * Discovers sheet names from an Excel workbook.
 */
export async function getExcelSheetNames(
  source: string | File | Blob | ArrayBuffer
): Promise<string[]> {
  // Tier 1: If string filePath and in Tauri, query C# sidecar
  if (typeof source === 'string' && isTauriEnvironment()) {
    try {
      const sheets = await invoke<string[]>('print_engine_call', {
        method: 'data.getSheetNames',
        params: { filePath: source },
      });
      if (Array.isArray(sheets)) return sheets;
    } catch (err) {
      console.warn('Tauri sidecar data.getSheetNames failed, falling back:', err);
    }
  }

  // Tier 2: Read OpenXML via JSZip
  const buffer = await toArrayBuffer(source);
  return readSheetNamesFromZip(buffer);
}

/**
 * Returns sheet names and up to maxRows preview rows from each sheet
 * to power the interactive Header Row Selector dialog.
 */
export async function getExcelSheetsWithPreview(
  source: string | File | Blob | ArrayBuffer,
  maxRows: number = 15
): Promise<ExcelSheetPreview[]> {
  // Tier 1: Tauri IPC with C# sidecar
  if (typeof source === 'string' && isTauriEnvironment()) {
    try {
      const preview = await invoke<ExcelSheetPreview[]>('print_engine_call', {
        method: 'data.getSheetsWithPreview',
        params: { filePath: source, maxRows },
      });
      if (Array.isArray(preview)) return preview;
    } catch (err) {
      console.warn('Tauri sidecar data.getSheetsWithPreview failed, falling back:', err);
    }
  }

  // Tier 2: Client-side JSZip OpenXML reader
  const buffer = await toArrayBuffer(source);
  return readSheetsWithPreviewFromZip(buffer, maxRows);
}

/**
 * Loads a specific sheet from an Excel workbook into a typed ANLAbel DataSet.
 */
export async function parseExcel(
  source: string | File | Blob | ArrayBuffer,
  options: ImportOptions = {},
  metadata: { id?: string; name?: string; filePath?: string } = {}
): Promise<DataParseResult> {
  const startTime = performance.now();
  const headerRowIdx = Math.max(1, options.headerRowIndex ?? 1);
  const filePath = typeof source === 'string' ? source : metadata.filePath;

  // Tier 1: Desktop C# Sidecar IPC
  if (filePath && isTauriEnvironment()) {
    try {
      const res = await invoke<{
        columns: Array<{ name: string; displayName: string; type: string }>;
        rows: Array<Record<string, string>>;
        sheetNames: string[];
      }>('print_engine_call', {
        method: 'data.loadSheet',
        params: {
          filePath,
          sheetName: options.sheetName,
          headerRowIndex: headerRowIdx,
        },
      });

      if (res && res.rows) {
        return buildDataSetFromSidecar(res, filePath, headerRowIdx, startTime, metadata);
      }
    } catch (err) {
      console.warn('Tauri sidecar data.loadSheet failed, attempting client-side fallback:', err);
    }
  }

  // Tier 2: Client-side parsing (JSZip)
  const buffer = await toArrayBuffer(source);
  return parseExcelWithZip(buffer, options, metadata, startTime);
}

/* ==========================================================================
 * Tier 1 Helper: Build DataSet from C# PrintEngine response
 * ========================================================================== */

function buildDataSetFromSidecar(
  response: {
    columns: Array<{ name: string; displayName: string; type: string }>;
    rows: Array<Record<string, string>>;
    sheetNames: string[];
  },
  filePath: string,
  headerRowIndex: number,
  startTime: number,
  metadata: { id?: string; name?: string }
): DataParseResult {
  const rawRows = response.rows;
  const cols = response.columns || [];

  const columns: DataColumn[] = cols.map((col, idx) => ({
    id: col.name,
    name: col.name,
    displayName: col.displayName || col.name,
    type: normalizeColumnType(col.type),
    nullable: true,
    sampleValues: rawRows.slice(0, 10).map((r) => r[col.name] || '').filter(Boolean),
    originalIndex: idx,
    width: 140,
  }));

  const dataRows: DataRow[] = rawRows.map((r, index) => ({
    __rowIndex: index,
    ...r,
  }));

  const fileName = filePath.split(/[\\/]/).pop() || 'Excel Data';
  const dataSet: DataSet = {
    id: metadata.id || `ds_${Date.now()}`,
    name: metadata.name || fileName,
    sourceType: 'excel',
    filePath,
    headerRowIndex,
    availableSheets: response.sheetNames,
    sheetName: response.sheetNames?.[0] || 'Sheet1',
    columns,
    rows: dataRows,
    totalRows: dataRows.length,
    selectedRowIndex: 0,
    lastSelectedRowIndex: 0,
    lastLoadedAt: Date.now(),
  };

  return {
    dataSet,
    diagnostics: [],
    durationMs: performance.now() - startTime,
    rawRowCount: dataRows.length + headerRowIndex,
    validRowCount: dataRows.length,
  };
}

function normalizeColumnType(rawType: string): ColumnType {
  const lower = (rawType || '').toLowerCase();
  if (lower.includes('int')) return 'integer';
  if (lower.includes('dec') || lower.includes('float') || lower.includes('double')) return 'float';
  if (lower.includes('bool')) return 'boolean';
  if (lower.includes('time')) return 'datetime';
  if (lower.includes('date')) return 'date';
  return 'string';
}

/* ==========================================================================
 * Tier 2: Pure TypeScript OpenXML (.xlsx) Parser via JSZip
 * ========================================================================== */

async function toArrayBuffer(source: string | File | Blob | ArrayBuffer): Promise<ArrayBuffer> {
  if (source instanceof ArrayBuffer) return source;
  if (source instanceof Blob) return await source.arrayBuffer();
  if (typeof source === 'string') {
    const response = await fetch(source);
    return await response.arrayBuffer();
  }
  throw new Error('Unsupported Excel source type');
}

interface SheetMeta {
  name: string;
  sheetId: string;
  rId: string;
  path: string;
}

async function readSheetNamesFromZip(buffer: ArrayBuffer): Promise<string[]> {
  const zip = await JSZip.loadAsync(buffer);
  const sheets = await extractSheetMetadata(zip);
  return sheets.map((s) => s.name);
}

async function readSheetsWithPreviewFromZip(
  buffer: ArrayBuffer,
  maxRows: number
): Promise<ExcelSheetPreview[]> {
  const zip = await JSZip.loadAsync(buffer);
  const sheets = await extractSheetMetadata(zip);
  const sharedStrings = await extractSharedStrings(zip);

  const previews: ExcelSheetPreview[] = [];
  for (const sheet of sheets) {
    const rawRows = await readSheetRows(zip, sheet.path, sharedStrings, maxRows);
    const previewRows = rawRows.map((cells, idx) => ({
      rowNumber: idx + 1,
      cells,
    }));
    previews.push({
      sheetName: sheet.name,
      rows: previewRows,
    });
  }

  return previews;
}

async function parseExcelWithZip(
  buffer: ArrayBuffer,
  options: ImportOptions,
  metadata: { id?: string; name?: string; filePath?: string },
  startTime: number
): Promise<DataParseResult> {
  const diagnostics: DataDiagnostic[] = [];
  const zip = await JSZip.loadAsync(buffer);
  const sheets = await extractSheetMetadata(zip);

  if (sheets.length === 0) {
    throw new Error('No worksheets found in Excel workbook.');
  }

  // Select target sheet
  const targetSheet = options.sheetName
    ? sheets.find((s) => s.name.toLowerCase() === options.sheetName!.toLowerCase()) || sheets[0]
    : sheets[0];

  const sharedStrings = await extractSharedStrings(zip);
  const maxRowsToRead = options.maxRows ? options.maxRows + (options.headerRowIndex ?? 1) + 5 : undefined;
  const rawRows = await readSheetRows(zip, targetSheet.path, sharedStrings, maxRowsToRead);

  const headerRowIdx = Math.max(1, options.headerRowIndex ?? 1);
  const headerLineIdx = headerRowIdx - 1;

  if (headerLineIdx >= rawRows.length) {
    diagnostics.push({
      severity: 'error',
      message: `Header row ${headerRowIdx} is outside the bounds of sheet '${targetSheet.name}'.`,
      row: headerRowIdx,
    });
    return {
      dataSet: createEmptyExcelDataSet(metadata, targetSheet.name, sheets.map((s) => s.name), headerRowIdx),
      diagnostics,
      durationMs: performance.now() - startTime,
      rawRowCount: rawRows.length,
      validRowCount: 0,
    };
  }

  // Deduplicate and sanitize headers
  const rawHeaders = rawRows[headerLineIdx];
  const seenHeaders = new Set<string>();
  const columnsMeta: Array<{ name: string; displayName: string }> = [];

  for (let c = 0; c < rawHeaders.length; c++) {
    const raw = (rawHeaders[c] || '').trim();
    const displayName = raw.length === 0 ? `Column${c + 1}` : raw;
    let name = displayName;
    let suffix = 2;
    while (seenHeaders.has(name.toLowerCase())) {
      name = `${displayName}_${suffix}`;
      suffix++;
    }
    seenHeaders.add(name.toLowerCase());
    columnsMeta.push({ name, displayName });
  }

  const columnCount = columnsMeta.length;
  const dataRows: DataRow[] = [];
  const columnBuckets: Array<string[]> = Array.from({ length: columnCount }, () => []);

  for (let r = headerLineIdx + 1; r < rawRows.length; r++) {
    const rawCells = rawRows[r];
    const isBlank = rawCells.length === 0 || rawCells.every((cell) => cell.trim().length === 0);
    if (isBlank && (options.skipEmptyRows ?? true)) {
      continue;
    }

    const rowObj: DataRow = {
      __rowIndex: dataRows.length,
    };

    for (let c = 0; c < columnCount; c++) {
      const val = c < rawCells.length ? rawCells[c].trim() : '';
      const isNull = val.length === 0;
      rowObj[columnsMeta[c].name] = isNull ? null : val;
      if (!isNull) {
        columnBuckets[c].push(val);
      }
    }

    dataRows.push(rowObj);
    if (options.maxRows && dataRows.length >= options.maxRows) {
      break;
    }
  }

  // Infer column types
  const detectTypes = options.detectTypes ?? true;
  const columns: DataColumn[] = columnsMeta.map((cm, colIdx) => ({
    id: cm.name,
    name: cm.name,
    displayName: cm.displayName,
    type: detectTypes ? inferColumnType(columnBuckets[colIdx], ',') : 'string',
    nullable: columnBuckets[colIdx].length < dataRows.length,
    sampleValues: columnBuckets[colIdx].slice(0, 10),
    originalIndex: colIdx,
    width: 140,
  }));

  const dataSet: DataSet = {
    id: metadata.id || `ds_${Date.now()}`,
    name: metadata.name || 'Excel Workbook',
    sourceType: 'excel',
    filePath: metadata.filePath,
    sheetName: targetSheet.name,
    availableSheets: sheets.map((s) => s.name),
    headerRowIndex: headerRowIdx,
    columns,
    rows: dataRows,
    totalRows: dataRows.length,
    selectedRowIndex: 0,
    lastSelectedRowIndex: 0,
    lastLoadedAt: Date.now(),
  };

  return {
    dataSet,
    diagnostics,
    durationMs: performance.now() - startTime,
    rawRowCount: rawRows.length,
    validRowCount: dataRows.length,
  };
}

/**
 * Extracts sheet metadata by parsing xl/workbook.xml and xl/_rels/workbook.xml.rels.
 */
async function extractSheetMetadata(zip: JSZip): Promise<SheetMeta[]> {
  const wbXml = await zip.file('xl/workbook.xml')?.async('text');
  if (!wbXml) return [];

  const relsXml = await zip.file('xl/_rels/workbook.xml.rels')?.async('text');
  const relMap = new Map<string, string>();

  if (relsXml) {
    const relRegex = /<Relationship[^>]+Id="([^"]+)"[^>]+Target="([^"]+)"/g;
    let match: RegExpExecArray | null;
    while ((match = relRegex.exec(relsXml)) !== null) {
      relMap.set(match[1], match[2]);
    }
  }

  const sheetRegex = /<sheet[^>]+name="([^"]+)"[^>]+sheetId="([^"]+)"[^>]+r:id="([^"]+)"/g;
  const sheets: SheetMeta[] = [];
  let sMatch: RegExpExecArray | null;

  while ((sMatch = sheetRegex.exec(wbXml)) !== null) {
    const name = sMatch[1];
    const sheetId = sMatch[2];
    const rId = sMatch[3];
    let target = relMap.get(rId) || `worksheets/sheet${sheetId}.xml`;
    if (!target.startsWith('xl/')) {
      target = `xl/${target}`;
    }
    sheets.push({ name, sheetId, rId, path: target });
  }

  return sheets;
}

/**
 * Extracts the Shared String Table from xl/sharedStrings.xml.
 */
async function extractSharedStrings(zip: JSZip): Promise<string[]> {
  const sstXml = await zip.file('xl/sharedStrings.xml')?.async('text');
  if (!sstXml) return [];

  const strings: string[] = [];
  const siRegex = /<si>(.*?)<\/si>/gs;
  const tRegex = /<t[^>]*>(.*?)<\/t>/g;

  let siMatch: RegExpExecArray | null;
  while ((siMatch = siRegex.exec(sstXml)) !== null) {
    const siContent = siMatch[1];
    let fullText = '';
    let tMatch: RegExpExecArray | null;
    while ((tMatch = tRegex.exec(siContent)) !== null) {
      fullText += decodeXmlEntities(tMatch[1]);
    }
    strings.push(fullText);
  }

  return strings;
}

/**
 * Parses rows and cell values from an individual worksheet XML.
 */
async function readSheetRows(
  zip: JSZip,
  sheetPath: string,
  sharedStrings: string[],
  maxRows?: number
): Promise<string[][]> {
  const sheetXml = await zip.file(sheetPath)?.async('text');
  if (!sheetXml) return [];

  const rows: string[][] = [];
  const rowRegex = /<row[^>]+r="(\d+)"[^>]*>(.*?)<\/row>/gs;
  const cellRegex = /<c\s+r="([A-Z]+)(\d+)"(?:[^>]*?t="([^"]+)")?[^>]*>(?:<v>(.*?)<\/v>|<is><t>(.*?)<\/t><\/is>)?<\/c>/gs;

  let rowMatch: RegExpExecArray | null;
  while ((rowMatch = rowRegex.exec(sheetXml)) !== null) {
    const rowContent = rowMatch[2];
    const cells: string[] = [];
    let maxColIdx = -1;

    let cellMatch: RegExpExecArray | null;
    while ((cellMatch = cellRegex.exec(rowContent)) !== null) {
      const colLetters = cellMatch[1];
      const colIdx = columnLettersToIndex(colLetters);
      const cellType = cellMatch[3];
      const val = cellMatch[4] ?? cellMatch[5] ?? '';

      let resolved = '';
      if (cellType === 's') {
        const sstIdx = parseInt(val, 10);
        resolved = !isNaN(sstIdx) && sstIdx < sharedStrings.length ? sharedStrings[sstIdx] : '';
      } else if (cellType === 'b') {
        resolved = val === '1' ? 'TRUE' : 'FALSE';
      } else {
        resolved = decodeXmlEntities(val);
      }

      cells[colIdx] = resolved;
      if (colIdx > maxColIdx) {
        maxColIdx = colIdx;
      }
    }

    const filledCells: string[] = [];
    for (let i = 0; i <= maxColIdx; i++) {
      filledCells.push(cells[i] || '');
    }

    rows.push(filledCells);

    if (maxRows && rows.length >= maxRows) {
      break;
    }
  }

  return rows;
}

function columnLettersToIndex(letters: string): number {
  let index = 0;
  for (let i = 0; i < letters.length; i++) {
    index = index * 26 + (letters.charCodeAt(i) - 64);
  }
  return index - 1;
}

function decodeXmlEntities(str: string): string {
  if (!str) return '';
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function createEmptyExcelDataSet(
  metadata: { id?: string; name?: string; filePath?: string },
  sheetName: string,
  availableSheets: string[],
  headerRowIndex: number
): DataSet {
  return {
    id: metadata.id || `ds_${Date.now()}`,
    name: metadata.name || 'Empty Sheet',
    sourceType: 'excel',
    filePath: metadata.filePath,
    sheetName,
    availableSheets,
    headerRowIndex,
    columns: [],
    rows: [],
    totalRows: 0,
    selectedRowIndex: 0,
    lastSelectedRowIndex: 0,
    lastLoadedAt: Date.now(),
  };
}
