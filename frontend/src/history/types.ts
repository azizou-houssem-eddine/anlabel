/**
 * ANLAbel Milestone 5 — Print Audit History & 1-Click Re-Print Domain Types
 * Defines comprehensive schemas for immutable print audit entries, payload snapshots,
 * storage quotas, filtering/sorting projections, and 1-click re-print actions.
 */

import { LabelTemplate } from '../canvas/types';
import { DataRow } from '../data/types';

/**
 * High-level status of a submitted print job.
 * - 'SUCCESS': Hardware acknowledged or confirmed printed.
 * - 'SPOOLED': Accepted by the local Windows WinSpool queue or background sidecar.
 * - 'FAILED': Error during preflight, queue submission, socket connection, or execution.
 */
export type PrintAuditStatus = 'SUCCESS' | 'FAILED' | 'SPOOLED';

/**
 * Spooler and execution telemetry captured during print dispatch.
 */
export interface SpoolTelemetry {
  spoolJobId?: number | string | null;
  queueState?: string;
  bytesWritten?: number;
  durationMs?: number;
  documentHash?: string;
  outputContractHash?: string;
  manifestFingerprint?: string;
}

/**
 * Immutable serialized snapshot of everything required to faithfully inspect
 * and re-print an exact batch with 100% fidelity.
 */
export interface AuditLogPayloadSnapshot {
  /** Complete snapshot of the template geometry, objects, DPI, and dimensions */
  template: LabelTemplate;
  /** Snapshot of the data records used in the print job */
  records: DataRow[];
  /** Specific subset of record indices printed, if not the full dataset */
  selectedRecordIndices?: number[];
  /** Total distinct record count in this batch */
  recordCount: number;
  /** Total physical labels printed (records * copies) */
  labelCount: number;
  /** Optional preview of raw hardware commands (TSPL/ZPL/ESC-POS) */
  rawPayloadPreview?: string;
  /** Optional base64 or object URL of the visual label thumbnail */
  thumbnailUrl?: string;
  /** Media type at time of print (roll vs. sheet) */
  mediaType?: 'roll' | 'sheet' | 'continuous';
  /** Roll gap or sheet Avery configuration (e.g. start cell offset) */
  mediaConfig?: Record<string, unknown>;
  /** Spooler and hardware diagnostic telemetry */
  spoolInfo?: SpoolTelemetry;
  /** Station or operator identifier (e.g. "Kiosk-01", "Operator") */
  operatorId?: string;
  /** Human operator notes or batch tags */
  notes?: string;
}

/**
 * Single entry in the persistent Print Audit History Log.
 */
export interface AuditLogEntry {
  /** Unique UUID v4 identifying this audit log record */
  id: string;
  /** Human or Windows spool job ID (e.g. 1042 or "JOB-20261021-001") */
  jobId: number | string;
  /** ISO-8601 creation timestamp (UTC) */
  timestamp: string;
  /** Name of the template at the time of print */
  templateName: string;
  /** Optional unique ID of the template */
  templateId?: string;
  /** Target Windows printer queue or network IP:Port */
  printerName: string;
  /** Number of copies printed per record */
  copies: number;
  /** Final execution status */
  status: PrintAuditStatus;
  /** Spooling and execution duration in milliseconds */
  durationMs: number;
  /** Human-readable record summary (e.g. "Record 42 - Barcode: 123456789012" or "25 records") */
  recordSummary: string;
  /** Serialized snapshot of printed data and template */
  payloadSnapshot: AuditLogPayloadSnapshot;
  /** Verbatim error message if status is 'FAILED' */
  errorMessage?: string;
  /** Lineage: If this job was a re-print, links to parent AuditLogEntry.id */
  parentJobId?: string;
  /** Flag indicating whether this record was spawned via 1-click re-print */
  isReprint?: boolean;
  /** Number of times this specific historical job has been re-printed */
  reprintCount?: number;
  /** Optional reason provided for re-printing (e.g. "Label jammed in cutter") */
  reprintReason?: string;
}

/**
 * Direct aliases matching dispatch requirements
 */
export type PrintHistoryEntry = AuditLogEntry;

/**
 * Options passed to the 1-Click Re-Print Engine.
 */
export interface ReprintOptions {
  /** Target printer override (defaults to entry.printerName) */
  printerName?: string;
  /** Copies override (defaults to entry.copies) */
  copies?: number;
  /** Specific subset of record indices to re-print */
  recordIndices?: number[];
  /** Operator justification / reason for audit trail */
  reason?: string;
  /** Operator or workstation requesting the reprint */
  actor?: string;
}

/**
 * Search and filter criteria for the History Viewer.
 */
export interface HistoryFilterCriteria {
  /** Free-text search matching templateName, printerName, recordSummary, or jobId */
  searchQuery: string;
  /** Status filter */
  status: PrintAuditStatus | 'ALL';
  /** Target printer filter */
  printer: string | 'ALL';
  /** Pre-defined date range */
  datePreset: 'all' | 'today' | 'yesterday' | 'week' | 'month' | 'custom';
  /** Custom range start (ISO string or YYYY-MM-DD) */
  startDate?: string;
  /** Custom range end (ISO string or YYYY-MM-DD) */
  endDate?: string;
  /** Template name filter */
  templateName?: string | 'ALL';
}

/**
 * Direct alias matching dispatch requirements
 */
export type HistoryFilter = HistoryFilterCriteria;

/**
 * Column sorting configuration for HistoryTable.
 */
export type HistorySortField =
  | 'timestamp'
  | 'jobId'
  | 'templateName'
  | 'printerName'
  | 'copies'
  | 'status'
  | 'durationMs';

export interface HistorySortConfig {
  field: HistorySortField;
  direction: 'asc' | 'desc';
}

/**
 * Storage quota statistics for telemetry and diagnostics.
 */
export interface HistoryStorageStats {
  totalEntries: number;
  maxCapacity: number;
  usagePercentage: number;
  successfulJobs: number;
  failedJobs: number;
  spooledJobs: number;
  reprintedJobs: number;
  totalLabelsPrinted: number;
  storageBackend: 'indexeddb' | 'localstorage' | 'memory';
  estimatedBytesUsed?: number;
}

/**
 * Direct alias matching dispatch requirements
 */
export type HistoryStats = HistoryStorageStats;

/**
 * Result returned by the 1-Click Re-Print action.
 */
export interface ReprintExecutionResult {
  isSuccess: boolean;
  newAuditEntryId?: string;
  newSpoolJobId?: number | string | null;
  errorMessage?: string;
  durationMs: number;
}
