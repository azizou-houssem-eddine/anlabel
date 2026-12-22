/**
 * ANLAbel Milestone 5 — Print Audit History Zustand Store & Persistence Engine
 * Features:
 * - Robust IndexedDB persistence with automatic localStorage fallback
 * - Maximum entry cap (default 1,000 jobs) with deterministic FIFO pruning
 * - RFC 4180 CSV export with Excel-compatible UTF-8 BOM
 * - 1-Click Batch Re-Print Engine with full lineage tracking
 * - Search, multi-facet filtering, sorting, and pagination
 */

import { create } from 'zustand';
import { invoke } from '@tauri-apps/api/core';
import {
  AuditLogEntry,
  HistoryFilterCriteria,
  HistorySortConfig,
  HistorySortField,
  HistoryStorageStats,
  ReprintExecutionResult,
  ReprintOptions,
} from '../types';

// ============================================================================
// Constants & Configuration
// ============================================================================

const DB_NAME = 'ANLAbelHistoryDB';
const DB_VERSION = 1;
const STORE_NAME = 'audit_entries';
const LOCALSTORAGE_KEY = 'anlabel_print_audit_log_v1';
export const DEFAULT_MAX_CAP = 1000;

// Helper: UUID v4 generator with crypto.randomUUID fallback
export function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

// ============================================================================
// IndexedDB Engine with LocalStorage Fallback
// ============================================================================

export class HistoryStorageService {
  private db: IDBDatabase | null = null;
  private dbInitPromise: Promise<IDBDatabase | null> | null = null;
  public storageType: 'indexeddb' | 'localstorage' | 'memory' = 'indexeddb';
  private inMemoryFallback: AuditLogEntry[] = [];

  private async getDb(): Promise<IDBDatabase | null> {
    if (this.db) return this.db;
    if (this.dbInitPromise) return this.dbInitPromise;

    if (typeof window === 'undefined' || !window.indexedDB) {
      this.storageType = 'localstorage';
      return null;
    }

    this.dbInitPromise = new Promise((resolve) => {
      try {
        const request = window.indexedDB.open(DB_NAME, DB_VERSION);

        request.onupgradeneeded = (event) => {
          const db = (event.target as IDBOpenDBRequest).result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
            store.createIndex('timestamp', 'timestamp', { unique: false });
            store.createIndex('printerName', 'printerName', { unique: false });
            store.createIndex('status', 'status', { unique: false });
            store.createIndex('templateName', 'templateName', { unique: false });
            store.createIndex('jobId', 'jobId', { unique: false });
          }
        };

        request.onsuccess = () => {
          this.db = request.result;
          this.storageType = 'indexeddb';
          resolve(this.db);
        };

        request.onerror = () => {
          console.warn('IndexedDB failed to open, falling back to localStorage');
          this.storageType = 'localstorage';
          resolve(null);
        };
      } catch (err) {
        console.warn('IndexedDB exception, falling back to localStorage:', err);
        this.storageType = 'localstorage';
        resolve(null);
      }
    });

