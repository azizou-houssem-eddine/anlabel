/**
 * ANLAbel Printer State Store (Zustand)
 * Manages printer hardware discovery, live selection, preflight checking,
 * active print spool job lifecycle, and coordination with Operator Kiosk & Designer.
 */

import { create } from 'zustand';
import { LabelTemplate } from '../canvas/types';
import { DataRow } from '../data/types';
import {
  ActivePrintJobProgress,
  DiscoveredPrinter,
  PrintExecutionResult,
  PrintPreflightResult,
  SpoolJobObservation,
} from './types';
import { printService } from './printService';

export interface PrinterStoreState {
  // Discovery State
  printers: DiscoveredPrinter[];
  selectedPrinterName: string;
  selectedPrinter: DiscoveredPrinter | null;
  isLoadingPrinters: boolean;
  discoveryError: string | null;

  // Print Configuration
  copies: number;

  // Preflight State
  preflightResult: PrintPreflightResult | null;
  isValidatingPreflight: boolean;

  // Active Execution State
  activeJob: ActivePrintJobProgress | null;
  lastPrintResult: PrintExecutionResult | null;

  // Actions - Discovery & Selection
  fetchPrinters: () => Promise<void>;
  selectPrinter: (name: string) => void;
  setCopies: (copies: number) => void;

  // Actions - Preflight
  runPreflight: (
    template: LabelTemplate,
    rows?: Array<Record<string, string> | DataRow | null>
  ) => Promise<PrintPreflightResult>;
  clearPreflight: () => void;

  // Actions - Print Execution
  printCurrentRecord: (
    template: LabelTemplate,
    activeRow?: Record<string, string> | DataRow | null,
    copiesOverride?: number
  ) => Promise<PrintExecutionResult>;
  printBatch: (
    template: LabelTemplate,
    rows: Array<Record<string, string> | DataRow>,
    copiesOverride?: number
  ) => Promise<PrintExecutionResult>;
  cancelActiveJob: () => void;
}

