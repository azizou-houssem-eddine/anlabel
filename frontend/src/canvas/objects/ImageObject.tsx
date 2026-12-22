/**
 * Image / Logo Object Component (Konva)
 * Base64 embedded image rendering with uniform aspect fit.
 */

import React, { useEffect, useState } from 'react';
import { Group, Image as KonvaImage, Rect, Text as KonvaText } from 'react-konva';
import { LabelObject } from '../types';
import { mmToDip, dipToMm } from '../text/TextLayoutEngine';
import { SelectionResizeHandles } from '../adorners/SelectionResizeHandles';

interface ImageObjectProps {
  object: LabelObject;
  isSelected?: boolean;
  zoom?: number;
  onUpdate: (updated: LabelObject) => void;
  onSelect?: (id: string, shiftKey: boolean) => void;
}

export const ImageObject: React.FC<ImageObjectProps> = ({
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

  const [imageElement, setImageElement] = useState<HTMLImageElement | null>(null);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    if (!object.imageDataBase64) {
      setImageElement(null);
      setLoadError(false);
      return;
    }

    const img = new window.Image();
    const isFullUri = object.imageDataBase64.startsWith('data:');
    img.src = isFullUri ? object.imageDataBase64 : `data:image/png;base64,${object.imageDataBase64}`;

    img.onload = () => {
      setImageElement(img);
      setLoadError(false);
    };

    img.onerror = () => {
      setImageElement(null);
      setLoadError(true);
    };
  }, [object.imageDataBase64]);

  // Uniform aspect fit (Stretch.Uniform)
  let drawX = 0;
  let drawY = 0;
  let drawWidth = widthDip;
  let drawHeight = heightDip;

  if (imageElement && imageElement.naturalWidth > 0 && imageElement.naturalHeight > 0) {
    const scale = Math.min(
      widthDip / imageElement.naturalWidth,
      heightDip / imageElement.naturalHeight
    );
    drawWidth = imageElement.naturalWidth * scale;
    drawHeight = imageElement.naturalHeight * scale;
    drawX = (widthDip - drawWidth) / 2;
    drawY = (heightDip - drawHeight) / 2;
  }

  const handleResize = (_handle: string, deltaX: number, deltaY: number, deltaWidth: number, deltaHeight: number) => {
    const deltaXMm = dipToMm(deltaX);
    const deltaYMm = dipToMm(deltaY);
    const deltaWidthMm = dipToMm(deltaWidth);
    const deltaHeightMm = dipToMm(deltaHeight);

    const minSizeMm = 2.0;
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
      {imageElement ? (
        <KonvaImage
          image={imageElement}
          x={drawX}
          y={drawY}
          width={drawWidth}
          height={drawHeight}
        />
      ) : (
        <Group>
          <Rect
            x={0}
            y={0}
            width={widthDip}
            height={heightDip}
            stroke="#9CA3AF"
            strokeWidth={1}
            dash={[4, 4]}
            fill="#F3F4F6"
          />
          <KonvaText
            x={2}
            y={heightDip / 2 - 7}
            width={widthDip - 4}
            text={loadError ? 'Image Load Error' : 'No Image'}
            fontSize={11}
            fill="#6B7280"
            align="center"
          />
        </Group>
      )}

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
