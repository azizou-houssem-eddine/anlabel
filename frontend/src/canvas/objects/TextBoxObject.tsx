/**
 * Bounded TextBox Object Component (Konva)
 * Frame-owned, word-wrapped inside authored frame, strictly clipped at frame bounds.
 * Strictly adheres to AGENTS.md Invariants 2, 3:
 * Content, binding values, and PreviewRow changes never mutate Width/Height.
 * Always clipped at authored frame in designer, preview, and print.
 */

import React, { useMemo } from 'react';
import { Group, Rect, Shape } from 'react-konva';
import { LabelObject } from '../types';
import {
  mmToDip,
  dipToMm,
  computeTextBoxLayout,
  getLeftPaddingDip,
  buildFontString,
} from '../text/TextLayoutEngine';
import { SelectionResizeHandles } from '../adorners/SelectionResizeHandles';

export interface TextBoxObjectProps {
  item: LabelObject;
  isSelected?: boolean;
  zoom?: number;
  previewText?: string;
  onUpdate: (updated: LabelObject) => void;
  onSelect?: (id: string, shiftKey: boolean) => void;
  onDblClick?: (id: string) => void;
}

export const TextBoxObject: React.FC<TextBoxObjectProps> = ({
  item,
  isSelected = false,
  zoom = 1,
  previewText,
  onUpdate,
  onSelect,
  onDblClick,
}) => {
  const displayText = previewText ?? item.text ?? '';
  const xDip = mmToDip(item.xMm);
  const yDip = mmToDip(item.yMm);
  const widthDip = mmToDip(item.widthMm);
  const heightDip = mmToDip(item.heightMm);

  // Compute bounded layout, wrapping, shrink-font, and overflow
  const { lines, metrics } = useMemo(() => {
    return computeTextBoxLayout(item, displayText, widthDip, heightDip);
  }, [item, displayText, widthDip, heightDip]);

  const originX = getLeftPaddingDip(item, true);

  const handleResize = (_handle: string, deltaX: number, deltaY: number, deltaWidth: number, deltaHeight: number) => {
    const deltaXMm = dipToMm(deltaX);
    const deltaYMm = dipToMm(deltaY);
    const deltaWidthMm = dipToMm(deltaWidth);
    const deltaHeightMm = dipToMm(deltaHeight);

    const minSizeMm = 1.0;
    const newX = item.xMm + deltaXMm;
    const newY = item.yMm + deltaYMm;
    const newWidth = Math.max(minSizeMm, item.widthMm + deltaWidthMm);
    const newHeight = Math.max(minSizeMm, item.heightMm + deltaHeightMm);

    // INVARIANT 2 & 3: Only explicit user resize changes Width/Height
    onUpdate({
      ...item,
      xMm: Number(newX.toFixed(2)),
      yMm: Number(newY.toFixed(2)),
      widthMm: Number(newWidth.toFixed(2)),
      heightMm: Number(newHeight.toFixed(2)),
    });
  };

  const handleResizeEnd = () => {
    // Pointer release commits resize
  };

  return (
    <Group
      id={item.id}
      x={xDip}
      y={yDip}
      rotation={item.rotation || 0}
      draggable={!item.isLocked}
      onDragMove={(e) => {
        e.cancelBubble = true;
      }}
      onDragEnd={(e) => {
        e.cancelBubble = true;
        const newXMm = Number(dipToMm(e.target.x()).toFixed(2));
        const newYMm = Number(dipToMm(e.target.y()).toFixed(2));
        onUpdate({
          ...item,
          xMm: newXMm,
          yMm: newYMm,
        });
      }}
      onClick={(e) => {
        onSelect?.(item.id, e.evt.shiftKey);
      }}
      onTap={() => {
        onSelect?.(item.id, false);
      }}
      onDblClick={(e) => {
        e.cancelBubble = true;
        onDblClick?.(item.id);
      }}
      onDblTap={(e) => {
        e.cancelBubble = true;
        onDblClick?.(item.id);
      }}
    >
      {/* Background and Border if configured */}
      {item.style.borderThicknessMm > 0 && item.style.outlineStyle !== 'None' && (
        <Rect
          x={0}
          y={0}
          width={widthDip}
          height={heightDip}
          stroke={item.style.strokeColor || '#FF1F2937'}
          strokeWidth={mmToDip(item.style.borderThicknessMm)}
          cornerRadius={mmToDip(item.style.cornerRadiusMm || 0)}
          fill={item.style.fillStyle === 'Solid' ? item.style.fillColor : undefined}
          listening={false}
        />
      )}

      {/* INVARIANT 2: Strict Clipping to authored frame across designer, preview, and print */}
      <Group
        clipX={0}
        clipY={0}
        clipWidth={widthDip}
        clipHeight={heightDip}
      >
        <Shape
          sceneFunc={(context, shape) => {
            const ctx = context._context as CanvasRenderingContext2D;
            ctx.save();

            const fontString = buildFontString(item.style, metrics.effectiveFontSizePt);
            ctx.font = fontString;
            ctx.fillStyle = item.style.strokeColor || '#FF1F2937';
            ctx.textBaseline = 'top';

            const scaledWidth = Math.abs(metrics.horizontalScale - 1.0) > 0.0001;
            if (scaledWidth) {
              const anchorX = originX + metrics.contentWidthDip * metrics.horizontalScaleAnchorFraction;
              ctx.translate(anchorX, metrics.verticalOffsetDip);
              ctx.scale(metrics.horizontalScale, 1.0);
              ctx.translate(-anchorX, -metrics.verticalOffsetDip);
            }

            for (let i = 0; i < lines.length; i++) {
              const line = lines[i];
              const lineY = metrics.verticalOffsetDip + i * metrics.lineHeightDip;
              let lineX = originX;
              if (item.style.alignment === 'Center') {
                ctx.textAlign = 'center';
                lineX = originX + metrics.contentWidthDip / 2;
              } else if (item.style.alignment === 'Right') {
                ctx.textAlign = 'right';
                lineX = originX + metrics.contentWidthDip;
              } else {
                ctx.textAlign = 'left';
              }

              ctx.fillText(line, lineX, lineY);

              if (item.style.underline) {
                const lineWidth = ctx.measureText(line).width;
                const underlineY = lineY + metrics.lineHeightDip * 0.9;
                let startX = lineX;
                if (item.style.alignment === 'Center') startX = lineX - lineWidth / 2;
                else if (item.style.alignment === 'Right') startX = lineX - lineWidth;
                ctx.beginPath();
                ctx.moveTo(startX, underlineY);
                ctx.lineTo(startX + lineWidth, underlineY);
                ctx.strokeStyle = item.style.strokeColor || '#FF1F2937';
                ctx.lineWidth = Math.max(1, metrics.lineHeightDip * 0.05);
                ctx.stroke();
              }
            }

            ctx.restore();
            context.fillStrokeShape(shape);
          }}
        />
      </Group>

      {/* Visual Diagnostic Error Frame when TextOverflow === Error and overflowing */}
      {metrics.isOverflowing && item.style.textOverflow === 'Error' && (
        <Rect
          x={0}
          y={0}
          width={widthDip}
          height={heightDip}
          stroke="#EF4444"
          strokeWidth={1.5 / zoom}
          dash={[4 / zoom, 2 / zoom]}
          listening={false}
        />
      )}

      {/* Selection Adorner */}
      {isSelected && (
        <SelectionResizeHandles
          x={0}
          y={0}
          width={widthDip}
          height={heightDip}
          zoom={zoom}
          onResize={handleResize}
          onResizeEnd={handleResizeEnd}
        />
      )}
    </Group>
  );
};
