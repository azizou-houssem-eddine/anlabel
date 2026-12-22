/**
 * Dynamic HTML5 Millimeter Rulers (Horizontal & Vertical)
 * Smooth 60 FPS rendering with adaptive subdivision ladder.
 */

import React, { useEffect, useRef } from 'react';
import { ViewportTransform } from '../types';
import { SCREEN_PX_PER_MM } from '../coordinates';

interface HorizontalRulerProps {
  viewport: ViewportTransform;
  width: number;
}

interface VerticalRulerProps {
  viewport: ViewportTransform;
  height: number;
}

export const HorizontalRuler: React.FC<HorizontalRulerProps> = ({ viewport, width }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = width * dpr;
    canvas.height = 24 * dpr;
    ctx.scale(dpr, dpr);

    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(0, 0, width, 24);

    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, 23.5);
    ctx.lineTo(width, 23.5);
    ctx.stroke();

    const D = SCREEN_PX_PER_MM * viewport.zoom;
    let majorStepMm = 10;
    let mediumStepMm = 5;
    let minorStepMm = 1;

    if (D >= 35) {
      majorStepMm = 1;
      mediumStepMm = 0.5;
      minorStepMm = 0.1;
    } else if (D >= 15) {
      majorStepMm = 5;
      mediumStepMm = 1;
      minorStepMm = 0.5;
    } else if (D >= 5) {
      majorStepMm = 10;
      mediumStepMm = 5;
      minorStepMm = 1;
    } else if (D >= 2) {
      majorStepMm = 10;
      mediumStepMm = 5;
      minorStepMm = 2;
    } else if (D >= 0.8) {
      majorStepMm = 50;
      mediumStepMm = 25;
      minorStepMm = 10;
    } else {
      majorStepMm = 100;
      mediumStepMm = 50;
      minorStepMm = 50;
    }

    const startMm = Math.floor((-viewport.panX / (SCREEN_PX_PER_MM * viewport.zoom)) / majorStepMm) * majorStepMm - majorStepMm;
    const endMm = Math.ceil(((width - viewport.panX) / (SCREEN_PX_PER_MM * viewport.zoom)) / majorStepMm) * majorStepMm + majorStepMm;

    ctx.fillStyle = '#64748B';
    ctx.font = '9px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';

    for (let mm = startMm; mm <= endMm; mm += minorStepMm) {
      const roundedMm = Math.round(mm * 100) / 100;
      const x = Math.round(roundedMm * SCREEN_PX_PER_MM * viewport.zoom + viewport.panX) + 0.5;
      if (x < 0 || x > width) continue;

      const isMajor = Math.abs(roundedMm % majorStepMm) < 0.001;
      const isMedium = !isMajor && Math.abs(roundedMm % mediumStepMm) < 0.001;

      ctx.beginPath();
      ctx.moveTo(x, 24);
      if (isMajor) {
        ctx.lineTo(x, 10);
        ctx.stroke();
        ctx.fillText(`${roundedMm}`, x + 2, 2);
      } else if (isMedium) {
        ctx.lineTo(x, 15);
        ctx.stroke();
      } else {
        ctx.lineTo(x, 19);
        ctx.stroke();
      }
    }
  }, [viewport, width]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: `${width}px`, height: '24px' }}
      className="block select-none"
    />
  );
};

export const VerticalRuler: React.FC<VerticalRulerProps> = ({ viewport, height }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = 24 * dpr;
    canvas.height = height * dpr;
    ctx.scale(dpr, dpr);

    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(0, 0, 24, height);

    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(23.5, 0);
    ctx.lineTo(23.5, height);
    ctx.stroke();

    const D = SCREEN_PX_PER_MM * viewport.zoom;
    let majorStepMm = 10;
    let mediumStepMm = 5;
    let minorStepMm = 1;

    if (D >= 35) {
      majorStepMm = 1;
      mediumStepMm = 0.5;
      minorStepMm = 0.1;
    } else if (D >= 15) {
      majorStepMm = 5;
      mediumStepMm = 1;
      minorStepMm = 0.5;
    } else if (D >= 5) {
      majorStepMm = 10;
      mediumStepMm = 5;
      minorStepMm = 1;
    } else if (D >= 2) {
      majorStepMm = 10;
      mediumStepMm = 5;
      minorStepMm = 2;
    } else if (D >= 0.8) {
      majorStepMm = 50;
      mediumStepMm = 25;
      minorStepMm = 10;
    } else {
      majorStepMm = 100;
      mediumStepMm = 50;
      minorStepMm = 50;
    }

    const startMm = Math.floor((-viewport.panY / (SCREEN_PX_PER_MM * viewport.zoom)) / majorStepMm) * majorStepMm - majorStepMm;
    const endMm = Math.ceil(((height - viewport.panY) / (SCREEN_PX_PER_MM * viewport.zoom)) / majorStepMm) * majorStepMm + majorStepMm;

    ctx.fillStyle = '#64748B';
    ctx.font = '8px sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';

    for (let mm = startMm; mm <= endMm; mm += minorStepMm) {
      const roundedMm = Math.round(mm * 100) / 100;
      const y = Math.round(roundedMm * SCREEN_PX_PER_MM * viewport.zoom + viewport.panY) + 0.5;
      if (y < 0 || y > height) continue;

      const isMajor = Math.abs(roundedMm % majorStepMm) < 0.001;
      const isMedium = !isMajor && Math.abs(roundedMm % mediumStepMm) < 0.001;

      ctx.beginPath();
      ctx.moveTo(24, y);
      if (isMajor) {
        ctx.lineTo(10, y);
        ctx.stroke();

        ctx.save();
        ctx.translate(8, y + 2);
        ctx.rotate(-Math.PI / 2);
        ctx.textAlign = 'right';
        ctx.fillText(`${roundedMm}`, 0, 0);
        ctx.restore();
      } else if (isMedium) {
        ctx.lineTo(15, y);
        ctx.stroke();
      } else {
        ctx.lineTo(19, y);
        ctx.stroke();
      }
    }
  }, [viewport, height]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: '24px', height: `${height}px` }}
      className="block select-none"
    />
  );
};

export const RulerCorner: React.FC = () => {
  return (
    <div className="w-6 h-6 bg-slate-200 border-r border-b border-slate-300 flex items-center justify-center text-[9px] text-slate-500 font-mono select-none">
      mm
    </div>
  );
};