    return this.dbInitPromise;
  }

  public async getAllEntries(): Promise<AuditLogEntry[]> {
    if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window) {
      const res = await invoke<{ items?: AuditLogEntry[]; entries?: AuditLogEntry[] }>('print_engine_call', {
        method: 'history.query',
        params: { page: 1, pageSize: DEFAULT_MAX_CAP },
      });
      const list = res?.items ?? res?.entries;
      return Array.isArray(list) ? list : [];
    }

    const db = await this.getDb();
    if (db) {
      return new Promise((resolve) => {
        try {
          const transaction = db.transaction([STORE_NAME], 'readonly');
          const store = transaction.objectStore(STORE_NAME);
          const request = store.getAll();

          request.onsuccess = () => {
            const list = (request.result || []) as AuditLogEntry[];
            // Sort descending by timestamp by default
            list.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
            resolve(list);
          };

          request.onerror = () => {
            console.warn('IndexedDB getAll failed, falling back to localStorage');
            resolve(this.getFromLocalStorage());
          };
        } catch {
          resolve(this.getFromLocalStorage());
        }
      });
    }

    return this.getFromLocalStorage();
  }

  public async saveEntry(entry: AuditLogEntry, maxCap: number = DEFAULT_MAX_CAP): Promise<void> {
    const db = await this.getDb();
    if (db) {
      return new Promise((resolve, reject) => {
        try {
          const transaction = db.transaction([STORE_NAME], 'readwrite');
          const store = transaction.objectStore(STORE_NAME);

          // Save new entry
          store.put(entry);

          // Enforce cap
          const countReq = store.count();
          countReq.onsuccess = () => {
            const count = countReq.result;
            if (count > maxCap) {
              const overflow = count - maxCap;
              const index = store.index('timestamp');
              const cursorReq = index.openCursor(); // Ascending (oldest first)
              let deleted = 0;

              cursorReq.onsuccess = (e) => {
                const cursor = (e.target as IDBRequest<IDBCursorWithValue>).result;
                if (cursor && deleted < overflow) {
                  cursor.delete();
                  deleted++;
                  cursor.continue();
                }
              };
            }
          };

          transaction.oncomplete = () => resolve();
          transaction.onerror = () => reject(transaction.error);
        } catch (err) {
          console.warn('IndexedDB write error, saving to localStorage:', err);
          this.saveToLocalStorage(entry, maxCap);
          resolve();
        }
      });
    }

    this.saveToLocalStorage(entry, maxCap);
  }

  public async deleteEntry(id: string): Promise<void> {
    const db = await this.getDb();
    if (db) {
      return new Promise((resolve, reject) => {
        try {
          const transaction = db.transaction([STORE_NAME], 'readwrite');
          const store = transaction.objectStore(STORE_NAME);
          store.delete(id);
          transaction.oncomplete = () => resolve();
          transaction.onerror = () => reject(transaction.error);
        } catch {
          this.deleteFromLocalStorage(id);
          resolve();
        }
      });
    }

    this.deleteFromLocalStorage(id);
  }

  public async clearAll(): Promise<void> {
    if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window) {
      await invoke('print_engine_call', {
        method: 'history.clear',
        params: {},
      });
      return;
    }

    const db = await this.getDb();
    if (db) {
      return new Promise((resolve, reject) => {
        try {
          const transaction = db.transaction([STORE_NAME], 'readwrite');
          const store = transaction.objectStore(STORE_NAME);
          store.clear();
          transaction.oncomplete = () => resolve();
          transaction.onerror = () => reject(transaction.error);
        } catch {
          this.clearLocalStorage();
          resolve();
        }
      });
    }

    this.clearLocalStorage();
  }

  // --- LocalStorage Fallback Helpers ---

  private getFromLocalStorage(): AuditLogEntry[] {
    if (typeof window === 'undefined' || !window.localStorage) {
      return this.inMemoryFallback;
    }
    try {
      const raw = localStorage.getItem(LOCALSTORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.sort(
          (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
        );
      }
      return [];
    } catch {
      return this.inMemoryFallback;
    }
  }

  private saveToLocalStorage(entry: AuditLogEntry, maxCap: number): void {
    if (typeof window === 'undefined' || !window.localStorage) {
      this.inMemoryFallback.unshift(entry);
      if (this.inMemoryFallback.length > maxCap) {
        this.inMemoryFallback = this.inMemoryFallback.slice(0, maxCap);
      }
      return;
    }

    try {
      const list = this.getFromLocalStorage();
      const existingIdx = list.findIndex((e) => e.id === entry.id);
      if (existingIdx >= 0) {
        list[existingIdx] = entry;
      } else {
        list.unshift(entry);
      }

      // Enforce FIFO cap
      const trimmed = list.slice(0, maxCap);
      localStorage.setItem(LOCALSTORAGE_KEY, JSON.stringify(trimmed));
    } catch {
      // In case quota exceeded, evict older items
      try {
        const list = this.getFromLocalStorage().slice(0, Math.floor(maxCap / 2));
        list.unshift(entry);
        localStorage.setItem(LOCALSTORAGE_KEY, JSON.stringify(list));
      } catch {
        // Fallback to in-memory
        this.inMemoryFallback.unshift(entry);
      }
    }
  }

  private deleteFromLocalStorage(id: string): void {
    if (typeof window === 'undefined' || !window.localStorage) {
      this.inMemoryFallback = this.inMemoryFallback.filter((e) => e.id !== id);
      return;
    }
    try {
      const list = this.getFromLocalStorage().filter((e) => e.id !== id);
      localStorage.setItem(LOCALSTORAGE_KEY, JSON.stringify(list));
    } catch {
      // Ignore
    }
  }

  private clearLocalStorage(): void {
    if (typeof window === 'undefined' || !window.localStorage) {
      this.inMemoryFallback = [];
      return;
    }
    try {
      localStorage.removeItem(LOCALSTORAGE_KEY);
    } catch {
      // Ignore
    }
  }
}

