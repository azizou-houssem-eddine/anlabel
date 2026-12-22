/**
 * Data Modal Dialog Component
 * Allows users to import CSV/TSV or Excel (.xlsx, .xls) files,
 * select worksheets, configure headers, view/edit the active dataset in DataGrid,
 * and clear data.
 */

import React, { useEffect, useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import {
  X,
  Upload,
  FileSpreadsheet,
  AlertCircle,
  Database,
  Trash2,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';
import { useDataStore } from '../store/dataStore';
import { parseCsvFile } from '../importers/csvImporter';
import { parseExcel, getExcelSheetNames } from '../importers/excelImporter';
import { DataGrid } from './DataGrid';
import { openDataFileDialog } from '../../archive/fileDialog';
import { isTauriEnvironment } from '../../printing/printService';

export interface DataModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const DataModal: React.FC<DataModalProps> = ({ isOpen, onClose }) => {
  const { dataset, setDataSet, clearDataSet, createEmptyDataSet } = useDataStore();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [availableSheets, setAvailableSheets] = useState<string[]>([]);
  const [selectedSheet, setSelectedSheet] = useState<string>('');
  const [currentFile, setCurrentFile] = useState<File | null>(null);
  const [watchedPath, setWatchedPath] = useState<string | null>(null);

  const loadDesktopDataFile = async (filePath: string, sheetName?: string) => {
    setErrorMsg(null);
    setIsLoading(true);
    try {
      const res = await invoke<{
        columns?: string[];
        rows?: Array<Record<string, string>>;
        sheetName?: string;
      }>('print_engine_call', {
        method: 'data.loadSheet',
        params: { filePath, sheetName: sheetName || null },
      });
      const rows = Array.isArray(res?.rows) ? res.rows : [];
      const colNames = Array.isArray(res?.columns) && res.columns.length > 0
        ? res.columns
        : rows.length > 0 ? Object.keys(rows[0]) : [];
      const columns = colNames.map((name, idx) => ({
        id: name,
        name,
        displayName: name,
        type: 'text' as const,
        isKey: idx === 0,
      }));
      setDataSet({
        id: `desktop-${Date.now()}`,
        name: filePath.split(/[\\/]/).pop() || 'Data File',
        sourceType: /\.csv$/i.test(filePath) ? 'csv' : 'excel',
        columns,
        rows,
        totalRows: rows.length,
      });
      setWatchedPath(filePath);
      await invoke('print_engine_call', { method: 'data.watchFile', params: { filePath } }).catch(() => {});
      setSuccessMsg(`Loaded ${rows.length.toLocaleString()} rows from '${filePath}' (live sync active).`);
    } catch (err: unknown) {
      setErrorMsg(`Desktop data import failed: ${String(err)}`);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen || !watchedPath || !isTauriEnvironment()) return;
    const timer = setInterval(async () => {
      try {
        const poll = await invoke<{ changed?: boolean }>('print_engine_call', {
          method: 'data.pollChanges',
          params: { filePath: watchedPath },
        });
        if (poll?.changed) {
          await loadDesktopDataFile(watchedPath, selectedSheet || undefined);
        }
      } catch {
        // Ignore transient poll errors
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [isOpen, watchedPath, selectedSheet]);

  const handleImportClick = async () => {
    if (isTauriEnvironment()) {
      try {
        const filePath = await openDataFileDialog();
        if (filePath) {
          await loadDesktopDataFile(filePath);
        }
      } catch (err) {
        setErrorMsg(`Failed to open data file dialog: ${String(err)}`);
      }
      return;
    }
    fileInputRef.current?.click();
  };

  if (!isOpen) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setErrorMsg(null);
    setSuccessMsg(null);
    setIsLoading(true);
    setCurrentFile(file);

    try {
      const isExcel = /\.(xlsx|xls|xlsm)$/i.test(file.name);

      if (isExcel) {
        // Inspect sheet names
        const sheets = await getExcelSheetNames(file);
        setAvailableSheets(sheets);
        const activeSheet = sheets[0] || 'Sheet1';
        setSelectedSheet(activeSheet);

        const result = await parseExcel(file, { sheetName: activeSheet });
        setDataSet(result.dataSet);
        setSuccessMsg(
          `Successfully imported ${result.dataSet.totalRows.toLocaleString()} rows from '${file.name}' (${activeSheet}).`
        );
      } else {
        // CSV / TSV
        setAvailableSheets([]);
        const result = await parseCsvFile(file);
        setDataSet(result.dataSet);
        setSuccessMsg(
          `Successfully imported ${result.dataSet.totalRows.toLocaleString()} rows from '${file.name}'.`
        );
      }
    } catch (err: unknown) {
      console.error('Import failed:', err);
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setIsLoading(false);
      e.target.value = '';
    }
  };

  const handleSheetChange = async (sheetName: string) => {
    if (!currentFile) return;
    setSelectedSheet(sheetName);
    setIsLoading(true);
    setErrorMsg(null);

    try {
      const result = await parseExcel(currentFile, { sheetName });
      setDataSet(result.dataSet);
      setSuccessMsg(`Switched to sheet '${sheetName}' with ${result.dataSet.totalRows.toLocaleString()} rows.`);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setIsLoading(false);
    }
  };

  const handleClear = () => {
    clearDataSet();
    setAvailableSheets([]);
    setCurrentFile(null);
    setSuccessMsg(null);
    setErrorMsg(null);
  };

  const handleCreateSample = () => {
    createEmptyDataSet('Sample Products', ['SKU', 'ProductName', 'Price', 'Barcode']);
    setSuccessMsg('Created sample dataset with 3 records.');
    setErrorMsg(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-5xl h-[85vh] flex flex-col overflow-hidden border border-slate-200">
        {/* Header */}
        <div className="h-12 bg-slate-50 border-b border-slate-200 px-4 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Database className="w-5 h-5 text-blue-600" />
            <h2 className="font-semibold text-slate-800 text-sm">Data Ingestion & Management</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 hover:bg-slate-200 rounded text-slate-500 hover:text-slate-800 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Action Bar */}
        <div className="bg-slate-50/70 border-b border-slate-200 px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center space-x-2">
            {/* Import Button */}
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.tsv,.xlsx,.xls,.xlsm"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              onClick={handleImportClick}
              disabled={isLoading}
              className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded font-medium flex items-center space-x-1.5 transition disabled:opacity-50"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{isLoading ? 'Importing...' : 'Import CSV / Excel'}</span>
            </button>

            {/* Sample Data Button */}
            <button
              onClick={handleCreateSample}
              className="px-2.5 py-1.5 bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 rounded font-medium flex items-center space-x-1 transition"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              <span>Sample Data</span>
            </button>

            {/* Clear Button */}
            {dataset && (
              <button
                onClick={handleClear}
                className="px-2.5 py-1.5 bg-white border border-rose-200 text-rose-600 hover:bg-rose-50 rounded font-medium flex items-center space-x-1 transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear Dataset</span>
              </button>
            )}
          </div>

          {/* Sheet Selector (for multi-sheet Excel files) */}
          {availableSheets.length > 1 && (
            <div className="flex items-center space-x-1.5 bg-white px-2 py-1 rounded border border-slate-300">
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              <span className="text-slate-600 font-medium">Sheet:</span>
              <select
                value={selectedSheet}
                onChange={(e) => handleSheetChange(e.target.value)}
                className="bg-transparent border-none outline-none font-medium text-slate-800"
              >
                {availableSheets.map((sh) => (
                  <option key={sh} value={sh}>
                    {sh}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Dataset Status Summary */}
          {dataset && (
            <div className="text-slate-500 text-[11px] flex items-center space-x-3">
              <span>
                <strong>{dataset.totalRows.toLocaleString()}</strong> rows
              </span>
              <span>•</span>
              <span>
                <strong>{dataset.columns.length}</strong> columns
              </span>
              <span>•</span>
              <span className="uppercase text-[10px] font-semibold bg-slate-200 px-1.5 py-0.5 rounded text-slate-700">
                {dataset.sourceType}
              </span>
            </div>
          )}
        </div>

        {/* Notifications / Feedback */}
        {errorMsg && (
          <div className="bg-rose-50 border-b border-rose-200 px-4 py-2 flex items-center space-x-2 text-rose-700 text-xs">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
        {successMsg && (
          <div className="bg-emerald-50 border-b border-emerald-200 px-4 py-1.5 flex items-center space-x-2 text-emerald-700 text-xs">
            <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Main Embedded DataGrid */}
        <div className="flex-1 overflow-hidden flex flex-col">
          <DataGrid />
        </div>

        {/* Footer */}
        <div className="h-10 bg-slate-50 border-t border-slate-200 px-4 flex items-center justify-between text-xs text-slate-500">
          <span>Double-click any cell to edit. Paste tab-separated text (TSV) from Excel directly.</span>
          <button
            onClick={onClose}
            className="px-3 py-1 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded font-medium transition"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
