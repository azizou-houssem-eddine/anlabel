/**
 * Operator Station Barcode Scanner Listener & Auto-Focus Input
 * High-speed USB HID keyboard-wedge interception (<50ms inter-key interval)
 * with automatic dataset lookup and touch-first manual fallback.
 */

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Barcode, Search, X, CheckCircle2, AlertTriangle, Loader2 } from 'lucide-react';
import { useOperatorStore } from '../store/operatorStore';

interface ScannerListenerProps {
  className?: string;
  autoFocus?: boolean;
}

export const ScannerListener: React.FC<ScannerListenerProps> = ({
  className = '',
  autoFocus = true,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [manualInput, setManualInput] = useState<string>('');

  const {
    scannedBarcode,
    scanMatchStatus,
    matchedRecordSummary,
    errorMessage,
    handleBarcodeScanned,
    clearScanResult,
  } = useOperatorStore();

  // Wedge scanner buffer and timing trackers
  const bufferRef = useRef<string>('');
  const lastKeyTimeRef = useRef<number>(0);
  const keyIntervalsRef = useRef<number[]>([]);

  // Refocus input field to maintain scanner capture readiness
  const focusInput = useCallback(() => {
    if (inputRef.current && document.activeElement !== inputRef.current) {
      inputRef.current.focus();
    }
  }, []);

  // Initial auto-focus
  useEffect(() => {
    if (autoFocus) {
      focusInput();
    }
  }, [autoFocus, focusInput]);

  // Global window-level keyboard wedge listener
  useEffect(() => {
    const handleWindowKeyDown = (e: KeyboardEvent) => {
      // Don't intercept if user is typing in another text input/textarea
      const target = e.target as HTMLElement;
      const isOtherInput =
        target &&
        target !== inputRef.current &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA');

      if (isOtherInput) {
        return;
      }

      const now = performance.now();
      const timeDiff = now - lastKeyTimeRef.current;
      lastKeyTimeRef.current = now;

      // Reset buffer if gap exceeds wedge burst threshold (> 180ms)
      if (timeDiff > 180) {
        bufferRef.current = '';
        keyIntervalsRef.current = [];
      }

      // Handle barcode termination (Enter / Carriage Return)
      if (e.key === 'Enter') {
        const buffered = bufferRef.current.trim();
        const intervals = keyIntervalsRef.current;

        // Calculate average inter-character latency
        const avgInterval =
          intervals.length > 0
            ? intervals.reduce((acc, v) => acc + v, 0) / intervals.length
            : 999;

        // Industrial barcode wedge condition: burst of >= 2 chars with avg latency < 65ms
        const isHardwareBurst = buffered.length >= 2 && (avgInterval < 65 || timeDiff < 65);

        if (isHardwareBurst || (document.activeElement === inputRef.current && buffered.length > 0)) {
          e.preventDefault();
          e.stopPropagation();

          const codeToLookup = buffered.length > 0 ? buffered : manualInput.trim();
          if (codeToLookup) {
            handleBarcodeScanned(codeToLookup);
            setManualInput('');
            bufferRef.current = '';
            keyIntervalsRef.current = [];
          }
          return;
        }

        // Reset buffer if Enter arrived without valid barcode
        bufferRef.current = '';
        keyIntervalsRef.current = [];
        return;
      }

      // Accumulate printable single characters
      if (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) {
        bufferRef.current += e.key;
        if (bufferRef.current.length > 1) {
          keyIntervalsRef.current.push(timeDiff);
        }
      }
    };

    window.addEventListener('keydown', handleWindowKeyDown, { capture: true });
    return () => {
      window.removeEventListener('keydown', handleWindowKeyDown, { capture: true });
    };
  }, [handleBarcodeScanned, manualInput]);

  // Handle manual Enter or Lookup button press
  const handleManualSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const query = manualInput.trim();
    if (query) {
      handleBarcodeScanned(query);
      setManualInput('');
      focusInput();
    }
  };

  const handleClear = () => {
    setManualInput('');
    clearScanResult();
    focusInput();
  };

  return (
    <div className={`flex flex-col space-y-2 select-none ${className}`}>
      {/* Scanner Status Header */}
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center space-x-2">
          <div className="relative flex items-center justify-center">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping absolute opacity-75" />
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 relative" />
          </div>
          <span className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
            <Barcode className="w-4 h-4 text-blue-600" /> Hardware Scanner Auto-Focus
          </span>
        </div>
        <span className="text-[11px] font-medium bg-slate-100 text-slate-500 px-2 py-0.5 rounded border border-slate-200">
          HID Wedge &lt;50ms
        </span>
      </div>

      {/* Main Touch Search Bar */}
      <form onSubmit={handleManualSubmit} className="relative flex items-center">
        <div className="absolute left-3.5 flex items-center pointer-events-none text-slate-400">
          {scanMatchStatus === 'searching' ? (
            <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
          ) : (
            <Search className="w-5 h-5 text-slate-500" />
          )}
        </div>

        <input
          ref={inputRef}
          type="text"
          value={manualInput}
          onChange={(e) => setManualInput(e.target.value)}
          placeholder="Scan barcode or type SKU..."
          className="w-full h-14 pl-11 pr-28 text-base font-semibold text-slate-900 bg-white border-2 border-slate-300 rounded-xl shadow-inner focus:outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100 transition placeholder:text-slate-400"
          autoComplete="off"
          spellCheck={false}
        />

        <div className="absolute right-2 flex items-center space-x-1">
          {manualInput && (
            <button
              type="button"
              onClick={handleClear}
              className="p-2 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition min-w-[40px] min-h-[40px] flex items-center justify-center"
              title="Clear input"
            >
              <X className="w-5 h-5" />
            </button>
          )}

          <button
            type="submit"
            disabled={!manualInput.trim()}
            className="h-10 px-4 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 disabled:opacity-40 disabled:hover:bg-blue-600 text-white font-bold text-xs rounded-lg shadow transition flex items-center justify-center"
          >
            LOOKUP
          </button>
        </div>
      </form>

      {/* Real-Time Scan Feedback Feedback Card */}
      {scanMatchStatus !== 'idle' && (
        <div
          className={`p-3 rounded-xl border flex items-start space-x-3 transition-all ${
            scanMatchStatus === 'found'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
              : scanMatchStatus === 'not_found'
              ? 'bg-rose-50 border-rose-300 text-rose-900'
              : 'bg-blue-50 border-blue-200 text-blue-900'
          }`}
        >
          <div className="mt-0.5 shrink-0">
            {scanMatchStatus === 'found' && (
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
            )}
            {scanMatchStatus === 'not_found' && (
              <AlertTriangle className="w-5 h-5 text-rose-600" />
            )}
            {scanMatchStatus === 'searching' && (
              <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
            )}
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono font-bold text-sm truncate">
                {scannedBarcode || 'Querying...'}
              </span>
              <span
                className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                  scanMatchStatus === 'found'
                    ? 'bg-emerald-200 text-emerald-800'
                    : scanMatchStatus === 'not_found'
                    ? 'bg-rose-200 text-rose-800'
                    : 'bg-blue-200 text-blue-800'
                }`}
              >
                {scanMatchStatus === 'found'
                  ? 'MATCH FOUND'
                  : scanMatchStatus === 'not_found'
                  ? 'NO MATCH'
                  : 'SEARCHING'}
              </span>
            </div>

            {matchedRecordSummary && (
              <p className="text-xs text-slate-700 mt-1 font-medium truncate">
                {matchedRecordSummary}
              </p>
            )}

            {errorMessage && (
              <p className="text-xs text-rose-700 mt-1 font-medium">
                {errorMessage}
              </p>
            )}
          </div>

          <button
            onClick={clearScanResult}
            className="text-slate-400 hover:text-slate-600 p-1 -mr-1 -mt-1 rounded"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
};
