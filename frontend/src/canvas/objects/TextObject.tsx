/**
 * Free Text Object Component (Konva)
 * Content-owned and free-flowing. Glyph compression on border-drag.
 * Strictly adheres to AGENTS.md Invariants 1, 9:
 * ShouldConstrainToBox stays false; no overflow Error solely because selection is tight.
 */

import React, { useMemo } from 'react';
import { Group, Shape } from 'react-konva';
import { LabelObject } from '../types';
import {
  mmToDip,
  dipToMm,
  computeTextLayout,
  getLeftPaddingDip,
  buildFontString,
} from '../text/TextLayoutEngine';
import { SelectionResizeHandles } from '../adorners/SelectionResizeHandles';

export interface TextObjectProps {
  item: LabelObject;
  isSelected?: boolean;
  zoom?: number;
  previewText?: string;
  onUpdate: (updated: LabelObject) => void;
  onSelect?: (id: string, shiftKey: boolean) => void;
  onDblClick?: (id: string) => void;
}

export const TextObject: React.FC<TextObjectProps> = ({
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

  // Compute layout & scales
  const { lines, metrics } = useMemo(() => {
    return computeTextLayout(item, displayText, widthDip, heightDip);
  }, [item, displayText, widthDip, heightDip]);

  const originX = getLeftPaddingDip(item, false);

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

    // INVARIANT 9: Free Text border-drag locks selection frame as FixedFrame
    // so AutoFit will not re-expand it when content changes.
    const textSizing = item.style.textSizing === 'AutoFit' ? 'FixedFrame' : item.style.textSizing;

    onUpdate({
      ...item,
      xMm: Number(newX.toFixed(2)),
      yMm: Number(newY.toFixed(2)),
      widthMm: Number(newWidth.toFixed(2)),
      heightMm: Number(newHeight.toFixed(2)),
      style: {
        ...item.style,
        textSizing,
      },
    });
  };

  const handleResizeEnd = () => {
    // Normal pointer release commits without rollbacks
  };

  return (
    <Group
      id={item.id}
      x={xDip}
      y={yDip}
      rotation={item.rotation || 0}
      draggable={!item.isLocked}
      onDragMove={(e) => {
        // Prevent event propagation so stage doesn't pan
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
      {/* Visual Clip Boundary so compressed ink does not paint outside selection handles */}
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

            const fontString = buildFontString(item.style);
            ctx.font = fontString;
            ctx.fillStyle = item.style.strokeColor || '#FF1F2937';
            ctx.textBaseline = 'top';

            const transformed =
              Math.abs(metrics.horizontalScale - 1.0) > 0.0001 ||
              Math.abs(metrics.verticalScale - 1.0) > 0.0001;

            if (transformed) {
              const anchorX = originX + metrics.contentWidthDip * metrics.horizontalScaleAnchorFraction;
              ctx.translate(anchorX, metrics.verticalOffsetDip);
              ctx.scale(metrics.horizontalScale, metrics.verticalScale);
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