export const usePrinterStore = create<PrinterStoreState>((set, get) => ({
  printers: [],
  selectedPrinterName: '',
  selectedPrinter: null,
  isLoadingPrinters: false,
  discoveryError: null,
  copies: 1,

  preflightResult: null,
  isValidatingPreflight: false,

  activeJob: null,
  lastPrintResult: null,

  fetchPrinters: async () => {
    set({ isLoadingPrinters: true, discoveryError: null });
    try {
      const printers = await printService.discoverPrinters();
      const currentSelected = get().selectedPrinterName;

      let selected = printers.find((p) => p.name === currentSelected);
      if (!selected) {
        selected = printers.find((p) => p.isDefault) || printers[0] || null;
      }

      set({
        printers,
        selectedPrinterName: selected ? selected.name : '',
        selectedPrinter: selected,
        isLoadingPrinters: false,
      });
    } catch (err: unknown) {
      set({
        discoveryError: String(err),
        isLoadingPrinters: false,
      });
    }
  },

  selectPrinter: (name: string) => {
    const selected = get().printers.find((p) => p.name === name) || null;
    set({
      selectedPrinterName: name,
      selectedPrinter: selected,
    });
  },

  setCopies: (copies: number) => {
    set({ copies: Math.max(1, Math.min(99999, Math.floor(copies))) });
  },

  runPreflight: async (template, rows) => {
    set({ isValidatingPreflight: true });
    try {
      const result = await printService.validatePreflight(
        template,
        rows,
        get().selectedPrinterName
      );
      set({ preflightResult: result, isValidatingPreflight: false });
      return result;
    } catch (err) {
      const errorResult: PrintPreflightResult = {
        isSuccess: false,
        issues: [
          {
            rowNumber: 0,
            objectName: 'System',
            objectType: 'Preflight',
            message: `Preflight validation failed: ${String(err)}`,
            severity: 'Error',
            isBlocking: true,
          },
        ],
        validatedRowCount: rows ? rows.length : 1,
      };
      set({ preflightResult: errorResult, isValidatingPreflight: false });
      return errorResult;
    }
  },

  clearPreflight: () => {
    set({ preflightResult: null });
  },

  printCurrentRecord: async (template, activeRow, copiesOverride) => {
    const { selectedPrinterName, copies } = get();
    const targetCopies = copiesOverride ?? copies;
    const printerName = selectedPrinterName || 'Windows Default Queue';

    const startTime = performance.now();
    set({
      activeJob: {
        state: 'Validating',
        printerName,
        totalLabels: targetCopies,
        currentLabel: 0,
        spoolJobId: null,
        statusMessage: `Validating preflight for ${targetCopies} copies...`,
        startTime,
        elapsedMs: 0,
      },
    });

    const rowsPayload = Array(targetCopies).fill(activeRow ?? null);

    const progressCallback = (obs: SpoolJobObservation) => {
      set((state) => {
        if (!state.activeJob) return {};
        return {
          activeJob: {
            ...state.activeJob,
            state: obs.isTerminal
              ? obs.state === 'Error' || obs.state === 'Offline'
                ? 'Failed'
                : 'Completed'
              : 'QueueObserved',
            spoolJobId: obs.jobId,
            spoolState: obs.state,
            currentLabel: obs.pagesPrinted ?? state.activeJob.currentLabel,
            statusMessage: obs.message || obs.UserFacingStatus || `Spool status: ${obs.state}`,
            elapsedMs: Math.round(performance.now() - startTime),
          },
        };
      });
    };

    try {
      const result = await printService.executePrint(
        {
          template,
          rows: rowsPayload,
          printerName,
          description: `${template.name || 'Single Label'} (${targetCopies} copies)`,
          copies: 1, // Already multiplied in rowsPayload
        },
        progressCallback
      );

      set({
        lastPrintResult: result,
        activeJob: null,
      });

      return result;
    } catch (err: unknown) {
      const failure: PrintExecutionResult = {
        outcome: 'Failed',
        printerName,
        description: 'Single Label Print',
        labelCount: targetCopies,
        spoolJobId: null,
        errorMessage: String(err),
        timestamp: new Date().toISOString(),
        durationMs: Math.round(performance.now() - startTime),
      };

      set({
        lastPrintResult: failure,
        activeJob: null,
      });

      return failure;
    }
  },

  printBatch: async (template, rows, copiesOverride) => {
    const { selectedPrinterName, copies } = get();
    const batchCopies = copiesOverride ?? copies;
    const totalCount = rows.length * batchCopies;
    const printerName = selectedPrinterName || 'Windows Default Queue';

    const startTime = performance.now();
    set({
      activeJob: {
        state: 'Validating',
        printerName,
        totalLabels: totalCount,
        currentLabel: 0,
        spoolJobId: null,
        statusMessage: `Preparing batch of ${totalCount} labels (${rows.length} rows × ${batchCopies} copies)...`,
        startTime,
        elapsedMs: 0,
      },
    });

    // Expand rows by copies if batchCopies > 1
    const expandedRows: Array<Record<string, string> | DataRow> = [];
    for (const r of rows) {
      for (let c = 0; c < batchCopies; c++) {
        expandedRows.push(r);
      }
    }

    const progressCallback = (obs: SpoolJobObservation) => {
      set((state) => {
        if (!state.activeJob) return {};
        return {
          activeJob: {
            ...state.activeJob,
            state: obs.isTerminal
              ? obs.state === 'Error' || obs.state === 'Offline'
                ? 'Failed'
                : 'Completed'
              : 'QueueObserved',
            spoolJobId: obs.jobId,
            spoolState: obs.state,
            currentLabel: obs.pagesPrinted ?? state.activeJob.currentLabel,
            statusMessage: obs.message || obs.UserFacingStatus || `Spool status: ${obs.state}`,
            elapsedMs: Math.round(performance.now() - startTime),
          },
        };
      });
    };

    try {
      const result = await printService.executePrint(
        {
          template,
          rows: expandedRows,
          printerName,
          description: `${template.name || 'Batch'} (${totalCount} labels)`,
          copies: 1, // Already multiplied in expandedRows
        },
        progressCallback
      );

      set({
        lastPrintResult: result,
        activeJob: null,
      });

      return result;
    } catch (err: unknown) {
      const failure: PrintExecutionResult = {
        outcome: 'Failed',
        printerName,
        description: 'Batch Print',
        labelCount: totalCount,
        spoolJobId: null,
        errorMessage: String(err),
        timestamp: new Date().toISOString(),
        durationMs: Math.round(performance.now() - startTime),
      };

      set({
        lastPrintResult: failure,
        activeJob: null,
      });

      return failure;
    }
  },

  cancelActiveJob: () => {
    set({ activeJob: null });
  },
}));
