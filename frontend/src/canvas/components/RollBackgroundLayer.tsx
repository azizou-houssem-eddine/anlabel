/**
 * Roll Mode Background Layer for Konva Visual Canvas
 * Renders continuous carrier liner web behind active and adjacent labels,
 * subtle ghosted adjacent labels (N-1, N+1) with gap delineators,
 * black mark indicators, continuous virtual cut lines, and feed direction badges.
 */

import React from 'react';
import { Rect, Line as KonvaLine, Text as KonvaText, Group } from 'react-konva';
import { mmToScreenPx } from '../coordinates';
import { RollMediaConfig } from '../../media/types';
import { LabelObject } from '../types';

export interface RollBackgroundLayerProps {
  labelWidthPx: number;
  labelHeightPx: number;
  zoom: number;
  rollConfig: RollMediaConfig;
  objects?: LabelObject[];
}

export const RollBackgroundLayer: React.FC<RollBackgroundLayerProps> = ({
  labelWidthPx,
  labelHeightPx,
  zoom,
  rollConfig,
  objects,
}) => {
  const gapHeightMm = rollConfig.mediaType === 'gap' ? (rollConfig.gapConfig?.gapHeightMm || 0) : 0;
  const gapPx = mmToScreenPx(gapHeightMm);
  const linerWidthMm = rollConfig.linerWidthMm || (rollConfig.widthMm + 4);
  const linerWidthPx = mmToScreenPx(linerWidthMm);
  const sideLinerPx = Math.max(0, (linerWidthPx - labelWidthPx) / 2);

  // Extends carrier web vertically across view
  const webStartY = -labelHeightPx * 2.2;
  const webHeight = labelHeightPx * 5.4;

  const stroke1Px = 1 / zoom;
  const stroke05Px = 0.5 / zoom;

  return (
    <Group listening={false}>
      {/* 1. Continuous Carrier Liner Web (Backing Paper / Glassine) */}
      <Rect
        x={-sideLinerPx}
        y={webStartY}
        width={linerWidthPx}
        height={webHeight}
        fill="#F8FAFC"
        stroke="#E2E8F0"
        strokeWidth={stroke1Px}
      />

      {/* Carrier Web Perforations / Marginal Guide Lines */}
      <KonvaLine
        points={[-sideLinerPx + 4 / zoom, webStartY, -sideLinerPx + 4 / zoom, webStartY + webHeight]}
        stroke="#CBD5E1"
        strokeWidth={stroke05Px}
        dash={[8 / zoom, 8 / zoom]}
      />
      <KonvaLine
        points={[
          labelWidthPx + sideLinerPx - 4 / zoom,
          webStartY,
          labelWidthPx + sideLinerPx - 4 / zoom,
          webStartY + webHeight,
        ]}
        stroke="#CBD5E1"
        strokeWidth={stroke05Px}
        dash={[8 / zoom, 8 / zoom]}
      />

      {/* 2. Preceding Ghost Label (Label N-1) */}
      <Group y={-(labelHeightPx + gapPx)} opacity={0.35}>
        <Rect
          x={0}
          y={0}
          width={labelWidthPx}
          height={labelHeightPx}
          fill="#FFFFFF"
          stroke="#94A3B8"
          strokeWidth={stroke1Px}
          dash={[4 / zoom, 4 / zoom]}
          cornerRadius={2}
        />
        <KonvaText
          x={10 / zoom}
          y={10 / zoom}
          text="[Label N-1]"
          fontSize={10 / zoom}
          fill="#94A3B8"
          fontFamily="system-ui, sans-serif"
        />
      </Group>

      {/* 3. Inter-Label Gap / Delineator Zone (Top Gap) */}
      {rollConfig.mediaType === 'gap' && gapPx > 0 && (
        <Group y={-gapPx}>
          <Rect
            x={0}
            y={0}
            width={labelWidthPx}
            height={gapPx}
            fill="#F1F5F9"
            stroke="#CBD5E1"
            strokeWidth={stroke05Px}
          />
          <KonvaLine
            points={[0, gapPx / 2, labelWidthPx, gapPx / 2]}
            stroke="#94A3B8"
            strokeWidth={stroke05Px}
            dash={[2 / zoom, 3 / zoom]}
          />
        </Group>
      )}

      {/* 4. Succeeding Ghost Label (Label N+1 - Sequence Repeat Preview) */}
      <Group y={labelHeightPx + gapPx} opacity={0.4}>
        <Rect
          x={0}
          y={0}
          width={labelWidthPx}
          height={labelHeightPx}
          fill="#FFFFFF"
          stroke="#94A3B8"
          strokeWidth={stroke1Px}
          dash={[4 / zoom, 4 / zoom]}
          cornerRadius={2}
        />
        <KonvaText
          x={10 / zoom}
          y={10 / zoom}
          text="[Label #2 - Sequence Repeat]"
          fontSize={10 / zoom}
          fill="#64748B"
          fontStyle="bold"
          fontFamily="system-ui, sans-serif"
        />

        {/* Ghosted repeat of label layout geometry for roll sequence preview */}
        {objects &&
          objects.map((obj) => (
            <Rect
              key={`repeat-${obj.id}`}
              x={mmToScreenPx(obj.xMm)}
              y={mmToScreenPx(obj.yMm)}
              width={mmToScreenPx(obj.widthMm)}
              height={mmToScreenPx(obj.heightMm)}
              stroke="#94A3B8"
              strokeWidth={0.8 / zoom}
              dash={[2 / zoom, 2 / zoom]}
              fill="#F1F5F9"
            />
          ))}
      </Group>

      {/* 5. Inter-Label Gap / Delineator Zone (Bottom Gap) */}
      {rollConfig.mediaType === 'gap' && gapPx > 0 && (
        <Group y={labelHeightPx}>
          <Rect
            x={0}
            y={0}
            width={labelWidthPx}
            height={gapPx}
            fill="#F1F5F9"
            stroke="#CBD5E1"
            strokeWidth={stroke05Px}
          />
          <KonvaLine
            points={[0, gapPx / 2, labelWidthPx, gapPx / 2]}
            stroke="#94A3B8"
            strokeWidth={stroke05Px}
            dash={[2 / zoom, 3 / zoom]}
          />
          <KonvaText
            x={10 / zoom}
            y={Math.max(2 / zoom, gapPx / 2 - 4 / zoom)}
            text={`Gap: ${gapHeightMm.toFixed(1)} mm`}
            fontSize={8 / zoom}
            fill="#94A3B8"
            fontFamily="monospace"
          />
        </Group>
      )}

      {/* 6. Black Mark Carrier Indicator */}
      {rollConfig.mediaType === 'black_mark' && (
        <Group y={labelHeightPx - mmToScreenPx(rollConfig.blackMarkConfig?.markHeightMm || 3)}>
          <Rect
            x={
              rollConfig.blackMarkConfig?.sensorPosition === 'left'
                ? 0
                : rollConfig.blackMarkConfig?.sensorPosition === 'right'
                ? labelWidthPx - mmToScreenPx(rollConfig.blackMarkConfig?.markWidthMm || rollConfig.widthMm)
                : (labelWidthPx - mmToScreenPx(rollConfig.blackMarkConfig?.markWidthMm || rollConfig.widthMm)) / 2
            }
            y={0}
            width={mmToScreenPx(rollConfig.blackMarkConfig?.markWidthMm || rollConfig.widthMm)}
            height={mmToScreenPx(rollConfig.blackMarkConfig?.markHeightMm || 3)}
            fill="#0F172A"
            opacity={0.85}
          />
        </Group>
      )}

      {/* 7. Continuous Roll Virtual Cut Line */}
      {rollConfig.mediaType === 'continuous' && (
        <Group y={labelHeightPx}>
          <KonvaLine
            points={[-sideLinerPx, 0, labelWidthPx + sideLinerPx, 0]}
            stroke="#0EA5E9"
            strokeWidth={1.5 / zoom}
            dash={[4 / zoom, 4 / zoom]}
          />
          <KonvaText
            x={10 / zoom}
            y={4 / zoom}
            text="-- Auto Cut Line --"
            fontSize={8 / zoom}
            fill="#0EA5E9"
            fontFamily="monospace"
          />
        </Group>
      )}

      {/* 8. Feed Direction Badge */}
      <Group x={-sideLinerPx} y={-30 / zoom}>
        <KonvaText
          text="↓ Feed Direction"
          fontSize={10 / zoom}
          fill="#64748B"
          fontFamily="system-ui, sans-serif"
          fontStyle="bold"
        />
      </Group>
    </Group>
  );
};
