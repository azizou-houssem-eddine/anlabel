/**
 * 8-Handle Selection Resize Adorner
 * Adheres strictly to AGENTS.md Invariant 6:
 * 10 DIP hit target with 5 DIP visible marker.
 * Normal pointer release commits resize gesture.
 */

import React from 'react';
import { Group, Rect } from 'react-konva';

export interface SelectionResizeHandlesProps {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation?: number;
  zoom?: number;
  onResize: (handle: string, deltaX: number, deltaY: number, deltaWidth: number, deltaHeight: number) => void;
  onResizeEnd: () => void;
}

const HIT_SIZE = 10;
const MARKER_SIZE = 5;
const PRIMARY_BLUE = '#007AFF';

export const SelectionResizeHandles: React.FC<SelectionResizeHandlesProps> = ({
  x,
  y,
  width,
  height,
  rotation = 0,
  zoom = 1,
  onResize,
  onResizeEnd,
}) => {
  const hitSize = HIT_SIZE / zoom;
  const markerSize = MARKER_SIZE / zoom;
  const halfHit = hitSize / 2;
  const halfMarker = markerSize / 2;
  const strokeWidth = 1.2 / zoom;
  const markerStrokeWidth = 1 / zoom;

  const anchors = [
    { id: 'top-left', cursor: 'nwse-resize', cx: 0, cy: 0 },
    { id: 'top', cursor: 'ns-resize', cx: width / 2, cy: 0 },
    { id: 'top-right', cursor: 'nesw-resize', cx: width, cy: 0 },
    { id: 'right', cursor: 'ew-resize', cx: width, cy: height / 2 },
    { id: 'bottom-right', cursor: 'nwse-resize', cx: width, cy: height },
    { id: 'bottom', cursor: 'ns-resize', cx: width / 2, cy: height },
    { id: 'bottom-left', cursor: 'nesw-resize', cx: 0, cy: height },
    { id: 'left', cursor: 'ew-resize', cx: 0, cy: height / 2 },
  ];

  return (
    <Group x={x} y={y} rotation={rotation}>
      {/* Outer Selection Frame Box */}
      <Rect
        x={0}
        y={0}
        width={width}
        height={height}
        stroke={PRIMARY_BLUE}
        strokeWidth={strokeWidth}
        dash={[]}
        listening={false}
      />

      {/* 8 Handles with 10 DIP Hit Target & 5 DIP Marker */}
      {anchors.map((anchor) => (
        <Group
          key={anchor.id}
          x={anchor.cx}
          y={anchor.cy}
          draggable
          onDragStart={(e) => {
            e.cancelBubble = true;
          }}
          onDragMove={(e) => {
            e.cancelBubble = true;
            const dx = e.target.x() - anchor.cx;
            const dy = e.target.y() - anchor.cy;
            // Reset handle position so deltas are incremental
            e.target.x(anchor.cx);
            e.target.y(anchor.cy);

            let deltaX = 0;
            let deltaY = 0;
            let deltaWidth = 0;
            let deltaHeight = 0;

            switch (anchor.id) {
              case 'top-left':
                deltaX = dx;
                deltaY = dy;
                deltaWidth = -dx;
                deltaHeight = -dy;
                break;
              case 'top':
                deltaY = dy;
                deltaHeight = -dy;
                break;
              case 'top-right':
                deltaY = dy;
                deltaWidth = dx;
                deltaHeight = -dy;
                break;
              case 'right':
                deltaWidth = dx;
                break;
              case 'bottom-right':
                deltaWidth = dx;
                deltaHeight = dy;
                break;
              case 'bottom':
                deltaHeight = dy;
                break;
              case 'bottom-left':
                deltaX = dx;
                deltaWidth = -dx;
                deltaHeight = dy;
                break;
              case 'left':
                deltaX = dx;
                deltaWidth = -dx;
                break;
            }
            onResize(anchor.id, deltaX, deltaY, deltaWidth, deltaHeight);
          }}
          onDragEnd={(e) => {
            e.cancelBubble = true;
            e.target.x(anchor.cx);
            e.target.y(anchor.cy);
            // Normal pointer release commits the resize gesture
            onResizeEnd();
          }}
        >
          {/* 10 DIP Hit Target (Transparent) */}
          <Rect
            x={-halfHit}
            y={-halfHit}
            width={hitSize}
            height={hitSize}
            fill="transparent"
            onMouseEnter={(e) => {
              const stage = e.target.getStage();
              if (stage) stage.container().style.cursor = anchor.cursor;
            }}
            onMouseLeave={(e) => {
              const stage = e.target.getStage();
              if (stage) stage.container().style.cursor = 'default';
            }}
          />
          {/* 5 DIP Visible Marker (White fill, 1px Blue stroke) */}
          <Rect
            x={-halfMarker}
            y={-halfMarker}
            width={markerSize}
            height={markerSize}
            fill="#FFFFFF"
            stroke={PRIMARY_BLUE}
            strokeWidth={markerStrokeWidth}
            listening={false}
          />
        </Group>
      ))}
    </Group>
  );
};
