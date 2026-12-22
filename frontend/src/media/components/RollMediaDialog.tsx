/**
 * Label Paper & Thermal Roll Media Configuration Dialog
 * Clean, intuitive user interface for setting label dimensions, orientation,
 * die-cut gaps, and optional advanced sensor/cutter settings.
 */

import React, { useState, useEffect } from 'react';
import {
  Sliders,
  Check,
  X,
  ChevronDown,
  ChevronRight,
  Radio,
  Printer,
  Maximize2,
} from 'lucide-react';
import {
  RollMediaConfig,
  RollMediaType,
  SensorType,
  PostPrintAction,
  HeadDpi,
} from '../types';
import {
  THERMAL_ROLL_PRESETS,
  normalizeRollConfig,
} from '../rollPresets';

// Most popular standard sizes for 1-click selection
const QUICK_PRESETS = [
  { id: 'preset-shipping-4x6-203', name: '4" × 6" Shipping', w: 101.6, h: 152.4, gap: 3.0, type: 'gap' },
  { id: 'preset-standard-100x50', name: '100 × 50 mm Standard', w: 100.0, h: 50.0, gap: 2.0, type: 'gap' },
  { id: 'preset-price-60x40', name: '60 × 40 mm Retail', w: 60.0, h: 40.0, gap: 2.0, type: 'gap' },
  { id: 'preset-standard-gap-2mm', name: '50 × 25 mm Small Tag', w: 50.0, h: 25.0, gap: 2.0, type: 'gap' },
  { id: 'preset-continuous-80mm', name: '80 mm Continuous Tape', w: 80.0, h: 50.0, gap: 0.0, type: 'continuous' },
] as const;

export interface RollMediaDialogProps {
  isOpen: boolean;
  initialConfig?: RollMediaConfig;
  onClose: () => void;
  onApply: (config: RollMediaConfig) => void;
  onSwitchToSheet?: () => void;
}

