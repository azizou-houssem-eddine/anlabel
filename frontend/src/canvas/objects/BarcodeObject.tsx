/**
 * Barcode Object Component (Konva)
 * 1D and 2D Barcodes via bwip-js with deterministic HRI layout.
 */

import React, { useEffect, useState, useMemo } from 'react';
import { Group, Image as KonvaImage, Rect, Text as KonvaText } from 'react-konva';
import bwipjs from 'bwip-js';
import { LabelObject, BarcodeSymbology } from '../types';
import { BarcodeValidator } from '../barcodeValidator';
import { mmToDip, dipToMm } from '../text/TextLayoutEngine';
import { SelectionResizeHandles } from '../adorners/SelectionResizeHandles';

interface BarcodeObjectProps {
  object: LabelObject;
  dpi?: number;
  isSelected?: boolean;
  zoom?: number;
  resolvedData?: string;
  onUpdate: (updated: LabelObject) => void;
  onSelect?: (id: string, shiftKey: boolean) => void;
}

export const BarcodeObject: React.FC<BarcodeObjectProps> = ({
  object,
  dpi = 300,
  isSelected = false,
  zoom = 1,
  resolvedData,
  onUpdate,
  onSelect,
}) => {
  const widthDip = mmToDip(object.widthMm);
  const heightDip = mmToDip(object.heightMm);
  const xDip = mmToDip(object.xMm);
  const yDip = mmToDip(object.yMm);
  const data = resolvedData ?? object.text;

  const [barcodeImage, setBarcodeImage] = useState<HTMLImageElement | null>(null);

  // Validate symbology
  const validation = useMemo(() => {
    return BarcodeValidator.validate(object.barcodeSymbology, data, {
      profile: object.barcodeApplicationProfile,
      checkDigitPolicy: object.barcodeCheckDigitPolicy,
      showCheckDigit: object.barcodeHriShowCheckDigit,
    });
  }, [
    object.barcodeSymbology,
    data,
    object.barcodeApplicationProfile,
    object.barcodeCheckDigitPolicy,
    object.barcodeHriShowCheckDigit,
  ]);

  // HRI Layout calculation (BarcodeHriLayoutContract)
  const is2D = object.type === 'QRCode' || object.type === 'DataMatrix' || object.barcodeSymbology === 'QRCode' || object.barcodeSymbology === 'DataMatrix';
  const hriEnabled = !is2D && object.barcodeHriPlacement !== 'None';
  const hriFontSizeDip = (object.barcodeTextFontSizePt || 7) * (96 / 72);
  const gapDip = mmToDip(0.5);
  const verticalPaddingDip = mmToDip(0.2);
  const hriHeightDip = hriEnabled ? hriFontSizeDip + verticalPaddingDip * 2 : 0;
  const symbolHeightDip = hriEnabled ? Math.max(1, heightDip - gapDip - hriHeightDip) : heightDip;
  const hriY = object.barcodeHriPlacement === 'Above' ? 0 : symbolHeightDip + gapDip;
  const symbolY = object.barcodeHriPlacement === 'Above' ? hriHeightDip + gapDip : 0;

  // Render barcode to canvas bitmap using bwip-js
  useEffect(() => {
    if (!validation.isValid) {
      setBarcodeImage(null);
      return;
    }

    try {
      const canvas = document.createElement('canvas');
      const bcid = mapSymbologyToBwip(object.barcodeSymbology);

      const renderDpi = Math.max(150, dpi);
      bwipjs.toCanvas(canvas, {
        bcid,
        text: validation.normalizedData,
        scale: Math.max(1, Math.round(renderDpi / 100)),
        height: Math.max(4, Math.round((dipToMm(symbolHeightDip) / 25.4) * renderDpi * 0.1)),
        includetext: false, // HRI rendered via crisp KonvaText
        paddingleft: object.qrQuietZoneModules || 2,
        paddingright: object.qrQuietZoneModules || 2,
        paddingtop: object.qrQuietZoneModules || 2,
        paddingbottom: object.qrQuietZoneModules || 2,
        eclevel: object.qrErrorCorrection || 'M',
      } as any);

      const img = new window.Image();
      img.src = canvas.toDataURL();
      img.onload = () => setBarcodeImage(img);
    } catch (err) {
      console.warn('bwip-js rendering error:', err);
      setBarcodeImage(null);
    }
  }, [
    validation.isValid,
    validation.normalizedData,
    object.barcodeSymbology,
    symbolHeightDip,
    dpi,
    object.qrQuietZoneModules,
    object.qrErrorCorrection,
  ]);

  const handleResize = (_handle: string, deltaX: number, deltaY: number, deltaWidth: number, deltaHeight: number) => {
    const deltaXMm = dipToMm(deltaX);
    const deltaYMm = dipToMm(deltaY);
    let deltaWidthMm = dipToMm(deltaWidth);
    let deltaHeightMm = dipToMm(deltaHeight);

    // 2D Barcodes (QR, Data Matrix) maintain 1:1 aspect ratio
    if (is2D) {
      const maxDelta = Math.max(Math.abs(deltaWidthMm), Math.abs(deltaHeightMm));
      const sign = (deltaWidthMm + deltaHeightMm) >= 0 ? 1 : -1;
      deltaWidthMm = sign * maxDelta;
      deltaHeightMm = sign * maxDelta;
    }

    const minSizeMm = 2.0;
    const newX = itemBound(object.xMm + deltaXMm);
    const newY = itemBound(object.yMm + deltaYMm);
    const newWidth = Math.max(minSizeMm, itemBound(object.widthMm + deltaWidthMm));
    const newHeight = is2D ? newWidth : Math.max(minSizeMm, itemBound(object.heightMm + deltaHeightMm));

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
      {/* Background fill */}
      <Rect
        width={widthDip}
        height={heightDip}
        fill={object.style.fillStyle === 'Solid' ? (object.style.fillColor || '#FFFFFF') : undefined}
      />

      {/* Barcode Symbol */}
      {validation.isValid && barcodeImage ? (
        <KonvaImage
          image={barcodeImage}
          x={0}
          y={symbolY}
          width={widthDip}
          height={symbolHeightDip}
        />
      ) : (
        /* Error placeholder */
        <Group>
          <Rect
            x={0}
            y={0}
            width={widthDip}
            height={heightDip}
            stroke="#EF4444"
            strokeWidth={1}
            dash={[4, 4]}
          />
          <KonvaText
            x={2}
            y={heightDip / 2 - 8}
            width={widthDip - 4}
            text={validation.errorMessage || 'Invalid Barcode'}
            fontSize={10}
            fill="#EF4444"
            align="center"
          />
        </Group>
      )}

      {/* Human Readable Text (HRI) */}
      {hriEnabled && validation.isValid && (
        <KonvaText
          x={0}
          y={hriY}
          width={widthDip}
          height={hriHeightDip}
          text={validation.displayHriText}
          fontSize={hriFontSizeDip}
          fontFamily={object.style.fontFamily || 'Arial'}
          fill={object.style.strokeColor || '#000000'}
          align="center"
          verticalAlign="middle"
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

function itemBound(val: number): number {
  return Number.isFinite(val) ? val : 0;
}

function mapSymbologyToBwip(symbology: BarcodeSymbology): string {
  switch (symbology) {
    case 'Code128':
      return 'code128';
    case 'Ean13':
      return 'ean13';
    case 'UpcA':
      return 'upca';
    case 'Code39':
      return 'code39';
    case 'Code93':
      return 'code93';
    case 'QRCode':
      return 'qrcode';
    case 'DataMatrix':
      return 'datamatrix';
    case 'Pdf417':
      return 'pdf417';
    case 'ITF':
      return 'interleaved2of5';
    case 'Codabar':
      return 'rationalizedCodabar';
    default:
      return 'code128';
  }
}
