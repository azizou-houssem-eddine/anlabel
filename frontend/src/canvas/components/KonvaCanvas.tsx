/**
 * Modern Konva Visual Canvas
 * Combines Rulers, Stage, Background, Content, and Selection Layers.
 * Supports smooth 60 FPS pan, focal zoom (10%-1000%), snap-to-grid, guidelines,
 * and cardinal rotation (0/90/180/270).
 */

import React, { useRef, useEffect, useState, useCallback } from 'react';
import { Stage, Layer, Rect, Line as KonvaLine, Group } from 'react-konva';
import Konva from 'konva';
import { useCanvasStore } from '../store/canvasStore';
import { mmToScreenPx } from '../coordinates';
import { HorizontalRuler, VerticalRuler, RulerCorner } from './RulerBar';
import { TextObject } from '../objects/TextObject';
import { TextBoxObject } from '../objects/TextBoxObject';
import { BarcodeObject } from '../objects/BarcodeObject';
import { ShapeObject } from '../objects/ShapeObject';
import { ImageObject } from '../objects/ImageObject';
import { RollBackgroundLayer } from './RollBackgroundLayer';
import { SheetBackgroundLayer } from './SheetBackgroundLayer';
import { LabelObject } from '../types';
import { hasBindings, resolveBindingText } from '../../data/formulas/bindingResolver';
import { ZoomIn, ZoomOut, Maximize2, Hand } from 'lucide-react';