export const RollMediaDialog: React.FC<RollMediaDialogProps> = ({
  isOpen,
  initialConfig,
  onClose,
  onApply,
}) => {
  const [config, setConfig] = useState<RollMediaConfig>(() =>
    normalizeRollConfig(initialConfig)
  );

  const [selectedPresetId, setSelectedPresetId] = useState<string>(() => {
    if (!initialConfig) return 'preset-standard-100x50';
    const match = THERMAL_ROLL_PRESETS.find((p) => p.id === initialConfig.id);
    return match ? match.id : 'custom';
  });

  const [showAdvanced, setShowAdvanced] = useState(false);

  // Sync initialConfig when reopened
  useEffect(() => {
    if (initialConfig && isOpen) {
      const normalized = normalizeRollConfig(initialConfig);
      setConfig(normalized);
      const match = THERMAL_ROLL_PRESETS.find((p) => p.id === normalized.id);
      setSelectedPresetId(match ? match.id : 'custom');
    }
  }, [initialConfig, isOpen]);

  // Dimension Handlers
  const handleDimensionChange = (key: 'widthMm' | 'heightMm', val: number) => {
    const safeVal = Math.max(1, Number(val.toFixed(2)));
    setConfig((prev) => {
      const next = { ...prev, [key]: safeVal };
      if (key === 'widthMm') {
        next.linerWidthMm = Number((safeVal + 4).toFixed(1));
      }
      return next;
    });
    setSelectedPresetId('custom');
  };

  const handleGapChange = (gap: number) => {
    const safeGap = Math.max(0, Number(gap.toFixed(2)));
    setConfig((prev) => ({
      ...prev,
      gapConfig: {
        ...prev.gapConfig,
        gapHeightMm: safeGap,
      },
    }));
  };

  const handleSwapOrientation = () => {
    setConfig((prev) => {
      const newW = prev.heightMm;
      const newH = prev.widthMm;
      return {
        ...prev,
        widthMm: newW,
        heightMm: newH,
        linerWidthMm: Number((newW + 4).toFixed(1)),
      };
    });
    setSelectedPresetId('custom');
  };

  const isPortrait = config.widthMm <= config.heightMm;

  const handleSetOrientation = (orientation: 'portrait' | 'landscape') => {
    if ((orientation === 'portrait' && !isPortrait) || (orientation === 'landscape' && isPortrait)) {
      handleSwapOrientation();
    }
  };

  const handleSelectQuickPreset = (preset: (typeof QUICK_PRESETS)[number]) => {
    const full = THERMAL_ROLL_PRESETS.find((p) => p.id === preset.id);
    if (full) {
      const normalized = normalizeRollConfig(full);
      setConfig(normalized);
      setSelectedPresetId(normalized.id);
    } else {
      setConfig((prev) => ({
        ...prev,
        widthMm: preset.w,
        heightMm: preset.h,
        linerWidthMm: Number((preset.w + 4).toFixed(1)),
        mediaType: preset.type as RollMediaType,
        gapConfig: {
          ...prev.gapConfig,
          gapHeightMm: preset.gap,
        },
      }));
      setSelectedPresetId(preset.id);
    }
  };

  const handleSelectPresetFromList = (presetId: string) => {
    if (presetId === 'custom') {
      setSelectedPresetId('custom');
      return;
    }
    const full = THERMAL_ROLL_PRESETS.find((p) => p.id === presetId);
    if (full) {
      const normalized = normalizeRollConfig(full);
      setConfig(normalized);
      setSelectedPresetId(normalized.id);
    }
  };

  // Preview Aspect Ratio & Geometry
  const previewMaxBox = 160;
  const aspect = config.widthMm / (config.heightMm || 1);
  let previewW = previewMaxBox;
  let previewH = previewMaxBox;
  if (aspect >= 1) {
    previewW = previewMaxBox;
    previewH = Math.max(30, Math.round(previewMaxBox / aspect));
  } else {
    previewH = previewMaxBox;
    previewW = Math.max(30, Math.round(previewMaxBox * aspect));
  }

  // Early return after all hooks have executed
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 overflow-y-auto animate-in fade-in duration-150">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-3xl flex flex-col max-h-[92vh] overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white shadow-xs">
              <Sliders className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 leading-tight">
                Label Size & Paper Setup
              </h2>
              <p className="text-xs text-slate-500">
                Choose a standard label roll or enter your own custom width and height.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-5">
          {/* Quick Popular Presets Bar */}
          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-2">
              Popular Label Sizes
            </label>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
              {QUICK_PRESETS.map((p) => {
                const isSelected = selectedPresetId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleSelectQuickPreset(p)}
                    className={`p-2 rounded-lg border text-left transition flex flex-col justify-between ${
                      isSelected
                        ? 'bg-blue-50/90 border-blue-500 text-blue-900 ring-2 ring-blue-500/20 shadow-xs'
                        : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <span className="font-semibold text-xs truncate">{p.name}</span>
                    <span className="text-[10px] text-slate-500 mt-1 font-mono">
                      {p.w} × {p.h} mm
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Main 2-Column: Inputs on Left, Visual Preview on Right */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
            {/* Left 7 cols: Dimensions & Type */}
            <div className="md:col-span-7 space-y-4">
              {/* Orientation Switcher */}
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1.5">
                  Orientation
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleSetOrientation('portrait')}
                    className={`py-2 px-3 rounded-lg border text-xs font-medium transition flex items-center justify-center space-x-2 ${
                      isPortrait
                        ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span>Portrait (Vertical)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetOrientation('landscape')}
                    className={`py-2 px-3 rounded-lg border text-xs font-medium transition flex items-center justify-center space-x-2 ${
                      !isPortrait
                        ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span>Landscape (Horizontal)</span>
                  </button>
                </div>
              </div>

              {/* Width & Height */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-slate-700 block mb-1">
                    Label Width (mm)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="5"
                    max="400"
                    value={config.widthMm}
                    onChange={(e) => handleDimensionChange('widthMm', parseFloat(e.target.value) || 10)}
                    className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 bg-white font-mono font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                  <span className="text-[10px] text-slate-400 mt-1 block">
                    {(config.widthMm / 25.4).toFixed(2)} inches
                  </span>
                </div>

                <div>
                  <label className="text-xs font-medium text-slate-700 block mb-1">
                    Label Height (mm)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="5"
                    max="1500"
                    value={config.heightMm}
                    onChange={(e) => handleDimensionChange('heightMm', parseFloat(e.target.value) || 10)}
                    className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 bg-white font-mono font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                  <span className="text-[10px] text-slate-400 mt-1 block">
                    {(config.heightMm / 25.4).toFixed(2)} inches
                  </span>
                </div>
              </div>

              {/* Label Media Type (Die-Cut vs Continuous) */}
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1.5">
                  Paper Format
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setConfig((prev) => ({
                        ...prev,
                        mediaType: 'gap',
                        sensorType: 'transmissive',
                        gapConfig: { ...prev.gapConfig, gapHeightMm: prev.gapConfig?.gapHeightMm || 2.0 },
                      }));
                    }}
                    className={`py-2 px-3 rounded-lg border text-left text-xs transition ${
                      config.mediaType === 'gap'
                        ? 'bg-blue-50 border-blue-500 text-blue-900 font-medium ring-1 ring-blue-500/30'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="font-semibold text-xs">Die-Cut Roll</div>
                    <div className="text-[10px] text-slate-500 mt-0.5">Pre-cut individual labels with gaps</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setConfig((prev) => ({
                        ...prev,
                        mediaType: 'continuous',
                        sensorType: 'none',
                        gapConfig: { ...prev.gapConfig, gapHeightMm: 0 },
                      }));
                    }}
                    className={`py-2 px-3 rounded-lg border text-left text-xs transition ${
                      config.mediaType === 'continuous'
                        ? 'bg-blue-50 border-blue-500 text-blue-900 font-medium ring-1 ring-blue-500/30'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="font-semibold text-xs">Continuous Tape</div>
                    <div className="text-[10px] text-slate-500 mt-0.5">Continuous receipt/strip roll</div>
                  </button>
                </div>
              </div>

              {/* Gap Configuration (if Die-Cut) */}
              {config.mediaType === 'gap' && (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between">
                  <div>
                    <span className="text-xs font-medium text-slate-700 block">
                      Gap Between Labels
                    </span>
                    <span className="text-[10px] text-slate-500">
                      Standard liner gap (normally 2.0 mm or 3.0 mm)
                    </span>
                  </div>
                  <div className="flex items-center space-x-1.5">
                    <input
                      type="number"
                      step="0.5"
                      min="0.5"
                      max="20"
                      value={config.gapConfig?.gapHeightMm ?? 2.0}
                      onChange={(e) => handleGapChange(parseFloat(e.target.value) || 0)}
                      className="w-18 px-2 py-1 bg-white border border-slate-300 rounded text-xs font-mono font-medium text-right focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                    <span className="text-xs text-slate-500 font-medium">mm</span>
                  </div>
                </div>
              )}

              {/* Full Preset Dropdown */}
              <div>
                <label className="text-xs text-slate-500 block mb-1">
                  Or pick from all available industrial presets:
                </label>
                <select
                  value={selectedPresetId}
                  onChange={(e) => handleSelectPresetFromList(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-700 focus:outline-none focus:ring-1 focus:ring-blue-500"
                >
                  <option value="custom">-- Custom Size ({config.widthMm} × {config.heightMm} mm) --</option>
                  {THERMAL_ROLL_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Right 5 cols: Clean Visual Label Preview */}
            <div className="md:col-span-5 bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col items-center justify-center min-h-[260px]">
              <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-3 flex items-center">
                <Maximize2 className="w-3.5 h-3.5 mr-1" />
                Visual Preview
              </div>

              {/* Visual Roll & Label Container */}
              <div
                className="relative bg-slate-200/70 border border-slate-300 rounded-lg p-3 flex flex-col items-center justify-center shadow-inner"
                style={{ width: previewMaxBox + 36, minHeight: previewMaxBox + 36 }}
              >
                {/* Simulated Label Sticker */}
                <div
                  className="bg-white rounded border border-slate-400/80 shadow-sm flex flex-col items-center justify-center p-2 text-center transition-all duration-200"
                  style={{
                    width: previewW,
                    height: previewH,
                  }}
                >
                  <span className="text-[10px] font-bold text-slate-800 font-mono leading-tight">
                    {config.widthMm} × {config.heightMm}
                  </span>
                  <span className="text-[9px] text-slate-400 font-mono">mm</span>
                  <span className="mt-1 text-[8.5px] uppercase font-semibold px-1 py-0.2 rounded bg-blue-50 text-blue-700 border border-blue-200">
                    {isPortrait ? 'Portrait' : 'Landscape'}
                  </span>
                </div>

                {/* Gap Indicator */}
                {config.mediaType === 'gap' && (
                  <div className="mt-1 w-full flex items-center justify-center">
                    <span className="text-[9px] font-mono text-slate-500 bg-white/70 px-1 rounded border border-dashed border-slate-300">
                      gap: {config.gapConfig?.gapHeightMm ?? 2}mm
                    </span>
                  </div>
                )}
              </div>

              <div className="mt-3 text-center text-[11px] text-slate-500">
                Print Area: <span className="font-semibold text-slate-700 font-mono">{config.widthMm} × {config.heightMm} mm</span>
                <span className="text-slate-400 block text-[10px]">
                  ({(config.widthMm / 25.4).toFixed(1)}" × {(config.heightMm / 25.4).toFixed(1)}")
                </span>
              </div>
            </div>
          </div>

          {/* Advanced Hardware & Sensor Settings (Collapsible) */}
          <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
            <button
              type="button"
              onClick={() => setShowAdvanced(!showAdvanced)}
              className="w-full px-4 py-2.5 bg-slate-50/80 hover:bg-slate-100 flex items-center justify-between text-xs font-semibold text-slate-700 transition"
            >
              <div className="flex items-center space-x-2">
                <Printer className="w-3.5 h-3.5 text-slate-500" />
                <span>Advanced Printer & Sensor Settings (Optional)</span>
              </div>
              {showAdvanced ? (
                <ChevronDown className="w-4 h-4 text-slate-400" />
              ) : (
                <ChevronRight className="w-4 h-4 text-slate-400" />
              )}
            </button>

            {showAdvanced && (
              <div className="p-4 border-t border-slate-200 space-y-4 text-xs bg-white">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {/* Resolution DPI */}
                  <div>
                    <label className="text-xs font-medium text-slate-700 block mb-1">
                      Printhead Resolution
                    </label>
                    <select
                      value={config.headDpi}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          headDpi: (parseInt(e.target.value, 10) || 300) as HeadDpi,
                        }))
                      }
                      className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded text-xs focus:outline-none"
                    >
                      <option value={203}>203 DPI (Standard Desktop)</option>
                      <option value={300}>300 DPI (High-Density Industrial)</option>
                      <option value={600}>600 DPI (Ultra-Precision Micro)</option>
                    </select>
                  </div>

                  {/* Print Method */}
                  <div>
                    <label className="text-xs font-medium text-slate-700 block mb-1">
                      Print Method
                    </label>
                    <select
                      value={config.directThermal ? 'direct' : 'transfer'}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          directThermal: e.target.value === 'direct',
                        }))
                      }
                      className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded text-xs focus:outline-none"
                    >
                      <option value="direct">Direct Thermal (No ribbon)</option>
                      <option value="transfer">Thermal Transfer (Ribbon)</option>
                    </select>
                  </div>

                  {/* Post-Print Presentation */}
                  <div>
                    <label className="text-xs font-medium text-slate-700 block mb-1">
                      Post-Print Action
                    </label>
                    <select
                      value={config.postPrintAction}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          postPrintAction: e.target.value as PostPrintAction,
                        }))
                      }
                      className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded text-xs focus:outline-none"
                    >
                      <option value="tear_off">Tear-off (Standard)</option>
                      <option value="auto_cutter">Auto-Cutter</option>
                      <option value="peel_off">Peel-off / Dispenser</option>
                      <option value="rewind">Internal Rewind</option>
                    </select>
                  </div>
                </div>

                {/* Optical Sensor Type */}
                <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <Radio className="w-3.5 h-3.5 text-slate-500" />
                    <span className="text-slate-600 font-medium">Tracking Sensor:</span>
                  </div>
                  <div className="flex space-x-2">
                    {[
                      { type: 'transmissive', label: 'Transmissive (Gap / Notch)' },
                      { type: 'reflective', label: 'Reflective (Black Mark)' },
                      { type: 'none', label: 'None (Continuous)' },
                    ].map((s) => (
                      <button
                        key={s.type}
                        type="button"
                        onClick={() => setConfig((prev) => ({ ...prev, sensorType: s.type as SensorType }))}
                        className={`px-2.5 py-1 rounded border text-[11px] transition ${
                          config.sensorType === s.type
                            ? 'bg-blue-50 border-blue-500 text-blue-700 font-medium'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-3.5 border-t border-slate-100 flex items-center justify-between bg-slate-50/70">
          <div className="text-xs text-slate-500 font-mono">
            {config.widthMm} × {config.heightMm} mm ({isPortrait ? 'Portrait' : 'Landscape'})
          </div>

          <div className="flex items-center space-x-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-100 transition"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onApply(config);
                onClose();
              }}
              className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-xs transition flex items-center space-x-1.5"
            >
              <Check className="w-4 h-4" />
              <span>Apply Size to Canvas</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
