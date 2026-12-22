/**
 * Warehouse Touch Quantity Keypad
 * Big, glove-friendly numeric keypad and batch presets for shop-floor operators.
 * Touch targets >= 48px with tactile feedback and input validation.
 */

import React from 'react';
import { Delete, RotateCcw, Plus, Minus, Layers } from 'lucide-react';
import { useOperatorStore } from '../store/operatorStore';

interface TouchKeypadProps {
  className?: string;
  maxCopies?: number;
}

export const TouchKeypad: React.FC<TouchKeypadProps> = ({
  className = '',
  maxCopies = 99999,
}) => {
  const {
    copies,
    keypadDigit,
    keypadBackspace,
    keypadClear,
    keypadPreset,
    incrementCopies,
  } = useOperatorStore();

  const presets = [
    { label: '+1', value: 1 },
    { label: '+5', value: 5 },
    { label: '+10', value: 10 },
    { label: '+25', value: 25 },
    { label: '+50', value: 50 },
    { label: '+100', value: 100 },
  ];

  const numKeys = [
    ['7', '8', '9'],
    ['4', '5', '6'],
    ['1', '2', '3'],
  ];

  return (
    <div
      className={`flex flex-col space-y-3 bg-white p-4 rounded-2xl border-2 border-slate-200 shadow-sm select-none ${className}`}
    >
      {/* Keypad Title & Quantity Readout */}
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-1.5 text-slate-700">
          <Layers className="w-4 h-4 text-blue-600" />
          <span className="text-xs font-bold uppercase tracking-wider">Print Quantity</span>
        </div>
        <span className="text-[11px] font-semibold text-slate-400">
          Max: {maxCopies.toLocaleString()}
        </span>
      </div>

      {/* Big Digital Readout with Stepper Buttons */}
      <div className="flex items-center space-x-2 bg-slate-50 p-2 rounded-xl border border-slate-200">
        <button
          type="button"
          onClick={() => incrementCopies(-1)}
          disabled={copies <= 1}
          className="w-14 h-14 bg-white hover:bg-slate-100 active:scale-95 disabled:opacity-30 disabled:active:scale-100 border border-slate-300 rounded-xl text-slate-700 font-bold flex items-center justify-center shadow-sm transition"
          aria-label="Decrease quantity by 1"
        >
          <Minus className="w-6 h-6" />
        </button>

        <div className="flex-1 flex flex-col items-center justify-center">
          <div className="text-3xl font-mono font-extrabold text-slate-900 tracking-tight">
            {copies.toLocaleString()}
          </div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 -mt-1">
            {copies === 1 ? 'Label' : 'Labels'}
          </span>
        </div>

        <button
          type="button"
          onClick={() => incrementCopies(1)}
          disabled={copies >= maxCopies}
          className="w-14 h-14 bg-white hover:bg-slate-100 active:scale-95 disabled:opacity-30 disabled:active:scale-100 border border-slate-300 rounded-xl text-slate-700 font-bold flex items-center justify-center shadow-sm transition"
          aria-label="Increase quantity by 1"
        >
          <Plus className="w-6 h-6" />
        </button>
      </div>

      {/* Preset Increment Chips */}
      <div className="grid grid-cols-6 gap-1.5">
        {presets.map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => keypadPreset(p.value, 'add')}
            className="h-12 bg-blue-50 hover:bg-blue-100 active:bg-blue-600 active:text-white active:scale-95 border border-blue-200 rounded-lg text-blue-700 font-bold text-xs flex items-center justify-center transition shadow-sm"
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* Big Numeric Touch Grid (3x4) */}
      <div className="grid grid-cols-3 gap-2">
        {numKeys.map((row) =>
          row.map((digit) => (
            <button
              key={digit}
              type="button"
              onClick={() => keypadDigit(digit)}
              className="h-14 bg-slate-100 hover:bg-slate-200 active:bg-slate-300 active:scale-95 text-slate-900 font-bold text-xl rounded-xl border border-slate-300 shadow-sm flex items-center justify-center transition"
            >
              {digit}
            </button>
          ))
        )}

        {/* Clear Button */}
        <button
          type="button"
          onClick={keypadClear}
          className="h-14 bg-rose-50 hover:bg-rose-100 active:bg-rose-200 active:scale-95 text-rose-700 font-bold text-xs uppercase tracking-wider rounded-xl border border-rose-200 shadow-sm flex flex-col items-center justify-center transition"
          title="Reset to 1"
        >
          <RotateCcw className="w-4 h-4 mb-0.5" />
          <span>CLEAR</span>
        </button>

        {/* Zero */}
        <button
          type="button"
          onClick={() => keypadDigit('0')}
          className="h-14 bg-slate-100 hover:bg-slate-200 active:bg-slate-300 active:scale-95 text-slate-900 font-bold text-xl rounded-xl border border-slate-300 shadow-sm flex items-center justify-center transition"
        >
          0
        </button>

        {/* Backspace Button */}
        <button
          type="button"
          onClick={keypadBackspace}
          className="h-14 bg-amber-50 hover:bg-amber-100 active:bg-amber-200 active:scale-95 text-amber-700 font-bold text-xs uppercase tracking-wider rounded-xl border border-amber-200 shadow-sm flex flex-col items-center justify-center transition"
          title="Backspace"
        >
          <Delete className="w-4 h-4 mb-0.5" />
          <span>BACK</span>
        </button>
      </div>
    </div>
  );
};
