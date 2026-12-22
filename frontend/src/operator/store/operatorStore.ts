/**
 * Operator Station Kiosk State Store (Zustand)
 * Production-grade state management for touch-first warehouse printing.
 */

import { create } from 'zustand';
import { invoke } from '@tauri-apps/api/core';
import { DiscoveredPrinter } from '../../types/printer';
import { useDataStore } from '../../data/store/dataStore';
import { useCanvasStore } from '../../canvas/store/canvasStore';
import { printService } from '../../printing/printService';

export type PrintStatus = 'idle' | 'spooling' | 'printed' | 'error';
export type ScanMatchStatus = 'idle' | 'searching' | 'found' | 'not_found';

export interface RecentPrintJob {
  id: number;
  timestamp: number;
  labelCount: number;
  recordIdentifier: string;
  printerName: string;
  status: 'printed' | 'error';
  errorMessage?: string;
}

export interface OperatorState {
  // Mode & Display
  isKioskMode: boolean;
  isFullscreen: boolean;
  stationId: string;
  operatorName: string;

  // Touch Keypad & Quantity
  copies: number;
  inputBuffer: string;

  // Printers & Hardware Queue
  selectedPrinter: string;
  availablePrinters: DiscoveredPrinter[];
  isLoadingPrinters: boolean;

  // Hardware Barcode Scanner & Lookup
  scannedBarcode: string;
  scanMatchStatus: ScanMatchStatus;
  lastScanTimestamp: number | null;
  matchedRecordSummary: string | null;

  // Print Execution & Status
  printStatus: PrintStatus;
  lastJobId: number | null;
  lastPrintedTimestamp: number | null;
  errorMessage: string | null;
  recentJobs: RecentPrintJob[];

  // Station Configurations
  autoPrintOnScan: boolean;
  soundEnabled: boolean;

  // Actions - Mode & Window
  setKioskMode: (enabled: boolean) => void;
  toggleKioskMode: () => void;
  setIsFullscreen: (enabled: boolean) => void;
  toggleFullscreen: () => Promise<void>;
  setStationId: (id: string) => void;
  setOperatorName: (name: string) => void;

  // Actions - Quantity Keypad
  setCopies: (count: number) => void;
  incrementCopies: (delta: number) => void;
  keypadDigit: (digit: string) => void;
  keypadBackspace: () => void;
  keypadClear: () => void;
  keypadPreset: (preset: number, mode?: 'set' | 'add') => void;

  // Actions - Hardware Discovery
  setSelectedPrinter: (printer: string) => void;
  fetchPrinters: () => Promise<void>;

  // Actions - Barcode Lookup
  handleBarcodeScanned: (rawCode: string) => Promise<boolean>;
  clearScanResult: () => void;

  // Actions - Print Execution
  triggerPrint: () => Promise<boolean>;
  resetPrintStatus: () => void;

  // Actions - Preferences
  setAutoPrintOnScan: (enabled: boolean) => void;
  setSoundEnabled: (enabled: boolean) => void;
}

/**
 * Web Audio API synthesizer for instant tactile sound feedback.
 * Operates without external .wav/.mp3 dependencies.
 */
class SoundEffects {
  private ctx: AudioContext | null = null;

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    return this.ctx;
  }

  playSuccess() {
    try {
      const ctx = this.getContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();

      osc1.type = 'sine';
      osc2.type = 'triangle';
      osc1.frequency.setValueAtTime(587.33, now); // D5
      osc1.frequency.exponentialRampToValueAtTime(880, now + 0.12); // A5

      osc2.frequency.setValueAtTime(880, now);
      osc2.frequency.exponentialRampToValueAtTime(1174.66, now + 0.15); // D6

      gain.gain.setValueAtTime(0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(ctx.destination);

      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + 0.25);
      osc2.stop(now + 0.25);
    } catch {
      // Audio playback fails gracefully if muted/unsupported
    }
  }

  playError() {
    try {
      const ctx = this.getContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.setValueAtTime(164.81, now + 0.12);

      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + 0.35);
    } catch {
      // Audio playback fails gracefully
    }
  }
}

export const soundEffects = new SoundEffects();

