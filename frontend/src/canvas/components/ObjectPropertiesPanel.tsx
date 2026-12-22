/**
 * Object Properties Panel
 * Complete docked properties inspector with 100% parity to src/ANLAbel.App/MainWindow.xaml
 * Sections:
 * - Selected Object Header & Identity
 * - Tab 0: Label / Content & Style (Text, TextBox, Shape, Barcode, Image)
 * - Tab 1: Layout (X, Y, Width, Height, Line endpoints)
 * - Tab 2: Advanced (Cardinal Rotation, Align, Distribute, Layer Order, Lock, Visible)
 * - Document / Label Canvas Properties when no object is selected
 * Strictly conforms to AGENTS.md protected Text/TextBox contracts.
 */

import React, { useState } from 'react';
import {
  Type,
  SquareDashedBottomCode,
  Square,
  Circle,
  Slash,
  Barcode,
  QrCode,
  Image as ImageIcon,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  Bold,
  Italic,
  Underline,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Trash2,
  Copy,
  ArrowUp,
  ArrowDown,
  ChevronsUp,
  ChevronsDown,
  Info,
  Sliders,
} from 'lucide-react';
import { useCanvasStore } from '../store/canvasStore';
import {
  LabelObject,
  TextSizingMode,
  TextOverflowMode,
  TextAlignmentMode,
  TextVerticalAlignmentMode,
  TextDirectionMode,
  OutlineStyle,
  FillStyle,
  BarcodeSymbology,
  BarcodeHriPlacement,
  QrErrorCorrection,
} from '../types';

const FONT_FAMILIES = [
  'Arial',
  'Segoe UI',
  'Roboto',
  'Helvetica',
  'Courier New',
  'Times New Roman',
  'Consolas',
  'Tahoma',
  'Verdana',
  'Trebuchet MS',
  'Georgia',
  'Impact',
];

const FONT_SIZES_PT = [4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48, 72];

const BARCODE_SYMBOLOGIES: { value: BarcodeSymbology; label: string }[] = [
  { value: 'Code128', label: 'Code 128 (GS1 / Auto)' },
  { value: 'Code39', label: 'Code 39' },
  { value: 'Code93', label: 'Code 93' },
  { value: 'Ean13', label: 'EAN-13' },
  { value: 'Ean8', label: 'EAN-8' },
  { value: 'UpcA', label: 'UPC-A' },
  { value: 'UpcE', label: 'UPC-E' },
  { value: 'ITF', label: 'ITF (Interleaved 2 of 5)' },
  { value: 'Codabar', label: 'Codabar' },
  { value: 'QRCode', label: 'QR Code 2D' },
  { value: 'DataMatrix', label: 'Data Matrix 2D' },
  { value: 'Pdf417', label: 'PDF417' },
  { value: 'Aztec', label: 'Aztec Code' },
];

