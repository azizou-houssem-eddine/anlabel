/**
 * Shape Object Component (Rectangle, Ellipse, Line)
 * Parity with ANLAbel.Core.Geometry LineBoundsContract and WPF shapes.
 */

import React from 'react';
import { Group, Rect, Ellipse, Line } from 'react-konva';
import { LabelObject } from '../types';
import { mmToDip, dipToMm } from '../text/TextLayoutEngine';
import { SelectionResizeHandles } from '../adorners/SelectionResizeHandles';

interface ShapeObjectProps {
  object: LabelObject;
  isSelected?: boolean;
  zoom?: number;
  onUpdate: (updated: LabelObject) => void;
  onSelect?: (id: string, shiftKey: boolean) => void;
}

export const ShapeObject: React.FC<ShapeObjectProps> = ({
  object,
  isSelected = false,
  zoom = 1,
  onUpdate,
  onSelect,
}) => {
  const widthDip = mmToDip(object.widthMm);
  const heightDip = mmToDip(object.heightMm);
  const xDip = mmToDip(object.xMm);
  const yDip = mmToDip(object.yMm);

  const strokeWidth = mmToDip(object.style.borderThicknessMm || 0.2);
  const strokeColor = object.style.strokeColor || '#1F2937';
  const fillColor = object.style.fillStyle === 'None' ? undefined : (object.style.fillColor || '#FFFFFF');

  const dashPattern =
    object.style.outlineStyle === 'Dash'
      ? [8 / zoom, 4 / zoom]
      : object.style.outlineStyle === 'Dot'
      ? [2 / zoom, 4 / zoom]
      : undefined;

  const isStrokeOnly = object.style.outlineStyle !== 'None';

  const handleResize = (_handle: string, deltaX: number, deltaY: number, deltaWidth: number, deltaHeight: number) => {
    const deltaXMm = dipToMm(deltaX);
    const deltaYMm = dipToMm(deltaY);
    const deltaWidthMm = dipToMm(deltaWidth);
    const deltaHeightMm = dipToMm(deltaHeight);

    const minSizeMm = 1.0;
    const newX = object.xMm + deltaXMm;
    const newY = object.yMm + deltaYMm;
    const newWidth = Math.max(minSizeMm, object.widthMm + deltaWidthMm);
    const newHeight = Math.max(minSizeMm, object.heightMm + deltaHeightMm);

    onUpdate({
      ...object,
      xMm: Number(newX.toFixed(2)),
      yMm: Number(newY.toFixed(2)),
      widthMm: Number(newWidth.toFixed(2)),
      heightMm: Number(newHeight.toFixed(2)),
    });
  };

  const handleResizeEnd = () => {
    // Normal pointer release commits
  };

  if (object.type === 'Rectangle') {
    const cornerRadiusDip = mmToDip(object.style.cornerRadiusMm || 0);

    return (
      <Group
        id={object.id}
        x={xDip}
        y={yDip}
        rotation={object.rotation || 0}
        draggable={!object.isLocked}
        onDragMove={(e) => {
          e.cancelBubble = true;
        }}
        onDragEnd={(e) => {
          e.cancelBubble = true;
          const newXMm = Number(dipToMm(e.target.x()).toFixed(2));
          const newYMm = Number(dipToMm(e.target.y()).toFixed(2));
          onUpdate({
            ...object,
            xMm: newXMm,
            yMm: newYMm,
          });
        }}
        onClick={(e) => {
          onSelect?.(object.id, e.evt.shiftKey);
        }}
        onTap={() => {
          onSelect?.(object.id, false);
        }}
      >
        <Rect
          width={widthDip}
          height={heightDip}
          cornerRadius={cornerRadiusDip}
          fill={fillColor}
          stroke={isStrokeOnly ? strokeColor : undefined}
          strokeWidth={isStrokeOnly ? strokeWidth : 0}
          dash={dashPattern}
          strokeScaleEnabled={false}
        />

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
  }

  if (object.type === 'Ellipse') {
    const radiusX = widthDip / 2;
    const radiusY = heightDip / 2;

    return (
      <Group
        id={object.id}
        x={xDip}
        y={yDip}
        rotation={object.rotation || 0}
        draggable={!object.isLocked}
        onDragMove={(e) => {
          e.cancelBubble = true;
        }}
        onDragEnd={(e) => {
          e.cancelBubble = true;
          const newXMm = Number(dipToMm(e.target.x()).toFixed(2));
          const newYMm = Number(dipToMm(e.target.y()).toFixed(2));
          onUpdate({
            ...object,
            xMm: newXMm,
            yMm: newYMm,
          });
        }}
        onClick={(e) => {
          onSelect?.(object.id, e.evt.shiftKey);
        }}
        onTap={() => {
          onSelect?.(object.id, false);
        }}
      >
        <Ellipse
          x={radiusX}
          y={radiusY}
          radiusX={radiusX}
          radiusY={radiusY}
          fill={fillColor}
          stroke={isStrokeOnly ? strokeColor : undefined}
          strokeWidth={isStrokeOnly ? strokeWidth : 0}
          dash={dashPattern}
          strokeScaleEnabled={false}
        />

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
  }

  if (object.type === 'Line') {
    return (
      <Group
        id={object.id}
        x={xDip}
        y={yDip}
        rotation={object.rotation || 0}
        draggable={!object.isLocked}
        onDragMove={(e) => {
          e.cancelBubble = true;
        }}
        onDragEnd={(e) => {
          e.cancelBubble = true;
          const newXMm = Number(dipToMm(e.target.x()).toFixed(2));
          const newYMm = Number(dipToMm(e.target.y()).toFixed(2));
          onUpdate({
            ...object,
            xMm: newXMm,
            yMm: newYMm,
          });
        }}
        onClick={(e) => {
          onSelect?.(object.id, e.evt.shiftKey);
        }}
        onTap={() => {
          onSelect?.(object.id, false);
        }}
      >
        <Line
          points={[0, 0, widthDip, heightDip]}
          stroke={strokeColor}
          strokeWidth={Math.max(1, strokeWidth)}
          lineCap="square"
          dash={dashPattern}
          strokeScaleEnabled={false}
          hitStrokeWidth={Math.max(12, strokeWidth)}
        />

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
  }

  return null;
};
