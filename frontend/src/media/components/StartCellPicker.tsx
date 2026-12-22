/**
 * Interactive Partial-Sheet Start-Cell Picker Component
 * Visual, clickable sheet representation allowing operators to select the first unprinted cell.
 * Prevents wasting partially peeled multi-label sheets.
 */

import React, { useMemo } from 'react';
import { SheetMediaConfig, PartialSheetStartCell } from '../types';
import { RotateCcw, CheckCircle2, Ban } from 'lucide-react';

export interface StartCellPickerProps {
  sheetConfig: SheetMediaConfig;
  startCellIndex: number; // 0-based linear index
  onSelectStartCell: (cell: PartialSheetStartCell) => void;
  batchRecordCount?: number; // Optional batch count to preview fill range
  disabled?: boolean;
}

export const StartCellPicker: React.FC<StartCellPickerProps> = ({
  sheetConfig,
  startCellIndex,
  onSelectStartCell,
  batchRecordCount = 1,
  disabled = false,
}) => {
  const { rows, cols, sheet_width_mm, sheet_height_mm } = sheetConfig;
  const totalCells = Math.max(1, rows * cols);
  const safeStartIndex = Math.max(0, Math.min(startCellIndex, totalCells - 1));

  // Determine aspect ratio for SVG viewBox
  const viewBoxWidth = 300;
  const aspectRatio = (sheet_height_mm && sheet_width_mm) ? sheet_height_mm / sheet_width_mm : 1.414;
  const viewBoxHeight = Math.round(viewBoxWidth * aspectRatio);

  // SVG margins scaled to viewBox
  const scaleX = viewBoxWidth / (sheet_width_mm || 210);
  const scaleY = viewBoxHeight / (sheet_height_mm || 297);

  const leftMarginPx = (sheetConfig.margin_left_mm || 0) * scaleX;
  const topMarginPx = (sheetConfig.margin_top_mm || 0) * scaleY;
  const cellWidthPx = (sheetConfig.cell_width_mm || 50) * scaleX;
  const cellHeightPx = (sheetConfig.cell_height_mm || 25) * scaleY;
  const gapXPx = (sheetConfig.pitch_h_mm || 0) * scaleX;
  const gapYPx = (sheetConfig.pitch_v_mm || 0) * scaleY;

  // Grid cells computation
  const cells = useMemo(() => {
    const list = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const index = r * cols + c;
        const x = leftMarginPx + c * (cellWidthPx + gapXPx);
        const y = topMarginPx + r * (cellHeightPx + gapYPx);

        const isSkipped = index < safeStartIndex;
        const isStart = index === safeStartIndex;
        const isBatchFilled =
          index >= safeStartIndex && index < safeStartIndex + batchRecordCount;
        const batchSequenceNumber = isBatchFilled ? index - safeStartIndex + 1 : null;

        list.push({
          index,
          row: r,
          col: c,
          x,
          y,
          isSkipped,
          isStart,
          isBatchFilled,
          batchSequenceNumber,
        });
      }
    }
    return list;
  }, [
    rows,
    cols,
    leftMarginPx,
    topMarginPx,
    cellWidthPx,
    cellHeightPx,
    gapXPx,
    gapYPx,
    safeStartIndex,
    batchRecordCount,
  ]);

  const handleCellClick = (index: number, row: number, col: number) => {
    if (disabled) return;
    onSelectStartCell({ startCellIndex: index, row, col });
  };

  const remainingOnFirstSheet = totalCells - safeStartIndex;
  const sheetsNeeded = Math.ceil(
    Math.max(0, batchRecordCount - remainingOnFirstSheet) / totalCells + 1
  );

  const currentStartCell = cells[safeStartIndex] || { row: 0, col: 0 };

  return (
    <div className="flex flex-col space-y-3 bg-slate-50 p-4 rounded-lg border border-slate-200">
      <div className="flex items-center justify-between">
        <div>
          <h4 className="text-xs font-semibold text-slate-800 uppercase tracking-wide">
            Partial Sheet Start-Cell Picker
          </h4>
          <p className="text-[11px] text-slate-500">
            Click the first available label cell to avoid printing on peeled spots.
          </p>
        </div>
        <button
          type="button"
          onClick={() => handleCellClick(0, 0, 0)}
          disabled={disabled || safeStartIndex === 0}
          className="flex items-center space-x-1 text-xs px-2.5 py-1 bg-white border border-slate-300 rounded hover:bg-slate-100 disabled:opacity-40 transition text-slate-700 shadow-sm"
          title="Reset start to first cell (Row 1, Col 1)"
        >
          <RotateCcw className="w-3 h-3 text-slate-500" />
          <span>Reset (Cell 1)</span>
        </button>
      </div>

      {/* Interactive Sheet Preview */}
      <div className="flex justify-center p-2 bg-slate-200 rounded border border-slate-300 overflow-hidden">
        <svg
          viewBox={`0 0 ${viewBoxWidth} ${viewBoxHeight}`}
          className="w-full max-w-[260px] h-auto bg-white shadow-md rounded-sm select-none"
          style={{ maxHeight: '360px' }}
        >
          {/* Sheet Background Border */}
          <rect
            x={0}
            y={0}
            width={viewBoxWidth}
            height={viewBoxHeight}
            fill="#ffffff"
            stroke="#cbd5e1"
            strokeWidth={1}
          />

          {/* Label Cells */}
          {cells.map((cell) => {
            let fillColor = '#f8fafc'; // Default unprinted
            let strokeColor = '#94a3b8';
            let strokeWidth = 1;
            let strokeDasharray = undefined;

            if (cell.isSkipped) {
              fillColor = '#e2e8f0'; // Faded gray for skipped
              strokeColor = '#cbd5e1';
              strokeDasharray = '2,2';
            } else if (cell.isStart) {
              fillColor = '#dbeafe'; // Blue highlight for start cell
              strokeColor = '#2563eb';
              strokeWidth = 2;
            } else if (cell.isBatchFilled) {
              fillColor = '#ecfdf5'; // Soft green for batch targets
              strokeColor = '#10b981';
            }

            return (
              <g
                key={cell.index}
                onClick={() => handleCellClick(cell.index, cell.row, cell.col)}
                className={`cursor-pointer transition-all ${
                  disabled ? 'cursor-not-allowed opacity-60' : 'hover:opacity-80'
                }`}
              >
                {/* Cell Box */}
                <rect
                  x={cell.x}
                  y={cell.y}
                  width={cellWidthPx}
                  height={cellHeightPx}
                  rx={2}
                  ry={2}
                  fill={fillColor}
                  stroke={strokeColor}
                  strokeWidth={strokeWidth}
                  strokeDasharray={strokeDasharray}
                />

                {/* Status Indicator / Number */}
                {cell.isSkipped ? (
                  <text
                    x={cell.x + cellWidthPx / 2}
                    y={cell.y + cellHeightPx / 2 + 3}
                    textAnchor="middle"
                    fill="#94a3b8"
                    fontSize={Math.max(7, Math.min(10, cellHeightPx * 0.4))}
                    fontFamily="sans-serif"
                    fontWeight="bold"
                  >
                    ✕
                  </text>
                ) : cell.isStart ? (
                  <text
                    x={cell.x + cellWidthPx / 2}
                    y={cell.y + cellHeightPx / 2 + 3}
                    textAnchor="middle"
                    fill="#1d4ed8"
                    fontSize={Math.max(7, Math.min(11, cellHeightPx * 0.45))}
                    fontFamily="sans-serif"
                    fontWeight="bold"
                  >
                    START
                  </text>
                ) : cell.isBatchFilled ? (
                  <text
                    x={cell.x + cellWidthPx / 2}
                    y={cell.y + cellHeightPx / 2 + 3}
                    textAnchor="middle"
                    fill="#059669"
                    fontSize={Math.max(7, Math.min(9, cellHeightPx * 0.35))}
                    fontFamily="sans-serif"
                  >
                    #{cell.batchSequenceNumber}
                  </text>
                ) : (
                  <text
                    x={cell.x + cellWidthPx / 2}
                    y={cell.y + cellHeightPx / 2 + 3}
                    textAnchor="middle"
                    fill="#64748b"
                    fontSize={Math.max(6, Math.min(8, cellHeightPx * 0.3))}
                    fontFamily="sans-serif"
                  >
                    {cell.index + 1}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Status Summary Banner */}
      <div className="grid grid-cols-2 gap-2 text-[11px] pt-1">
        <div className="bg-white p-2 rounded border border-slate-200 flex flex-col">
          <span className="text-slate-400 font-medium">Starting Cell</span>
          <span className="text-slate-800 font-semibold">
            Row {currentStartCell.row + 1}, Col {currentStartCell.col + 1}
            <span className="text-slate-500 font-normal"> (Index {safeStartIndex + 1} of {totalCells})</span>
          </span>
        </div>
        <div className="bg-white p-2 rounded border border-slate-200 flex flex-col">
          <span className="text-slate-400 font-medium">Skipped Labels</span>
          <span className="text-amber-700 font-semibold flex items-center">
            {safeStartIndex > 0 ? (
              <>
                <Ban className="w-3 h-3 mr-1 text-amber-600 inline" />
                Skipping {safeStartIndex} {safeStartIndex === 1 ? 'label' : 'labels'}
              </>
            ) : (
              <>
                <CheckCircle2 className="w-3 h-3 mr-1 text-emerald-600 inline" />
                Fresh sheet (0 skipped)
              </>
            )}
          </span>
        </div>
      </div>

      {batchRecordCount > 1 && (
        <div className="text-[11px] text-slate-500 bg-blue-50/70 p-2 rounded border border-blue-100 flex items-center justify-between">
          <span>Batch of {batchRecordCount} records:</span>
          <span className="font-medium text-blue-900">
            {remainingOnFirstSheet >= batchRecordCount
              ? `All fit on 1 sheet (${remainingOnFirstSheet - batchRecordCount} remaining)`
              : `Spans ${sheetsNeeded} sheets (${remainingOnFirstSheet} on Sheet 1, then fresh sheets)`}
          </span>
        </div>
      )}
    </div>
  );
};
