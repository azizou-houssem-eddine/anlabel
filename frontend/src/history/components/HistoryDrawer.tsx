/**
 * ANLAbel Milestone 5 — Print Audit History Inspection Drawer
 * Provides an in-depth slide-over inspector for any historical print job:
 * - Direct 1-Click Re-print action with printer & copies override
 * - Live rendered label geometry & element preview
 * - Printed data payload table & raw JSON inspector
 * - Full audit provenance and Windows Spool telemetry
 */

import React, { useState } from 'react';
import {
  X,
  Repeat,
  CheckCircle2,
  AlertCircle,
  Clock,
  Copy,
  Check,
  Calendar,
  FileText,
  Maximize2,
  ChevronRight,
  Database,
} from 'lucide-react';
import { useHistoryStore } from '../store/historyStore';
import { AuditLogEntry, ReprintOptions } from '../types';

export const HistoryDrawer: React.FC = () => {
  const {
    entries,
    selectedEntryId,
    isDrawerOpen,
    setDrawerOpen,
    reprintJob,
    reprintingId,
  } = useHistoryStore();

  const [activeTab, setActiveTab] = useState<'preview' | 'data' | 'telemetry'>('preview');
  const [copiedJson, setCopiedJson] = useState(false);
  const [overridePrinter, setOverridePrinter] = useState<string>('');
  const [overrideCopies, setOverrideCopies] = useState<number>(1);
  const [reprintReason, setReprintReason] = useState<string>('');
  const [showOverrides, setShowOverrides] = useState(false);

  const entry: AuditLogEntry | undefined = entries.find((e) => e.id === selectedEntryId);

  // Sync override state when entry changes
  React.useEffect(() => {
    if (entry) {
      setOverridePrinter(entry.printerName);
      setOverrideCopies(entry.copies || 1);
      setReprintReason('');
      setShowOverrides(false);
    }
  }, [entry?.id]);

  if (!isDrawerOpen || !entry) return null;

  const isReprinting = reprintingId === entry.id;
  const snapshot = entry.payloadSnapshot;
  const template = snapshot?.template;
  const records = snapshot?.records || [];

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(entry, null, 2));
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 2000);
    } catch (err) {
      console.error('Failed to copy JSON:', err);
    }
  };

  const handleTriggerReprint = async () => {
    const options: ReprintOptions = {
      printerName: overridePrinter || entry.printerName,
      copies: overrideCopies || entry.copies,
      reason: reprintReason || 'Operator 1-Click Re-Print from History Drawer',
    };
    await reprintJob(entry.id, options);
  };

  const getStatusBadge = () => {
    switch (entry.status) {
      case 'SUCCESS':
        return (
          <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
            <CheckCircle2 className="w-3.5 h-3.5 mr-1 text-emerald-600" />
            SUCCESS
          </span>
        );
      case 'SPOOLED':
        return (
          <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-100 text-blue-800 border border-blue-200">
            <Clock className="w-3.5 h-3.5 mr-1 text-blue-600" />
            SPOOLED
          </span>
        );
      case 'FAILED':
        return (
          <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-100 text-rose-800 border border-rose-200">
            <AlertCircle className="w-3.5 h-3.5 mr-1 text-rose-600" />
            FAILED
          </span>
        );
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-hidden flex justify-end">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm transition-opacity"
        onClick={() => setDrawerOpen(false)}
      />

      {/* Drawer Panel */}
      <aside className="relative w-full max-w-xl bg-white shadow-2xl flex flex-col h-full border-l border-slate-200 z-10 animate-in slide-in-from-right duration-200">
        {/* Top Header */}
        <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center space-x-2">
            <div className="w-7 h-7 rounded bg-blue-100 text-blue-600 flex items-center justify-center font-bold text-xs">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h2 className="font-semibold text-slate-900 text-sm">
                  Print Job #{entry.jobId}
                </h2>
                {getStatusBadge()}
                {entry.isReprint && (
                  <span className="text-[11px] font-medium bg-purple-100 text-purple-700 px-1.5 py-0.5 rounded border border-purple-200 flex items-center">
                    <Repeat className="w-3 h-3 mr-0.5" /> Re-print
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 flex items-center mt-0.5">
                <Calendar className="w-3 h-3 mr-1" />
                {new Date(entry.timestamp).toLocaleString()} ({entry.durationMs}ms)
              </p>
            </div>
          </div>

          <button
            onClick={() => setDrawerOpen(false)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200 transition"
            title="Close Drawer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 1-Click Re-Print Action Card */}
        <div className="p-4 bg-gradient-to-r from-blue-50 to-indigo-50 border-b border-blue-100">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-blue-900">
                1-Click Exact Re-Print
              </h3>
              <p className="text-xs text-blue-700 mt-0.5">
                Recalls exact template geometry, field bindings, and record payload.
              </p>
            </div>
            <button
              onClick={handleTriggerReprint}
              disabled={isReprinting}
              className="inline-flex items-center px-4 py-2 rounded-lg bg-blue-600 text-white font-medium text-xs shadow hover:bg-blue-700 active:bg-blue-800 disabled:opacity-50 transition"
            >
              <Repeat className={`w-3.5 h-3.5 mr-1.5 ${isReprinting ? 'animate-spin' : ''}`} />
              {isReprinting ? 'Re-Printing...' : 'Re-Print Now'}
            </button>
          </div>

          {/* Expandable Re-print Options Toggle */}
          <div className="mt-2.5">
            <button
              onClick={() => setShowOverrides(!showOverrides)}
              className="text-xs text-blue-600 hover:text-blue-800 font-medium flex items-center"
            >
              <ChevronRight
                className={`w-3.5 h-3.5 mr-0.5 transition-transform ${
                  showOverrides ? 'rotate-90' : ''
                }`}
              />
              {showOverrides ? 'Hide Re-print Overrides' : 'Adjust Printer / Copies / Reason'}
            </button>

            {showOverrides && (
              <div className="mt-2 pt-2 border-t border-blue-200/60 grid grid-cols-2 gap-2 text-xs">
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-0.5">
                    Target Printer
                  </label>
                  <input
                    type="text"
                    value={overridePrinter}
                    onChange={(e) => setOverridePrinter(e.target.value)}
                    className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-xs focus:ring-1 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-0.5">
                    Copies
                  </label>
                  <div className="flex items-center space-x-1">
                    <button
                      type="button"
                      onClick={() => setOverrideCopies(Math.max(1, overrideCopies - 1))}
                      className="px-2 py-1 bg-white border border-slate-300 rounded hover:bg-slate-100"
                    >
                      -
                    </button>
                    <input
                      type="number"
                      min={1}
                      max={9999}
                      value={overrideCopies}
                      onChange={(e) => setOverrideCopies(Math.max(1, parseInt(e.target.value) || 1))}
                      className="w-16 text-center px-1 py-1 bg-white border border-slate-300 rounded"
                    />
                    <button
                      type="button"
                      onClick={() => setOverrideCopies(overrideCopies + 1)}
                      className="px-2 py-1 bg-white border border-slate-300 rounded hover:bg-slate-100"
                    >
                      +
                    </button>
                  </div>
                </div>
                <div className="col-span-2">
                  <label className="block text-[11px] font-medium text-slate-700 mb-0.5">
                    Reason for Re-print
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Label torn, printhead barcode smudge"
                    value={reprintReason}
                    onChange={(e) => setReprintReason(e.target.value)}
                    className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-xs focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="px-4 border-b border-slate-200 flex space-x-4 text-xs font-medium">
          <button
            onClick={() => setActiveTab('preview')}
            className={`py-2.5 border-b-2 transition ${
              activeTab === 'preview'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            Label & Geometry
          </button>
          <button
            onClick={() => setActiveTab('data')}
            className={`py-2.5 border-b-2 transition ${
              activeTab === 'data'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            Record Data ({records.length})
          </button>
          <button
            onClick={() => setActiveTab('telemetry')}
            className={`py-2.5 border-b-2 transition ${
              activeTab === 'telemetry'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            Audit Telemetry
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* TAB 1: PREVIEW & GEOMETRY */}
          {activeTab === 'preview' && (
            <div className="space-y-4">
              {/* Metadata Grid */}
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-2.5 bg-slate-50 border border-slate-200 rounded">
                  <span className="text-[10px] uppercase font-bold text-slate-400">Template</span>
                  <p className="font-semibold text-slate-800 truncate">{entry.templateName}</p>
                </div>
                <div className="p-2.5 bg-slate-50 border border-slate-200 rounded">
                  <span className="text-[10px] uppercase font-bold text-slate-400">Target Queue</span>
                  <p className="font-semibold text-slate-800 truncate">{entry.printerName}</p>
                </div>
                <div className="p-2.5 bg-slate-50 border border-slate-200 rounded">
                  <span className="text-[10px] uppercase font-bold text-slate-400">Dimensions</span>
                  <p className="font-semibold text-slate-800">
                    {template?.widthMm || 100} × {template?.heightMm || 150} mm ({template?.dpi || 300} DPI)
                  </p>
                </div>
                <div className="p-2.5 bg-slate-50 border border-slate-200 rounded">
                  <span className="text-[10px] uppercase font-bold text-slate-400">Total Output</span>
                  <p className="font-semibold text-slate-800">
                    {snapshot.labelCount} labels ({records.length} records × {entry.copies} copies)
                  </p>
                </div>
              </div>

              {/* Error Callout if Failed */}
              {entry.status === 'FAILED' && entry.errorMessage && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded text-rose-800 text-xs">
                  <div className="font-semibold flex items-center mb-1">
                    <AlertCircle className="w-3.5 h-3.5 mr-1 text-rose-600" />
                    Print Failure Trace
                  </div>
                  <pre className="text-[11px] font-mono bg-rose-100/50 p-2 rounded whitespace-pre-wrap">
                    {entry.errorMessage}
                  </pre>
                </div>
              )}

              {/* Visual Label Preview Canvas Card */}
              <div className="border border-slate-200 rounded-lg p-3 bg-slate-50">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-700 flex items-center">
                    <Maximize2 className="w-3.5 h-3.5 mr-1 text-slate-500" />
                    Snapshot Label Preview
                  </span>
                  <span className="text-[11px] text-slate-400">
                    {template?.objects?.length || 0} visual objects
                  </span>
                </div>

                <div className="flex items-center justify-center p-4 bg-slate-200/60 rounded border border-slate-300 min-h-[220px]">
                  {snapshot.thumbnailUrl ? (
                    <img
                      src={snapshot.thumbnailUrl}
                      alt="Label Thumbnail"
                      className="max-h-52 object-contain bg-white shadow rounded border border-slate-300"
                    />
                  ) : (
                    // Responsive SVG miniature renderer
                    <div
                      className="bg-white shadow rounded border border-slate-400 relative overflow-hidden flex flex-col items-center justify-center p-2 text-center"
                      style={{
                        width: `${Math.min(280, (template?.widthMm || 100) * 2.5)}px`,
                        height: `${Math.min(220, (template?.heightMm || 150) * 1.5)}px`,
                      }}
                    >
                      <div className="absolute top-1 left-2 text-[9px] font-mono text-slate-400">
                        {template?.name || 'Label'}
                      </div>
                      <div className="space-y-1">
                        <div className="font-bold text-xs text-slate-800">
                          {entry.recordSummary || 'Label Preview'}
                        </div>
                        <div className="w-36 h-8 bg-slate-100 border border-dashed border-slate-300 rounded flex items-center justify-center text-[10px] text-slate-500">
                          ||||||||||||||||||||||||||||
                        </div>
                      </div>
                      <div className="absolute bottom-1 right-2 text-[8px] font-mono text-slate-400">
                        {template?.widthMm || 100}x{template?.heightMm || 150}mm
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: DATA RECORDS */}
          {activeTab === 'data' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700 flex items-center">
                  <Database className="w-3.5 h-3.5 mr-1 text-blue-500" />
                  Printed Data Rows ({records.length})
                </span>
                <span className="text-[11px] text-slate-400 font-mono">
                  Summary: {entry.recordSummary}
                </span>
              </div>

              {records.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400 bg-slate-50 border border-slate-200 rounded">
                  No discrete record payload was attached to this print job.
                </div>
              ) : (
                <div className="border border-slate-200 rounded-lg overflow-hidden bg-white shadow-sm">
                  <div className="overflow-x-auto max-h-80">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="bg-slate-100 text-slate-700 font-semibold border-b border-slate-200 sticky top-0">
                        <tr>
                          <th className="px-2.5 py-1.5 border-r border-slate-200 w-10 text-center">#</th>
                          {Object.keys(records[0] || {}).map((col) => (
                            <th key={col} className="px-2.5 py-1.5 border-r border-slate-200">
                              {col}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {records.map((row, idx) => (
                          <tr key={idx} className="hover:bg-blue-50/50">
                            <td className="px-2.5 py-1.5 border-r border-slate-200 text-slate-400 text-center font-mono">
                              {idx + 1}
                            </td>
                            {Object.keys(records[0] || {}).map((col) => (
                              <td key={col} className="px-2.5 py-1.5 border-r border-slate-200 text-slate-800">
                                {String(row[col] ?? '')}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Raw Command Payload Preview if present */}
              {snapshot.rawPayloadPreview && (
                <div className="border border-slate-200 rounded-lg p-3 bg-slate-900 text-emerald-400">
                  <div className="text-[11px] font-semibold text-slate-300 mb-1">
                    Captured Hardware Command Stream
                  </div>
                  <pre className="text-xs font-mono max-h-32 overflow-y-auto whitespace-pre-wrap">
                    {snapshot.rawPayloadPreview}
                  </pre>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: AUDIT TELEMETRY & LINEAGE */}
          {activeTab === 'telemetry' && (
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                <span className="font-semibold text-slate-700">Audit Identity & Lineage</span>
                <button
                  onClick={handleCopyJson}
                  className="flex items-center px-2 py-1 bg-white border border-slate-200 rounded text-slate-600 hover:text-slate-900 shadow-sm"
                >
                  {copiedJson ? (
                    <Check className="w-3.5 h-3.5 mr-1 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 mr-1 text-slate-500" />
                  )}
                  {copiedJson ? 'Copied' : 'Copy JSON'}
                </button>
              </div>

              <div className="bg-slate-50 p-3 rounded border border-slate-200 space-y-2 font-mono text-[11px]">
                <div>
                  <span className="text-slate-400">Audit UUID:</span>{' '}
                  <span className="text-slate-800 select-all">{entry.id}</span>
                </div>
                <div>
                  <span className="text-slate-400">Spool Job ID:</span>{' '}
                  <span className="text-slate-800">{entry.jobId}</span>
                </div>
                <div>
                  <span className="text-slate-400">ISO Timestamp:</span>{' '}
                  <span className="text-slate-800">{entry.timestamp}</span>
                </div>
                {entry.parentJobId && (
                  <div>
                    <span className="text-slate-400">Parent Audit ID:</span>{' '}
                    <span className="text-purple-700 font-bold">{entry.parentJobId}</span>
                  </div>
                )}
                {entry.reprintCount !== undefined && entry.reprintCount > 0 && (
                  <div>
                    <span className="text-slate-400">Total Re-prints Spawned:</span>{' '}
                    <span className="text-blue-700 font-bold">{entry.reprintCount}</span>
                  </div>
                )}
                {snapshot.operatorId && (
                  <div>
                    <span className="text-slate-400">Operator ID:</span>{' '}
                    <span className="text-slate-800">{snapshot.operatorId}</span>
                  </div>
                )}
                {snapshot.spoolInfo?.documentHash && (
                  <div>
                    <span className="text-slate-400">Document Hash:</span>{' '}
                    <span className="text-slate-800 truncate block">
                      {snapshot.spoolInfo.documentHash}
                    </span>
                  </div>
                )}
                {snapshot.notes && (
                  <div className="font-sans text-xs pt-1 border-t border-slate-200">
                    <span className="text-slate-400">Notes:</span>{' '}
                    <span className="text-slate-700">{snapshot.notes}</span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
          <span>ANLAbel Audit Storage Engine v1</span>
          <button
            onClick={() => setDrawerOpen(false)}
            className="px-3 py-1.5 bg-white border border-slate-300 rounded font-medium text-slate-700 hover:bg-slate-100 transition shadow-sm"
          >
            Close
          </button>
        </div>
      </aside>
    </div>
  );
};