export const KonvaCanvas: React.FC = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<Konva.Stage | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const [dimensions, setDimensions] = useState({ width: 800, height: 600 });
  const [isSpacePressed, setIsSpacePressed] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const [isHandToolActive, setIsHandToolActive] = useState(false);
  const [wheelMode, setWheelMode] = useState<'zoom' | 'pan'>('zoom');
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [localEditText, setLocalEditText] = useState<string>('');
  const lastPanPos = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const {
    template,
    viewport,
    setViewport,
    selectedIds,
    setSelectedIds,
    toggleSelectId,
    clearSelection,
    updateObject,
    showRulers,
    showGrid,
    snapToGrid,
    gridStepMm,
    mediaMode,
    rollViewMode,
    setRollViewMode,
    zoomIn,
    zoomOut,
    resetZoom,
    zoomToFit,
    sheetConfig,
    rollConfig,
    startCellIndex,
    previewRowData,
    previewRowIndex,
  } = useCanvasStore();

  // Resize observer to keep stage responsive
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const updateSize = () => {
      const rect = container.getBoundingClientRect();
      const rulerOffset = showRulers ? 24 : 0;
      setDimensions({
        width: Math.max(100, Math.floor(rect.width - rulerOffset)),
        height: Math.max(100, Math.floor(rect.height - rulerOffset)),
      });
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(container);

    return () => observer.disconnect();
  }, [showRulers]);

  // Spacebar pan listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !e.repeat && (e.target as HTMLElement).tagName !== 'INPUT' && (e.target as HTMLElement).tagName !== 'TEXTAREA') {
        setIsSpacePressed(true);
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setIsSpacePressed(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, []);

  // Focal Zoom and Natural Pan around pointer
  const handleWheel = useCallback(
    (e: Konva.KonvaEventObject<WheelEvent>) => {
      e.evt.preventDefault();
      const stage = stageRef.current;
      if (!stage) return;

      if (wheelMode === 'zoom' || e.evt.ctrlKey || e.evt.metaKey || e.evt.altKey) {
        const oldZoom = viewport.zoom;
        const pointer = stage.getPointerPosition();
        if (!pointer) return;

        const zoomFactor = e.evt.deltaY < 0 ? 1.15 : 1 / 1.15;
        const newZoom = Math.max(0.1, Math.min(10.0, +(oldZoom * zoomFactor).toFixed(2)));

        // Stationary point math: mouse cursor document point stays fixed
        const docPxX = (pointer.x - viewport.panX) / oldZoom;
        const docPxY = (pointer.y - viewport.panY) / oldZoom;

        const newPanX = Math.round(pointer.x - docPxX * newZoom);
        const newPanY = Math.round(pointer.y - docPxY * newZoom);

        setViewport({
          zoom: newZoom,
          panX: newPanX,
          panY: newPanY,
        });
      } else {
        // Natural 2D / 1D pan
        if (e.evt.shiftKey) {
          setViewport({
            panX: Math.round(viewport.panX - e.evt.deltaY),
          });
        } else {
          setViewport({
            panX: Math.round(viewport.panX - (e.evt.deltaX || 0)),
            panY: Math.round(viewport.panY - e.evt.deltaY),
          });
        }
      }
    },
    [viewport, setViewport, wheelMode]
  );

  // Mouse pan handlers
  const handleMouseDown = (e: Konva.KonvaEventObject<MouseEvent>) => {
    // Hand tool active, Middle click (1), Space + Left click, or clicking empty stage
    if (isHandToolActive || e.evt.button === 1 || isSpacePressed || e.target === stageRef.current) {
      setIsPanning(true);
      lastPanPos.current = { x: e.evt.clientX, y: e.evt.clientY };
    }
  };

  const handleMouseMove = (e: Konva.KonvaEventObject<MouseEvent>) => {
    if (!isPanning) return;
    const dx = e.evt.clientX - lastPanPos.current.x;
    const dy = e.evt.clientY - lastPanPos.current.y;
    lastPanPos.current = { x: e.evt.clientX, y: e.evt.clientY };

    setViewport({
      panX: viewport.panX + dx,
      panY: viewport.panY + dy,
    });
  };

  const handleMouseUp = () => {
    setIsPanning(false);
  };

  const handleStageClick = (e: Konva.KonvaEventObject<MouseEvent>) => {
    // Click on empty stage background deselects
    if (e.target === stageRef.current || e.target.name() === 'label-canvas-background') {
      clearSelection();
    }
  };

  // Label document dimensions in screen pixels (at 100% zoom)
  const labelWidthPx = mmToScreenPx(template.widthMm);
  const labelHeightPx = mmToScreenPx(template.heightMm);
  const labelMarginPx = mmToScreenPx(template.marginMm);

  // Sheet Mode offset calculation (aligns selected startCell to 0,0)
  const sheetOffsetX =
    mediaMode === 'sheet' && sheetConfig
      ? mmToScreenPx(
          (sheetConfig.margin_left_mm || 0) +
            (startCellIndex % sheetConfig.cols) *
              (sheetConfig.cell_width_mm + (sheetConfig.pitch_h_mm || 0))
        )
      : 0;
  const sheetOffsetY =
    mediaMode === 'sheet' && sheetConfig
      ? mmToScreenPx(
          (sheetConfig.margin_top_mm || 0) +
            Math.floor(startCellIndex / sheetConfig.cols) *
              (sheetConfig.cell_height_mm + (sheetConfig.pitch_v_mm || 0))
        )
      : 0;

  // Grid points calculation
  const gridStepPx = mmToScreenPx(gridStepMm);

  const handleObjectUpdate = (updated: LabelObject) => {
    if (snapToGrid) {
      const snappedX = Math.round(updated.xMm / gridStepMm) * gridStepMm;
      const snappedY = Math.round(updated.yMm / gridStepMm) * gridStepMm;
      updated = {
        ...updated,
        xMm: Number(snappedX.toFixed(2)),
        yMm: Number(snappedY.toFixed(2)),
      };
    }
    updateObject(updated.id, updated);
  };

  const handleObjectSelect = (id: string, shiftKey: boolean) => {
    if (shiftKey) {
      toggleSelectId(id);
    } else {
      setSelectedIds([id]);
    }
  };

  const handleStartTextEdit = useCallback((id: string) => {
    const obj = template.objects.find((o) => o.id === id);
    if (obj && (obj.type === 'Text' || obj.type === 'TextBox')) {
      setSelectedIds([id]);
      setEditingTextId(id);
      setLocalEditText(obj.text || '');
    }
  }, [template.objects, setSelectedIds]);

  const handleCommitTextEdit = useCallback(() => {
    if (editingTextId) {
      updateObject(editingTextId, { text: localEditText });
      setEditingTextId(null);
    }
  }, [editingTextId, localEditText, updateObject]);

  const handleCancelTextEdit = useCallback(() => {
    setEditingTextId(null);
  }, []);

  useEffect(() => {
    if (editingTextId && textareaRef.current) {
      textareaRef.current.focus();
      textareaRef.current.select();
    }
  }, [editingTextId]);

  const editingObj = editingTextId ? template.objects.find((o) => o.id === editingTextId) : null;
  const editingLeft = editingObj
    ? viewport.panX + mmToScreenPx(editingObj.xMm) * viewport.zoom
    : 0;
  const editingTop = editingObj
    ? viewport.panY + mmToScreenPx(editingObj.yMm) * viewport.zoom
    : 0;
  const editingWidth = editingObj
    ? Math.max(40, mmToScreenPx(editingObj.widthMm) * viewport.zoom)
    : 0;
  const editingHeight = editingObj
    ? Math.max(24, mmToScreenPx(editingObj.heightMm) * viewport.zoom)
    : 0;
  const editingFontSizePx = editingObj
    ? Math.max(9, (editingObj.style?.fontSizePt || 9) * (96 / 72) * viewport.zoom)
    : 12;

  return (
    <div ref={containerRef} className="flex-1 flex flex-col h-full bg-slate-200 overflow-hidden relative">
      {/* Top Ruler Bar */}
      {showRulers && (
        <div className="flex flex-row h-6 bg-slate-100 border-b border-slate-300 z-10 shrink-0">
          <RulerCorner />
          <HorizontalRuler viewport={viewport} width={dimensions.width} />
        </div>
      )}

      {/* Main Stage & Left Ruler Area */}
      <div className="flex-1 flex flex-row overflow-hidden relative">
        {showRulers && (
          <div className="w-6 bg-slate-100 border-r border-slate-300 shrink-0 z-10">
            <VerticalRuler viewport={viewport} height={dimensions.height} />
          </div>
        )}

        <div
          className={`flex-1 h-full overflow-hidden relative ${
            isPanning
              ? 'cursor-grabbing'
              : isHandToolActive || isSpacePressed
              ? 'cursor-grab'
              : 'cursor-default'
          }`}
        >
          <Stage
            ref={stageRef}
            width={dimensions.width}
            height={dimensions.height}
            onWheel={handleWheel}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onClick={handleStageClick}
          >
            {/* Background Layer: Label paper sheet, margins, and grid */}
            <Layer
              x={viewport.panX}
              y={viewport.panY}
              scaleX={viewport.zoom}
              scaleY={viewport.zoom}
            >
              {/* Roll Mode Background: only when user toggles roll_feed */}
              {mediaMode === 'roll' && rollViewMode === 'roll_feed' && (
                <RollBackgroundLayer
                  labelWidthPx={labelWidthPx}
                  labelHeightPx={labelHeightPx}
                  zoom={viewport.zoom}
                  rollConfig={rollConfig}
                  objects={template.objects}
                />
              )}

              {/* Sheet Mode Background: Full Sheet, Margins & Grid Outline */}
              {mediaMode === 'sheet' && sheetConfig && (
                <Group x={-sheetOffsetX} y={-sheetOffsetY}>
                  <SheetBackgroundLayer
                    sheetConfig={sheetConfig}
                    startCellIndex={startCellIndex}
                    zoom={viewport.zoom}
                  />
                </Group>
              )}

              {/* Paper Drop Shadow */}
              <Rect
                x={0}
                y={0}
                width={labelWidthPx}
                height={labelHeightPx}
                fill="#000000"
                opacity={0.08}
                offsetX={-4 / viewport.zoom}
                offsetY={-4 / viewport.zoom}
                cornerRadius={2}
                listening={false}
              />

              {/* White Physical Label Background */}
              <Rect
                name="label-canvas-background"
                x={0}
                y={0}
                width={labelWidthPx}
                height={labelHeightPx}
                fill="#FFFFFF"
                stroke="#CBD5E1"
                strokeWidth={1 / viewport.zoom}
                cornerRadius={2}
              />

              {/* Inner Margin Guideline */}
              {template.marginMm > 0 && (
                <Rect
                  x={labelMarginPx}
                  y={labelMarginPx}
                  width={Math.max(1, labelWidthPx - labelMarginPx * 2)}
                  height={Math.max(1, labelHeightPx - labelMarginPx * 2)}
                  stroke="#93C5FD"
                  strokeWidth={0.8 / viewport.zoom}
                  dash={[3 / viewport.zoom, 3 / viewport.zoom]}
                  listening={false}
                />
              )}

              {/* Dot Grid */}
              {showGrid && (
                <Group listening={false}>
                  {Array.from({ length: Math.ceil(labelWidthPx / gridStepPx) + 1 }).flatMap((_, i) =>
                    Array.from({ length: Math.ceil(labelHeightPx / gridStepPx) + 1 }).map((__, j) => {
                      const gx = i * gridStepPx;
                      const gy = j * gridStepPx;
                      if (gx > labelWidthPx || gy > labelHeightPx) return null;
                      return (
                        <Rect
                          key={`dot-${i}-${j}`}
                          x={gx - 0.5 / viewport.zoom}
                          y={gy - 0.5 / viewport.zoom}
                          width={1 / viewport.zoom}
                          height={1 / viewport.zoom}
                          fill="#94A3B8"
                          opacity={0.6}
                        />
                      );
                    })
                  )}
                </Group>
              )}

              {/* User Authoring Guides */}
              {template.guides.map((guide) => {
                if (guide.orientation === 'Horizontal') {
                  const y = mmToScreenPx(guide.positionMm);
                  return (
                    <KonvaLine
                      key={guide.id}
                      points={[-1000, y, labelWidthPx + 1000, y]}
                      stroke="#EC4899"
                      strokeWidth={1 / viewport.zoom}
                      dash={[4 / viewport.zoom, 4 / viewport.zoom]}
                      listening={false}
                    />
                  );
                } else {
                  const x = mmToScreenPx(guide.positionMm);
                  return (
                    <KonvaLine
                      key={guide.id}
                      points={[x, -1000, x, labelHeightPx + 1000]}
                      stroke="#EC4899"
                      strokeWidth={1 / viewport.zoom}
                      dash={[4 / viewport.zoom, 4 / viewport.zoom]}
                      listening={false}
                    />
                  );
                }
              })}
            </Layer>

            {/* Content Layer: All label objects sorted by zIndex */}
            <Layer
              x={viewport.panX}
              y={viewport.panY}
              scaleX={viewport.zoom}
              scaleY={viewport.zoom}
            >
              {[...template.objects]
                .sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0))
                .map((obj) => {
                  const isSelected = selectedIds.includes(obj.id);

                  let previewText: string | undefined = undefined;
                  if (previewRowData) {
                    const expr = obj.bindingExpression && obj.bindingExpression.trim().length > 0
                      ? obj.bindingExpression
                      : obj.text;
                    if (hasBindings(expr)) {
                      previewText = resolveBindingText(expr, previewRowData, previewRowIndex);
                    }
                  }

                  if (obj.type === 'Text') {
                    return (
                      <TextObject
                        key={obj.id}
                        item={obj}
                        isSelected={isSelected}
                        zoom={viewport.zoom}
                        previewText={previewText}
                        onUpdate={handleObjectUpdate}
                        onSelect={handleObjectSelect}
                        onDblClick={handleStartTextEdit}
                      />
                    );
                  }

                  if (obj.type === 'TextBox') {
                    return (
                      <TextBoxObject
                        key={obj.id}
                        item={obj}
                        isSelected={isSelected}
                        zoom={viewport.zoom}
                        previewText={previewText}
                        onUpdate={handleObjectUpdate}
                        onSelect={handleObjectSelect}
                        onDblClick={handleStartTextEdit}
                      />
                    );
                  }

                  if (
                    obj.type === 'BarcodeCode128' ||
                    obj.type === 'QRCode' ||
                    obj.type === 'DataMatrix'
                  ) {
                    return (
                      <BarcodeObject
                        key={obj.id}
                        object={obj}
                        dpi={template.dpi || 300}
                        isSelected={isSelected}
                        zoom={viewport.zoom}
                        resolvedData={previewText}
                        onUpdate={handleObjectUpdate}
                        onSelect={handleObjectSelect}
                      />
                    );
                  }

                  if (
                    obj.type === 'Rectangle' ||
                    obj.type === 'Ellipse' ||
                    obj.type === 'Line'
                  ) {
                    return (
                      <ShapeObject
                        key={obj.id}
                        object={obj}
                        isSelected={isSelected}
                        zoom={viewport.zoom}
                        onUpdate={handleObjectUpdate}
                        onSelect={handleObjectSelect}
                      />
                    );
                  }

                  if (obj.type === 'Image') {
                    return (
                      <ImageObject
                        key={obj.id}
                        object={obj}
                        isSelected={isSelected}
                        zoom={viewport.zoom}
                        onUpdate={handleObjectUpdate}
                        onSelect={handleObjectSelect}
                      />
                    );
                  }

                  return null;
                })}
            </Layer>
          </Stage>

          {/* In-place HTML textarea overlay for direct text editing */}
          {editingObj && (
            <textarea
              ref={textareaRef}
              value={localEditText}
              onChange={(e) => {
                setLocalEditText(e.target.value);
                updateObject(editingObj.id, { text: e.target.value });
              }}
              onBlur={handleCommitTextEdit}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.preventDefault();
                  handleCancelTextEdit();
                } else if (
                  e.key === 'Enter' &&
                  (editingObj.type === 'Text' ? !e.shiftKey : e.ctrlKey || e.metaKey)
                ) {
                  e.preventDefault();
                  handleCommitTextEdit();
                }
              }}
              style={{
                position: 'absolute',
                left: `${editingLeft}px`,
                top: `${editingTop}px`,
                width: `${editingWidth}px`,
                height: `${editingHeight}px`,
                transform: `rotate(${editingObj.rotation || 0}deg)`,
                transformOrigin: 'top left',
                fontFamily: editingObj.style?.fontFamily || 'Arial, sans-serif',
                fontSize: `${editingFontSizePx}px`,
                fontWeight: editingObj.style?.bold ? 'bold' : 'normal',
                fontStyle: editingObj.style?.italic ? 'italic' : 'normal',
                textDecoration: editingObj.style?.underline ? 'underline' : 'none',
                textAlign: (editingObj.style?.alignment?.toLowerCase() as any) || 'left',
                color: editingObj.style?.strokeColor || '#1F2937',
                padding: '2px 4px',
                margin: 0,
                backgroundColor: '#FFFFFF',
                border: '2px solid #2563EB',
                borderRadius: '3px',
                outline: 'none',
                resize: 'none',
                boxShadow: '0 4px 12px rgba(0, 0, 0, 0.25)',
                zIndex: 50,
                overflow: 'auto',
                boxSizing: 'border-box',
              }}
            />
          )}

          {/* Floating Canvas Navigation & Zoom HUD */}
          <div className="absolute bottom-3 right-3 z-30 flex items-center space-x-1.5 bg-white/95 backdrop-blur-xs border border-slate-300 rounded-lg shadow-md px-2 py-1 select-none text-xs text-slate-700">
            {/* View Mode Toggle: Label View vs Roll Feed */}
            {mediaMode === 'roll' && (
              <>
                <div className="flex items-center rounded-md bg-slate-100 p-0.5 border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setRollViewMode('label')}
                    className={`px-2 py-0.5 rounded text-[11px] font-medium transition ${
                      rollViewMode === 'label'
                        ? 'bg-white text-blue-700 shadow-xs font-semibold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                    title="Single Label View (Clean, focused design canvas)"
                  >
                    Label View
                  </button>
                  <button
                    type="button"
                    onClick={() => setRollViewMode('roll_feed')}
                    className={`px-2 py-0.5 rounded text-[11px] font-medium transition ${
                      rollViewMode === 'roll_feed'
                        ? 'bg-white text-blue-700 shadow-xs font-semibold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                    title="Roll Feed Preview (Show continuous roll and sequence repeat)"
                  >
                    Roll Feed
                  </button>
                </div>
                <div className="h-4 w-px bg-slate-200" />
              </>
            )}

            {/* Hand Pan Tool Toggle */}
            <button
              type="button"
              onClick={() => setIsHandToolActive(!isHandToolActive)}
              className={`p-1.5 rounded transition ${
                isHandToolActive ? 'bg-blue-100 text-blue-700' : 'hover:bg-slate-100 text-slate-600'
              }`}
              title={isHandToolActive ? 'Hand Pan Tool Active (Click to disable)' : 'Hand Tool (Drag to pan / Space+Drag)'}
            >
              <Hand className="w-3.5 h-3.5" />
            </button>

            {/* Wheel Action Mode Toggle */}
            <button
              type="button"
              onClick={() => setWheelMode(wheelMode === 'zoom' ? 'pan' : 'zoom')}
              className="px-1.5 py-0.5 text-[10px] rounded hover:bg-slate-100 text-slate-600 font-mono transition border border-slate-200 bg-slate-50"
              title={
                wheelMode === 'zoom'
                  ? 'Scroll Wheel: Zooms canvas (Click to switch to Pan/Scroll)'
                  : 'Scroll Wheel: Pans canvas (Hold Ctrl to Zoom)'
              }
            >
              {wheelMode === 'zoom' ? 'Wheel:Zoom' : 'Wheel:Pan'}
            </button>

            <div className="h-4 w-px bg-slate-200" />

            {/* Zoom Out */}
            <button
              type="button"
              onClick={() => zoomOut()}
              className="p-1 hover:bg-slate-100 rounded text-slate-600 transition"
              title="Zoom Out"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>

            {/* Zoom Level Reset */}
            <button
              type="button"
              onClick={() => resetZoom()}
              className="font-mono text-[11px] text-slate-700 px-1 hover:bg-slate-100 rounded text-center min-w-9"
              title="Reset Zoom to 100%"
            >
              {Math.round(viewport.zoom * 100)}%
            </button>

            {/* Zoom In */}
            <button
              type="button"
              onClick={() => zoomIn()}
              className="p-1 hover:bg-slate-100 rounded text-slate-600 transition"
              title="Zoom In"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>

            {/* Zoom to Fit */}
            <button
              type="button"
              onClick={() => zoomToFit(dimensions.width, dimensions.height)}
              className="p-1.5 hover:bg-slate-100 rounded text-slate-600 transition flex items-center space-x-1"
              title="Fit Label in Viewport (Center & Scale)"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span className="text-[10px] font-medium hidden sm:inline">Fit</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
