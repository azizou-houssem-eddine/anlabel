/**
 * Canvas Zustand State Store with Transactional Undo/Redo (50 Steps)
 * Supports multi-selection, zoom (10%-1000%), pan, snap-to-grid, guidelines,
 * and deterministic align & distribute operations.
 */

import { create } from 'zustand';
import { LabelTemplate, LabelObject, ViewportTransform } from '../types';
import { mmToScreenPx } from '../coordinates';
import { SheetMediaConfig, RollMediaConfig } from '../../media/types';
import { getDefaultRollConfig, normalizeRollConfig } from '../../media/rollPresets';

const MAX_HISTORY = 50;

export interface CanvasState {
  // Document State
  template: LabelTemplate;
  isDirty: boolean;

  // Viewport State
  viewport: ViewportTransform;

  // Selection & Active Tool
  selectedIds: string[];
  activeTool: 'select' | 'text' | 'textbox' | 'rect' | 'ellipse' | 'line' | 'barcode' | 'qrcode' | 'image';

  // Grid & Snapping
  snapToGrid: boolean;
  gridStepMm: number;
  snapToObjects: boolean;
  showRulers: boolean;
  showGrid: boolean;

  // History Stack
  past: LabelTemplate[];
  future: LabelTemplate[];
  activeGestureSnapshot: LabelTemplate | null;

  // Viewport Actions
  setViewport: (patch: Partial<ViewportTransform>) => void;
  zoomIn: () => void;
  zoomOut: () => void;
  resetZoom: () => void;
  zoomToFit: (containerWidth: number, containerHeight: number) => void;

  // Selection Actions
  setSelectedIds: (ids: string[]) => void;
  toggleSelectId: (id: string) => void;
  clearSelection: () => void;
  setActiveTool: (tool: CanvasState['activeTool']) => void;

  // Grid Actions
  setSnapToGrid: (val: boolean) => void;
  setGridStepMm: (step: number) => void;
  setSnapToObjects: (val: boolean) => void;
  setShowRulers: (val: boolean) => void;
  setShowGrid: (val: boolean) => void;

  // Transactional History Actions
  startGesture: () => void;
  commitGesture: () => void;
  cancelGesture: () => void;
  undo: () => void;
  redo: () => void;
  canUndo: () => boolean;
  canRedo: () => boolean;

  // Template & Object Mutations
  setTemplate: (template: LabelTemplate) => void;
  updateTemplateProperties: (patch: Partial<Omit<LabelTemplate, 'objects' | 'guides'>>) => void;
  addObject: (obj: LabelObject) => void;
  updateObject: (id: string, patch: Partial<LabelObject>) => void;
  updateObjects: (patches: { id: string; patch: Partial<LabelObject> }[]) => void;
  removeSelectedObjects: () => void;
  duplicateSelectedObjects: () => void;

  // Guides
  addGuide: (orientation: 'Horizontal' | 'Vertical', positionMm: number) => void;
  removeGuide: (id: string) => void;

  // Alignment & Distribution
  alignSelected: (alignment: 'Left' | 'HorizontalCenter' | 'Right' | 'Top' | 'VerticalCenter' | 'Bottom') => void;
  distributeSelected: (distribution: 'HorizontalCenters' | 'HorizontalGaps' | 'VerticalCenters' | 'VerticalGaps') => void;

  // Layer Ordering
  bringToFront: (ids?: string[]) => void;
  sendToBack: (ids?: string[]) => void;
  bringForward: (ids?: string[]) => void;
  sendBackward: (ids?: string[]) => void;

  // Media Geometry & Presets (Milestone 3)
  mediaMode: 'sheet' | 'roll';
  rollViewMode: 'label' | 'roll_feed';
  sheetConfig?: SheetMediaConfig;
  rollConfig: RollMediaConfig;
  startCellIndex: number;
  setMediaMode: (mode: 'sheet' | 'roll') => void;
  setRollViewMode: (mode: 'label' | 'roll_feed') => void;
  setSheetConfig: (config: SheetMediaConfig, startCellIndex?: number) => void;
  setRollConfig: (config: RollMediaConfig) => void;
  setStartCellIndex: (index: number) => void;
  updateRollDimensions: (
    widthMm: number,
    heightMm: number,
    gapMm?: number,
    containerWidth?: number,
    containerHeight?: number
  ) => void;

