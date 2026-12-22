/**
 * ANLAbel Milestone 5 — Print Audit History Table Component
 * Features:
 * - Real-time full-text search across template, printer, summary, and spool ID
 * - Multi-criteria filtering (Status, Printer, Date Presets)
 * - Dynamic column sorting (Timestamp, Job ID, Template, Printer, Copies, Duration)
 * - 1-Click direct Re-print button on every row with live loading state
 * - Inspection drawer trigger for deep telemetry & payload verification
 * - RFC 4180 CSV export with Excel-compatible UTF-8 BOM
 * - Quota usage monitor (current entries vs. 1,000 cap)
 */

import React, { useState } from 'react';
import {
  Search,
  Download,
  RefreshCw,
  Trash2,
  Printer,
  Repeat,
  Eye,
  CheckCircle2,
  AlertCircle,
  Clock,
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  X,
  HardDrive,
} from 'lucide-react';
import { useHistoryStore } from '../store/historyStore';
import { HistorySortField, PrintAuditStatus } from '../types';

export const HistoryTable: React.FC = () => {
  const {
    entries,
    isLoading,
    filters,
    sortConfig,
    page,
    pageSize,
    reprintingId,
    setFilters,
    resetFilters,
    setSort,
    setPage,
    setPageSize,
    selectEntry,
    reprintJob,
    deleteEntry,
    clearAllHistory,
    downloadCsv,
    getFilteredEntries,
    getStorageStats,
    initHistory,
  } = useHistoryStore();

  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const filteredEntries = getFilteredEntries();
  const stats = getStorageStats();

  // Pagination calculation
  const totalItems = filteredEntries.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const currentPage = Math.min(page, totalPages);
  const startIndex = (currentPage - 1) * pageSize;
  const paginatedEntries = filteredEntries.slice(startIndex, startIndex + pageSize);

  // Extract unique printer names from historical entries for filter dropdown
  const uniquePrinters = Array.from(new Set(entries.map((e) => e.printerName))).filter(Boolean);

  const handleSort = (field: HistorySortField) => {
    setSort(field);
  };

  const getSortIcon = (field: HistorySortField) => {
    if (sortConfig.field !== field) {
      return <ArrowUpDown className="w-3 h-3 text-slate-400 opacity-0 group-hover:opacity-100" />;
    }
    return sortConfig.direction === 'asc' ? (
      <ArrowUp className="w-3 h-3 text-blue-600" />
    ) : (
      <ArrowDown className="w-3 h-3 text-blue-600" />
    );
  };

  const getStatusBadge = (status: PrintAuditStatus) => {
    switch (status) {
      case 'SUCCESS':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
            <CheckCircle2 className="w-3 h-3 mr-1 text-emerald-600" />
            SUCCESS
          </span>
        );
      case 'SPOOLED':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-blue-100 text-blue-800 border border-blue-200">
            <Clock className="w-3 h-3 mr-1 text-blue-600" />
            SPOOLED
          </span>
        );
      case 'FAILED':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-100 text-rose-800 border border-rose-200">
            <AlertCircle className="w-3 h-3 mr-1 text-rose-600" />
            FAILED
          </span>
        );
    }
  };

  return (
    <div className="flex-1 flex flex-col bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden min-h-[500px]">
      {/* Top Filter & Action Bar */}
      <div className="p-3 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        {/* Left: Search input & Filters */}
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[300px]">
          {/* Search Box */}
          <div className="relative min-w-[220px] flex-1 max-w-sm">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search template, printer, record or job..."
              value={filters.searchQuery}
              onChange={(e) => setFilters({ searchQuery: e.target.value })}
              className="w-full pl-8 pr-7 py-1.5 bg-slate-50 border border-slate-300 rounded text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500 focus:bg-white"
            />
            {filters.searchQuery && (
              <button
                onClick={() => setFilters({ searchQuery: '' })}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Status Filter */}
          <select
            value={filters.status}
            onChange={(e) => setFilters({ status: e.target.value as PrintAuditStatus | 'ALL' })}
            className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded text-xs text-slate-700 focus:outline-none focus:ring-1 focus:ring-blue-500"
          >
            <option value="ALL">All Statuses</option>
            <option value="SUCCESS">Success Only</option>
            <option value="SPOOLED">Spooled Only</option>
            <option value="FAILED">Failed Only</option>
          </select>

          {/* Target Printer Filter */}
          <select
            value={filters.printer}
            onChange={(e) => setFilters({ printer: e.target.value })}
            className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded text-xs text-slate-700 focus:outline-none focus:ring-1 focus:ring-blue-500 max-w-[180px] truncate"
          >
            <option value="ALL">All Printers</option>
            {uniquePrinters.map((pr) => (
              <option key={pr} value={pr}>
                {pr}
              </option>
            ))}
          </select>

          {/* Date Range Preset */}
          <select
            value={filters.datePreset}
            onChange={(e) =>
              setFilters({
                datePreset: e.target.value as 'all' | 'today' | 'yesterday' | 'week' | 'month' | 'custom',
              })
            }
            className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded text-xs text-slate-700 focus:outline-none focus:ring-1 focus:ring-blue-500"
          >
            <option value="all">All Time</option>
            <option value="today">Today</option>
            <option value="yesterday">Yesterday</option>
            <option value="week">Past 7 Days</option>
            <option value="month">Past 30 Days</option>
          </select>

          {/* Reset Filters */}
          {(filters.searchQuery ||
            filters.status !== 'ALL' ||
            filters.printer !== 'ALL' ||
            filters.datePreset !== 'all') && (
            <button
              onClick={resetFilters}
              className="text-xs text-blue-600 hover:text-blue-800 font-medium px-2 py-1 rounded hover:bg-blue-50"
            >
              Reset
            </button>
          )}
        </div>

        {/* Right: CSV Export, Refresh & Storage Monitor */}
        <div className="flex items-center space-x-2">
          {/* Storage Quota Monitor */}
          <div
            className="hidden lg:flex items-center space-x-1.5 px-2.5 py-1 bg-slate-50 border border-slate-200 rounded text-[11px] text-slate-600"
            title={`Storage: ${stats.storageBackend.toUpperCase()} • Max Cap: ${stats.maxCapacity}`}
          >
            <HardDrive className="w-3 h-3 text-slate-400" />
            <span className="font-semibold text-slate-700">{stats.totalEntries}</span>
            <span className="text-slate-400">/ {stats.maxCapacity} jobs</span>
          </div>

          {/* Export to CSV Button */}
          <button
            onClick={downloadCsv}
            disabled={filteredEntries.length === 0}
            className="inline-flex items-center px-3 py-1.5 rounded bg-white border border-slate-300 text-slate-700 text-xs font-medium hover:bg-slate-50 disabled:opacity-40 shadow-sm transition"
            title="Export filtered records to RFC 4180 CSV"
          >
            <Download className="w-3.5 h-3.5 mr-1 text-slate-500" />
            Export CSV
          </button>

          {/* Refresh Log */}
          <button
            onClick={() => initHistory()}
            disabled={isLoading}
            className="p-1.5 rounded border border-slate-300 text-slate-600 hover:bg-slate-100 transition shadow-sm"
            title="Reload from local storage"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          </button>

          {/* Clear Log Button */}
          <button
            onClick={() => setConfirmClearOpen(true)}
            disabled={entries.length === 0}
            className="p-1.5 rounded border border-rose-200 text-rose-600 hover:bg-rose-50 transition shadow-sm"
            title="Clear entire print history"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Confirmation Modal for Clearing History */}
      {confirmClearOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm">
          <div className="bg-white p-5 rounded-lg shadow-xl max-w-sm w-full border border-slate-200 animate-in zoom-in-95">
            <h3 className="font-bold text-sm text-slate-900">Clear Print Audit History?</h3>
            <p className="text-xs text-slate-500 mt-2">
              This will permanently delete all {entries.length} historical print job records from
              IndexedDB/localStorage. This action cannot be undone.
            </p>
            <div className="mt-4 flex justify-end space-x-2">
              <button
                onClick={() => setConfirmClearOpen(false)}
                className="px-3 py-1.5 bg-slate-100 text-slate-700 rounded text-xs font-medium hover:bg-slate-200"
              >
                Cancel
              </button>
              <button
                onClick={async () => {
                  await clearAllHistory();
                  setConfirmClearOpen(false);
                }}
                className="px-3 py-1.5 bg-rose-600 text-white rounded text-xs font-medium hover:bg-rose-700"
              >
                Yes, Clear All
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Table Content */}
      <div className="flex-1 overflow-auto relative">
        <table className="w-full text-left text-xs border-collapse">
          <thead className="bg-slate-100 text-slate-700 font-semibold border-b border-slate-200 sticky top-0 z-10 shadow-sm">
            <tr>
              <th
                onClick={() => handleSort('status')}
                className="px-3 py-2 cursor-pointer hover:bg-slate-200/60 select-none w-28 group"
              >
                <div className="flex items-center space-x-1">
                  <span>Status</span>
                  {getSortIcon('status')}
                </div>
              </th>
              <th
                onClick={() => handleSort('timestamp')}
                className="px-3 py-2 cursor-pointer hover:bg-slate-200/60 select-none w-40 group"
              >
                <div className="flex items-center space-x-1">
                  <span>Timestamp</span>
                  {getSortIcon('timestamp')}
                </div>
              </th>
              <th
                onClick={() => handleSort('jobId')}
                className="px-3 py-2 cursor-pointer hover:bg-slate-200/60 select-none w-28 group"
              >
                <div className="flex items-center space-x-1">
                  <span>Spool ID</span>
                  {getSortIcon('jobId')}
                </div>
              </th>
              <th
                onClick={() => handleSort('templateName')}
                className="px-3 py-2 cursor-pointer hover:bg-slate-200/60 select-none group"
              >
                <div className="flex items-center space-x-1">
                  <span>Template</span>
                  {getSortIcon('templateName')}
                </div>
              </th>
              <th
                onClick={() => handleSort('printerName')}
                className="px-3 py-2 cursor-pointer hover:bg-slate-200/60 select-none group"
              >
                <div className="flex items-center space-x-1">
                  <span>Target Printer</span>
                  {getSortIcon('printerName')}
                </div>
              </th>
              <th
                onClick={() => handleSort('copies')}
                className="px-3 py-2 cursor-pointer hover:bg-slate-200/60 select-none text-center w-20 group"
              >
                <div className="flex items-center justify-center space-x-1">
                  <span>Copies</span>
                  {getSortIcon('copies')}
                </div>
              </th>
              <th className="px-3 py-2">Record Summary</th>
              <th
                onClick={() => handleSort('durationMs')}
                className="px-3 py-2 cursor-pointer hover:bg-slate-200/60 select-none text-right w-24 group"
              >
                <div className="flex items-center justify-end space-x-1">
                  <span>Duration</span>
                  {getSortIcon('durationMs')}
                </div>
              </th>
              <th className="px-3 py-2 text-center w-36">Actions</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100">
            {paginatedEntries.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-12 text-center text-slate-400">
                  <div className="flex flex-col items-center justify-center space-y-1">
                    <Printer className="w-8 h-8 text-slate-300 mb-1" />
                    <p className="font-medium text-slate-600">No print audit records found</p>
                    <p className="text-[11px] text-slate-400">
                      {filters.searchQuery || filters.status !== 'ALL'
                        ? 'Try clearing or relaxing your search filters.'
                        : 'Print jobs dispatched from Designer or Operator Station will be logged here.'}
                    </p>
                  </div>
                </td>
              </tr>
            ) : (
              paginatedEntries.map((entry) => {
                const isReprinting = reprintingId === entry.id;

                return (
                  <tr key={entry.id} className="hover:bg-slate-50 transition-colors group">
                    {/* Status Badge */}
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      {getStatusBadge(entry.status)}
                    </td>

                    {/* Timestamp */}
                    <td className="px-3 py-2.5 whitespace-nowrap text-slate-600 text-[11px] font-mono">
                      {new Date(entry.timestamp).toLocaleString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </td>

                    {/* Spool ID */}
                    <td className="px-3 py-2.5 whitespace-nowrap font-mono font-medium text-slate-700">
                      <div className="flex items-center space-x-1">
                        <span>#{entry.jobId}</span>
                        {entry.isReprint && (
                          <span
                            title={`Reprint of ${entry.parentJobId}`}
                            className="text-purple-600"
                          >
                            <Repeat className="w-3 h-3" />
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Template Name */}
                    <td className="px-3 py-2.5 font-medium text-slate-800 truncate max-w-[180px]">
                      {entry.templateName}
                    </td>

                    {/* Target Printer */}
                    <td className="px-3 py-2.5 text-slate-600 truncate max-w-[180px]">
                      <div className="flex items-center space-x-1">
                        <Printer className="w-3 h-3 text-slate-400 flex-shrink-0" />
                        <span className="truncate">{entry.printerName}</span>
                      </div>
                    </td>

                    {/* Copies */}
                    <td className="px-3 py-2.5 text-center font-semibold text-slate-700">
                      {entry.copies}
                    </td>

                    {/* Record Summary */}
                    <td
                      className="px-3 py-2.5 text-slate-600 truncate max-w-[220px]"
                      title={entry.recordSummary}
                    >
                      {entry.recordSummary}
                    </td>

                    {/* Duration */}
                    <td className="px-3 py-2.5 text-right font-mono text-slate-500 text-[11px]">
                      {entry.durationMs}ms
                    </td>

                    {/* Action Buttons */}
                    <td className="px-3 py-2.5 whitespace-nowrap text-center">
                      <div className="flex items-center justify-center space-x-1">
                        {/* 1-CLICK RE-PRINT BUTTON */}
                        <button
                          onClick={() => reprintJob(entry.id)}
                          disabled={isReprinting}
                          className="inline-flex items-center px-2 py-1 rounded bg-blue-50 hover:bg-blue-100 text-blue-700 font-medium text-[11px] border border-blue-200 transition shadow-xs disabled:opacity-50"
                          title="1-Click exact re-print with original template and data"
                        >
                          <Repeat
                            className={`w-3 h-3 mr-1 text-blue-600 ${
                              isReprinting ? 'animate-spin' : ''
                            }`}
                          />
                          {isReprinting ? 'Printing...' : 'Re-print'}
                        </button>

                        {/* INSPECT DETAILS BUTTON */}
                        <button
                          onClick={() => selectEntry(entry.id)}
                          className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
                          title="Inspect full job payload & telemetry"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>

                        {/* DELETE BUTTON */}
                        <button
                          onClick={() => deleteEntry(entry.id)}
                          className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
                          title="Delete audit entry"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between text-xs text-slate-600 gap-2">
        <div className="flex items-center space-x-2">
          <span>
            Showing <span className="font-semibold">{totalItems === 0 ? 0 : startIndex + 1}</span>{' '}
            to <span className="font-semibold">{Math.min(startIndex + pageSize, totalItems)}</span> of{' '}
            <span className="font-semibold">{totalItems}</span> jobs
          </span>
          {stats.successfulJobs > 0 && (
            <span className="text-[11px] text-slate-400 hidden sm:inline">
              • Success rate:{' '}
              {((stats.successfulJobs / (stats.totalEntries || 1)) * 100).toFixed(1)}%
            </span>
          )}
        </div>

        <div className="flex items-center space-x-3">
          {/* Page Size Selector */}
          <div className="flex items-center space-x-1 text-slate-500">
            <span>Rows:</span>
            <select
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value))}
              className="px-1.5 py-0.5 bg-white border border-slate-300 rounded text-xs"
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
          </div>

          {/* Page Navigation */}
          <div className="flex items-center space-x-1">
            <button
              onClick={() => setPage(Math.max(1, currentPage - 1))}
              disabled={currentPage <= 1}
              className="p-1 rounded border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 transition"
              title="Previous Page"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="px-2 font-medium">
              {currentPage} / {totalPages}
            </span>
            <button
              onClick={() => setPage(Math.min(totalPages, currentPage + 1))}
              disabled={currentPage >= totalPages}
              className="p-1 rounded border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 transition"
              title="Next Page"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