export const historyStorageService = new HistoryStorageService();

// ============================================================================
// RFC 4180 CSV Serializer
// ============================================================================

export function exportAuditEntriesToCsv(entries: AuditLogEntry[]): string {
  const headers = [
    'Job ID',
    'Timestamp (UTC)',
    'Template Name',
    'Printer Name',
    'Copies',
    'Record Count',
    'Total Labels',
    'Status',
    'Duration (ms)',
    'Record Summary',
    'Is Reprint',
    'Parent Job ID',
    'Error Message',
  ];

  const escapeCell = (val: unknown): string => {
    if (val === null || val === undefined) return '""';
    const str = String(val).replace(/"/g, '""');
    return `"${str}"`;
  };

  const rows = entries.map((e) => [
    escapeCell(e.jobId),
    escapeCell(e.timestamp),
    escapeCell(e.templateName),
    escapeCell(e.printerName),
    escapeCell(e.copies),
    escapeCell(e.payloadSnapshot?.recordCount ?? 1),
    escapeCell(e.payloadSnapshot?.labelCount ?? e.copies),
    escapeCell(e.status),
    escapeCell(e.durationMs),
    escapeCell(e.recordSummary),
    escapeCell(e.isReprint ? 'Yes' : 'No'),
    escapeCell(e.parentJobId || ''),
    escapeCell(e.errorMessage || ''),
  ]);

  // Excel-compatible UTF-8 BOM (\uFEFF)
  const csvContent =
    '\uFEFF' + [headers.map(escapeCell).join(','), ...rows.map((r) => r.join(','))].join('\r\n');

  return csvContent;
}

// ============================================================================
// Zustand History Store State & Actions
// ============================================================================

export interface HistoryStoreState {
  // Entries & Load State
  entries: AuditLogEntry[];
  isLoading: boolean;
  maxCapacity: number;

  // Search, Filter & Sort Projections
  filters: HistoryFilterCriteria;
  sortConfig: HistorySortConfig;
  page: number;
  pageSize: number;

  // Selected Entry & Inspection Drawer
  selectedEntryId: string | null;
  isDrawerOpen: boolean;

  // 1-Click Re-Print Active State
  reprintingId: string | null;

  // Initialization & Hydration
  initHistory: () => Promise<void>;

  // Actions - Ingestion & Mutation
  recordJob: (entry: Omit<AuditLogEntry, 'id'> & { id?: string }) => Promise<AuditLogEntry>;
  deleteEntry: (id: string) => Promise<void>;
  clearAllHistory: () => Promise<void>;

  // Actions - 1-Click Re-Print
  reprintJob: (id: string, options?: ReprintOptions) => Promise<ReprintExecutionResult>;

  // Actions - UI Projection & Navigation
  setFilters: (patch: Partial<HistoryFilterCriteria>) => void;
  resetFilters: () => void;
  setSort: (field: HistorySortField, direction?: 'asc' | 'desc') => void;
  setPage: (page: number) => void;
  setPageSize: (size: number) => void;
  selectEntry: (id: string | null) => void;
  setDrawerOpen: (open: boolean) => void;

  // Actions - Export
  exportFilteredCsv: () => string;
  downloadCsv: () => void;

  // Computed Projections
  getFilteredEntries: () => AuditLogEntry[];
  getStorageStats: () => HistoryStorageStats;
}

const DEFAULT_FILTERS: HistoryFilterCriteria = {
  searchQuery: '',
  status: 'ALL',
  printer: 'ALL',
  datePreset: 'all',
  templateName: 'ALL',
};

export const useHistoryStore = create<HistoryStoreState>((set, get) => ({
  entries: [],
  isLoading: false,
  maxCapacity: DEFAULT_MAX_CAP,

  filters: DEFAULT_FILTERS,
  sortConfig: { field: 'timestamp', direction: 'desc' },
  page: 1,
  pageSize: 25,

  selectedEntryId: null,
  isDrawerOpen: false,
  reprintingId: null,

  initHistory: async () => {
    set({ isLoading: true });
    try {
      const stored = await historyStorageService.getAllEntries();
      set({ entries: stored, isLoading: false });
    } catch (err) {
      console.error('Failed to hydrate print history:', err);
      set({ isLoading: false });
    }
  },

  recordJob: async (entryInput) => {
    const id = entryInput.id || generateUuid();
    const entry: AuditLogEntry = {
      ...entryInput,
      id,
    };

    const maxCap = get().maxCapacity;

    // Persist to storage (IndexedDB / localStorage)
    await historyStorageService.saveEntry(entry, maxCap);

    // Update in-memory state with deterministic FIFO prune
    set((state) => {
      const updated = [entry, ...state.entries.filter((e) => e.id !== id)].slice(0, maxCap);
      return { entries: updated };
    });

    return entry;
  },

  deleteEntry: async (id: string) => {
    await historyStorageService.deleteEntry(id);
    set((state) => ({
      entries: state.entries.filter((e) => e.id !== id),
      selectedEntryId: state.selectedEntryId === id ? null : state.selectedEntryId,
      isDrawerOpen: state.selectedEntryId === id ? false : state.isDrawerOpen,
    }));
  },

  clearAllHistory: async () => {
    await historyStorageService.clearAll();
    set({
      entries: [],
      selectedEntryId: null,
      isDrawerOpen: false,
    });
  },

  reprintJob: async (id: string, options?: ReprintOptions): Promise<ReprintExecutionResult> => {
    const original = get().entries.find((e) => e.id === id);
    if (!original) {
      return {
        isSuccess: false,
        errorMessage: `History entry '${id}' not found.`,
        durationMs: 0,
      };
    }

    set({ reprintingId: id });
    const started = performance.now();

    try {
      // Target overrides
      const targetPrinter = options?.printerName || original.printerName;
      const targetCopies = options?.copies || original.copies;
      const subsetIndices = options?.recordIndices || original.payloadSnapshot?.selectedRecordIndices;

      // Extract records
      const baseRecords = original.payloadSnapshot?.records || [];
      const recordsToPrint =
        subsetIndices && subsetIndices.length > 0
          ? subsetIndices.map((idx) => baseRecords[idx]).filter(Boolean)
          : baseRecords;

      // Dynamic import to avoid circular dependency
      const { printService } = await import('../../printing/printService');

      // Dispatch print execution
      // In Tauri desktop mode, delegate 1-click reprint to C# PrintEngine sidecar
      if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window) {
        const sidecarReprint = await invoke<{
          isSuccess?: boolean;
          newEntryId?: string;
          spoolJobId?: number | null;
          errorMessage?: string;
        }>('print_engine_call', {
          method: 'history.reprint',
          params: {
            id: original.id,
            printerName: targetPrinter,
            copies: targetCopies,
            reason: options?.reason || 'Operator 1-Click Re-Print',
          },
        });
        await get().initHistory();
        set({ reprintingId: null });
        return {
          isSuccess: sidecarReprint?.isSuccess !== false,
          newAuditEntryId: sidecarReprint?.newEntryId,
          newSpoolJobId: sidecarReprint?.spoolJobId ?? null,
          errorMessage: sidecarReprint?.errorMessage,
          durationMs: Math.round(performance.now() - started),
        };
      }

      const printResult = await printService.executePrint({
        template: original.payloadSnapshot.template,
        rows: recordsToPrint.length > 0 ? (recordsToPrint as Array<Record<string, string>>) : undefined,
        printerName: targetPrinter,
        copies: targetCopies,
        description: `Re-print of Job #${original.jobId} (${options?.reason || '1-Click Reprint'})`,
        skipAuditLogging: true,
      });

      const isSuccess = printResult.outcome !== 'Failed';
      const durationMs = Math.round(performance.now() - started);

      // Create linked child audit log entry
      const childEntry = await get().recordJob({
        jobId: printResult.spoolJobId || `RP-${Date.now().toString().slice(-4)}`,
        timestamp: new Date().toISOString(),
        templateName: original.templateName,
        templateId: original.templateId,
        printerName: targetPrinter,
        copies: targetCopies,
        status: isSuccess ? (printResult.outcome === 'SpoolAccepted' ? 'SPOOLED' : 'SUCCESS') : 'FAILED',
        durationMs,
        recordSummary: `${original.recordSummary} (Reprint)`,
        payloadSnapshot: {
          ...original.payloadSnapshot,
          mediaConfig: original.payloadSnapshot.mediaConfig,
          notes: options?.reason || `Reprint of ${original.id}`,
        },
        errorMessage: printResult.errorMessage,
        parentJobId: original.id,
        isReprint: true,
        reprintReason: options?.reason || 'Operator 1-Click Re-Print',
      });

      // Increment parent's reprint counter
      set((state) => ({
        entries: state.entries.map((e) =>
          e.id === original.id ? { ...e, reprintCount: (e.reprintCount || 0) + 1 } : e
        ),
      }));

      set({ reprintingId: null });

      return {
        isSuccess,
        newAuditEntryId: childEntry.id,
        newSpoolJobId: printResult.spoolJobId,
        errorMessage: printResult.errorMessage,
        durationMs,
      };
    } catch (err: unknown) {
      set({ reprintingId: null });
      return {
        isSuccess: false,
        errorMessage: `Reprint execution failed: ${String(err)}`,
        durationMs: Math.round(performance.now() - started),
      };
    }
  },

  setFilters: (patch) => {
    set((state) => ({
      filters: { ...state.filters, ...patch },
      page: 1, // Reset to first page on filter change
    }));
  },

  resetFilters: () => {
    set({ filters: DEFAULT_FILTERS, page: 1 });
  },

  setSort: (field, direction) => {
    set((state) => {
      const currentField = state.sortConfig.field;
      const currentDir = state.sortConfig.direction;

      const nextDir: 'asc' | 'desc' =
        direction !== undefined
          ? direction
          : currentField === field
          ? currentDir === 'asc'
            ? 'desc'
            : 'asc'
          : 'desc';

      return { sortConfig: { field, direction: nextDir } };
    });
  },

  setPage: (page) => set({ page: Math.max(1, page) }),
  setPageSize: (pageSize) => set({ pageSize: Math.max(5, pageSize), page: 1 }),

  selectEntry: (selectedEntryId) => {
    set({
      selectedEntryId,
      isDrawerOpen: selectedEntryId !== null,
    });
  },

  setDrawerOpen: (isDrawerOpen) => {
    set({ isDrawerOpen });
  },

  getFilteredEntries: () => {
    const { entries, filters, sortConfig } = get();

    return entries
      .filter((entry) => {
        // 1. Full-text search query
        if (filters.searchQuery) {
          const q = filters.searchQuery.toLowerCase().trim();
          const matches =
            String(entry.jobId).toLowerCase().includes(q) ||
            entry.templateName.toLowerCase().includes(q) ||
            entry.printerName.toLowerCase().includes(q) ||
            entry.recordSummary.toLowerCase().includes(q) ||
            (entry.errorMessage && entry.errorMessage.toLowerCase().includes(q));

          if (!matches) return false;
        }

        // 2. Status filter
        if (filters.status !== 'ALL' && entry.status !== filters.status) {
          return false;
        }

        // 3. Printer filter
        if (filters.printer !== 'ALL' && entry.printerName !== filters.printer) {
          return false;
        }

        // 4. Template filter
        if (filters.templateName && filters.templateName !== 'ALL') {
          if (entry.templateName !== filters.templateName) return false;
        }

        // 5. Date presets
        if (filters.datePreset !== 'all') {
          const entryDate = new Date(entry.timestamp);
          const now = new Date();

          if (filters.datePreset === 'today') {
            const isToday =
              entryDate.getDate() === now.getDate() &&
              entryDate.getMonth() === now.getMonth() &&
              entryDate.getFullYear() === now.getFullYear();
            if (!isToday) return false;
          } else if (filters.datePreset === 'yesterday') {
            const yday = new Date(now);
            yday.setDate(now.getDate() - 1);
            const isYday =
              entryDate.getDate() === yday.getDate() &&
              entryDate.getMonth() === yday.getMonth() &&
              entryDate.getFullYear() === yday.getFullYear();
            if (!isYday) return false;
          } else if (filters.datePreset === 'week') {
            const diffTime = now.getTime() - entryDate.getTime();
            const diffDays = diffTime / (1000 * 3600 * 24);
            if (diffDays > 7) return false;
          } else if (filters.datePreset === 'month') {
            const diffTime = now.getTime() - entryDate.getTime();
            const diffDays = diffTime / (1000 * 3600 * 24);
            if (diffDays > 30) return false;
          } else if (filters.datePreset === 'custom') {
            if (filters.startDate) {
              const start = new Date(filters.startDate).getTime();
              if (entryDate.getTime() < start) return false;
            }
            if (filters.endDate) {
              const end = new Date(filters.endDate).getTime();
              if (entryDate.getTime() > end) return false;
            }
          }
        }

        return true;
      })
      .sort((a, b) => {
        const { field, direction } = sortConfig;
        const multiplier = direction === 'asc' ? 1 : -1;

        if (field === 'timestamp') {
          return (new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()) * multiplier;
        }
        if (field === 'jobId') {
          return String(a.jobId).localeCompare(String(b.jobId)) * multiplier;
        }
        if (field === 'templateName') {
          return a.templateName.localeCompare(b.templateName) * multiplier;
        }
        if (field === 'printerName') {
          return a.printerName.localeCompare(b.printerName) * multiplier;
        }
        if (field === 'copies') {
          return (a.copies - b.copies) * multiplier;
        }
        if (field === 'durationMs') {
          return (a.durationMs - b.durationMs) * multiplier;
        }
        if (field === 'status') {
          return a.status.localeCompare(b.status) * multiplier;
        }
        return 0;
      });
  },

  getStorageStats: () => {
    const { entries, maxCapacity } = get();
    const totalEntries = entries.length;
    const usagePercentage = Math.round((totalEntries / maxCapacity) * 100);

    const successfulJobs = entries.filter((e) => e.status === 'SUCCESS').length;
    const failedJobs = entries.filter((e) => e.status === 'FAILED').length;
    const spooledJobs = entries.filter((e) => e.status === 'SPOOLED').length;
    const reprintedJobs = entries.filter((e) => e.isReprint).length;

    const totalLabelsPrinted = entries.reduce((acc, e) => {
      if (e.status !== 'FAILED') {
        const labels = e.payloadSnapshot?.labelCount ?? e.copies;
        return acc + labels;
      }
      return acc;
    }, 0);

    return {
      totalEntries,
      maxCapacity,
      usagePercentage,
      successfulJobs,
      failedJobs,
      spooledJobs,
      reprintedJobs,
      totalLabelsPrinted,
      storageBackend: historyStorageService.storageType,
    };
  },

  exportFilteredCsv: () => {
    const filtered = get().getFilteredEntries();
    return exportAuditEntriesToCsv(filtered);
  },

  downloadCsv: () => {
    if (typeof window === 'undefined') return;
    const csvData = get().exportFilteredCsv();
    const blob = new Blob([csvData], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute(
      'download',
      `anlabel-print-audit-${new Date().toISOString().slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  },
}));