export const ObjectPropertiesPanel: React.FC = () => {
  const {
    template,
    selectedIds,
    updateObject,
    updateTemplateProperties,
    updateRollDimensions,
    removeSelectedObjects,
    duplicateSelectedObjects,
    alignSelected,
    distributeSelected,
    bringToFront,
    sendToBack,
    bringForward,
    sendBackward,
    showGrid,
    snapToGrid,
    gridStepMm,
    showRulers,
    setShowGrid,
    setSnapToGrid,
    setGridStepMm,
    setShowRulers,
    setRollDialogOpen,
  } = useCanvasStore();

  const [activeTab, setActiveTab] = useState<'content' | 'layout' | 'advanced'>('content');

  // Find currently selected object
  const selectedObject: LabelObject | undefined =
    selectedIds.length > 0
      ? template.objects.find((obj) => obj.id === selectedIds[0])
      : undefined;

  const handleUpdate = (patch: Partial<LabelObject>) => {
    if (!selectedObject) return;
    updateObject(selectedObject.id, patch);
  };

  const handleUpdateStyle = (stylePatch: Partial<LabelObject['style']>) => {
    if (!selectedObject) return;
    updateObject(selectedObject.id, {
      style: {
        ...selectedObject.style,
        ...stylePatch,
      },
    });
  };

  // If nothing is selected, render Document & Canvas Properties
  if (!selectedObject) {
    return (
      <div className="flex flex-col h-full bg-slate-50 border-l border-slate-200 overflow-y-auto text-xs text-slate-700 select-none">
        {/* Panel Header */}
        <div className="flex items-center justify-between px-3 py-2.5 bg-white border-b border-slate-200">
          <div className="flex items-center space-x-2">
            <span className="font-semibold text-slate-800">Object Properties</span>
            <span className="text-[10px] bg-blue-50 text-blue-700 border border-blue-200 px-1.5 py-0.2 rounded font-medium">
              Docked
            </span>
          </div>
        </div>

        {/* No Selection Banner */}
        <div className="p-3 m-3 bg-blue-50/70 border border-blue-200 rounded-lg">
          <div className="flex items-start space-x-2.5">
            <div className="p-1.5 bg-white border border-blue-200 rounded text-blue-600 shadow-sm shrink-0">
              <Info className="w-4 h-4" />
            </div>
            <div>
              <p className="font-semibold text-slate-800">No object selected</p>
              <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                Click an object on the canvas to inspect and edit its position, typography, borders, and content.
              </p>
            </div>
          </div>
        </div>

        {/* Label Canvas Document Settings */}
        <div className="px-3 pb-4 space-y-3">
          <div className="p-3 bg-white border border-slate-200 rounded-lg shadow-sm space-y-3">
            <div className="flex items-center justify-between pb-1 border-b border-slate-100">
              <h4 className="font-semibold text-slate-800 uppercase tracking-wider text-[10px]">
                Label Paper & Roll Dimensions
              </h4>
              <span className="text-[10px] font-mono text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded font-medium">
                {template.widthMm} × {template.heightMm} mm
              </span>
            </div>

            <div>
              <label className="text-[11px] text-slate-500 font-medium block mb-1">Label Name</label>
              <input
                type="text"
                value={template.name || ''}
                onChange={(e) => updateTemplateProperties({ name: e.target.value })}
                className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-xs focus:ring-1 focus:ring-blue-500 focus:outline-none"
              />
            </div>

            {/* Quick Orientation Toggle */}
            <div className="flex items-center justify-between bg-slate-50 p-1.5 rounded border border-slate-200">
              <span className="text-[11px] text-slate-600 font-medium">Orientation</span>
              <div className="flex space-x-1">
                <button
                  type="button"
                  onClick={() => {
                    if (template.widthMm > template.heightMm) {
                      updateRollDimensions(template.heightMm, template.widthMm);
                    }
                  }}
                  className={`px-2.5 py-0.5 rounded text-[11px] font-medium transition ${
                    template.widthMm <= template.heightMm
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  Portrait
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (template.widthMm <= template.heightMm) {
                      updateRollDimensions(template.heightMm, template.widthMm);
                    }
                  }}
                  className={`px-2.5 py-0.5 rounded text-[11px] font-medium transition ${
                    template.widthMm > template.heightMm
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  Landscape
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] text-slate-500 font-medium block mb-1">Width (mm)</label>
                <input
                  type="number"
                  step="0.5"
                  min="5"
                  max="500"
                  value={template.widthMm}
                  onChange={(e) => updateRollDimensions(parseFloat(e.target.value) || 10, template.heightMm)}
                  className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-xs font-mono font-medium focus:ring-1 focus:ring-blue-500 focus:outline-none"
                />
                <span className="text-[9.5px] text-slate-400 block mt-0.5">
                  {(template.widthMm / 25.4).toFixed(2)} inches
                </span>
              </div>
              <div>
                <label className="text-[11px] text-slate-500 font-medium block mb-1">Height (mm)</label>
                <input
                  type="number"
                  step="0.5"
                  min="5"
                  max="500"
                  value={template.heightMm}
                  onChange={(e) => updateRollDimensions(template.widthMm, parseFloat(e.target.value) || 10)}
                  className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-xs font-mono font-medium focus:ring-1 focus:ring-blue-500 focus:outline-none"
                />
                <span className="text-[9.5px] text-slate-400 block mt-0.5">
                  {(template.heightMm / 25.4).toFixed(2)} inches
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] text-slate-500 font-medium block mb-1">Die-Cut Gap (mm)</label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  max="30"
                  value={template.gapMm ?? 2}
                  onChange={(e) => updateRollDimensions(template.widthMm, template.heightMm, parseFloat(e.target.value) || 0)}
                  className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-xs font-mono focus:ring-1 focus:ring-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-500 font-medium block mb-1">Inner Margin (mm)</label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  max="50"
                  value={template.marginMm || 0}
                  onChange={(e) => updateTemplateProperties({ marginMm: parseFloat(e.target.value) || 0 })}
                  className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-xs font-mono focus:ring-1 focus:ring-blue-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="text-[11px] text-slate-500 font-medium block mb-1">Printhead Resolution (DPI)</label>
              <select
                value={template.dpi || 300}
                onChange={(e) => updateTemplateProperties({ dpi: parseInt(e.target.value, 10) || 300 })}
                className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-xs focus:ring-1 focus:ring-blue-500 focus:outline-none"
              >
                <option value={203}>203 DPI (8 dpmm — Standard Desktop)</option>
                <option value={300}>300 DPI (12 dpmm — High Density Industrial)</option>
                <option value={600}>600 DPI (24 dpmm — Ultra-Fine Precision)</option>
              </select>
            </div>

            <button
              onClick={() => setRollDialogOpen(true)}
              className="w-full py-1.5 px-3 bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-700 font-medium rounded text-xs flex items-center justify-center space-x-1.5 transition shadow-xs mt-2"
            >
              <Sliders className="w-3.5 h-3.5 text-blue-600" />
              <span>Configure Label Size & Roll...</span>
            </button>
          </div>

          {/* Grid & Ruler Controls */}
          <div className="p-3 bg-white border border-slate-200 rounded-lg shadow-sm space-y-2.5">
            <h4 className="font-semibold text-slate-800 uppercase tracking-wider text-[10px] pb-1 border-b border-slate-100">
              Designer Grid & Guides
            </h4>

            <label className="flex items-center space-x-2 cursor-pointer">
              <input
                type="checkbox"
                checked={showRulers}
                onChange={(e) => setShowRulers(e.target.checked)}
                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <span className="text-xs text-slate-700">Show Physical Rulers</span>
            </label>

            <label className="flex items-center space-x-2 cursor-pointer">
              <input
                type="checkbox"
                checked={showGrid}
                onChange={(e) => setShowGrid(e.target.checked)}
                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <span className="text-xs text-slate-700">Show Dot Alignment Grid</span>
            </label>

            <label className="flex items-center space-x-2 cursor-pointer">
              <input
                type="checkbox"
                checked={snapToGrid}
                onChange={(e) => setSnapToGrid(e.target.checked)}
                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <span className="text-xs text-slate-700">Snap to Grid</span>
            </label>

            <div className="pt-1">
              <label className="text-[11px] text-slate-500 font-medium block mb-1">Grid Step (mm)</label>
              <input
                type="number"
                step="0.5"
                min="0.5"
                max="20"
                value={gridStepMm}
                onChange={(e) => setGridStepMm(parseFloat(e.target.value) || 2)}
                className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-xs focus:ring-1 focus:ring-blue-500 focus:outline-none"
              />
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Get icon for selected object type
  const renderObjectIcon = () => {
    switch (selectedObject.type) {
      case 'Text':
        return <Type className="w-4 h-4 text-blue-600" />;
      case 'TextBox':
        return <SquareDashedBottomCode className="w-4 h-4 text-indigo-600" />;
      case 'Rectangle':
        return <Square className="w-4 h-4 text-emerald-600" />;
      case 'Ellipse':
        return <Circle className="w-4 h-4 text-purple-600" />;
      case 'Line':
        return <Slash className="w-4 h-4 text-amber-600" />;
      case 'BarcodeCode128':
        return <Barcode className="w-4 h-4 text-slate-800" />;
      case 'QRCode':
      case 'DataMatrix':
        return <QrCode className="w-4 h-4 text-slate-800" />;
      case 'Image':
        return <ImageIcon className="w-4 h-4 text-sky-600" />;
      default:
        return <Type className="w-4 h-4 text-slate-600" />;
    }
  };

  const isTextOrTextBox = selectedObject.type === 'Text' || selectedObject.type === 'TextBox';
  const isTextBox = selectedObject.type === 'TextBox';
  const isBarcode =
    selectedObject.type === 'BarcodeCode128' ||
    selectedObject.type === 'QRCode' ||
    selectedObject.type === 'DataMatrix';
  const isShape =
    selectedObject.type === 'Rectangle' ||
    selectedObject.type === 'Ellipse' ||
    selectedObject.type === 'Line';

  return (
    <div className="flex flex-col h-full bg-slate-50 border-l border-slate-200 overflow-hidden text-xs text-slate-700 select-none w-80 shrink-0">
      {/* Object Identity Card */}
      <div className="p-3 bg-white border-b border-slate-200 shrink-0 space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <div className="p-1.5 bg-slate-100 border border-slate-200 rounded shadow-xs">
              {renderObjectIcon()}
            </div>
            <div>
              <span className="font-semibold text-slate-900 block leading-tight">
                {selectedObject.type === 'Text'
                  ? 'Free Text'
                  : selectedObject.type === 'TextBox'
                  ? 'Bounded Text Box'
                  : selectedObject.type}
              </span>
              <span className="text-[10px] text-slate-400 font-mono">
                {selectedObject.id.slice(0, 8)}
              </span>
            </div>
          </div>

          <div className="flex items-center space-x-1">
            <button
              onClick={() => handleUpdate({ isVisible: !selectedObject.isVisible })}
              title={selectedObject.isVisible ? 'Hide Object' : 'Show Object'}
              className={`p-1.5 rounded transition ${
                selectedObject.isVisible
                  ? 'text-slate-600 hover:bg-slate-100'
                  : 'text-amber-600 bg-amber-50'
              }`}
            >
              {selectedObject.isVisible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            </button>
            <button
              onClick={() => handleUpdate({ isLocked: !selectedObject.isLocked })}
              title={selectedObject.isLocked ? 'Unlock Object' : 'Lock Object'}
              className={`p-1.5 rounded transition ${
                selectedObject.isLocked
                  ? 'text-red-600 bg-red-50'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {selectedObject.isLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
            </button>
            <button
              onClick={duplicateSelectedObjects}
              title="Duplicate (Ctrl+D)"
              className="p-1.5 text-slate-600 hover:bg-slate-100 rounded transition"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={removeSelectedObjects}
              title="Delete Object"
              className="p-1.5 text-red-500 hover:bg-red-50 rounded transition"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Editable Object Name */}
        <div>
          <input
            type="text"
            value={selectedObject.name || ''}
            onChange={(e) => handleUpdate({ name: e.target.value })}
            placeholder="Object Name"
            className="w-full px-2 py-0.5 bg-slate-50 border border-slate-200 rounded text-[11px] text-slate-700 focus:bg-white focus:ring-1 focus:ring-blue-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Mode Tabs: Label/Content | Layout | Advanced */}
      <div className="flex border-b border-slate-200 bg-white shrink-0">
        <button
          onClick={() => setActiveTab('content')}
          className={`flex-1 py-2 text-center font-medium text-xs transition border-b-2 ${
            activeTab === 'content'
              ? 'border-blue-600 text-blue-600 bg-blue-50/30'
              : 'border-transparent text-slate-500 hover:text-slate-700 hover:bg-slate-50'
          }`}
        >
          Style & Content
        </button>
        <button
          onClick={() => setActiveTab('layout')}
          className={`flex-1 py-2 text-center font-medium text-xs transition border-b-2 ${
            activeTab === 'layout'
              ? 'border-blue-600 text-blue-600 bg-blue-50/30'
              : 'border-transparent text-slate-500 hover:text-slate-700 hover:bg-slate-50'
          }`}
        >
          Layout
        </button>
        <button
          onClick={() => setActiveTab('advanced')}
          className={`flex-1 py-2 text-center font-medium text-xs transition border-b-2 ${
            activeTab === 'advanced'
              ? 'border-blue-600 text-blue-600 bg-blue-50/30'
              : 'border-transparent text-slate-500 hover:text-slate-700 hover:bg-slate-50'
          }`}
        >
          Advanced
        </button>
      </div>

      {/* Tab Panels */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {/* ==================== TAB 0: CONTENT & STYLE ==================== */}
        {activeTab === 'content' && (
          <>
            {/* TEXT & TEXTBOX: Content & Typography */}
            {isTextOrTextBox && (
              <>
                {/* Content Input Card */}
                <div className="p-3 bg-white border border-slate-200 rounded-lg shadow-sm space-y-2">
                  <div className="flex items-center justify-between pb-1 border-b border-slate-100">
                    <span className="font-semibold text-slate-800 uppercase tracking-wider text-[10px]">
                      Text Content
                    </span>
                    <span className="text-[10px] text-slate-400">
                      Double-click on canvas to type inline
                    </span>
                  </div>

                  <div>
                    <label className="text-[11px] text-slate-500 font-medium block mb-1">
                      Static Text
                    </label>
                    <textarea
                      rows={isTextBox ? 3 : 2}
                      value={selectedObject.text || ''}
                      onChange={(e) => handleUpdate({ text: e.target.value })}
                      placeholder="Type text here..."
                      className="w-full px-2 py-1.5 bg-slate-50 border border-slate-300 rounded text-xs text-slate-900 focus:bg-white focus:ring-1 focus:ring-blue-500 focus:outline-none resize-none font-sans"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] text-slate-500 font-medium block mb-1">
                      Data Binding / Expression
                    </label>
                    <input
                      type="text"
                      value={selectedObject.bindingExpression || ''}
                      onChange={(e) => handleUpdate({ bindingExpression: e.target.value })}
                      placeholder="e.g. {PART_NO} or {QTY} kg"
                      className="w-full px-2 py-1 bg-slate-50 border border-slate-300 rounded text-xs font-mono text-slate-800 focus:bg-white focus:ring-1 focus:ring-blue-500 focus:outline-none"
                    />
                  </div>
                </div>

                {/* Typography Card */}
                <div className="p-3 bg-white border border-slate-200 rounded-lg shadow-sm space-y-3">
                  <div className="flex items-center justify-between pb-1 border-b border-slate-100">
                    <span className="font-semibold text-slate-800 uppercase tracking-wider text-[10px]">
                      Typography
                    </span>
                  </div>

                  {/* Font Family & Size */}
                  <div className="space-y-2">
                    <div>
                      <label className="text-[11px] text-slate-500 font-medium block mb-1">Font Family</label>
                      <select
                        value={selectedObject.style.fontFamily || 'Arial'}
                        onChange={(e) => handleUpdateStyle({ fontFamily: e.target.value })}
                        className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-xs focus:ring-1 focus:ring-blue-500 focus:outline-none"
                      >
                        {FONT_FAMILIES.map((font) => (
                          <option key={font} value={font} style={{ fontFamily: font }}>
                            {font}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[11px] text-slate-500 font-medium block mb-1">Font Size (pt)</label>
                        <div className="flex space-x-1">
                          <input
                            type="number"
                            step="0.5"
                            min="2"
                            max="144"
                            value={selectedObject.style.fontSizePt || 9}
                            onChange={(e) =>
                              handleUpdateStyle({ fontSizePt: parseFloat(e.target.value) || 9 })
                            }
                            className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-xs focus:ring-1 focus:ring-blue-500 focus:outline-none"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="text-[11px] text-slate-500 font-medium block mb-1">Quick Sizes</label>
                        <select
                          value={selectedObject.style.fontSizePt || 9}
                          onChange={(e) =>
                            handleUpdateStyle({ fontSizePt: parseFloat(e.target.value) || 9 })
                          }
                          className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-xs focus:ring-1 focus:ring-blue-500 focus:outline-none"
                        >
                          {FONT_SIZES_PT.map((pt) => (
                            <option key={pt} value={pt}>
                              {pt} pt
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* Style Toggles: Bold / Italic / Underline */}
                  <div>
                    <label className="text-[11px] text-slate-500 font-medium block mb-1">Style</label>
                    <div className="flex rounded-md border border-slate-300 overflow-hidden divide-x divide-slate-300 w-fit">
                      <button
                        onClick={() => handleUpdateStyle({ bold: !selectedObject.style.bold })}
                        className={`px-3 py-1.5 transition ${
                          selectedObject.style.bold
                            ? 'bg-blue-600 text-white font-bold'
                            : 'bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                        title="Bold"
                      >
                        <Bold className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleUpdateStyle({ italic: !selectedObject.style.italic })}
                        className={`px-3 py-1.5 transition ${
                          selectedObject.style.italic
                            ? 'bg-blue-600 text-white italic'
                            : 'bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                        title="Italic"
                      >
                        <Italic className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleUpdateStyle({ underline: !selectedObject.style.underline })}
                        className={`px-3 py-1.5 transition ${
                          selectedObject.style.underline
                            ? 'bg-blue-600 text-white underline'
                            : 'bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                        title="Underline"
                      >
                        <Underline className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Alignment & Text Direction */}
                  <div className="space-y-2">
                    <div>
                      <label className="text-[11px] text-slate-500 font-medium block mb-1">Horizontal Alignment</label>
                      <div className="flex rounded-md border border-slate-300 overflow-hidden divide-x divide-slate-300 w-full">
                        {(['Left', 'Center', 'Right', 'Justify'] as TextAlignmentMode[]).map((align) => (
                          <button
                            key={align}
                            onClick={() => handleUpdateStyle({ alignment: align })}
                            className={`flex-1 py-1.5 flex items-center justify-center transition ${
                              selectedObject.style.alignment === align
                                ? 'bg-blue-600 text-white'
                                : 'bg-white text-slate-600 hover:bg-slate-50'
                            }`}
                            title={`Align ${align}`}
                          >
                            {align === 'Left' && <AlignLeft className="w-3.5 h-3.5" />}
                            {align === 'Center' && <AlignCenter className="w-3.5 h-3.5" />}
                            {align === 'Right' && <AlignRight className="w-3.5 h-3.5" />}
                            {align === 'Justify' && <AlignJustify className="w-3.5 h-3.5" />}
                          </button>
                        ))}
                      </div>
                    </div>

                    {isTextBox && (
                      <div>
                        <label className="text-[11px] text-slate-500 font-medium block mb-1">Vertical Alignment</label>
                        <div className="flex rounded-md border border-slate-300 overflow-hidden divide-x divide-slate-300 w-full">
                          {(['Top', 'Center', 'Bottom'] as TextVerticalAlignmentMode[]).map((vAlign) => (
                            <button
                              key={vAlign}
                              onClick={() => handleUpdateStyle({ verticalAlignment: vAlign })}
                              className={`flex-1 py-1 text-center font-medium transition ${
                                selectedObject.style.verticalAlignment === vAlign
                                  ? 'bg-blue-600 text-white'
                                  : 'bg-white text-slate-600 hover:bg-slate-50'
                              }`}
                            >
                              {vAlign}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[11px] text-slate-500 font-medium block mb-1">Direction</label>
                        <select
                          value={selectedObject.style.textDirection || 'Auto'}
                          onChange={(e) =>
                            handleUpdateStyle({ textDirection: e.target.value as TextDirectionMode })
                          }
                          className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-xs focus:ring-1 focus:ring-blue-500 focus:outline-none"
                        >
                          <option value="Auto">Auto (LTR/RTL)</option>
                          <option value="LeftToRight">Left to Right</option>
                          <option value="RightToLeft">Right to Left</option>
                        </select>
                      </div>

                      <div>
                        <label className="text-[11px] text-slate-500 font-medium block mb-1">Line Height (pt)</label>
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          max="100"
                          value={selectedObject.style.lineHeightPt || 0}
                          onChange={(e) =>
                            handleUpdateStyle({ lineHeightPt: parseFloat(e.target.value) || 0 })
                          }
                          placeholder="0 = Auto"
                          className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-xs focus:ring-1 focus:ring-blue-500 focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Text Color */}
                  <div>
                    <label className="text-[11px] text-slate-500 font-medium block mb-1">Text Color</label>
                    <div className="flex items-center space-x-2">
                      <input
                        type="color"
                        value={
                          selectedObject.style.strokeColor?.startsWith('#') &&
                          selectedObject.style.strokeColor.length === 7
                            ? selectedObject.style.strokeColor
                            : '#1F2937'
                        }
                        onChange={(e) => handleUpdateStyle({ strokeColor: e.target.value })}
                        className="w-7 h-7 p-0 rounded border border-slate-300 cursor-pointer"
                      />
                      <input
                        type="text"
                        value={selectedObject.style.strokeColor || '#1F2937'}
                        onChange={(e) => handleUpdateStyle({ strokeColor: e.target.value })}
                        className="flex-1 px-2 py-1 bg-white border border-slate-300 rounded text-xs font-mono uppercase focus:ring-1 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                {/* TEXTBOX SPECIFIC: Fitting, Overflow & Inset Padding (Protected Contract) */}
                {isTextBox && (
                  <div className="p-3 bg-white border border-slate-200 rounded-lg shadow-sm space-y-3">
                    <div className="flex items-center justify-between pb-1 border-b border-slate-100">
                      <span className="font-semibold text-slate-800 uppercase tracking-wider text-[10px]">
                        TextBox Frame Fitting & Overflow
                      </span>
                    </div>

                    <div>
                      <label className="text-[11px] text-slate-500 font-medium block mb-1">
                        Fit Inside Authored Frame
                      </label>
                      <select
                        value={selectedObject.style.textSizing || 'FixedFrame'}
                        onChange={(e) =>
                          handleUpdateStyle({ textSizing: e.target.value as TextSizingMode })
                        }
                        className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-xs focus:ring-1 focus:ring-blue-500 focus:outline-none"
                      >
                        <option value="FixedFrame">Wrap in fixed frame</option>
                        <option value="ShrinkFont">Reduce font size to fit</option>
                        <option value="ScaleWidth">Fit by scaling font width</option>
                        <option value="AutoFit">AutoFit frame</option>
                      </select>
                    </div>

                    {selectedObject.style.textSizing === 'ShrinkFont' && (
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-[11px] text-slate-500 font-medium block mb-1">
                            Min Font (pt)
                          </label>
                          <input
                            type="number"
                            step="0.5"
                            min="2"
                            max="72"
                            value={selectedObject.style.textFitMinimumFontSizePt || 4}
                            onChange={(e) =>
                              handleUpdateStyle({
                                textFitMinimumFontSizePt: parseFloat(e.target.value) || 4,
                              })
                            }
                            className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-xs focus:ring-1 focus:ring-blue-500 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] text-slate-500 font-medium block mb-1">
                            Max Font (pt)
                          </label>
                          <input
                            type="number"
                            step="0.5"
                            min="2"
                            max="72"
                            value={selectedObject.style.textFitMaximumFontSizePt || 9}
                            onChange={(e) =>
                              handleUpdateStyle({
                                textFitMaximumFontSizePt: parseFloat(e.target.value) || 9,
                              })
                            }
                            className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-xs focus:ring-1 focus:ring-blue-500 focus:outline-none"
                          />
                        </div>
                      </div>
                    )}

                    {selectedObject.style.textSizing === 'ScaleWidth' && (
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-[11px] text-slate-500 font-medium block mb-1">
                            Min Scale (0.5 = 50%)
                          </label>
                          <input
                            type="number"
                            step="0.05"
                            min="0.1"
                            max="1.0"
                            value={selectedObject.style.textFitMinimumScale || 0.5}
                            onChange={(e) =>
                              handleUpdateStyle({
                                textFitMinimumScale: parseFloat(e.target.value) || 0.5,
                              })
                            }
                            className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-xs focus:ring-1 focus:ring-blue-500 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] text-slate-500 font-medium block mb-1">
                            Max Scale (1.0 = 100%)
                          </label>
                          <input
                            type="number"
                            step="0.05"
                            min="0.5"
                            max="2.0"
                            value={selectedObject.style.textFitMaximumScale || 1.0}
                            onChange={(e) =>
                              handleUpdateStyle({
                                textFitMaximumScale: parseFloat(e.target.value) || 1.0,
                              })
                            }
                            className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-xs focus:ring-1 focus:ring-blue-500 focus:outline-none"
                          />
                        </div>
                      </div>
                    )}

                    <div>
                      <label className="text-[11px] text-slate-500 font-medium block mb-1">
                        When Content Is Too Tall
                      </label>
                      <select
                        value={selectedObject.style.textOverflow || 'Error'}
                        onChange={(e) =>
                          handleUpdateStyle({ textOverflow: e.target.value as TextOverflowMode })
                        }
                        className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-xs focus:ring-1 focus:ring-blue-500 focus:outline-none"
                      >
                        <option value="Error">Block print and warn (Error)</option>
                        <option value="Clip">Ignore excessive content (Clip)</option>
                        <option value="Ellipsis">End with ellipsis (ANLAbel)</option>
                        <option value="AllowOverflow">Allow overflow</option>
                      </select>
                    </div>

                    {/* Padding Presets */}
                    <div className="space-y-1.5 pt-1">
                      <label className="text-[11px] text-slate-500 font-medium block">
                        Inner Padding Presets (mm)
                      </label>
                      <div className="grid grid-cols-3 gap-1.5">
                        <button
                          onClick={() => {
                            handleUpdateStyle({
                              textPaddingMm: 0,
                              textPaddingLeftMm: 0,
                              textPaddingRightMm: 0,
                              textPaddingTopMm: 0,
                              textPaddingBottomMm: 0,
                            });
                          }}
                          className={`py-1 text-center font-medium rounded border transition ${
                            selectedObject.style.textPaddingMm === 0
                              ? 'bg-blue-50 border-blue-400 text-blue-700'
                              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          Tight 0
                        </button>
                        <button
                          onClick={() => {
                            handleUpdateStyle({
                              textPaddingMm: 0.2,
                              textPaddingLeftMm: 0.2,
                              textPaddingRightMm: 0.2,
                              textPaddingTopMm: 0.2,
                              textPaddingBottomMm: 0.2,
                            });
                          }}
                          className={`py-1 text-center font-medium rounded border transition ${
                            selectedObject.style.textPaddingMm === 0.2
                              ? 'bg-blue-50 border-blue-400 text-blue-700'
                              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          Compact .2
                        </button>
                        <button
                          onClick={() => {
                            handleUpdateStyle({
                              textPaddingMm: 1.0,
                              textPaddingLeftMm: 1.0,
                              textPaddingRightMm: 1.0,
                              textPaddingTopMm: 1.0,
                              textPaddingBottomMm: 1.0,
                            });
                          }}
                          className={`py-1 text-center font-medium rounded border transition ${
                            selectedObject.style.textPaddingMm === 1.0
                              ? 'bg-blue-50 border-blue-400 text-blue-700'
                              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          Comfort 1
                        </button>
                      </div>

                      {/* Edge override grid */}
                      <div className="grid grid-cols-4 gap-1.5 pt-1">
                        <div>
                          <label className="text-[10px] text-slate-400 block text-center">Left</label>
                          <input
                            type="number"
                            step="0.1"
                            min="0"
                            max="20"
                            value={selectedObject.style.textPaddingLeftMm ?? selectedObject.style.textPaddingMm ?? 0}
                            onChange={(e) =>
                              handleUpdateStyle({ textPaddingLeftMm: parseFloat(e.target.value) || 0 })
                            }
                            className="w-full px-1.5 py-1 bg-white border border-slate-300 rounded text-center text-xs focus:ring-1 focus:ring-blue-500 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] text-slate-400 block text-center">Right</label>
                          <input
                            type="number"
                            step="0.1"
                            min="0"
                            max="20"
                            value={selectedObject.style.textPaddingRightMm ?? selectedObject.style.textPaddingMm ?? 0}
                            onChange={(e) =>
                              handleUpdateStyle({ textPaddingRightMm: parseFloat(e.target.value) || 0 })
                            }
                            className="w-full px-1.5 py-1 bg-white border border-slate-300 rounded text-center text-xs focus:ring-1 focus:ring-blue-500 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] text-slate-400 block text-center">Top</label>
                          <input
                            type="number"
                            step="0.1"
                            min="0"
                            max="20"
                            value={selectedObject.style.textPaddingTopMm ?? selectedObject.style.textPaddingMm ?? 0}
                            onChange={(e) =>
                              handleUpdateStyle({ textPaddingTopMm: parseFloat(e.target.value) || 0 })
                            }
                            className="w-full px-1.5 py-1 bg-white border border-slate-300 rounded text-center text-xs focus:ring-1 focus:ring-blue-500 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] text-slate-400 block text-center">Bottom</label>
                          <input
                            type="number"
                            step="0.1"
                            min="0"
                            max="20"
                            value={selectedObject.style.textPaddingBottomMm ?? selectedObject.style.textPaddingMm ?? 0}
                            onChange={(e) =>
                              handleUpdateStyle({ textPaddingBottomMm: parseFloat(e.target.value) || 0 })
                            }
                            className="w-full px-1.5 py-1 bg-white border border-slate-300 rounded text-center text-xs focus:ring-1 focus:ring-blue-500 focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}

            {/* SHAPES: Rectangle, Ellipse, Line */}
            {isShape && (
              <div className="p-3 bg-white border border-slate-200 rounded-lg shadow-sm space-y-3">
                <div className="flex items-center justify-between pb-1 border-b border-slate-100">
                  <span className="font-semibold text-slate-800 uppercase tracking-wider text-[10px]">
                    Shape Styling
                  </span>
                </div>

                {/* Fill Style & Color (for Rectangle and Ellipse) */}
                {selectedObject.type !== 'Line' && (
                  <div className="space-y-2">
                    <label className="text-[11px] text-slate-500 font-medium block mb-1">Fill</label>
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={selectedObject.style.fillStyle || 'Solid'}
                        onChange={(e) =>
                          handleUpdateStyle({ fillStyle: e.target.value as FillStyle })
                        }
                        className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-xs focus:ring-1 focus:ring-blue-500 focus:outline-none"
                      >
                        <option value="Solid">Solid Fill</option>
                        <option value="None">None (Transparent)</option>
                      </select>

                      {selectedObject.style.fillStyle !== 'None' && (
                        <div className="flex items-center space-x-1.5">
                          <input
                            type="color"
                            value={
                              selectedObject.style.fillColor?.startsWith('#') &&
                              selectedObject.style.fillColor.length === 7
                                ? selectedObject.style.fillColor
                                : '#FFFFFF'
                            }
                            onChange={(e) => handleUpdateStyle({ fillColor: e.target.value })}
                            className="w-7 h-7 p-0 rounded border border-slate-300 cursor-pointer"
                          />
                          <input
                            type="text"
                            value={selectedObject.style.fillColor || '#FFFFFF'}
                            onChange={(e) => handleUpdateStyle({ fillColor: e.target.value })}
                            className="flex-1 px-1.5 py-1 bg-white border border-slate-300 rounded text-[11px] font-mono uppercase focus:ring-1 focus:ring-blue-500 focus:outline-none"
                          />
                        </div>
                      )}
                    </div>

                    {/* Corner Radius for Rectangle */}
                    {selectedObject.type === 'Rectangle' && (
                      <div className="pt-1">
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-[11px] text-slate-500 font-medium">Corner Radius (mm)</label>
                          <span className="text-[11px] font-mono text-slate-600">
                            {selectedObject.style.cornerRadiusMm || 0} mm
                          </span>
                        </div>
                        <input
                          type="range"
                          min="0"
                          max="25"
                          step="0.5"
                          value={selectedObject.style.cornerRadiusMm || 0}
                          onChange={(e) =>
                            handleUpdateStyle({ cornerRadiusMm: parseFloat(e.target.value) || 0 })
                          }
                          className="w-full accent-blue-600"
                        />
                      </div>
                    )}
                  </div>
                )}

                {/* Outline & Border Thickness */}
                <div className="space-y-2 pt-1 border-t border-slate-100">
                  <label className="text-[11px] text-slate-500 font-medium block mb-1">
                    Outline / Stroke
                  </label>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-1">Pattern</label>
                      <select
                        value={selectedObject.style.outlineStyle || 'Solid'}
                        onChange={(e) =>
                          handleUpdateStyle({ outlineStyle: e.target.value as OutlineStyle })
                        }
                        className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-xs focus:ring-1 focus:ring-blue-500 focus:outline-none"
                      >
                        <option value="Solid">Solid</option>
                        <option value="Dash">Dashed</option>
                        <option value="Dot">Dotted</option>
                        <option value="None">None</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-[10px] text-slate-400 block mb-1">Thickness (mm)</label>
                      <input
                        type="number"
                        step="0.1"
                        min="0.1"
                        max="10"
                        value={selectedObject.style.borderThicknessMm || 0.2}
                        onChange={(e) =>
                          handleUpdateStyle({ borderThicknessMm: parseFloat(e.target.value) || 0.2 })
                        }
                        className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-xs focus:ring-1 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  {selectedObject.style.outlineStyle !== 'None' && (
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-1">Stroke Color</label>
                      <div className="flex items-center space-x-2">
                        <input
                          type="color"
                          value={
                            selectedObject.style.strokeColor?.startsWith('#') &&
                            selectedObject.style.strokeColor.length === 7
                              ? selectedObject.style.strokeColor
                              : '#1F2937'
                          }
                          onChange={(e) => handleUpdateStyle({ strokeColor: e.target.value })}
                          className="w-7 h-7 p-0 rounded border border-slate-300 cursor-pointer"
                        />
                        <input
                          type="text"
                          value={selectedObject.style.strokeColor || '#1F2937'}
                          onChange={(e) => handleUpdateStyle({ strokeColor: e.target.value })}
                          className="flex-1 px-2 py-1 bg-white border border-slate-300 rounded text-xs font-mono uppercase focus:ring-1 focus:ring-blue-500 focus:outline-none"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* BARCODES: Symbology, Data & Parameters */}
            {isBarcode && (
              <div className="p-3 bg-white border border-slate-200 rounded-lg shadow-sm space-y-3">
                <div className="flex items-center justify-between pb-1 border-b border-slate-100">
                  <span className="font-semibold text-slate-800 uppercase tracking-wider text-[10px]">
                    Barcode & 2D Symbology
                  </span>
                </div>

                <div>
                  <label className="text-[11px] text-slate-500 font-medium block mb-1">Symbology</label>
                  <select
                    value={selectedObject.barcodeSymbology || 'Code128'}
                    onChange={(e) =>
                      handleUpdate({ barcodeSymbology: e.target.value as BarcodeSymbology })
                    }
                    className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-xs focus:ring-1 focus:ring-blue-500 focus:outline-none"
                  >
                    {BARCODE_SYMBOLOGIES.map((sym) => (
                      <option key={sym.value} value={sym.value}>
                        {sym.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[11px] text-slate-500 font-medium block mb-1">Data / Value</label>
                  <input
                    type="text"
                    value={selectedObject.text || ''}
                    onChange={(e) => handleUpdate({ text: e.target.value })}
                    placeholder="Enter barcode data..."
                    className="w-full px-2 py-1.5 bg-slate-50 border border-slate-300 rounded text-xs font-mono focus:bg-white focus:ring-1 focus:ring-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="text-[11px] text-slate-500 font-medium block mb-1">Data Binding</label>
                  <input
                    type="text"
                    value={selectedObject.bindingExpression || ''}
                    onChange={(e) => handleUpdate({ bindingExpression: e.target.value })}
                    placeholder="e.g. {BARCODE_DATA}"
                    className="w-full px-2 py-1 bg-slate-50 border border-slate-300 rounded text-xs font-mono focus:bg-white focus:ring-1 focus:ring-blue-500 focus:outline-none"
                  />
                </div>

                {selectedObject.type === 'BarcodeCode128' && (
                  <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-100">
                    <div>
                      <label className="text-[11px] text-slate-500 font-medium block mb-1">
                        HRI Placement
                      </label>
                      <select
                        value={selectedObject.barcodeHriPlacement || 'Below'}
                        onChange={(e) =>
                          handleUpdate({ barcodeHriPlacement: e.target.value as BarcodeHriPlacement })
                        }
                        className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-xs focus:ring-1 focus:ring-blue-500 focus:outline-none"
                      >
                        <option value="None">None (Bars Only)</option>
                        <option value="Below">Below Symbol</option>
                        <option value="Above">Above Symbol</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-[11px] text-slate-500 font-medium block mb-1">HRI Font (pt)</label>
                      <input
                        type="number"
                        step="0.5"
                        min="4"
                        max="24"
                        value={selectedObject.barcodeTextFontSizePt || 7}
                        onChange={(e) =>
                          handleUpdate({ barcodeTextFontSizePt: parseFloat(e.target.value) || 7 })
                        }
                        className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-xs focus:ring-1 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                {(selectedObject.type === 'QRCode' || selectedObject.type === 'DataMatrix') && (
                  <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-100">
                    <div>
                      <label className="text-[11px] text-slate-500 font-medium block mb-1">
                        ECC Level
                      </label>
                      <select
                        value={selectedObject.qrErrorCorrection || 'M'}
                        onChange={(e) =>
                          handleUpdate({ qrErrorCorrection: e.target.value as QrErrorCorrection })
                        }
                        className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-xs focus:ring-1 focus:ring-blue-500 focus:outline-none"
                      >
                        <option value="L">L (7% Recovery)</option>
                        <option value="M">M (15% Recovery)</option>
                        <option value="Q">Q (25% Recovery)</option>
                        <option value="H">H (30% Recovery)</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-[11px] text-slate-500 font-medium block mb-1">
                        Quiet Zone
                      </label>
                      <select
                        value={selectedObject.qrQuietZoneModules || 2}
                        onChange={(e) =>
                          handleUpdate({ qrQuietZoneModules: parseInt(e.target.value, 10) || 2 })
                        }
                        className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-xs focus:ring-1 focus:ring-blue-500 focus:outline-none"
                      >
                        <option value={0}>0 Modules</option>
                        <option value={2}>2 Modules</option>
                        <option value={4}>4 Modules (Standard)</option>
                      </select>
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {/* ==================== TAB 1: LAYOUT & POSITION ==================== */}
        {activeTab === 'layout' && (
          <div className="space-y-3">
            <div className="p-3 bg-white border border-slate-200 rounded-lg shadow-sm space-y-3">
              <div className="flex items-center justify-between pb-1 border-b border-slate-100">
                <span className="font-semibold text-slate-800 uppercase tracking-wider text-[10px]">
                  Position & Size (mm)
                </span>
                <span className="text-[10px] text-slate-400 font-mono">
                  {selectedObject.widthMm.toFixed(1)} × {selectedObject.heightMm.toFixed(1)} mm
                </span>
              </div>

              {selectedObject.type !== 'Line' ? (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[11px] text-slate-500 font-medium block mb-1">X Position (mm)</label>
                      <input
                        type="number"
                        step="0.5"
                        value={selectedObject.xMm}
                        onChange={(e) => handleUpdate({ xMm: parseFloat(e.target.value) || 0 })}
                        className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-xs focus:ring-1 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-500 font-medium block mb-1">Y Position (mm)</label>
                      <input
                        type="number"
                        step="0.5"
                        value={selectedObject.yMm}
                        onChange={(e) => handleUpdate({ yMm: parseFloat(e.target.value) || 0 })}
                        className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-xs focus:ring-1 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[11px] text-slate-500 font-medium block mb-1">Width (mm)</label>
                      <input
                        type="number"
                        step="0.5"
                        min="1"
                        value={selectedObject.widthMm}
                        onChange={(e) => handleUpdate({ widthMm: Math.max(1, parseFloat(e.target.value) || 1) })}
                        className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-xs focus:ring-1 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-500 font-medium block mb-1">Height (mm)</label>
                      <input
                        type="number"
                        step="0.5"
                        min="1"
                        value={selectedObject.heightMm}
                        onChange={(e) => handleUpdate({ heightMm: Math.max(1, parseFloat(e.target.value) || 1) })}
                        className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-xs focus:ring-1 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[11px] text-slate-500 font-medium block mb-1">Start X1 (mm)</label>
                      <input
                        type="number"
                        step="0.5"
                        value={selectedObject.xMm}
                        onChange={(e) => handleUpdate({ xMm: parseFloat(e.target.value) || 0 })}
                        className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-xs focus:ring-1 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-500 font-medium block mb-1">Start Y1 (mm)</label>
                      <input
                        type="number"
                        step="0.5"
                        value={selectedObject.yMm}
                        onChange={(e) => handleUpdate({ yMm: parseFloat(e.target.value) || 0 })}
                        className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-xs focus:ring-1 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[11px] text-slate-500 font-medium block mb-1">End X2 (mm)</label>
                      <input
                        type="number"
                        step="0.5"
                        value={Number((selectedObject.xMm + selectedObject.widthMm).toFixed(2))}
                        onChange={(e) => {
                          const x2 = parseFloat(e.target.value) || selectedObject.xMm;
                          handleUpdate({ widthMm: Number((x2 - selectedObject.xMm).toFixed(2)) });
                        }}
                        className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-xs focus:ring-1 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-500 font-medium block mb-1">End Y2 (mm)</label>
                      <input
                        type="number"
                        step="0.5"
                        value={Number((selectedObject.yMm + selectedObject.heightMm).toFixed(2))}
                        onChange={(e) => {
                          const y2 = parseFloat(e.target.value) || selectedObject.yMm;
                          handleUpdate({ heightMm: Number((y2 - selectedObject.yMm).toFixed(2)) });
                        }}
                        className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-xs focus:ring-1 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>
                  </div>
                </>
              )}

              {/* Quick Center on Label */}
              <div className="pt-2 border-t border-slate-100 flex space-x-2">
                <button
                  onClick={() => {
                    const centerX = Number(((template.widthMm - selectedObject.widthMm) / 2).toFixed(2));
                    handleUpdate({ xMm: Math.max(0, centerX) });
                  }}
                  className="flex-1 py-1 px-2 bg-slate-50 border border-slate-200 rounded text-slate-700 hover:bg-slate-100 transition text-center"
                >
                  Center Horiz
                </button>
                <button
                  onClick={() => {
                    const centerY = Number(((template.heightMm - selectedObject.heightMm) / 2).toFixed(2));
                    handleUpdate({ yMm: Math.max(0, centerY) });
                  }}
                  className="flex-1 py-1 px-2 bg-slate-50 border border-slate-200 rounded text-slate-700 hover:bg-slate-100 transition text-center"
                >
                  Center Vert
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ==================== TAB 2: ADVANCED & ARRANGE ==================== */}
        {activeTab === 'advanced' && (
          <div className="space-y-3">
            {/* Cardinal Rotation Card */}
            <div className="p-3 bg-white border border-slate-200 rounded-lg shadow-sm space-y-2.5">
              <div className="flex items-center justify-between pb-1 border-b border-slate-100">
                <span className="font-semibold text-slate-800 uppercase tracking-wider text-[10px]">
                  Rotation Angle
                </span>
                <span className="text-[10px] font-mono text-blue-600 font-semibold">
                  {selectedObject.rotation || 0}°
                </span>
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                {[0, 90, 180, 270].map((deg) => (
                  <button
                    key={deg}
                    onClick={() => handleUpdate({ rotation: deg as 0 | 90 | 180 | 270 })}
                    className={`py-1.5 text-center font-medium rounded border transition ${
                      (selectedObject.rotation || 0) === deg
                        ? 'bg-blue-600 border-blue-600 text-white shadow-xs'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {deg}°
                  </button>
                ))}
              </div>
            </div>

            {/* Align & Distribute Card */}
            <div className="p-3 bg-white border border-slate-200 rounded-lg shadow-sm space-y-2.5">
              <span className="font-semibold text-slate-800 uppercase tracking-wider text-[10px] block pb-1 border-b border-slate-100">
                Alignment (Multi-Object)
              </span>

              <div className="grid grid-cols-3 gap-1.5">
                <button
                  onClick={() => alignSelected('Left')}
                  className="py-1 px-2 bg-white border border-slate-200 rounded text-slate-700 hover:bg-slate-50 transition text-center"
                >
                  Left
                </button>
                <button
                  onClick={() => alignSelected('HorizontalCenter')}
                  className="py-1 px-2 bg-white border border-slate-200 rounded text-slate-700 hover:bg-slate-50 transition text-center"
                >
                  Center
                </button>
                <button
                  onClick={() => alignSelected('Right')}
                  className="py-1 px-2 bg-white border border-slate-200 rounded text-slate-700 hover:bg-slate-50 transition text-center"
                >
                  Right
                </button>
                <button
                  onClick={() => alignSelected('Top')}
                  className="py-1 px-2 bg-white border border-slate-200 rounded text-slate-700 hover:bg-slate-50 transition text-center"
                >
                  Top
                </button>
                <button
                  onClick={() => alignSelected('VerticalCenter')}
                  className="py-1 px-2 bg-white border border-slate-200 rounded text-slate-700 hover:bg-slate-50 transition text-center"
                >
                  Middle
                </button>
                <button
                  onClick={() => alignSelected('Bottom')}
                  className="py-1 px-2 bg-white border border-slate-200 rounded text-slate-700 hover:bg-slate-50 transition text-center"
                >
                  Bottom
                </button>
              </div>

              <span className="text-[10px] text-slate-400 block pt-1">
                Distribute Spacing (3+ objects):
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  onClick={() => distributeSelected('HorizontalGaps')}
                  className="py-1 px-2 bg-white border border-slate-200 rounded text-slate-700 hover:bg-slate-50 transition text-center text-[11px]"
                >
                  Horiz Gaps
                </button>
                <button
                  onClick={() => distributeSelected('VerticalGaps')}
                  className="py-1 px-2 bg-white border border-slate-200 rounded text-slate-700 hover:bg-slate-50 transition text-center text-[11px]"
                >
                  Vert Gaps
                </button>
              </div>
            </div>

            {/* Layer Ordering Card */}
            <div className="p-3 bg-white border border-slate-200 rounded-lg shadow-sm space-y-2">
              <span className="font-semibold text-slate-800 uppercase tracking-wider text-[10px] block pb-1 border-b border-slate-100">
                Layer Z-Order
              </span>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  onClick={() => bringToFront([selectedObject.id])}
                  className="py-1.5 px-2 bg-white border border-slate-200 rounded text-slate-700 hover:bg-slate-50 transition flex items-center justify-center space-x-1"
                >
                  <ChevronsUp className="w-3.5 h-3.5 text-blue-600" />
                  <span>Bring to Front</span>
                </button>
                <button
                  onClick={() => sendToBack([selectedObject.id])}
                  className="py-1.5 px-2 bg-white border border-slate-200 rounded text-slate-700 hover:bg-slate-50 transition flex items-center justify-center space-x-1"
                >
                  <ChevronsDown className="w-3.5 h-3.5 text-blue-600" />
                  <span>Send to Back</span>
                </button>
                <button
                  onClick={() => bringForward([selectedObject.id])}
                  className="py-1.5 px-2 bg-white border border-slate-200 rounded text-slate-700 hover:bg-slate-50 transition flex items-center justify-center space-x-1"
                >
                  <ArrowUp className="w-3.5 h-3.5 text-slate-600" />
                  <span>Bring Forward</span>
                </button>
                <button
                  onClick={() => sendBackward([selectedObject.id])}
                  className="py-1.5 px-2 bg-white border border-slate-200 rounded text-slate-700 hover:bg-slate-50 transition flex items-center justify-center space-x-1"
                >
                  <ArrowDown className="w-3.5 h-3.5 text-slate-600" />
                  <span>Send Backward</span>
                </button>
              </div>
            </div>

            {/* State Flags Card */}
            <div className="p-3 bg-white border border-slate-200 rounded-lg shadow-sm space-y-2">
              <span className="font-semibold text-slate-800 uppercase tracking-wider text-[10px] block pb-1 border-b border-slate-100">
                Visibility & Protection
              </span>

              <label className="flex items-center space-x-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={selectedObject.isVisible}
                  onChange={(e) => handleUpdate({ isVisible: e.target.checked })}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <span className="text-xs text-slate-700">Visible in Preview and Print</span>
              </label>

              <label className="flex items-center space-x-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={selectedObject.isLocked}
                  onChange={(e) => handleUpdate({ isLocked: e.target.checked })}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <span className="text-xs text-slate-700">Locked (Prevent Drag and Move)</span>
              </label>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
