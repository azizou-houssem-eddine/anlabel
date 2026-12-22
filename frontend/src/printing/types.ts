/**
 * ANLAbel Printing & Spooler Integration Types
 * 100% Parity with ANLAbel.Printing (C#) and Tauri WinSpool driver.
 */

import { LabelTemplate } from '../canvas/types';
import { DataRow } from '../data/types';

// ============================================================================
// 1. Printer Discovery & Profile Types
// ============================================================================

export interface PrinterPaperSize {
  name: string;
  widthMm: number;
  heightMm: number;
  isContinuous?: boolean;
}

export interface DiscoveredPrinter {
  name: string;
  driverName: string;
  isDefault: boolean;
  isNetwork?: boolean;
  status: 'Ready' | 'Offline' | 'Error' | 'Paused' | 'Unknown';
  portName?: string;
  serverName?: string | null;
  paperSizes?: PrinterPaperSize[];
}

/** Direct alias for dispatch compliance */
export type PrinterInfo = DiscoveredPrinter;

export interface PrinterDiscoveryResult {
  printers: DiscoveredPrinter[];
  errorMessage?: string;
  isSuccess: boolean;
}

// ============================================================================
// 2. Preflight Validation Types
// ============================================================================

export type PreflightSeverity = 'Error' | 'Warning' | 'Info';

export interface PrintPreflightIssue {
  rowNumber: number; // 0 for template-wide / row-independent issues
  objectName: string;
  objectType: string;
  message: string;
  severity: PreflightSeverity;
  isBlocking: boolean;
}

/** Direct alias for dispatch compliance */
export type PreflightIssue = PrintPreflightIssue;

export interface PrintPreflightResult {
  isSuccess: boolean;
  issues: PrintPreflightIssue[];
  validatedRowCount: number;
  documentHash?: string;
  outputContractHash?: string;
}

// ============================================================================
// 3. Print Execution & Spooler Job Types
// ============================================================================

export type PrintJobOutcome =
  | 'Cancelled'
  | 'SpoolAccepted'
  | 'DeviceAcknowledged'
  | 'Completed'
  | 'Failed'
  | 'Unknown';

export interface PrintRequest {
  template: LabelTemplate;
  rows?: Array<Record<string, string> | DataRow | null>;
  printerName: string;
  description?: string;
  copies?: number; // Total batch multiplier or copies per record
  expectedOutputContractHash?: string;
  mode?: 'auto' | 'sidecar' | 'browser';
  skipAuditLogging?: boolean;
}

/** Direct alias for dispatch compliance */
export type PrintJobRequest = PrintRequest;

export interface PrintExecutionResult {
  outcome: PrintJobOutcome;
  printerName: string;
  description: string;
  labelCount: number;
  spoolJobId: number | null;
  errorMessage?: string;
  dpiX?: number;
  dpiY?: number;
  documentHash?: string;
  outputContractHash?: string;
  sceneHash?: string;
  printableAreaVerified?: boolean;
  durationMs?: number;
  timestamp: string; // ISO-8601
}

/** Direct alias for dispatch compliance */
export type PrintJobResult = PrintExecutionResult;

// ============================================================================
// 4. Windows Spooler Job Status Monitoring Types
// ============================================================================

export type SpoolJobState =
  | 'Unknown'
  | 'NotFound'
  | 'Pending'
  | 'Spooling'
  | 'Printing'
  | 'Paused'
  | 'Blocked'
  | 'Offline'
  | 'PaperOut'
  | 'UserIntervention'
  | 'Error'
  | 'Completed'
  | 'Retained'
  | 'Deleted';

export interface SpoolJobObservation {
  printerName: string;
  jobId: number;
  state: SpoolJobState;
  message: string;
  pagesPrinted?: number | null;
  totalPages?: number | null;
  isTerminal: boolean;
  observedAtUtc: string;
  physicalOutputVerified: boolean; // Always false for queue observations
  UserFacingStatus?: string;
}

export interface SpoolJobMonitorResult {
  finalObservation: SpoolJobObservation;
  pollCount: number;
  elapsedMs: number;
  timedOut: boolean;
  isTerminal: boolean;
}

// ============================================================================
// 5. Active Print Operation State Machine
// ============================================================================

export type PrintLifecycleState =
  | 'Idle'
  | 'Validating'
  | 'PreflightPassed'
  | 'PreflightFailed'
  | 'Dispatching'
  | 'SpoolAccepted'
  | 'QueueObserved'
  | 'Completed'
  | 'Failed';

export interface ActivePrintJobProgress {
  state: PrintLifecycleState;
  printerName: string;
  totalLabels: number;
  currentLabel: number;
  spoolJobId: number | null;
  spoolState?: SpoolJobState;
  statusMessage: string;
  startTime: number;
  elapsedMs: number;
}
