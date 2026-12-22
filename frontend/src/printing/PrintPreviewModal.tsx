/**
 * C# Sidecar 300 DPI Print Preview Modal (WS4)
 * Renders the exact WPF print scene via `print.previewRaster` and passes
 * `outputContractHash` to `print.dispatch` for print-preview parity.
 */
import React, { useEffect, useState } from 'react';
import { X, Printer, Loader2, AlertCircle, CheckCircle2, Eye } from 'lucide-react';
import { LabelTemplate } from '../canvas/types';
import { DataRow } from '../data/types';
import { isTauriEnvironment, printService } from './printService';

export interface PrintPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  template: LabelTemplate;
  activeRow?: DataRow | null;
  printerName: string;
}

export const PrintPreviewModal: React.FC<PrintPreviewModalProps> = ({
  isOpen,
  onClose,
  template,
  activeRow,
  printerName,
}) => {
  const [loading, setLoading] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<{
    pngBase64: string;
    pixelWidth: number;
    pixelHeight: number;
    dpiX: number;
    dpiY: number;
    documentHash: string;
    outputContractHash: string;
    pngSha256?: string;
  } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (!isTauriEnvironment()) {
      setError('300 DPI C# raster preview is only available in the ANLAbel desktop app.');
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);
    setPreview(null);

    printService
      .previewRaster(template, activeRow ?? null, 1, printerName || undefined)
      .then((res) => {
        if (!cancelled) setPreview(res);
      })
      .catch((err) => {
        if (!cancelled) setError(String(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, template, activeRow, printerName]);

  if (!isOpen) return null;

  const handlePrintVerified = async () => {
    setPrinting(true);
    setError(null);
    try {
      const res = await printService.submitPrintJob({
        template,
        rows: activeRow ? [activeRow as Record<string, string>] : undefined,
        printerName,
        copies: 1,
        description: `Verified Preview Print - ${template.name || 'Label'}`,
        expectedOutputContractHash: preview?.outputContractHash || undefined,
      });
      if (res.outcome === 'Failed') {
        setError(res.errorMessage || 'Print dispatch failed.');
      } else {
        onClose();
      }
    } catch (err) {
      setError(String(err));
    } finally {
      setPrinting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-3xl w-full flex flex-col overflow-hidden max-h-[90vh]">
        <div className="h-12 px-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Eye className="w-4 h-4 text-blue-600" />
            <h2 className="font-semibold text-sm text-slate-800">C# Print Engine Raster Preview</h2>
          </div>
          <button onClick={onClose} className="p-1 hover:bg-slate-200 rounded text-slate-500">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 p-6 bg-slate-100 flex flex-col items-center justify-center overflow-auto min-h-[320px]">
          {loading && (
            <div className="flex items-center space-x-2 text-slate-600 text-sm">
              <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
              <span>Rendering 300 DPI print scene in ANLAbel.PrintEngine...</span>
            </div>
          )}

          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-700 text-xs flex items-center space-x-2 max-w-lg">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {preview && (
            <div className="space-y-3 flex flex-col items-center">
              <img
                src={`data:image/png;base64,${preview.pngBase64}`}
                alt="300 DPI Print Preview"
                className="max-h-[55vh] max-w-full bg-white shadow-md border border-slate-300 rounded"
              />
              <div className="text-[11px] font-mono text-slate-600 flex flex-wrap gap-3 justify-center">
                <span>{preview.pixelWidth} × {preview.pixelHeight} px</span>
                <span>•</span>
                <span>{preview.dpiX}×{preview.dpiY} DPI</span>
                {preview.pngSha256 && (
                  <>
                    <span>•</span>
                    <span className="flex items-center text-emerald-700">
                      <CheckCircle2 className="w-3 h-3 mr-1" />
                      SHA256: {preview.pngSha256.slice(0, 12)}…
                    </span>
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="h-14 px-4 bg-white border-t border-slate-200 flex items-center justify-between">
          <span className="text-xs text-slate-500">
            Target queue: <strong>{printerName || 'Default'}</strong>
          </span>
          <div className="flex items-center space-x-2">
            <button
              onClick={onClose}
              className="px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md"
            >
              Close
            </button>
            <button
              onClick={handlePrintVerified}
              disabled={!preview || printing}
              className="px-4 py-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-md flex items-center space-x-1.5 disabled:opacity-50"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{printing ? 'Printing...' : 'Print Verified Scene'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
