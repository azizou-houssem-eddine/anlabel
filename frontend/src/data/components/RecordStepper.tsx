/**
 * Record Stepper Toolbar Widget
 * Real-time navigation through database records with instant canvas synchronization.
 * Controls: First (|◄), Previous (◄), Jump to Record, Next (►), Last (►|).
 */

import React, { useState, useEffect } from 'react';
import {
  ChevronsLeft,
  ChevronLeft,
  ChevronRight,
  ChevronsRight,
  Database,
  Filter,
} from 'lucide-react';
import { useDataStore } from '../store/dataStore';

export const RecordStepper: React.FC = () => {
  const {
    viewIndices,
    activeRowIndex,
    filterQuery,
    firstRecord,
    prevRecord,
    nextRecord,
    lastRecord,
    jumpToRecord,
  } = useDataStore();

  const totalRecords = viewIndices.length;
  const currentRecordNum = totalRecords > 0 ? activeRowIndex + 1 : 0;
  const [jumpInput, setJumpInput] = useState<string>(String(currentRecordNum));

  // Sync input with external selection changes
  useEffect(() => {
    setJumpInput(String(currentRecordNum));
  }, [currentRecordNum]);

  const handleJumpCommit = () => {
    const parsed = parseInt(jumpInput, 10);
    if (!isNaN(parsed) && parsed >= 1 && parsed <= totalRecords) {
      jumpToRecord(parsed);
    } else {
      setJumpInput(String(currentRecordNum));
    }
  };

  const isFirst = activeRowIndex <= 0;
  const isLast = activeRowIndex >= totalRecords - 1;
  const hasData = totalRecords > 0;

  return (
    <div className="flex items-center space-x-1 bg-slate-50 border border-slate-300 rounded px-1.5 py-0.5 text-xs select-none shadow-sm">
      <div className="flex items-center space-x-1 mr-1 text-slate-500 font-medium">
        <Database className="w-3.5 h-3.5 text-blue-600" />
        <span className="hidden sm:inline text-[11px]">Record:</span>
      </div>

      {/* First Record Button */}
      <button
        onClick={firstRecord}
        disabled={!hasData || isFirst}
        title="First record (Alt+Home)"
        className="p-1 rounded hover:bg-slate-200 text-slate-700 disabled:opacity-30 disabled:hover:bg-transparent transition"
      >
        <ChevronsLeft className="w-3.5 h-3.5" />
      </button>

      {/* Previous Record Button */}
      <button
        onClick={prevRecord}
        disabled={!hasData || isFirst}
        title="Previous record (Alt+Left)"
        className="p-1 rounded hover:bg-slate-200 text-slate-700 disabled:opacity-30 disabled:hover:bg-transparent transition"
      >
        <ChevronLeft className="w-3.5 h-3.5" />
      </button>

      {/* Direct Jump Input */}
      <div className="flex items-center space-x-1 px-0.5">
        <input
          type="text"
          value={jumpInput}
          disabled={!hasData}
          onChange={(e) => setJumpInput(e.target.value)}
          onBlur={handleJumpCommit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              handleJumpCommit();
            } else if (e.key === 'Escape') {
              setJumpInput(String(currentRecordNum));
            }
          }}
          className="w-12 text-center font-mono text-xs font-semibold border border-slate-300 rounded bg-white py-0.5 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:bg-slate-100 disabled:text-slate-400"
        />
        <span className="text-[11px] text-slate-500 font-medium whitespace-nowrap">
          of {totalRecords.toLocaleString()}
        </span>
      </div>

      {/* Next Record Button */}
      <button
        onClick={nextRecord}
        disabled={!hasData || isLast}
        title="Next record (Alt+Right)"
        className="p-1 rounded hover:bg-slate-200 text-slate-700 disabled:opacity-30 disabled:hover:bg-transparent transition"
      >
        <ChevronRight className="w-3.5 h-3.5" />
      </button>

      {/* Last Record Button */}
      <button
        onClick={lastRecord}
        disabled={!hasData || isLast}
        title="Last record (Alt+End)"
        className="p-1 rounded hover:bg-slate-200 text-slate-700 disabled:opacity-30 disabled:hover:bg-transparent transition"
      >
        <ChevronsRight className="w-3.5 h-3.5" />
      </button>

      {/* Filtered Indicator Badge */}
      {filterQuery && (
        <span
          className="ml-1 px-1.5 py-0.2 bg-amber-100 text-amber-800 rounded text-[10px] font-medium flex items-center space-x-0.5"
          title={`Filter active: "${filterQuery}"`}
        >
          <Filter className="w-2.5 h-2.5" />
          <span>Filtered</span>
        </span>
      )}
    </div>
  );
};