  // Milestone 4: Record Preview & Dynamic Data Binding
  previewRowIndex: number;
  previewRowData: Record<string, string | null> | null;
  setPreviewRow: (record: Record<string, string | null> | null, recordIndex?: number) => void;

  // Media Dialogs
  isRollDialogOpen: boolean;
  setRollDialogOpen: (open: boolean) => void;
  isSheetDialogOpen: boolean;
  setSheetDialogOpen: (open: boolean) => void;
}

export const useCanvasStore = create<CanvasState>((set, get) => ({
  template: {
    id: 'default-template',
    name: 'Standard Label',
    widthMm: 100,
    heightMm: 50,
    dpi: 300,
    gapMm: 2,
    marginMm: 1,
    orientation: 'Portrait',
    objects: [],
    guides: [],
    printerProfile: {},
    databaseConfig: {},
  },
  isDirty: false,
  viewport: { panX: 60, panY: 60, zoom: 1.0 },
  selectedIds: [],
  activeTool: 'select',
  snapToGrid: false,
  gridStepMm: 1.0,
  snapToObjects: true,
  showRulers: true,
  showGrid: true,
  past: [],
  future: [],
  activeGestureSnapshot: null,
  mediaMode: 'roll',
  rollViewMode: 'label',
  sheetConfig: undefined,
  rollConfig: getDefaultRollConfig(),
  startCellIndex: 0,
  previewRowIndex: 0,
  previewRowData: null,
  isRollDialogOpen: false,
  setRollDialogOpen: (open) => set({ isRollDialogOpen: open }),
  isSheetDialogOpen: false,
  setSheetDialogOpen: (open) => set({ isSheetDialogOpen: open }),
  setRollViewMode: (mode) => set({ rollViewMode: mode }),
  setPreviewRow: (record, recordIndex = 0) =>
    set({
      previewRowData: record,
      previewRowIndex: recordIndex,
    }),

  setViewport: (patch) =>
    set((state) => ({ viewport: { ...state.viewport, ...patch } })),

  zoomIn: () =>
    set((state) => ({
      viewport: {
        ...state.viewport,
        zoom: Math.min(10.0, +(state.viewport.zoom * 1.2).toFixed(2)),
      },
    })),

  zoomOut: () =>
    set((state) => ({
      viewport: {
        ...state.viewport,
        zoom: Math.max(0.1, +(state.viewport.zoom / 1.2).toFixed(2)),
      },
    })),

  resetZoom: () =>
    set((state) => ({ viewport: { ...state.viewport, zoom: 1.0 } })),

  zoomToFit: (w, h) => {
    const { template } = get();
    const labelW = mmToScreenPx(template.widthMm);
    const labelH = mmToScreenPx(template.heightMm);
    const fitScale = Math.min((w - 80) / labelW, (h - 80) / labelH, 2.0);
    const clamped = Math.max(0.2, Math.min(fitScale, 5.0));
    set({
      viewport: {
        zoom: +clamped.toFixed(2),
        panX: Math.round((w - labelW * clamped) / 2),
        panY: Math.round((h - labelH * clamped) / 2),
      },
    });
  },

  setSelectedIds: (ids) => set({ selectedIds: ids }),
  toggleSelectId: (id) =>
    set((state) => ({
      selectedIds: state.selectedIds.includes(id)
        ? state.selectedIds.filter((item) => item !== id)
        : [...state.selectedIds, id],
    })),
  clearSelection: () => set({ selectedIds: [] }),
  setActiveTool: (tool) => set({ activeTool: tool }),

  setSnapToGrid: (val) => set({ snapToGrid: val }),
  setGridStepMm: (step) => set({ gridStepMm: Math.max(0.1, step) }),
  setSnapToObjects: (val) => set({ snapToObjects: val }),
  setShowRulers: (val) => set({ showRulers: val }),
  setShowGrid: (val) => set({ showGrid: val }),

  startGesture: () => {
    const { template } = get();
    set({ activeGestureSnapshot: structuredClone(template) });
  },

  commitGesture: () => {
    const { activeGestureSnapshot, template, past } = get();
    if (!activeGestureSnapshot) return;

    if (JSON.stringify(activeGestureSnapshot) === JSON.stringify(template)) {
      set({ activeGestureSnapshot: null });
      return;
    }

    const nextPast = [...past.slice(-(MAX_HISTORY - 1)), activeGestureSnapshot];
    set({
      past: nextPast,
      future: [],
      activeGestureSnapshot: null,
      isDirty: true,
    });
  },

  cancelGesture: () => {
    const { activeGestureSnapshot } = get();
    if (activeGestureSnapshot) {
      set({ template: activeGestureSnapshot, activeGestureSnapshot: null });
    }
  },

  undo: () => {
    const { past, template, future } = get();
    if (past.length === 0) return;
    const previous = past[past.length - 1];
    set({
      past: past.slice(0, -1),
      future: [structuredClone(template), ...future],
      template: previous,
      selectedIds: [],
      isDirty: true,
    });
  },

  redo: () => {
    const { future, template, past } = get();
    if (future.length === 0) return;
    const next = future[0];
    set({
      past: [...past, structuredClone(template)],
      future: future.slice(1),
      template: next,
      selectedIds: [],
      isDirty: true,
    });
  },

  canUndo: () => get().past.length > 0,
  canRedo: () => get().future.length > 0,

  setTemplate: (template) => {
    let mode: 'sheet' | 'roll' = get().mediaMode;
    let sheetConfig = get().sheetConfig;
    const media = (template as any).media;
    if (media) {
      if (media.type === 'avery_sheet' || media.type === 'custom_sheet') {
        mode = 'sheet';
        sheetConfig = media;
      } else {
        mode = 'roll';
      }
    }
    set({
      template,
      mediaMode: mode,
      sheetConfig,
      past: [],
      future: [],
      selectedIds: [],
      isDirty: false,
    });
  },

  setMediaMode: (mode) => set({ mediaMode: mode }),

  setSheetConfig: (config, startCellIndex) => {
    const { template } = get();
    set({
      mediaMode: 'sheet',
      sheetConfig: config,
      startCellIndex: startCellIndex !== undefined ? startCellIndex : get().startCellIndex,
      template: {
        ...template,
        widthMm: config.cell_width_mm,
        heightMm: config.cell_height_mm,
        dpi: config.dpi || template.dpi,
        gapMm: config.pitch_v_mm,
        printerProfile: {
          ...template.printerProfile,
          sheetConfig: config,
        },
      },
      isDirty: true,
    });
  },

  setRollConfig: (config) => {
    const { template } = get();
    const normalized = normalizeRollConfig(config);
    set({
      mediaMode: 'roll',
      rollConfig: normalized,
      template: {
        ...template,
        widthMm: normalized.widthMm,
        heightMm: normalized.heightMm,
        dpi: normalized.headDpi || template.dpi,
        gapMm: normalized.mediaType === 'gap' ? (normalized.gapConfig?.gapHeightMm || 0) : 0,
        printerProfile: {
          ...template.printerProfile,
          mediaType:
            normalized.mediaType === 'black_mark'
              ? 'BlackMark'
              : normalized.mediaType === 'continuous'
              ? 'Continuous'
              : 'Gap',
          labelWidthMm: normalized.widthMm,
          labelHeightMm: normalized.heightMm,
          gapMm: normalized.gapConfig?.gapHeightMm || 0,
          dpi: normalized.headDpi,
        },
      },
      isDirty: true,
    });
  },

  setStartCellIndex: (index) => set({ startCellIndex: Math.max(0, index) }),

  updateRollDimensions: (widthMm, heightMm, gapMm, containerWidth, containerHeight) => {
    const safeW = Math.max(1, Math.round(widthMm * 100) / 100);
    const safeH = Math.max(1, Math.round(heightMm * 100) / 100);
    const safeGap =
      gapMm !== undefined
        ? Math.max(0, Math.round(gapMm * 100) / 100)
        : get().template.gapMm;

    set((state) => {
      const current = normalizeRollConfig(state.rollConfig);
      return {
        rollConfig: {
          ...current,
          widthMm: safeW,
          heightMm: safeH,
          linerWidthMm: Number((safeW + 4).toFixed(1)),
          gapConfig: { ...current.gapConfig, gapHeightMm: safeGap },
        },
        template: {
          ...state.template,
          widthMm: safeW,
          heightMm: safeH,
          gapMm: safeGap,
        },
        isDirty: true,
      };
    });

    if (containerWidth && containerHeight) {
      get().zoomToFit(containerWidth, containerHeight);
    }
  },

  updateTemplateProperties: (patch) => {
    const { template, past, rollConfig } = get();
    const snapshot = structuredClone(template);
    const newTemplate = { ...template, ...patch };

    const newW = patch.widthMm !== undefined ? patch.widthMm : rollConfig.widthMm;
    const newH = patch.heightMm !== undefined ? patch.heightMm : rollConfig.heightMm;
    const newGap = patch.gapMm !== undefined ? patch.gapMm : rollConfig.gapConfig.gapHeightMm;
    const newDpi = (patch.dpi as any) || rollConfig.headDpi;

    const newRollConfig = {
      ...rollConfig,
      widthMm: newW,
      heightMm: newH,
      linerWidthMm: Number((newW + 4).toFixed(1)),
      headDpi: newDpi,
      gapConfig: {
        ...rollConfig.gapConfig,
        gapHeightMm: newGap,
      },
    };

    set({
      past: [...past.slice(-(MAX_HISTORY - 1)), snapshot],
      future: [],
      template: newTemplate,
      rollConfig: newRollConfig,
      isDirty: true,
    });
  },

  addObject: (obj) => {
    const { template, past } = get();
    const snapshot = structuredClone(template);
    set({
      past: [...past.slice(-(MAX_HISTORY - 1)), snapshot],
      future: [],
      template: {
        ...template,
        objects: [...template.objects, obj],
      },
      selectedIds: [obj.id],
      isDirty: true,
    });
  },

  updateObject: (id, patch) =>
    set((state) => ({
      template: {
        ...state.template,
        objects: state.template.objects.map((obj) =>
          obj.id === id ? { ...obj, ...patch } : obj
        ),
      },
      isDirty: true,
    })),

  updateObjects: (patches) =>
    set((state) => {
      const patchMap = new Map(patches.map((p) => [p.id, p.patch]));
      return {
        template: {
          ...state.template,
          objects: state.template.objects.map((obj) =>
            patchMap.has(obj.id) ? { ...obj, ...patchMap.get(obj.id)! } : obj
          ),
        },
        isDirty: true,
      };
    }),

  removeSelectedObjects: () => {
    const { selectedIds, template, past } = get();
    if (selectedIds.length === 0) return;

    const snapshot = structuredClone(template);
    set({
      past: [...past.slice(-(MAX_HISTORY - 1)), snapshot],
      future: [],
      template: {
        ...template,
        objects: template.objects.filter((obj) => !selectedIds.includes(obj.id)),
      },
      selectedIds: [],
      isDirty: true,
    });
  },

  duplicateSelectedObjects: () => {
    const { selectedIds, template, past } = get();
    if (selectedIds.length === 0) return;

    const snapshot = structuredClone(template);
    const toDuplicate = template.objects.filter((obj) => selectedIds.includes(obj.id));
    const newObjects: LabelObject[] = toDuplicate.map((obj) => ({
      ...structuredClone(obj),
      id: crypto.randomUUID().replace(/-/g, ''),
      name: `${obj.name} (Copy)`,
      xMm: Number((obj.xMm + 2).toFixed(2)),
      yMm: Number((obj.yMm + 2).toFixed(2)),
    }));

    set({
      past: [...past.slice(-(MAX_HISTORY - 1)), snapshot],
      future: [],
      template: {
        ...template,
        objects: [...template.objects, ...newObjects],
      },
      selectedIds: newObjects.map((o) => o.id),
      isDirty: true,
    });
  },

  addGuide: (orientation, positionMm) =>
    set((state) => ({
      template: {
        ...state.template,
        guides: [
          ...state.template.guides,
          {
            id: crypto.randomUUID().replace(/-/g, ''),
            orientation,
            positionMm: Number(positionMm.toFixed(2)),
          },
        ],
      },
      isDirty: true,
    })),

  removeGuide: (id) =>
    set((state) => ({
      template: {
        ...state.template,
        guides: state.template.guides.filter((g) => g.id !== id),
      },
      isDirty: true,
    })),

  alignSelected: (alignment) => {
    const { selectedIds, template, past } = get();
    if (selectedIds.length <= 1) return;

    const selected = template.objects.filter((o) => selectedIds.includes(o.id));
    if (selected.length <= 1) return;

    const snapshot = structuredClone(template);

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    for (const obj of selected) {
      minX = Math.min(minX, obj.xMm);
      maxX = Math.max(maxX, obj.xMm + obj.widthMm);
      minY = Math.min(minY, obj.yMm);
      maxY = Math.max(maxY, obj.yMm + obj.heightMm);
    }

    const centerX = (minX + maxX) / 2;
    const centerY = (minY + maxY) / 2;

    const patches = selected.map((obj) => {
      let patch: Partial<LabelObject> = {};
      switch (alignment) {
        case 'Left':
          patch = { xMm: minX };
          break;
        case 'HorizontalCenter':
          patch = { xMm: Number((centerX - obj.widthMm / 2).toFixed(2)) };
          break;
        case 'Right':
          patch = { xMm: Number((maxX - obj.widthMm).toFixed(2)) };
          break;
        case 'Top':
          patch = { yMm: minY };
          break;
        case 'VerticalCenter':
          patch = { yMm: Number((centerY - obj.heightMm / 2).toFixed(2)) };
          break;
        case 'Bottom':
          patch = { yMm: Number((maxY - obj.heightMm).toFixed(2)) };
          break;
      }
      return { id: obj.id, patch };
    });

    const patchMap = new Map(patches.map((p) => [p.id, p.patch]));

    set({
      past: [...past.slice(-(MAX_HISTORY - 1)), snapshot],
      future: [],
      template: {
        ...template,
        objects: template.objects.map((obj) =>
          patchMap.has(obj.id) ? { ...obj, ...patchMap.get(obj.id)! } : obj
        ),
      },
      isDirty: true,
    });
  },

  distributeSelected: (distribution) => {
    const { selectedIds, template, past } = get();
    if (selectedIds.length <= 2) return;

    const selected = template.objects.filter((o) => selectedIds.includes(o.id));
    if (selected.length <= 2) return;

    const snapshot = structuredClone(template);
    const patches: { id: string; patch: Partial<LabelObject> }[] = [];

    if (distribution === 'HorizontalCenters' || distribution === 'HorizontalGaps') {
      const sorted = [...selected].sort((a, b) => a.xMm - b.xMm);
      if (distribution === 'HorizontalCenters') {
        const firstCenter = sorted[0].xMm + sorted[0].widthMm / 2;
        const lastCenter = sorted[sorted.length - 1].xMm + sorted[sorted.length - 1].widthMm / 2;
        const step = (lastCenter - firstCenter) / (sorted.length - 1);
        sorted.forEach((obj, idx) => {
          if (idx > 0 && idx < sorted.length - 1) {
            const targetCenter = firstCenter + step * idx;
            patches.push({ id: obj.id, patch: { xMm: Number((targetCenter - obj.widthMm / 2).toFixed(2)) } });
          }
        });
      } else {
        const totalW = sorted.reduce((sum, o) => sum + o.widthMm, 0);
        const span = (sorted[sorted.length - 1].xMm + sorted[sorted.length - 1].widthMm) - sorted[0].xMm;
        const totalGap = span - totalW;
        const gap = totalGap / (sorted.length - 1);
        let curX = sorted[0].xMm + sorted[0].widthMm + gap;
        for (let i = 1; i < sorted.length - 1; i++) {
          patches.push({ id: sorted[i].id, patch: { xMm: Number(curX.toFixed(2)) } });
          curX += sorted[i].widthMm + gap;
        }
      }
    } else if (distribution === 'VerticalCenters' || distribution === 'VerticalGaps') {
      const sorted = [...selected].sort((a, b) => a.yMm - b.yMm);
      if (distribution === 'VerticalCenters') {
        const firstCenter = sorted[0].yMm + sorted[0].heightMm / 2;
        const lastCenter = sorted[sorted.length - 1].yMm + sorted[sorted.length - 1].heightMm / 2;
        const step = (lastCenter - firstCenter) / (sorted.length - 1);
        sorted.forEach((obj, idx) => {
          if (idx > 0 && idx < sorted.length - 1) {
            const targetCenter = firstCenter + step * idx;
            patches.push({ id: obj.id, patch: { yMm: Number((targetCenter - obj.heightMm / 2).toFixed(2)) } });
          }
        });
      } else {
        const totalH = sorted.reduce((sum, o) => sum + o.heightMm, 0);
        const span = (sorted[sorted.length - 1].yMm + sorted[sorted.length - 1].heightMm) - sorted[0].yMm;
        const totalGap = span - totalH;
        const gap = totalGap / (sorted.length - 1);
        let curY = sorted[0].yMm + sorted[0].heightMm + gap;
        for (let i = 1; i < sorted.length - 1; i++) {
          patches.push({ id: sorted[i].id, patch: { yMm: Number(curY.toFixed(2)) } });
          curY += sorted[i].heightMm + gap;
        }
      }
    }

    if (patches.length > 0) {
      const patchMap = new Map(patches.map((p) => [p.id, p.patch]));
      set({
        past: [...past.slice(-(MAX_HISTORY - 1)), snapshot],
        future: [],
        template: {
          ...template,
          objects: template.objects.map((obj) =>
            patchMap.has(obj.id) ? { ...obj, ...patchMap.get(obj.id)! } : obj
          ),
        },
        isDirty: true,
      });
    }
  },

  bringToFront: (ids) => {
    const { selectedIds, template, past } = get();
    const targetIds = ids || selectedIds;
    if (targetIds.length === 0) return;

    const snapshot = structuredClone(template);
    const unselected = template.objects.filter((o) => !targetIds.includes(o.id));
    const selected = template.objects.filter((o) => targetIds.includes(o.id));
    const reordered = [...unselected, ...selected].map((obj, idx) => ({ ...obj, zIndex: idx }));

    set({
      past: [...past.slice(-(MAX_HISTORY - 1)), snapshot],
      future: [],
      template: {
        ...template,
        objects: reordered,
      },
      isDirty: true,
    });
  },

  sendToBack: (ids) => {
    const { selectedIds, template, past } = get();
    const targetIds = ids || selectedIds;
    if (targetIds.length === 0) return;

    const snapshot = structuredClone(template);
    const unselected = template.objects.filter((o) => !targetIds.includes(o.id));
    const selected = template.objects.filter((o) => targetIds.includes(o.id));
    const reordered = [...selected, ...unselected].map((obj, idx) => ({ ...obj, zIndex: idx }));

    set({
      past: [...past.slice(-(MAX_HISTORY - 1)), snapshot],
      future: [],
      template: {
        ...template,
        objects: reordered,
      },
      isDirty: true,
    });
  },

  bringForward: (ids) => {
    const { selectedIds, template, past } = get();
    const targetIds = ids || selectedIds;
    if (targetIds.length === 0) return;

    const snapshot = structuredClone(template);
    const objects = [...template.objects];

    // Traverse from top to bottom
    for (let i = objects.length - 2; i >= 0; i--) {
      if (targetIds.includes(objects[i].id) && !targetIds.includes(objects[i + 1].id)) {
        const temp = objects[i];
        objects[i] = objects[i + 1];
        objects[i + 1] = temp;
      }
    }

    const reordered = objects.map((obj, idx) => ({ ...obj, zIndex: idx }));

    set({
      past: [...past.slice(-(MAX_HISTORY - 1)), snapshot],
      future: [],
      template: {
        ...template,
        objects: reordered,
      },
      isDirty: true,
    });
  },

  sendBackward: (ids) => {
    const { selectedIds, template, past } = get();
    const targetIds = ids || selectedIds;
    if (targetIds.length === 0) return;

    const snapshot = structuredClone(template);
    const objects = [...template.objects];

    // Traverse from bottom to top
    for (let i = 1; i < objects.length; i++) {
      if (targetIds.includes(objects[i].id) && !targetIds.includes(objects[i - 1].id)) {
        const temp = objects[i];
        objects[i] = objects[i - 1];
        objects[i - 1] = temp;
      }
    }

    const reordered = objects.map((obj, idx) => ({ ...obj, zIndex: idx }));

    set({
      past: [...past.slice(-(MAX_HISTORY - 1)), snapshot],
      future: [],
      template: {
        ...template,
        objects: reordered,
      },
      isDirty: true,
    });
  },
}));
