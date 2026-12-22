/**
 * Modern Operator "Print Only" Station Kiosk
 * High-contrast, touch-first warehouse UI with hardware barcode scanner auto-focus,
 * big numeric quantity keypad, live WYSIWYG record preview, and tactile print trigger.
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  Printer,
  Maximize2,
  Minimize2,
  Volume2,
  VolumeX,
  Zap,
  LogOut,
  ChevronsLeft,
  ChevronLeft,
  ChevronRight,
  ChevronsRight,
  ZoomIn,
  ZoomOut,
  Maximize,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Database,
} from 'lucide-react';
import { useOperatorStore } from '../store/operatorStore';
import { useCanvasStore } from '../../canvas/store/canvasStore';
import { useDataStore } from '../../data/store/dataStore';
import { KonvaCanvas } from '../../canvas/components/KonvaCanvas';
import { ScannerListener } from './ScannerListener';
import { TouchKeypad } from './TouchKeypad';
import { loadStoredPinRecord, verifyPinRecord, PIN_POLICY } from '../pinSecurity';

interface OperatorStationProps {
  onExitKiosk?: () => void;
}

export const OperatorStation: React.FC<OperatorStationProps> = ({ onExitKiosk }) => {
  const previewContainerRef = useRef<HTMLDivElement | null>(null);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [failedPinAttempts, setFailedPinAttempts] = useState(0);
  const [pinLockedUntil, setPinLockedUntil] = useState<number>(0);
  const hasSupervisorPin = Boolean(loadStoredPinRecord());

  const {
    isFullscreen,
    toggleFullscreen,
    copies,
    selectedPrinter,
    availablePrinters,
    setSelectedPrinter,
    printStatus,
    lastJobId,
    errorMessage,
    triggerPrint,
    autoPrintOnScan,
    setAutoPrintOnScan,
    soundEnabled,
    setSoundEnabled,
    setKioskMode,
    stationId,
  } = useOperatorStore();

  const { template, zoomToFit, zoomIn, zoomOut } = useCanvasStore();

  const {
    dataset,
    viewIndices,
    activeRowIndex,
    firstRecord,
    prevRecord,
    nextRecord,
    lastRecord,
    getActiveRecord,
  } = useDataStore();

  const activeRecord = getActiveRecord();
  const totalRecords = viewIndices.length;
  const currentRecordNum = totalRecords > 0 ? activeRowIndex + 1 : 0;

  // Auto-fit canvas on mount and window resize
  useEffect(() => {
    const fitCanvas = () => {
      if (previewContainerRef.current) {
        const { clientWidth, clientHeight } = previewContainerRef.current;
        if (clientWidth > 100 && clientHeight > 100) {
          zoomToFit(clientWidth, clientHeight);
        }
      }
    };

    fitCanvas();
    const timer = setTimeout(fitCanvas, 150);
    window.addEventListener('resize', fitCanvas);

    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', fitCanvas);
    };
  }, [zoomToFit, template.widthMm, template.heightMm]);

  // Handle Exit Kiosk (enforces Supervisor PIN when configured)
  const handleExit = async () => {
    const storedPin = loadStoredPinRecord();
    if (storedPin) {
      if (Date.now() < pinLockedUntil) {
        const secs = Math.ceil((pinLockedUntil - Date.now()) / 1000);
        setPinError(`Too many failed attempts. Try again in ${secs}s.`);
        return;
      }
      const ok = await verifyPinRecord(pinInput, storedPin);
      if (!ok) {
        const nextAttempts = failedPinAttempts + 1;
        setFailedPinAttempts(nextAttempts);
        if (nextAttempts >= PIN_POLICY.MAX_FAILED_ATTEMPTS) {
          setPinLockedUntil(Date.now() + PIN_POLICY.LOCKOUT_MS);
          setFailedPinAttempts(0);
          setPinError('PIN locked for 60 seconds after 5 failed attempts.');
        } else {
          setPinError(`Invalid Supervisor PIN (${nextAttempts}/${PIN_POLICY.MAX_FAILED_ATTEMPTS}).`);
        }
        return;
      }
    }
    setPinInput('');
    setPinError(null);
    setKioskMode(false);
    if (onExitKiosk) {
      onExitKiosk();
    }
  };

  return (
    <div className="flex flex-col h-screen w-screen bg-slate-900 text-slate-100 select-none overflow-hidden font-sans">
      {/* Kiosk High-Visibility Header */}
      <header className="h-16 bg-slate-950 border-b border-slate-800 px-4 flex items-center justify-between shrink-0 shadow-md">
        {/* Left: Branding & Station Info */}
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center text-white font-extrabold text-lg shadow-lg">
            AL
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h1 className="font-bold text-base text-white tracking-tight">
                OPERATOR STATION
              </h1>
              <span className="text-[10px] bg-amber-500/20 text-amber-300 border border-amber-500/40 font-bold px-2 py-0.5 rounded-full uppercase tracking-wider">
                Print Only
              </span>
            </div>
            <p className="text-xs text-slate-400 flex items-center gap-1.5">
              <span>{stationId}</span>
              <span>•</span>
              <span className="text-slate-300 font-medium truncate max-w-[200px]">
                {template.name || 'Untitled'} ({template.widthMm} × {template.heightMm} mm)
              </span>
            </p>
          </div>
        </div>

        {/* Center: Printer Queue & Hardware Status */}
        <div className="hidden md:flex items-center space-x-2 bg-slate-900 border border-slate-800 rounded-xl px-3 py-1.5">
          <Printer className="w-5 h-5 text-blue-400" />
          <div className="flex flex-col">
            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
              Target Printer
            </span>
            <select
              value={selectedPrinter}
              onChange={(e) => setSelectedPrinter(e.target.value)}
              className="bg-transparent text-xs font-semibold text-white focus:outline-none cursor-pointer"
            >
              {availablePrinters.length === 0 ? (
                <option value="" className="bg-slate-900 text-white">
                  No printers found
                </option>
              ) : (
                availablePrinters.map((p) => (
                  <option key={p.name} value={p.name} className="bg-slate-900 text-white">
                    {p.name} {p.isDefault ? ' (Default)' : ''}
                  </option>
                ))
              )}
            </select>
          </div>
        </div>

        {/* Right: Station Toggles & Exit Guard */}
        <div className="flex items-center space-x-2">
          {/* Rapid Auto-Print Toggle */}
          <button
            type="button"
            onClick={() => setAutoPrintOnScan(!autoPrintOnScan)}
            className={`h-11 px-3 rounded-xl border font-bold text-xs flex items-center space-x-1.5 transition ${
              autoPrintOnScan
                ? 'bg-amber-500/20 border-amber-500 text-amber-300 shadow-amber-500/20 shadow'
                : 'bg-slate-900 hover:bg-slate-800 border-slate-800 text-slate-400'
            }`}
            title="When active, scanning a barcode immediately prints the label without pressing Print"
          >
            <Zap className={`w-4 h-4 ${autoPrintOnScan ? 'text-amber-400' : 'text-slate-500'}`} />
            <span className="hidden sm:inline">Auto-Print</span>
          </button>

          {/* Sound Toggle */}
          <button
            type="button"
            onClick={() => setSoundEnabled(!soundEnabled)}
            className="w-11 h-11 bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-xl text-slate-300 flex items-center justify-center transition shadow"
            title={soundEnabled ? 'Mute Sound Effects' : 'Enable Sound Effects'}
          >
            {soundEnabled ? (
              <Volume2 className="w-5 h-5 text-emerald-400" />
            ) : (
              <VolumeX className="w-5 h-5 text-slate-500" />
            )}
          </button>

          {/* Fullscreen Toggle */}
          <button
            type="button"
            onClick={toggleFullscreen}
            className="w-11 h-11 bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-xl text-slate-300 flex items-center justify-center transition shadow"
            title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
            aria-label="Toggle Fullscreen"
          >
            {isFullscreen ? <Minimize2 className="w-5 h-5" /> : <Maximize2 className="w-5 h-5" />}
          </button>

          {/* Exit Kiosk Button */}
          <button
            type="button"
            onClick={() => setShowExitConfirm(true)}
            className="h-11 px-3.5 bg-rose-600/20 hover:bg-rose-600 border border-rose-500/40 hover:border-rose-600 text-rose-300 hover:text-white rounded-xl font-bold text-xs flex items-center space-x-1.5 transition shadow"
            title="Exit to Designer"
          >
            <LogOut className="w-4 h-4" />
            <span className="hidden sm:inline">Exit</span>
          </button>
        </div>
      </header>

      {/* Main Kiosk Split Layout */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Pane (62%): Live WYSIWYG Label Preview & Navigation */}
        <section className="flex-[62] flex flex-col bg-slate-950/50 border-r border-slate-800 overflow-hidden relative">
          {/* Canvas Viewport Container */}
          <div
            ref={previewContainerRef}
            className="flex-1 bg-slate-900 relative overflow-hidden flex items-center justify-center"
          >
            {/* Embedded Konva Canvas */}
            <div className="w-full h-full pointer-events-auto">
              <KonvaCanvas />
            </div>

            {/* Read-Only Safety Shield: Blocks accidental object dragging/selection */}
            <div
              className="absolute inset-0 z-10 pointer-events-auto"
              title="Read-only label preview"
            />

            {/* Floating Canvas Zoom Controls */}
            <div className="absolute bottom-4 right-4 z-20 flex items-center space-x-1 bg-slate-950/80 backdrop-blur border border-slate-700 rounded-xl p-1 shadow-lg">
              <button
                type="button"
                onClick={zoomIn}
                className="w-9 h-9 rounded-lg hover:bg-slate-800 text-slate-300 flex items-center justify-center transition"
                title="Zoom In"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={zoomOut}
                className="w-9 h-9 rounded-lg hover:bg-slate-800 text-slate-300 flex items-center justify-center transition"
                title="Zoom Out"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (previewContainerRef.current) {
                    zoomToFit(
                      previewContainerRef.current.clientWidth,
                      previewContainerRef.current.clientHeight
                    );
                  }
                }}
                className="w-9 h-9 rounded-lg hover:bg-slate-800 text-slate-300 flex items-center justify-center transition"
                title="Fit to Window"
              >
                <Maximize className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Bottom Record Navigation Bar & Active Record Summary */}
          <div className="bg-slate-950 border-t border-slate-800 p-3 flex flex-col space-y-2 shrink-0">
            {/* Record Stepper (Touch targets >= 48px) */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center space-x-1">
                <button
                  type="button"
                  onClick={firstRecord}
                  disabled={totalRecords <= 1 || activeRowIndex <= 0}
                  className="w-12 h-12 bg-slate-900 hover:bg-slate-800 active:scale-95 disabled:opacity-30 disabled:active:scale-100 border border-slate-800 rounded-xl text-slate-300 flex items-center justify-center transition"
                  title="First Record"
                >
                  <ChevronsLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={prevRecord}
                  disabled={totalRecords <= 1 || activeRowIndex <= 0}
                  className="w-12 h-12 bg-slate-900 hover:bg-slate-800 active:scale-95 disabled:opacity-30 disabled:active:scale-100 border border-slate-800 rounded-xl text-slate-300 flex items-center justify-center transition"
                  title="Previous Record"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
              </div>

              <div className="flex items-center space-x-2 bg-slate-900 border border-slate-800 px-4 py-2 rounded-xl">
                <Database className="w-4 h-4 text-blue-400" />
                <span className="text-sm font-bold text-white">
                  Record {currentRecordNum} of {totalRecords || 1}
                </span>
                {dataset?.name && (
                  <span className="text-xs text-slate-400 hidden sm:inline">
                    ({dataset.name})
                  </span>
                )}
              </div>

              <div className="flex items-center space-x-1">
                <button
                  type="button"
                  onClick={nextRecord}
                  disabled={totalRecords <= 1 || activeRowIndex >= totalRecords - 1}
                  className="w-12 h-12 bg-slate-900 hover:bg-slate-800 active:scale-95 disabled:opacity-30 disabled:active:scale-100 border border-slate-800 rounded-xl text-slate-300 flex items-center justify-center transition"
                  title="Next Record"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={lastRecord}
                  disabled={totalRecords <= 1 || activeRowIndex >= totalRecords - 1}
                  className="w-12 h-12 bg-slate-900 hover:bg-slate-800 active:scale-95 disabled:opacity-30 disabled:active:scale-100 border border-slate-800 rounded-xl text-slate-300 flex items-center justify-center transition"
                  title="Last Record"
                >
                  <ChevronsRight className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Active Record Quick Metadata Chips */}
            {activeRecord && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-xs">
                {Object.entries(activeRecord)
                  .filter(([key]) => !key.startsWith('__'))
                  .slice(0, 4)
                  .map(([key, val]) => (
                    <div
                      key={key}
                      className="bg-slate-900/80 border border-slate-800/80 rounded-lg px-2.5 py-1.5 flex flex-col min-w-0"
                    >
                      <span className="text-[10px] uppercase font-bold text-slate-500 truncate">
                        {key}
                      </span>
                      <span className="font-semibold text-slate-200 truncate">
                        {val !== null && val !== undefined ? String(val) : '—'}
                      </span>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </section>

        {/* Right Pane (38%): Touch Actions, Scanner Bar & Big Print Trigger */}
        <section className="flex-[38] flex flex-col p-4 bg-slate-950 overflow-y-auto space-y-4">
          {/* 1. Barcode Scanner Auto-Focus Bar */}
          <div className="bg-slate-900 p-3.5 rounded-2xl border border-slate-800 shadow-sm">
            <ScannerListener />
          </div>

          {/* 2. Warehouse Touch Quantity Keypad */}
          <div className="flex-1 min-h-[300px]">
            <TouchKeypad />
          </div>

          {/* 3. Big Tactile Print Button Trigger (>= 72px) */}
          <div className="pt-1">
            <button
              type="button"
              onClick={triggerPrint}
              disabled={printStatus === 'spooling'}
              className={`w-full min-h-[76px] rounded-2xl font-black text-xl uppercase tracking-wider flex items-center justify-center space-x-3 transition-all duration-150 shadow-xl ${
                printStatus === 'idle'
                  ? 'bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 active:scale-[0.98] text-white shadow-emerald-900/40 ring-4 ring-emerald-500/20'
                  : printStatus === 'spooling'
                  ? 'bg-amber-500 text-white animate-pulse shadow-amber-900/40'
                  : printStatus === 'printed'
                  ? 'bg-emerald-500 text-white shadow-emerald-900/40'
                  : 'bg-rose-600 hover:bg-rose-500 text-white shadow-rose-900/40'
              }`}
            >
              {printStatus === 'idle' && (
                <>
                  <Printer className="w-8 h-8" />
                  <span>
                    PRINT {copies} {copies === 1 ? 'LABEL' : 'LABELS'}
                  </span>
                </>
              )}

              {printStatus === 'spooling' && (
                <>
                  <Loader2 className="w-8 h-8 animate-spin" />
                  <span>SPOOLING TO PRINTER...</span>
                </>
              )}

              {printStatus === 'printed' && (
                <>
                  <CheckCircle2 className="w-8 h-8 text-emerald-200" />
                  <span>PRINTED! (JOB #{lastJobId})</span>
                </>
              )}

              {printStatus === 'error' && (
                <>
                  <AlertCircle className="w-8 h-8 text-rose-200" />
                  <span className="text-base truncate max-w-[280px]">
                    PRINT ERROR — TAP TO RETRY
                  </span>
                </>
              )}
            </button>

            {/* Error Message Toast */}
            {errorMessage && printStatus === 'error' && (
              <div className="mt-2 p-2.5 bg-rose-950/80 border border-rose-800 rounded-xl text-xs text-rose-300 font-medium flex items-center space-x-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                <span className="truncate">{errorMessage}</span>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Exit Kiosk Confirmation Dialog */}
      {showExitConfirm && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-sm w-full p-6 text-center shadow-2xl space-y-4">
            <div className="w-12 h-12 rounded-full bg-rose-500/20 text-rose-400 border border-rose-500/30 flex items-center justify-center mx-auto">
              <LogOut className="w-6 h-6" />
            </div>

            <div>
              <h2 className="text-lg font-bold text-white">Exit Operator Station?</h2>
              <p className="text-xs text-slate-400 mt-1">
                {hasSupervisorPin
                  ? 'Enter Supervisor PIN to return to Designer mode.'
                  : 'Returning to Designer mode will re-enable visual editing tools and template modifications.'}
              </p>
            </div>

            {hasSupervisorPin && (
              <div className="space-y-2 text-left">
                <input
                  type="password"
                  inputMode="numeric"
                  value={pinInput}
                  onChange={(e) => {
                    setPinInput(e.target.value);
                    setPinError(null);
                  }}
                  placeholder="Supervisor PIN"
                  className="w-full h-11 px-3 rounded-xl bg-slate-950 border border-slate-700 text-white text-center tracking-widest font-mono focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
                {pinError && <p className="text-xs text-rose-400 text-center">{pinError}</p>}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowExitConfirm(false)}
                className="h-12 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-sm rounded-xl border border-slate-700 transition"
              >
                STAY IN KIOSK
              </button>
              <button
                type="button"
                onClick={handleExit}
                className="h-12 bg-rose-600 hover:bg-rose-500 text-white font-bold text-sm rounded-xl shadow transition"
              >
                CONFIRM EXIT
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
