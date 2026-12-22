/**
 * ANLAbel Milestone 4 — High-Performance Data Domain Models
 * Full parity with ANLAbel.Core.Data (DataFieldSchema, DataRecord, DataPage)
 * and ANLAbel.Data.Excel (ExcelDataService, DatabaseConfig).
 */

export type ColumnType =
  | 'string'
  | 'text'
  | 'integer'
  | 'float'
  | 'decimal'
  | 'boolean'
  | 'date'
  | 'datetime';

export type DataSourceType = 'csv' | 'tsv' | 'excel' | 'manual';

export type CsvDelimiter = ',' | ';' | '\t' | '|' | 'auto';

export interface DataColumn {
  /** Unique column identifier (often matching sanitized column name) */
  id: string;
  /** Normalized name for programmatic field access (e.g. FIELD("ItemNo")) */
  name: string;
  /** Original/user-facing display name */
  displayName: string;
  /** Inferred or assigned column data type */
  type: ColumnType;
  /** Column display width in pixels (min 80, default 140) */
  width?: number;
  /** Whether the column contains null or empty values */
  nullable?: boolean;
  /** Up to 10 sample values for UI previews and binding dropdowns */
  sampleValues?: string[];
  /** Original 0-based column index in source file */
  originalIndex?: number;
  /** Additional format hint (e.g. percentage, currency, ISO date) */
  formatHint?: string;
  /** Row tracking key field */
  isKey?: boolean;
  /** Print copies per record field */
  isCopies?: boolean;
  /** Column visibility toggle */
  visible?: boolean;
}

export type DataCellValue = string | number | boolean | null;

export interface DataRow {
  /** Internal 0-based row index within the DataSet (optional) */
  __rowIndex?: number;
  /** Key-value dictionary where keys are column names */
  [columnName: string]: unknown;
}

export interface DataSet {
  /** Unique dataset instance identifier */
  id: string;
  /** Descriptive name (e.g. file name or "Manual Dataset") */
  name: string;
  /** Ingestion source type */
  sourceType: DataSourceType;
  /** Absolute file path on host system (if file-linked) */
  filePath?: string;
  /** Relative path to template file (for .lblz bundling) */
  relativePath?: string;
  /** Active sheet name (for Excel workbooks; "CSV" for CSV/TSV) */
  sheetName?: string;
  /** Available sheet names in source workbook */
  availableSheets?: string[];
  /** 1-based header row index (matches DatabaseConfig.HeaderRowIndex) */
  headerRowIndex?: number;
  /** Column metadata definitions */
  columns: DataColumn[];
  /** All ingested records */
  rows: DataRow[];
  /** Total row count */
  totalRows: number;
  /** Designated primary key column name (matches DatabaseConfig.KeyField) */
  keyColumnName?: string;
  keyField?: string;
  /** Last selected primary key value (matches DatabaseConfig.KeyValue) */
  selectedKeyValue?: string;
  /** Designated label copies column name (matches DatabaseConfig.CopiesField) */
  copiesColumnName?: string;
  copiesField?: string;
  /** 0-based index of currently selected row for canvas preview */
  selectedRowIndex?: number;
  lastSelectedRowIndex?: number;
  /** Timestamp when dataset was loaded (epoch ms) */
  lastLoadedAt?: number;
  /** Host file write time (UTC ISO string) to detect stale disk data */
  sourceFileWriteTimeUtc?: string;
  /** Indicates if disk file has changed since dataset was loaded */
  isStale?: boolean;
}

export interface SortConfig {
  columnId: string;
  direction: 'asc' | 'desc';
  caseSensitive?: boolean;
}

export interface SetDataSetOptions {
  preserveFilter?: boolean;
  preserveSort?: boolean;
}

export interface CellCoordinate {
  rowIndex: number;
  columnId: string;
}

export interface ImportOptions {
  /** Delimiter to use, or 'auto' to detect automatically */
  delimiter?: CsvDelimiter;
  /** 1-based row index where column headers are located (default: 1) */
  headerRowIndex?: number;
  /** Whether the first non-skipped row contains column headers (default: true) */
  hasHeader?: boolean;
  /** Whether to automatically infer column types (default: true) */
  detectTypes?: boolean;
  /** Whether to strip surrounding whitespace from headers and values (default: true) */
  trimWhitespace?: boolean;
  /** Whether to skip completely empty rows (default: true) */
  skipEmptyRows?: boolean;
  /** Maximum number of data rows to import (undefined = unlimited) */
  maxRows?: number;
  /** Specific sheet name to read (for multi-sheet Excel files) */
  sheetName?: string;
  /** Values treated as null (default: ['', 'null', 'NULL', 'NA', 'N/A', '-']) */
  nullValues?: string[];
  /** Expected encoding (default: 'utf-8') */
  encoding?: string;
}

export interface DataSourceSummary {
  id: string;
  name: string;
  sourceType: DataSourceType;
  filePath?: string;
  sheetNames?: string[];
  activeSheet?: string;
  rowCount: number;
  columnCount: number;
  columnNames: string[];
  keyColumnName?: string;
  copiesColumnName?: string;
  fileSizeBytes?: number;
  lastLoadedAt: string;
  isStale: boolean;
}

export interface DataDiagnostic {
  severity: 'info' | 'warning' | 'error';
  message: string;
  row?: number;
  column?: string;
  rawSnippet?: string;
}

export interface DataParseResult {
  dataSet: DataSet;
  diagnostics: DataDiagnostic[];
  durationMs: number;
  rawRowCount: number;
  validRowCount: number;
}

export interface ExcelPreviewRow {
  rowNumber: number; // 1-based physical row number
  cells: string[];
}

export interface ExcelSheetPreview {
  sheetName: string;
  rows: ExcelPreviewRow[];
}
