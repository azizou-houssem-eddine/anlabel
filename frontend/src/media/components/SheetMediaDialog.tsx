/**
 * Sheet Media & Custom N×M Grid Setup Dialog
 * Allows operators to select Avery standard presets, customize N×M sheets, or configure partial-sheet recovery.
 */

import React, { useState } from 'react';
import {
  SheetMediaConfig,
  SheetStandard,
  SHEET_STANDARD_DIMENSIONS,
} from '../types';
import { AVERY_PRESETS, presetToSheetConfig } from '../averyPresets';
import { StartCellPicker } from './StartCellPicker';
import {
  Grid,
  Search,
  Check,
  Sliders,
  AlertTriangle,
  X,
} from 'lucide-react';

export interface SheetMediaDialogProps {
  isOpen: boolean;
  onClose: () => void;
  currentConfig?: SheetMediaConfig;
  currentStartCellIndex?: number;
  onApplyConfig: (config: SheetMediaConfig, startCellIndex: number) => void;
  dpi?: number;
  onSwitchToRoll?: () => void;
}

export const SheetMediaDialog: React.FC<SheetMediaDialogProps> = ({
  isOpen,
  onClose,
  currentConfig,
  currentStartCellIndex = 0,
  onApplyConfig,
  dpi = 300,
  onSwitchToRoll,
}) => {
  if (!isOpen) return null;

  // Dialog Navigation State
  const [activeTab, setActiveTab] = useState<'presets' | 'custom' | 'partial'>('presets');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStandard, setSelectedStandard] = useState<'All' | 'Letter' | 'A4'>('All');

  // Selected Preset
  const [selectedPresetId, setSelectedPresetId] = useState<string>(
    currentConfig?.sheet_preset || 'Avery_5160'
  );

  // Custom Sheet Geometry State
  const [customStandard, setCustomStandard] = useState<SheetStandard>(
    currentConfig?.sheet_standard || 'Letter'
  );
  const [customWidthMm, setCustomWidthMm] = useState<number>(
    currentConfig?.sheet_width_mm || 215.9
  );
  const [customHeightMm, setCustomHeightMm] = useState<number>(
    currentConfig?.sheet_height_mm || 279.4
  );
  const [customRows, setCustomRows] = useState<number>(currentConfig?.rows || 10);
  const [customCols, setCustomCols] = useState<number>(currentConfig?.cols || 3);
  const [customCellWidthMm, setCustomCellWidthMm] = useState<number>(
    currentConfig?.cell_width_mm || 66.68
  );
  const [customCellHeightMm, setCustomCellHeightMm] = useState<number>(
    currentConfig?.cell_height_mm || 25.4
  );
  const [customMarginTopMm, setCustomMarginTopMm] = useState<number>(
    currentConfig?.margin_top_mm || 12.7
  );
  const [customMarginLeftMm, setCustomMarginLeftMm] = useState<number>(
    currentConfig?.margin_left_mm || 4.76
  );
  const [customPitchHMm, setCustomPitchHMm] = useState<number>(
    currentConfig?.pitch_h_mm || 3.18
  );
  const [customPitchVMm, setCustomPitchVMm] = useState<number>(
    currentConfig?.pitch_v_mm || 0.0
  );

  // Partial Sheet Start Cell State
  const [startCellIndex, setStartCellIndex] = useState<number>(currentStartCellIndex);

  // Compute active working sheet configuration for live preview
  const activeWorkingConfig: SheetMediaConfig = React.useMemo(() => {
    if (activeTab === 'presets') {
      const preset =
        AVERY_PRESETS.find((p) => p.id === selectedPresetId) || AVERY_PRESETS[0];
      return presetToSheetConfig(preset, dpi);
    }
    return {
      type: 'custom_sheet',
      sheet_standard: customStandard,
      sheet_width_mm: customWidthMm,
      sheet_height_mm: customHeightMm,
      rows: customRows,
      cols: customCols,
      cell_width_mm: customCellWidthMm,
      cell_height_mm: customCellHeightMm,
      margin_top_mm: customMarginTopMm,
      margin_left_mm: customMarginLeftMm,
      pitch_h_mm: customPitchHMm,
      pitch_v_mm: customPitchVMm,
      dpi,
      description: `Custom ${customRows}×${customCols} Sheet (${customStandard})`,
    };
  }, [
    activeTab,
    selectedPresetId,
    customStandard,
    customWidthMm,
    customHeightMm,
    customRows,
    customCols,
    customCellWidthMm,
    customCellHeightMm,
    customMarginTopMm,
    customMarginLeftMm,
    customPitchHMm,
    customPitchVMm,
    dpi,
  ]);

  // Validation Check
  const requiredTotalWidth =
    customMarginLeftMm +
    customCols * customCellWidthMm +
    (customCols - 1) * customPitchHMm;
  const requiredTotalHeight =
    customMarginTopMm +
    customRows * customCellHeightMm +
    (customRows - 1) * customPitchVMm;
  const isWidthExceeded = requiredTotalWidth > customWidthMm + 0.5;
  const isHeightExceeded = requiredTotalHeight > customHeightMm + 0.5;
  const hasValidationError = isWidthExceeded || isHeightExceeded;

  // Filter Presets
  const filteredPresets = AVERY_PRESETS.filter((p) => {
    const matchesStandard =
      selectedStandard === 'All' || p.sheet_standard === selectedStandard;
    const matchesQuery =
      !searchQuery.trim() ||
      p.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.description.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesStandard && matchesQuery;
  });

  const handleStandardChange = (standard: SheetStandard) => {
    setCustomStandard(standard);
    if (standard !== 'Custom') {
      const dims = SHEET_STANDARD_DIMENSIONS[standard];
      setCustomWidthMm(dims.widthMm);
      setCustomHeightMm(dims.heightMm);
    }
  };

  const handleApply = () => {
    if (hasValidationError && activeTab === 'custom') return;
    onApplyConfig(activeWorkingConfig, startCellIndex);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center space-x-2">
            <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white shadow-sm">
              <Grid className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 leading-tight">
                Sheet Media & Partial-Sheet Setup
              </h2>
              <p className="text-xs text-slate-500">
                Avery standard presets, custom N×M grids, and start-cell recovery
              </p>
            </div>
          </div>

          {/* Tab Switcher & Close */}
          <div className="flex items-center space-x-3">
            <div className="flex space-x-1 bg-slate-200/70 p-1 rounded-lg text-xs font-medium">
              <button
                type="button"
                onClick={() => setActiveTab('presets')}
                className={`px-3 py-1.5 rounded-md transition ${
                  activeTab === 'presets'
                    ? 'bg-white text-blue-600 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Avery Presets
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('custom')}
                className={`px-3 py-1.5 rounded-md transition ${
                  activeTab === 'custom'
                    ? 'bg-white text-blue-600 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Custom N×M Grid
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('partial')}
                className={`px-3 py-1.5 rounded-md transition ${
                  activeTab === 'partial'
                    ? 'bg-white text-blue-600 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Start-Cell Picker
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Roll Media Redirect Banner */}
        <div className="bg-amber-50 border-b border-amber-200 px-6 py-2.5 flex items-center justify-between text-xs text-amber-900 shrink-0">
          <div className="flex items-center space-x-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              <strong>Notice:</strong> This setup is for multi-label A4/Letter sheets on office laser/inkjet printers. For thermal label rolls (Zebra, TSC, Sato, etc.), use Label Roll Setup.
            </span>
          </div>
          {onSwitchToRoll && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onSwitchToRoll();
              }}
              className="px-3 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded font-medium text-[11px] transition shrink-0 ml-3 whitespace-nowrap shadow-xs"
            >
              Switch to Label Roll Setup →
            </button>
          )}
        </div>

        {/* Content Body */}
        <div className="flex-1 flex overflow-hidden">
          {/* Main Controls Area */}
          <div className="flex-1 p-6 overflow-y-auto border-r border-slate-200">
            {/* TAB 1: AVERY PRESETS */}
            {activeTab === 'presets' && (
              <div className="space-y-4">
                {/* Search & Filter Bar */}
                <div className="flex items-center space-x-3">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Search Avery preset (e.g., 5160, L7160, shipping)..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full text-xs pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                  <div className="flex space-x-1 bg-slate-100 p-1 rounded-md text-xs">
                    {(['All', 'Letter', 'A4'] as const).map((std) => (
                      <button
                        key={std}
                        type="button"
                        onClick={() => setSelectedStandard(std)}
                        className={`px-2.5 py-1 rounded transition ${
                          selectedStandard === std
                            ? 'bg-white text-slate-900 shadow-xs font-semibold'
                            : 'text-slate-500 hover:text-slate-900'
                        }`}
                      >
                        {std}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Presets Cards Grid */}
                <div className="grid grid-cols-2 gap-3 max-h-[460px] overflow-y-auto pr-1">
                  {filteredPresets.map((preset) => {
                    const isSelected = selectedPresetId === preset.id;
                    return (
                      <div
                        key={preset.id}
                        onClick={() => setSelectedPresetId(preset.id)}
                        className={`p-3.5 rounded-lg border text-left cursor-pointer transition relative flex flex-col justify-between ${
                          isSelected
                            ? 'bg-blue-50/70 border-blue-500 shadow-xs ring-1 ring-blue-500'
                            : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <span className="font-semibold text-xs text-slate-900">
                              {preset.name}
                            </span>
                            <span className="text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded font-mono">
                              {preset.sheet_standard}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 mb-2">
                            {preset.description}
                          </p>
                        </div>

                        <div className="flex items-center justify-between text-[10px] text-slate-600 pt-2 border-t border-slate-100 font-mono">
                          <span>
                            {preset.rows} rows × {preset.cols} cols
                          </span>
                          <span className="font-semibold text-slate-800">
                            {preset.cell_width_mm} × {preset.cell_height_mm} mm
                          </span>
                        </div>

                        {isSelected && (
                          <div className="absolute top-2 right-2 w-4 h-4 bg-blue-600 text-white rounded-full flex items-center justify-center">
                            <Check className="w-2.5 h-2.5" />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* TAB 2: CUSTOM N×M SHEET */}
            {activeTab === 'custom' && (
              <div className="space-y-4">
                <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 text-xs text-slate-600 flex items-center space-x-2">
                  <Sliders className="w-4 h-4 text-blue-600 flex-shrink-0" />
                  <span>
                    Specify custom grid rows, columns, label dimensions, and margins.
                  </span>
                </div>

                {/* Sheet Format */}
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="text-[11px] font-medium text-slate-700 block mb-1">
                      Sheet Format
                    </label>
                    <select
                      value={customStandard}
                      onChange={(e) => handleStandardChange(e.target.value as SheetStandard)}
                      className="w-full text-xs border border-slate-300 rounded px-2.5 py-1.5 bg-white focus:outline-none"
                    >
                      <option value="Letter">US Letter (215.9 × 279.4 mm)</option>
                      <option value="A4">ISO A4 (210.0 × 297.0 mm)</option>
                      <option value="Legal">US Legal (215.9 × 355.6 mm)</option>
                      <option value="A3">ISO A3 (297.0 × 420.0 mm)</option>
                      <option value="Custom">Custom Size</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-slate-700 block mb-1">
                      Sheet Width (mm)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      disabled={customStandard !== 'Custom'}
                      value={customWidthMm}
                      onChange={(e) => setCustomWidthMm(parseFloat(e.target.value) || 210)}
                      className="w-full text-xs border border-slate-300 rounded px-2.5 py-1.5 bg-white disabled:bg-slate-100 focus:outline-none font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-slate-700 block mb-1">
                      Sheet Height (mm)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      disabled={customStandard !== 'Custom'}
                      value={customHeightMm}
                      onChange={(e) => setCustomHeightMm(parseFloat(e.target.value) || 297)}
                      className="w-full text-xs border border-slate-300 rounded px-2.5 py-1.5 bg-white disabled:bg-slate-100 focus:outline-none font-mono"
                    />
                  </div>
                </div>

                {/* Grid Rows & Columns */}
                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                  <div>
                    <label className="text-[11px] font-medium text-slate-700 block mb-1">
                      Grid Rows Count (N)
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="50"
                      value={customRows}
                      onChange={(e) => setCustomRows(Math.max(1, parseInt(e.target.value, 10) || 1))}
                      className="w-full text-xs border border-slate-300 rounded px-2.5 py-1.5 bg-white focus:outline-none font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-slate-700 block mb-1">
                      Grid Columns Count (M)
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="20"
                      value={customCols}
                      onChange={(e) => setCustomCols(Math.max(1, parseInt(e.target.value, 10) || 1))}
                      className="w-full text-xs border border-slate-300 rounded px-2.5 py-1.5 bg-white focus:outline-none font-mono"
                    />
                  </div>
                </div>

                {/* Label Dimensions */}
                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                  <div>
                    <label className="text-[11px] font-medium text-slate-700 block mb-1">
                      Label Width (mm)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      value={customCellWidthMm}
                      onChange={(e) => setCustomCellWidthMm(parseFloat(e.target.value) || 50)}
                      className="w-full text-xs border border-slate-300 rounded px-2.5 py-1.5 bg-white focus:outline-none font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-slate-700 block mb-1">
                      Label Height (mm)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      value={customCellHeightMm}
                      onChange={(e) => setCustomCellHeightMm(parseFloat(e.target.value) || 25)}
                      className="w-full text-xs border border-slate-300 rounded px-2.5 py-1.5 bg-white focus:outline-none font-mono"
                    />
                  </div>
                </div>

                {/* Margins */}
                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                  <div>
                    <label className="text-[11px] font-medium text-slate-700 block mb-1">
                      Top Margin (mm)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      value={customMarginTopMm}
                      onChange={(e) => setCustomMarginTopMm(parseFloat(e.target.value) || 0)}
                      className="w-full text-xs border border-slate-300 rounded px-2.5 py-1.5 bg-white focus:outline-none font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-slate-700 block mb-1">
                      Left Margin (mm)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      value={customMarginLeftMm}
                      onChange={(e) => setCustomMarginLeftMm(parseFloat(e.target.value) || 0)}
                      className="w-full text-xs border border-slate-300 rounded px-2.5 py-1.5 bg-white focus:outline-none font-mono"
                    />
                  </div>
                </div>

                {/* Gaps / Pitches */}
                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                  <div>
                    <label className="text-[11px] font-medium text-slate-700 block mb-1">
                      Horizontal Gap (pitch_h_mm)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      value={customPitchHMm}
                      onChange={(e) => setCustomPitchHMm(parseFloat(e.target.value) || 0)}
                      className="w-full text-xs border border-slate-300 rounded px-2.5 py-1.5 bg-white focus:outline-none font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-slate-700 block mb-1">
                      Vertical Gap (pitch_v_mm)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      value={customPitchVMm}
                      onChange={(e) => setCustomPitchVMm(parseFloat(e.target.value) || 0)}
                      className="w-full text-xs border border-slate-300 rounded px-2.5 py-1.5 bg-white focus:outline-none font-mono"
                    />
                  </div>
                </div>

                {/* Validation Banner */}
                {hasValidationError && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-lg flex items-start space-x-2 text-xs text-red-700">
                    <AlertTriangle className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold">Labels exceed sheet boundaries:</span>
                      <ul className="list-disc pl-4 mt-1 space-y-0.5">
                        {isWidthExceeded && (
                          <li>
                            Required width ({requiredTotalWidth.toFixed(1)} mm) exceeds sheet width ({customWidthMm} mm).
                          </li>
                        )}
                        {isHeightExceeded && (
                          <li>
                            Required height ({requiredTotalHeight.toFixed(1)} mm) exceeds sheet height ({customHeightMm} mm).
                          </li>
                        )}
                      </ul>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: PARTIAL SHEET PICKER */}
            {activeTab === 'partial' && (
              <div className="space-y-4">
                <StartCellPicker
                  sheetConfig={activeWorkingConfig}
                  startCellIndex={startCellIndex}
                  onSelectStartCell={(cell) => setStartCellIndex(cell.startCellIndex)}
                  batchRecordCount={25}
                />
              </div>
            )}
          </div>

          {/* Right Preview Sidecar */}
          <div className="w-80 bg-slate-50 p-6 flex flex-col justify-between overflow-y-auto">
            <div>
              <h3 className="text-xs font-semibold text-slate-800 uppercase tracking-wider mb-2">
                Live Sheet Preview
              </h3>
              <p className="text-[11px] text-slate-500 mb-4">
                Geometry dynamically calculated at {dpi} DPI.
              </p>

              {/* StartCellPicker Live Compact View */}
              <div className="mb-4">
                <StartCellPicker
                  sheetConfig={activeWorkingConfig}
                  startCellIndex={startCellIndex}
                  onSelectStartCell={(cell) => setStartCellIndex(cell.startCellIndex)}
                  batchRecordCount={15}
                />
              </div>

              {/* Specification Specs List */}
              <div className="space-y-1.5 text-[11px] text-slate-600 bg-white p-3 rounded-lg border border-slate-200">
                <div className="flex justify-between">
                  <span className="text-slate-400">Total Labels:</span>
                  <span className="font-semibold text-slate-800">
                    {activeWorkingConfig.rows * activeWorkingConfig.cols}-up ({activeWorkingConfig.rows} × {activeWorkingConfig.cols})
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Label Size:</span>
                  <span className="font-mono text-slate-800">
                    {activeWorkingConfig.cell_width_mm} × {activeWorkingConfig.cell_height_mm} mm
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Sheet Dimensions:</span>
                  <span className="font-mono text-slate-800">
                    {activeWorkingConfig.sheet_width_mm} × {activeWorkingConfig.sheet_height_mm} mm
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Pitches (H / V):</span>
                  <span className="font-mono text-slate-800">
                    {(activeWorkingConfig.cell_width_mm + activeWorkingConfig.pitch_h_mm).toFixed(2)} / {(activeWorkingConfig.cell_height_mm + activeWorkingConfig.pitch_v_mm).toFixed(2)} mm
                  </span>
                </div>
              </div>
            </div>

            {/* Actions */}
            <div className="pt-4 border-t border-slate-200 flex space-x-2">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-2 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleApply}
                disabled={hasValidationError && activeTab === 'custom'}
                className="flex-1 py-2 px-3 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition flex items-center justify-center space-x-1 shadow-sm"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Apply Setup</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
