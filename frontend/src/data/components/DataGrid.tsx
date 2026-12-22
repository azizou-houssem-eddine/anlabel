/**
 * Virtualized Data Grid Component
 * Fast rendering of 1,000 to 10,000 rows with sustained 60 FPS,
 * sticky headers, multi-type column sort, search filtering,
 * row selection, and inline cell editing.
 */

import React, { useRef, useState, useEffect, useMemo, useCallback } from 'react';
import {
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Search,
  X,
  Plus,
  Trash2,
  Table,
  ChevronDown,
  ChevronUp,
  FileSpreadsheet,
  Key,
} from 'lucide-react';
import { useDataStore } from '../store/dataStore';
import { DataCellValue } from '../types';

const ROW_HEIGHT = 32;
const OVERSCAN = 8;

export const DataGrid: React.FC = () => {
  const {
    dataset,
    viewIndices,
    activeRowIndex,
    sortConfig,
    filterQuery,
    editingCell,
    isGridOpen,
    gridHeightPx,
    setActiveRowIndex,
    setSort,
    setFilterQuery,
    clearFilter,
    setEditingCell,
    updateCell,
    addRow,
    deleteRow,
    addColumn,
    toggleGridOpen,
    createEmptyDataSet,
    pasteTabularData,
  } = useDataStore();

  const containerRef = useRef<HTMLDivElement | null>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(200);
  const [editValue, setEditValue] = useState<string>('');
  const [newColPrompt, setNewColPrompt] = useState(false);
  const [newColName, setNewColName] = useState('');

  // Handle Resize of Scroll Area
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setViewportHeight(entry.contentRect.height);
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [isGridOpen]);

  // Windowing Arithmetic
  const totalRows = viewIndices.length;
  const totalHeight = totalRows * ROW_HEIGHT;
  const startIndex = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN);
  const endIndex = Math.min(totalRows - 1, Math.ceil((scrollTop + viewportHeight) / ROW_HEIGHT) + OVERSCAN);

  const visibleRowIndices = useMemo(() => {
    const indices: number[] = [];
    for (let i = startIndex; i <= endIndex; i++) {
      indices.push(i);
    }
    return indices;
  }, [startIndex, endIndex]);

  const offsetY = startIndex * ROW_HEIGHT;

  const handleScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    setScrollTop(e.currentTarget.scrollTop);
  }, []);

  // Keyboard Navigation on Table
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (editingCell) return; // Allow input to handle keys
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveRowIndex(Math.min(totalRows - 1, activeRowIndex + 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveRowIndex(Math.max(0, activeRowIndex - 1));
      } else if (e.key === 'Home') {
        e.preventDefault();
        setActiveRowIndex(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        setActiveRowIndex(totalRows - 1);
      } else if (e.key === 'PageDown') {
        e.preventDefault();
        const pageRows = Math.floor(viewportHeight / ROW_HEIGHT);
        setActiveRowIndex(Math.min(totalRows - 1, activeRowIndex + pageRows));
      } else if (e.key === 'PageUp') {
        e.preventDefault();
        const pageRows = Math.floor(viewportHeight / ROW_HEIGHT);
        setActiveRowIndex(Math.max(0, activeRowIndex - pageRows));
      } else if (e.key === 'Delete') {
        e.preventDefault();
        deleteRow(activeRowIndex);
      }
    },
    [editingCell, totalRows, activeRowIndex, viewportHeight, setActiveRowIndex, deleteRow]
  );

  // Auto-scroll active row into view
  useEffect(() => {
    const el = containerRef.current;
    if (!el || totalRows === 0) return;
    const rowTop = activeRowIndex * ROW_HEIGHT;
    const rowBottom = rowTop + ROW_HEIGHT;
    if (rowTop < el.scrollTop) {
      el.scrollTop = rowTop;
    } else if (rowBottom > el.scrollTop + el.clientHeight) {
      el.scrollTop = rowBottom - el.clientHeight;
    }
  }, [activeRowIndex, totalRows]);

  // Clipboard Paste Support
  const handlePaste = (e: React.ClipboardEvent) => {
    if (editingCell) return;
    const text = e.clipboardData.getData('text/plain');
    if (text && text.includes('\t')) {
      e.preventDefault();
      pasteTabularData(text);
    }
  };

  // Start Editing Cell
  const handleCellDoubleClick = (viewRowIndex: number, columnId: string, currentVal: DataCellValue) => {
    setEditingCell({ rowIndex: viewRowIndex, columnId });
    setEditValue(currentVal !== null && currentVal !== undefined ? String(currentVal) : '');
  };

  const commitEdit = () => {
    if (!editingCell) return;
    updateCell(editingCell.rowIndex, editingCell.columnId, editValue);
    setEditingCell(null);
  };

  const cancelEdit = () => {
    setEditingCell(null);
  };

  if (!isGridOpen) {
    return (
      <div className="bg-slate-50 border-t border-slate-200 px-3 py-1 flex items-center justify-between text-xs text-slate-600">
        <button
          onClick={toggleGridOpen}
          className="flex items-center space-x-1.5 font-medium hover:text-blue-600 transition"
        >
          <Table className="w-3.5 h-3.5" />
          <span>Show Data Grid ({dataset ? `${dataset.totalRows.toLocaleString()} records` : 'Empty'})</span>
          <ChevronUp className="w-3.5 h-3.5 ml-1" />
        </button>
      </div>
    );
  }

  return (
    <div
      style={{ height: `${gridHeightPx}px` }}
      onKeyDown={handleKeyDown}
      onPaste={handlePaste}
      tabIndex={0}
      className="bg-white border-t border-slate-200 flex flex-col select-none focus:outline-none"
    >
      {/* Top Action & Filtering Toolbar */}
      <div className="h-9 bg-slate-50 border-b border-slate-200 px-3 flex items-center justify-between text-xs">
        <div className="flex items-center space-x-3">
          <div className="flex items-center space-x-1.5 font-medium text-slate-700">
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
            <span>{dataset?.name || 'Data Grid'}</span>
            <span className="text-[11px] text-slate-400 font-normal">
              ({totalRows.toLocaleString()} {filterQuery ? `of ${dataset?.totalRows.toLocaleString()} records` : 'records'})
            </span>
          </div>

          {/* Quick Filter Box */}
          <div className="relative flex items-center">
            <Search className="w-3.5 h-3.5 absolute left-2 text-slate-400" />
            <input
              type="text"
              placeholder="Filter records..."
              value={filterQuery}
              onChange={(e) => setFilterQuery(e.target.value)}
              className="pl-7 pr-6 py-0.5 w-44 text-xs border border-slate-300 rounded bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
            {filterQuery && (
              <button
                onClick={clearFilter}
                className="absolute right-1.5 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center space-x-1.5">
          {!dataset && (
            <button
              onClick={() => createEmptyDataSet()}
              className="px-2 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded font-medium flex items-center space-x-1 transition"
            >
              <Plus className="w-3 h-3" />
              <span>Create Grid</span>
            </button>
          )}

          {dataset && (
            <>
              <button
                onClick={() => addRow()}
                title="Add new row"
                className="px-2 py-0.5 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 rounded flex items-center space-x-1 transition"
              >
                <Plus className="w-3 h-3 text-blue-600" />
                <span>Add Row</span>
              </button>

              <button
                onClick={() => setNewColPrompt(true)}
                title="Add column"
                className="px-2 py-0.5 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 rounded flex items-center space-x-1 transition"
              >
                <span>+ Col</span>
              </button>

              <button
                onClick={() => deleteRow(activeRowIndex)}
                title="Delete selected row"
                disabled={totalRows === 0}
                className="p-1 hover:bg-rose-50 text-slate-500 hover:text-rose-600 rounded border border-transparent hover:border-rose-200 transition disabled:opacity-30"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </>
          )}

          <div className="h-4 w-px bg-slate-300 mx-1" />

          <button
            onClick={toggleGridOpen}
            title="Collapse grid"
            className="p-1 hover:bg-slate-200 text-slate-600 rounded transition"
          >
            <ChevronDown className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Add Column Modal Prompt */}
      {newColPrompt && (
        <div className="bg-blue-50 border-b border-blue-200 px-3 py-1.5 flex items-center space-x-2 text-xs">
          <span className="font-medium text-blue-900">New Column:</span>
          <input
            type="text"
            autoFocus
            placeholder="Column Name"
            value={newColName}
            onChange={(e) => setNewColName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && newColName.trim()) {
                addColumn(newColName.trim());
                setNewColName('');
                setNewColPrompt(false);
              } else if (e.key === 'Escape') {
                setNewColPrompt(false);
              }
            }}
            className="px-2 py-0.5 text-xs border border-blue-300 rounded bg-white focus:outline-none"
          />
          <button
            onClick={() => {
              if (newColName.trim()) {
                addColumn(newColName.trim());
                setNewColName('');
                setNewColPrompt(false);
              }
            }}
            className="px-2 py-0.5 bg-blue-600 text-white rounded font-medium hover:bg-blue-700 transition"
          >
            Add
          </button>
          <button
            onClick={() => setNewColPrompt(false)}
            className="px-2 py-0.5 text-slate-600 hover:text-slate-800"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Virtualized Table Container */}
      <div
        ref={containerRef}
        onScroll={handleScroll}
        className="flex-1 overflow-auto relative font-sans text-xs"
      >
        {!dataset || dataset.columns.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-slate-400 space-y-2">
            <FileSpreadsheet className="w-8 h-8 text-slate-300" />
            <p>No spreadsheet data connected.</p>
            <button
              onClick={() => createEmptyDataSet()}
              className="px-3 py-1 bg-blue-600 text-white rounded text-xs hover:bg-blue-700 transition"
            >
              Start In-App Grid
            </button>
          </div>
        ) : (
          <div style={{ minWidth: 'max-content' }}>
            {/* Sticky Table Header */}
            <div className="sticky top-0 z-20 bg-slate-100 border-b border-slate-300 flex text-slate-700 font-semibold h-8 select-none">
              {/* Row Index Column Header */}
              <div className="w-12 flex-shrink-0 border-r border-slate-300 flex items-center justify-center text-slate-400 bg-slate-200/60 text-[11px]">
                #
              </div>

              {/* Data Columns Headers */}
              {dataset.columns.map((col) => {
                const isSorted = sortConfig?.columnId === col.id || sortConfig?.columnId === col.name;
                const isKey = dataset.keyField === col.name || dataset.keyColumnName === col.name;
                return (
                  <div
                    key={col.id}
                    style={{ width: `${col.width || 140}px` }}
                    className="flex-shrink-0 px-2.5 border-r border-slate-300 flex items-center justify-between group hover:bg-slate-200/80 cursor-pointer transition"
                    onClick={() => setSort(col.name)}
                  >
                    <span className="truncate flex items-center space-x-1" title={col.name}>
                      {isKey && <Key className="w-3 h-3 text-amber-500 inline" />}
                      <span>{col.displayName || col.name}</span>
                    </span>
                    <span className="text-slate-400 group-hover:text-slate-700 ml-1">
                      {isSorted ? (
                        sortConfig?.direction === 'asc' ? (
                          <ArrowUp className="w-3 h-3 text-blue-600" />
                        ) : (
                          <ArrowDown className="w-3 h-3 text-blue-600" />
                        )
                      ) : (
                        <ArrowUpDown className="w-3 h-3 opacity-0 group-hover:opacity-60" />
                      )}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Virtualized Body Canvas */}
            <div style={{ height: `${totalHeight}px`, position: 'relative' }}>
              <div
                style={{
                  transform: `translateY(${offsetY}px)`,
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  top: 0,
                }}
              >
                {visibleRowIndices.map((viewRowIdx) => {
                  const rawIdx = viewIndices[viewRowIdx];
                  const row = dataset.rows[rawIdx];
                  if (!row) return null;

                  const isSelected = viewRowIdx === activeRowIndex;

                  return (
                    <div
                      key={`row-${rawIdx}`}
                      onClick={() => setActiveRowIndex(viewRowIdx)}
                      style={{ height: `${ROW_HEIGHT}px` }}
                      className={`flex border-b border-slate-200 cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-blue-100/80 font-medium text-blue-950 border-l-4 border-l-blue-600'
                          : viewRowIdx % 2 === 0
                          ? 'bg-white hover:bg-slate-50'
                          : 'bg-slate-50/50 hover:bg-slate-100/60'
                      }`}
                    >
                      {/* Row Number Cell */}
                      <div className="w-12 flex-shrink-0 border-r border-slate-200 flex items-center justify-center text-[10px] text-slate-400 bg-slate-50 select-none">
                        {viewRowIdx + 1}
                      </div>

                      {/* Data Cells */}
                      {dataset.columns.map((col) => {
                        const cellVal = row[col.name];
                        const isEditing =
                          editingCell?.rowIndex === viewRowIdx && editingCell?.columnId === col.name;

                        return (
                          <div
                            key={col.id}
                            style={{ width: `${col.width || 140}px` }}
                            onDoubleClick={() => handleCellDoubleClick(viewRowIdx, col.name, cellVal as DataCellValue)}
                            className="flex-shrink-0 px-2.5 border-r border-slate-200 flex items-center truncate text-xs relative"
                          >
                            {isEditing ? (
                              <input
                                autoFocus
                                type="text"
                                value={editValue}
                                onChange={(e) => setEditValue(e.target.value)}
                                onBlur={commitEdit}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    commitEdit();
                                  } else if (e.key === 'Escape') {
                                    cancelEdit();
                                  } else if (e.key === 'Tab') {
                                    commitEdit();
                                  }
                                }}
                                className="absolute inset-0 px-2 bg-white border-2 border-blue-600 text-slate-900 outline-none z-10"
                              />
                            ) : (
                              <span className="truncate">
                                {cellVal !== null && cellVal !== undefined ? String(cellVal) : ''}
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