export const useOperatorStore = create<OperatorState>((set, get) => ({
  isKioskMode: false,
  isFullscreen: false,
  stationId: 'KIOSK-01',
  operatorName: 'Floor Operator',

  copies: 1,
  inputBuffer: '1',

  selectedPrinter: '',
  availablePrinters: [],
  isLoadingPrinters: false,

  scannedBarcode: '',
  scanMatchStatus: 'idle',
  lastScanTimestamp: null,
  matchedRecordSummary: null,

  printStatus: 'idle',
  lastJobId: null,
  lastPrintedTimestamp: null,
  errorMessage: null,
  recentJobs: [],

  autoPrintOnScan: false,
  soundEnabled: true,

  setKioskMode: (enabled) => {
    set({ isKioskMode: enabled });
    if (enabled) {
      // Deselect canvas objects to prevent accidental movement in operator view
      useCanvasStore.getState().clearSelection();
      useCanvasStore.getState().setShowRulers(false);
      useCanvasStore.getState().setShowGrid(false);
      // Refresh printer queues upon entering operator station
      get().fetchPrinters();
    }
  },

  toggleKioskMode: () => {
    const next = !get().isKioskMode;
    get().setKioskMode(next);
  },

  setIsFullscreen: (enabled) => set({ isFullscreen: enabled }),

  toggleFullscreen: async () => {
    if (typeof document === 'undefined') return;
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        set({ isFullscreen: true });
      } else {
        await document.exitFullscreen();
        set({ isFullscreen: false });
      }
    } catch (err) {
      console.warn('Fullscreen toggle request declined or unsupported:', err);
    }
  },

  setStationId: (id) => set({ stationId: id }),
  setOperatorName: (name) => set({ operatorName: name }),

  setCopies: (count) => {
    const valid = Math.max(1, Math.min(99999, Math.floor(count) || 1));
    set({ copies: valid, inputBuffer: String(valid) });
  },

  incrementCopies: (delta) => {
    const current = get().copies;
    const next = Math.max(1, Math.min(99999, current + delta));
    set({ copies: next, inputBuffer: String(next) });
  },

  keypadDigit: (digit) => {
    const current = get().inputBuffer;
    let next: string;
    if (
      current === '0' ||
      current === '' ||
      (current === '1' && get().copies === 1 && current.length === 1)
    ) {
      next = digit;
    } else {
      next = (current + digit).slice(0, 5); // Max 5 digits (99,999)
    }
    const parsed = parseInt(next, 10);
    const valid = isNaN(parsed) ? 1 : Math.max(1, Math.min(99999, parsed));
    set({ copies: valid, inputBuffer: next });
  },

  keypadBackspace: () => {
    const current = get().inputBuffer;
    if (current.length <= 1) {
      set({ copies: 1, inputBuffer: '1' });
    } else {
      const next = current.slice(0, -1);
      const parsed = parseInt(next, 10);
      const valid = isNaN(parsed) ? 1 : Math.max(1, parsed);
      set({ copies: valid, inputBuffer: next });
    }
  },

  keypadClear: () => {
    set({ copies: 1, inputBuffer: '1' });
  },

  keypadPreset: (preset, mode = 'add') => {
    if (mode === 'set') {
      get().setCopies(preset);
    } else {
      get().incrementCopies(preset);
    }
  },

  setSelectedPrinter: (printer) => set({ selectedPrinter: printer }),

  fetchPrinters: async () => {
    set({ isLoadingPrinters: true });
    try {
      const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
      if (isTauri) {
        const queues = await invoke<DiscoveredPrinter[]>('get_system_printers');
        if (Array.isArray(queues) && queues.length > 0) {
          const current = get().selectedPrinter;
          const exists = queues.some((q) => q.name === current);
          const defaultQueue = exists
            ? current
            : queues.find((q) => q.isDefault)?.name || queues[0].name;
          set({
            availablePrinters: queues,
            selectedPrinter: defaultQueue,
          });
        }
      } else {
        // Fallback for browser/mock environments
        const mockPrinters: DiscoveredPrinter[] = [
          {
            name: 'Zebra ZD421 (300 DPI)',
            isDefault: true,
            isNetwork: true,
            portName: '192.168.1.150:9100',
            driverName: 'ZDesigner ZD421-300dpi ZPL',
            status: 'Ready',
            serverName: null,
          },
          {
            name: 'TSC TE200 (203 DPI)',
            isDefault: false,
            isNetwork: false,
            portName: 'USB001',
            driverName: 'TSC TE200',
            status: 'Ready',
            serverName: null,
          },
          {
            name: 'Citizen CL-S631 (300 DPI)',
            isDefault: false,
            isNetwork: false,
            portName: 'USB002',
            driverName: 'Citizen CL-S631',
            status: 'Ready',
            serverName: null,
          },
        ];
        if (!get().selectedPrinter) {
          set({
            availablePrinters: mockPrinters,
            selectedPrinter: mockPrinters[0].name,
          });
        }
      }
    } catch (err) {
      console.warn('Failed to query printer queues:', err);
    } finally {
      set({ isLoadingPrinters: false });
    }
  },

  handleBarcodeScanned: async (rawCode: string) => {
    const code = rawCode.trim();
    if (!code) return false;

    set({
      scannedBarcode: code,
      scanMatchStatus: 'searching',
      lastScanTimestamp: Date.now(),
      errorMessage: null,
    });

    const dataStore = useDataStore.getState();
    const dataset = dataStore.dataset;

    if (!dataset || dataset.rows.length === 0) {
      set({
        scanMatchStatus: 'not_found',
        errorMessage: 'No active dataset loaded. Please link a dataset in Designer.',
        matchedRecordSummary: null,
      });
      if (get().soundEnabled) soundEffects.playError();
      return false;
    }

    // Determine search priority:
    // 1. Designated key column (dataset.keyColumnName / dataset.keyField)
    // 2. Column with isKey === true
    // 3. Columns named Barcode, SKU, ItemNo, Code, UPC, EAN, ID
    // 4. Any column across rows
    const columns = dataset.columns;
    const keyColName = dataset.keyColumnName || dataset.keyField;
    const priorityColNames: string[] = [];

    if (keyColName) priorityColNames.push(keyColName);

    for (const col of columns) {
      if (col.isKey && !priorityColNames.includes(col.name)) {
        priorityColNames.push(col.name);
      }
    }

    const standardNames = [
      'barcode',
      'sku',
      'itemno',
      'item_no',
      'item',
      'upc',
      'ean',
      'partno',
      'code',
      'id',
    ];
    for (const col of columns) {
      const lower = col.name.toLowerCase();
      if (standardNames.includes(lower) && !priorityColNames.includes(col.name)) {
        priorityColNames.push(col.name);
      }
    }

    const allColNames = columns.map((c) => c.name);

    let matchRawIndex = -1;
    const targetCodeLower = code.toLowerCase();

    // Pass 1: Exact search across priority key columns
    for (let r = 0; r < dataset.rows.length; r++) {
      const row = dataset.rows[r];
      for (const col of priorityColNames) {
        const val = row[col];
        if (
          val !== null &&
          val !== undefined &&
          String(val).trim().toLowerCase() === targetCodeLower
        ) {
          matchRawIndex = r;
          break;
        }
      }
      if (matchRawIndex >= 0) break;
    }

    // Pass 2: Fallback across all columns if not found
    if (matchRawIndex < 0) {
      for (let r = 0; r < dataset.rows.length; r++) {
        const row = dataset.rows[r];
        for (const col of allColNames) {
          const val = row[col];
          if (
            val !== null &&
            val !== undefined &&
            String(val).trim().toLowerCase() === targetCodeLower
          ) {
            matchRawIndex = r;
            break;
          }
        }
        if (matchRawIndex >= 0) break;
      }
    }

    if (matchRawIndex >= 0) {
      // Find corresponding index in viewIndices projection
      const viewIndex = dataStore.viewIndices.indexOf(matchRawIndex);
      if (viewIndex >= 0) {
        dataStore.setActiveRowIndex(viewIndex);
      } else {
        // If row was filtered out, clear filter and jump directly
        dataStore.clearFilter();
        const refreshedView = useDataStore.getState().viewIndices;
        const newViewIndex = refreshedView.indexOf(matchRawIndex);
        if (newViewIndex >= 0) {
          dataStore.setActiveRowIndex(newViewIndex);
        }
      }

      // Synchronize immediately to canvas preview
      dataStore.syncToCanvas();

      const matchedRow = dataset.rows[matchRawIndex];

      // Check if dataset defines a designated Copies field
      const copiesCol = dataset.copiesColumnName || dataset.copiesField;
      if (copiesCol && matchedRow[copiesCol] !== undefined) {
        const parsedCopies = parseInt(String(matchedRow[copiesCol]), 10);
        if (!isNaN(parsedCopies) && parsedCopies > 0) {
          get().setCopies(parsedCopies);
        }
      }

      // Construct friendly record summary
      const summaryItems: string[] = [];
      for (const pCol of priorityColNames) {
        if (matchedRow[pCol] !== undefined && matchedRow[pCol] !== null) {
          summaryItems.push(`${pCol}: ${matchedRow[pCol]}`);
        }
      }
      if (summaryItems.length === 0) {
        const firstCols = allColNames.slice(0, 3);
        for (const c of firstCols) {
          summaryItems.push(`${c}: ${matchedRow[c]}`);
        }
      }

      set({
        scanMatchStatus: 'found',
        matchedRecordSummary: summaryItems.join(' | '),
        errorMessage: null,
      });

      if (get().soundEnabled) soundEffects.playSuccess();

      // Rapid Scan & Print Mode
      if (get().autoPrintOnScan) {
        get().triggerPrint();
      }

      return true;
    } else {
      set({
        scanMatchStatus: 'not_found',
        errorMessage: `Barcode "${code}" not found in dataset (${dataset.rows.length} rows scanned).`,
        matchedRecordSummary: null,
      });

      if (get().soundEnabled) soundEffects.playError();
      return false;
    }
  },

  clearScanResult: () => {
    set({
      scannedBarcode: '',
      scanMatchStatus: 'idle',
      matchedRecordSummary: null,
      errorMessage: null,
    });
  },

  triggerPrint: async () => {
    const state = get();
    if (state.printStatus === 'spooling') {
      return false;
    }

    const printer = state.selectedPrinter;
    if (!printer) {
      set({
        printStatus: 'error',
        errorMessage: 'No printer selected. Please select a Windows printer queue.',
      });
      if (state.soundEnabled) soundEffects.playError();
      return false;
    }

    set({
      printStatus: 'spooling',
      errorMessage: null,
    });

    const canvasStore = useCanvasStore.getState();
    const dataStore = useDataStore.getState();
    const activeRow = dataStore.getActiveRecord();
    const copies = state.copies;

    try {
      const printResult = await printService.executePrint({
        template: canvasStore.template,
        rows: activeRow ? [activeRow as Record<string, string>] : undefined,
        printerName: printer,
        copies,
        description: `Operator Print - ${copies} copies (${state.stationId})`,
      });

      const isSuccess = printResult.outcome !== 'Failed';
      const jobId = printResult.spoolJobId ?? Math.floor(1000 + Math.random() * 9000);

      if (isSuccess) {
        const recentJob: RecentPrintJob = {
          id: jobId,
          timestamp: Date.now(),
          labelCount: copies,
          recordIdentifier:
            state.matchedRecordSummary ||
            (activeRow ? String(Object.values(activeRow)[0]) : 'Standard Label'),
          printerName: printer,
          status: 'printed',
        };

        set({
          printStatus: 'printed',
          lastJobId: jobId,
          lastPrintedTimestamp: Date.now(),
          errorMessage: null,
          recentJobs: [recentJob, ...state.recentJobs.slice(0, 24)],
        });

        if (state.soundEnabled) soundEffects.playSuccess();

        // Automatically revert to idle state after 2.5 seconds
        setTimeout(() => {
          if (get().printStatus === 'printed') {
            set({ printStatus: 'idle' });
          }
        }, 2500);

        return true;
      } else {
        set({
          printStatus: 'error',
          errorMessage: printResult.errorMessage || 'Print execution failed',
        });

        if (state.soundEnabled) soundEffects.playError();
        return false;
      }
    } catch (err: unknown) {
      const errStr = String(err);
      set({
        printStatus: 'error',
        errorMessage: `Print failed: ${errStr}`,
      });

      if (state.soundEnabled) soundEffects.playError();
      return false;
    }
  },

  resetPrintStatus: () => {
    set({
      printStatus: 'idle',
      errorMessage: null,
    });
  },

  setAutoPrintOnScan: (enabled) => set({ autoPrintOnScan: enabled }),
  setSoundEnabled: (enabled) => set({ soundEnabled: enabled }),
}));
