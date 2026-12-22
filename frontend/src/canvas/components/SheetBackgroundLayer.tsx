/**
 * Sheet Mode Background Layer for Konva Visual Canvas
 * Displays the complete physical paper sheet (Letter / A4), margins,
 * and N×M label grid with start-cell / skipped cell status indicators.
 */

import React, { useMemo } from 'react';
import { Rect, Text as KonvaText, Group } from 'react-konva';
import { mmToScreenPx } from '../coordinates';
import { SheetMediaConfig } from '../../media/types';

export interface SheetBackgroundLayerProps {
  sheetConfig: SheetMediaConfig;
  startCellIndex: number;
  zoom: number;
}

export const SheetBackgroundLayer: React.FC<SheetBackgroundLayerProps> = ({
  sheetConfig,
  startCellIndex,
  zoom,
}) => {
  const {
    rows,
    cols,
    sheet_width_mm,
    sheet_height_mm,
    cell_width_mm,
    cell_height_mm,
    margin_left_mm,
    margin_top_mm,
    pitch_h_mm,
    pitch_v_mm,
  } = sheetConfig;

  const sheetWidthPx = mmToScreenPx(sheet_width_mm || 215.9);
  const sheetHeightPx = mmToScreenPx(sheet_height_mm || 279.4);
  const cellWidthPx = mmToScreenPx(cell_width_mm);
  const cellHeightPx = mmToScreenPx(cell_height_mm);
  const marginLeftPx = mmToScreenPx(margin_left_mm || 0);
  const marginTopPx = mmToScreenPx(margin_top_mm || 0);
  const gapXPx = mmToScreenPx(pitch_h_mm || 0);
  const gapYPx = mmToScreenPx(pitch_v_mm || 0);

  const stroke1Px = 1 / zoom;
  const stroke05Px = 0.5 / zoom;

  // Compute all cells on the sheet
  const cells = useMemo(() => {
    const list = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const index = r * cols + c;
        const x = marginLeftPx + c * (cellWidthPx + gapXPx);
        const y = marginTopPx + r * (cellHeightPx + gapYPx);
        const isSkipped = index < startCellIndex;
        const isStart = index === startCellIndex;

        list.push({ index, row: r, col: c, x, y, isSkipped, isStart });
      }
    }
    return list;
  }, [
    rows,
    cols,
    marginLeftPx,
    marginTopPx,
    cellWidthPx,
    cellHeightPx,
    gapXPx,
    gapYPx,
    startCellIndex,
  ]);

  return (
    <Group listening={false}>
      {/* 1. Full Physical Sheet Backing (Letter / A4) */}
      <Rect
        x={0}
        y={0}
        width={sheetWidthPx}
        height={sheetHeightPx}
        fill="#FFFFFF"
        stroke="#CBD5E1"
        strokeWidth={stroke1Px}
        cornerRadius={2}
      />

      {/* 2. Sheet Boundary Margins Indicator */}
      <Rect
        x={marginLeftPx}
        y={marginTopPx}
        width={sheetWidthPx - marginLeftPx * 2}
        height={sheetHeightPx - marginTopPx * 2}
        stroke="#E2E8F0"
        strokeWidth={stroke05Px}
        dash={[4 / zoom, 4 / zoom]}
      />

      {/* Sheet Format Title Badge */}
      <Group x={12 / zoom} y={12 / zoom}>
        <KonvaText
          text={`${sheetConfig.sheet_preset || 'Sheet Media'} (${sheetConfig.sheet_standard || 'A4'} ${sheet_width_mm}×${sheet_height_mm}mm)`}
          fontSize={10 / zoom}
          fill="#94A3B8"
          fontFamily="system-ui, sans-serif"
          fontStyle="bold"
        />
      </Group>

      {/* 3. Render Label Grid Cells on Sheet */}
      {cells.map((cell) => {
        let cellStroke = '#CBD5E1';
        let cellFill = '#FFFFFF';
        let strokeDash: number[] | undefined = [3 / zoom, 3 / zoom];

        if (cell.isSkipped) {
          cellFill = '#F1F5F9';
          cellStroke = '#E2E8F0';
        } else if (cell.isStart) {
          cellFill = '#EFF6FF';
          cellStroke = '#3B82F6';
          strokeDash = undefined;
        }

        return (
          <Group key={cell.index} x={cell.x} y={cell.y}>
            <Rect
              x={0}
              y={0}
              width={cellWidthPx}
              height={cellHeightPx}
              fill={cellFill}
              stroke={cellStroke}
              strokeWidth={cell.isStart ? 1.5 / zoom : stroke05Px}
              dash={strokeDash}
              cornerRadius={2}
            />

            {/* Cell Index Label */}
            <KonvaText
              x={4 / zoom}
              y={4 / zoom}
              text={cell.isSkipped ? `✕ #${cell.index + 1}` : cell.isStart ? `START #${cell.index + 1}` : `#${cell.index + 1}`}
              fontSize={8 / zoom}
              fill={cell.isSkipped ? '#94A3B8' : cell.isStart ? '#2563EB' : '#64748B'}
              fontFamily="monospace"
              fontStyle={cell.isStart ? 'bold' : 'normal'}
            />
          </Group>
        );
      })}
    </Group>
  );
};
