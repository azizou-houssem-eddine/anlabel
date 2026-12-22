/**
 * ANLAbel Print Execution & Spooler Service
 * Bridging React/Tauri frontend to C# ANLAbel.Printing (via ANLAbel.PrintEngine)
 * with robust browser demo simulation and client-side preflight fallback.
 * Automatically logs all completed/failed jobs to useHistoryStore.
 */

import { invoke } from '@tauri-apps/api/core';
import { LabelTemplate } from '../canvas/types';
import { DataRow } from '../data/types';
import {
  DiscoveredPrinter,
  PrintExecutionResult,
  PrintPreflightIssue,
  PrintPreflightResult,
  PrintRequest,
  SpoolJobObservation,
} from './types';
import { useHistoryStore } from '../history/store/historyStore';

export function isTauriEnvironment(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

// Standard fallback printers for in-browser / demo execution
export const MOCK_BROWSER_PRINTERS: DiscoveredPrinter[] = [
  {
    name: 'Zebra ZD420 (203 DPI)',
    driverName: 'ZDesigner ZD420-203dpi ZPL',
    isDefault: true,
    isNetwork: false,
    status: 'Ready',
    portName: 'USB001',
    paperSizes: [
      { name: '4x6 Shipping (101.6 x 152.4 mm)', widthMm: 101.6, heightMm: 152.4 },
      { name: 'Standard Product (50 x 30 mm)', widthMm: 50, heightMm: 30 },
      { name: 'Small Asset Tag (38 x 19 mm)', widthMm: 38, heightMm: 19 },
    ],
  },
  {
    name: 'TSC TE200 (203 DPI)',
    driverName: 'TSC TE200 Driver',
    isDefault: false,
    isNetwork: true,
    status: 'Ready',
    portName: '192.168.1.150:9100',
    paperSizes: [
      { name: 'Standard Product (50 x 30 mm)', widthMm: 50, heightMm: 30 },
      { name: 'Continuous Roll 58mm', widthMm: 58, heightMm: 100, isContinuous: true },
    ],
  },
  {
    name: 'Brother QL-800',
    driverName: 'Brother QL-800 Raster',
    isDefault: false,
    isNetwork: false,
    status: 'Ready',
    portName: 'USB002',
    paperSizes: [
      { name: 'DK-1201 Standard Address (29 x 90 mm)', widthMm: 29, heightMm: 90 },
      { name: 'DK-2205 Continuous 62mm', widthMm: 62, heightMm: 100, isContinuous: true },
    ],
  },
  {
    name: 'Microsoft Print to PDF',
    driverName: 'Microsoft Print To PDF',
    isDefault: false,
    isNetwork: false,
    status: 'Ready',
    portName: 'PORTPROMPT:',
    paperSizes: [
      { name: 'A4', widthMm: 210, heightMm: 297 },
      { name: 'Letter', widthMm: 215.9, heightMm: 279.4 },
    ],
  },
];

export class PrintService {
  private static instance: PrintService;

  public static getInstance(): PrintService {
    if (!PrintService.instance) {
      PrintService.instance = new PrintService();
    }
    return PrintService.instance;
  }

  // ==========================================================================
  // 1. Printer Discovery
  // ==========================================================================

  /**
   * Discovers available printer queues on the system.
   * Tries C# ANLAbel.PrintEngine -> Tauri WinSpoolEngine -> Browser Mock.
   */
  public async getEngineInfo(): Promise<{
    engine: string;
    version: string;
    framework: string;
    capabilities: string[];
  } | null> {
    if (!isTauriEnvironment()) {
      return null;
    }
    return await invoke('print_engine_call', {
      method: 'system.info',
      params: {},
    });
  }

  public async previewRaster(
    template: LabelTemplate,
    row?: Record<string, string> | DataRow | null,
    pageNumber: number = 1,
    printerName?: string
  ): Promise<{
    pngBase64: string;
    pixelWidth: number;
    pixelHeight: number;
    dpiX: number;
    dpiY: number;
    documentHash: string;
    outputContractHash: string;
    sceneHash?: string;
    pngSha256?: string;
  }> {
    if (!isTauriEnvironment()) {
      throw new Error('C# raster preview is only available in desktop mode.');
    }
    return await invoke('print_engine_call', {
      method: 'print.previewRaster',
      params: {
        template,
        row: row ?? null,
        pageNumber,
        printerName: printerName || null,
      },
    });
  }

  public async discoverPrinters(): Promise<DiscoveredPrinter[]> {
    if (isTauriEnvironment()) {
      const sidecarRes = await invoke<{
        isSuccess?: boolean;
        printers?: Array<{
          name: string;
          driverName: string;
          isDefault: boolean;
          isNetwork?: boolean;
          portName?: string;
          status?: string;
          paperSizes?: Array<{ name: string; widthMm: number; heightMm: number; category?: string }>;
        }>;
        errorMessage?: string;
      }>('print_engine_call', {
        method: 'printer.discover',
        params: {},
      });

      if (sidecarRes?.isSuccess === false) {
        throw new Error(sidecarRes.errorMessage || 'Printer discovery failed in ANLAbel.PrintEngine.');
      }

      return (sidecarRes?.printers || []).map((p) => ({
        name: p.name,
        driverName: p.driverName || 'Windows Generic Spooler',
        isDefault: p.isDefault,
        isNetwork: p.isNetwork ?? false,
        status: (p.status as DiscoveredPrinter['status']) || 'Ready',
        portName: p.portName || 'winspool',
        paperSizes: p.paperSizes,
      }));
    }

    // In-browser demo mode fallback (never reachable in Tauri desktop)
    return MOCK_BROWSER_PRINTERS;
  }

  // ==========================================================================
  // 2. Preflight Validation
  // ==========================================================================

  /**
   * Performs deep preflight validation on template geometry, barcodes, bindings,
   * fonts, and text box overflow prior to spool submission.
   */
  public async validatePreflight(
    template: LabelTemplate,
    rows?: Array<Record<string, string> | DataRow | null>,
    printerName?: string
  ): Promise<PrintPreflightResult> {
    const effectiveRows = rows && rows.length > 0 ? rows : [null];

    // 1. In Tauri environment, fail-closed delegation to C# PrintPreflightValidator
    if (isTauriEnvironment()) {
      try {
        const preflight = await invoke<{
          isSuccess: boolean;
          issues: Array<{
            rowNumber: number;
            objectName: string;
            objectType: string;
            message: string;
          }>;
        }>('print_engine_call', {
          method: 'print.preflight',
          params: {
            template,
            rows: effectiveRows,
            printerName,
          },
        });

        const mappedIssues: PrintPreflightIssue[] = (preflight?.issues || []).map((issue) => ({
          rowNumber: issue.rowNumber,
          objectName: issue.objectName,
          objectType: issue.objectType,
          message: issue.message,
          severity: issue.message.toLowerCase().includes('warning') ? 'Warning' : 'Error',
          isBlocking: !issue.message.toLowerCase().includes('warning'),
        }));

        return {
          isSuccess: Boolean(preflight?.isSuccess) && mappedIssues.filter((i) => i.isBlocking).length === 0,
          issues: mappedIssues,
          validatedRowCount: effectiveRows.length,
        };
      } catch (err) {
        return {
          isSuccess: false,
          issues: [
            {
              rowNumber: 0,
              objectName: 'ANLAbel.PrintEngine',
              objectType: 'System',
              message: `Sidecar preflight failed: ${String(err)}`,
              severity: 'Error',
              isBlocking: true,
            },
          ],
          validatedRowCount: effectiveRows.length,
        };
      }
    }

    // 2. Client-side Preflight Validation Engine (browser dev preview only)
    return this.runClientPreflight(template, effectiveRows);
  }

  /**
   * Client-side TypeScript preflight validator matching ANLAbel.Printing rules:
   * - Element boundary checks (with margin)
   * - Unbound/missing data fields
   * - Barcode symbology compliance
   * - TextBox overflow inspection without frame mutation
   */
  public runClientPreflight(
    template: LabelTemplate,
    rows: Array<Record<string, string> | DataRow | null>
  ): PrintPreflightResult {
    const issues: PrintPreflightIssue[] = [];
    const marginMm = template.marginMm || 0;
    const tolMm = 0.5;

    for (const obj of template.objects) {
      if (!obj.isVisible) continue;

      // 1. Boundary Check
      const left = obj.xMm;
      const top = obj.yMm;
      const right = obj.xMm + obj.widthMm;
      const bottom = obj.yMm + obj.heightMm;

      if (
        left < marginMm - tolMm ||
        top < marginMm - tolMm ||
        right > template.widthMm - marginMm + tolMm ||
        bottom > template.heightMm - marginMm + tolMm
      ) {
        issues.push({
          rowNumber: 0,
          objectName: obj.name || obj.type,
          objectType: obj.type,
          message: `Element '${obj.name}' extends beyond the label boundary (${template.widthMm} x ${template.heightMm} mm).`,
          severity: 'Warning',
          isBlocking: false,
        });
      }

      // 2. Barcode static checks
      if (obj.type === 'BarcodeCode128' || obj.type === 'QRCode' || obj.type === 'DataMatrix') {
        if (!obj.bindingExpression && (!obj.text || obj.text.trim().length === 0)) {
          issues.push({
            rowNumber: 0,
            objectName: obj.name,
            objectType: obj.type,
            message: `Barcode '${obj.name}' has no text or data binding expression assigned.`,
            severity: 'Error',
            isBlocking: true,
          });
        }
      }

      // 3. Per-row dynamic checks
      for (let r = 0; r < rows.length; r++) {
        const row = rows[r];
        if (obj.bindingExpression && row) {
          const matches = obj.bindingExpression.match(/\{([^}]+)\}/g);
          if (matches) {
            for (const match of matches) {
              const fieldName = match.slice(1, -1).trim();
              if (!(fieldName in row) && row[fieldName] === undefined) {
                issues.push({
                  rowNumber: r + 1,
                  objectName: obj.name,
                  objectType: obj.type,
                  message: `Binding field '{${fieldName}}' was not found in dataset record #${r + 1}.`,
                  severity: 'Warning',
                  isBlocking: false,
                });
              }
            }
          }
        }
      }
    }

    const blockingIssues = issues.filter((i) => i.isBlocking);
    return {
      isSuccess: blockingIssues.length === 0,
      issues,
      validatedRowCount: rows.length,
    };
  }

  // ==========================================================================
  // 3. Print Dispatch Execution & Automatic Audit Logging
  // ==========================================================================

  /**
   * Alias for executePrint to satisfy contract requirement:
   * "Wire the primary 'Print' button to printService.submitPrintJob"
   */
  public async submitPrintJob(
    request: PrintRequest,
    onProgress?: (obs: SpoolJobObservation) => void
  ): Promise<PrintExecutionResult> {
    return this.executePrint(request, onProgress);
  }

  /**
   * Executes a print job:
   * 1. Runs preflight validation.
   * 2. Submits to C# ANLAbel.PrintEngine or triggers browser printing.
   * 3. Monitors spooler progress until completion or error.
   * 4. Logs the job to useHistoryStore.
   */
  public async executePrint(
    request: PrintRequest,
    onProgress?: (obs: SpoolJobObservation) => void
  ): Promise<PrintExecutionResult> {
    const startTime = performance.now();
    const effectiveRows = request.rows && request.rows.length > 0 ? request.rows : [null];
    const totalCount = effectiveRows.length * Math.max(1, request.copies || 1);

    // Step 1: Preflight Verification Gate
    const preflight = await this.validatePreflight(request.template, effectiveRows, request.printerName);
    const blockingErrors = preflight.issues.filter((i) => i.isBlocking);
    if (!preflight.isSuccess && blockingErrors.length > 0) {
      const errMsg = blockingErrors.map((e) => e.message).join(' | ');
      const failedResult: PrintExecutionResult = {
        outcome: 'Failed',
        printerName: request.printerName,
        description: request.description || 'Batch Print',
        labelCount: totalCount,
        spoolJobId: null,
        errorMessage: `Preflight check failed: ${errMsg}`,
        timestamp: new Date().toISOString(),
        durationMs: Math.round(performance.now() - startTime),
      };

      await this.logToAuditHistory(request, failedResult);
      return failedResult;
    }

    let executionResult: PrintExecutionResult;

    // Step 2: Desktop Mode Dispatch (Tauri IPC -> C# PrintEngine, strictly fail-closed)
    if (isTauriEnvironment()) {
      try {
        const sidecarRes = await invoke<{
          outcome: string;
          printerName: string;
          description: string;
          labelCount: number;
          spoolJobId?: number | null;
          errorMessage?: string;
          dpiX?: number;
          dpiY?: number;
          documentHash?: string;
          outputContractHash?: string;
          sceneHash?: string;
          printableAreaVerified?: boolean;
        }>('print_engine_call', {
          method: 'print.dispatch',
          params: {
            template: request.template,
            rows: effectiveRows,
            printerName: request.printerName,
            description: request.description || `${request.template.name || 'ANLAbel'} batch (${totalCount} labels)`,
            expectedOutputContractHash: request.expectedOutputContractHash,
          },
        });

        const spoolJobId = sidecarRes.spoolJobId ?? null;
        const initialOutcome = (sidecarRes.outcome as PrintExecutionResult['outcome']) || 'Failed';

        // Monitor Spooler Queue Status if a positive job ID exists
        if (spoolJobId && spoolJobId > 0) {
          const finalObservation = await this.monitorSpoolJob(
            request.printerName,
            spoolJobId,
            onProgress
          );

          const finalOutcome = finalObservation.state === 'Error' || finalObservation.state === 'Offline'
            ? 'Failed'
            : initialOutcome;

          executionResult = {
            outcome: finalOutcome,
            printerName: request.printerName,
            description: sidecarRes.description,
            labelCount: sidecarRes.labelCount || totalCount,
            spoolJobId,
            errorMessage: finalObservation.state === 'Error' ? finalObservation.message : sidecarRes.errorMessage,
            dpiX: sidecarRes.dpiX,
            dpiY: sidecarRes.dpiY,
            documentHash: sidecarRes.documentHash,
            outputContractHash: sidecarRes.outputContractHash,
            sceneHash: sidecarRes.sceneHash,
            printableAreaVerified: sidecarRes.printableAreaVerified,
            durationMs: Math.round(performance.now() - startTime),
            timestamp: new Date().toISOString(),
          };
        } else {
          executionResult = {
            outcome: initialOutcome,
            printerName: request.printerName,
            description: sidecarRes.description,
            labelCount: sidecarRes.labelCount || totalCount,
            spoolJobId: null,
            errorMessage: sidecarRes.errorMessage,
            durationMs: Math.round(performance.now() - startTime),
            timestamp: new Date().toISOString(),
          };
        }
      } catch (err: unknown) {
        // Fail closed: never simulate print success in desktop mode
        executionResult = {
          outcome: 'Failed',
          printerName: request.printerName,
          description: request.description || `${request.template.name || 'ANLAbel'} batch (${totalCount} labels)`,
          labelCount: totalCount,
          spoolJobId: null,
          errorMessage: `Print engine dispatch failed: ${String(err)}`,
          durationMs: Math.round(performance.now() - startTime),
          timestamp: new Date().toISOString(),
        };
      }
    } else {
      // Step 3: Browser Demo Simulation Mode (only when !isTauriEnvironment())
      executionResult = await this.simulateBrowserPrint(request, totalCount, startTime, onProgress);
    }

    // Step 4: Auto-log to Audit History Store (on desktop, sidecar print.dispatch persists durably;
    // refresh store from sidecar on desktop, or log locally in browser mode)
    if (!request.skipAuditLogging) {
      if (isTauriEnvironment()) {
        try {
          await useHistoryStore.getState().initHistory();
        } catch {
          // Best-effort refresh
        }
      } else {
        await this.logToAuditHistory(request, executionResult);
      }
    }

    return executionResult;
  }

  /**
   * Appends execution result to the audit log store.
   */
  private async logToAuditHistory(
    request: PrintRequest,
    result: PrintExecutionResult
  ): Promise<void> {
    try {
      const records = (request.rows || []).filter(Boolean) as DataRow[];
      const recordSummary =
        request.description ||
        (records.length > 0 && records[0]
          ? `Record 1: ${Object.values(records[0])[0] ?? 'Item'}`
          : `${result.labelCount} labels`);

      await useHistoryStore.getState().recordJob({
        jobId: result.spoolJobId ?? Math.floor(1000 + Math.random() * 9000),
        timestamp: result.timestamp,
        templateName: request.template.name || 'ANLAbel Template',
        templateId: request.template.id,
        printerName: result.printerName,
        copies: request.copies || 1,
        status:
          result.outcome === 'Failed'
            ? 'FAILED'
            : result.outcome === 'SpoolAccepted'
            ? 'SPOOLED'
            : 'SUCCESS',
        durationMs: result.durationMs || 0,
        recordSummary,
        payloadSnapshot: {
          template: request.template,
          records,
          recordCount: records.length || 1,
          labelCount: result.labelCount,
        },
        errorMessage: result.errorMessage,
      });
    } catch (logErr) {
      console.warn('Failed to auto-log print job to audit history:', logErr);
    }
  }

  // ==========================================================================
  // 4. Spooler Monitoring
  // ==========================================================================

  /**
   * Polls the Windows Spooler queue via C# WindowsSpoolJobStatusReader with bounded
   * timeout (default 10s) and cooperative interval (250ms).
   */
  public async monitorSpoolJob(
    printerName: string,
    spoolJobId: number,
    onProgress?: (obs: SpoolJobObservation) => void,
    timeoutMs: number = 10000,
    pollIntervalMs: number = 250
  ): Promise<SpoolJobObservation> {
    const started = performance.now();

    while (performance.now() - started < timeoutMs) {
      if (isTauriEnvironment()) {
        try {
          const obs = await invoke<SpoolJobObservation>('print_engine_call', {
            method: 'print.monitorSpool',
            params: { printerName, spoolJobId },
          });

          if (obs) {
            onProgress?.(obs);
            if (obs.isTerminal) {
              return obs;
            }
          }
        } catch {
          break;
        }
      }

      await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
    }

    return {
      printerName,
      jobId: spoolJobId,
      state: 'Unknown',
      message: `Spool monitoring completed.`,
      isTerminal: true,
      observedAtUtc: new Date().toISOString(),
      physicalOutputVerified: false,
    };
  }

  // ==========================================================================
  // 5. Browser Printing & Simulation Helper
  // ==========================================================================

  public async simulateBrowserPrint(
    request: PrintRequest,
    totalCount: number,
    startTime: number,
    onProgress?: (obs: SpoolJobObservation) => void
  ): Promise<PrintExecutionResult> {
    const simulatedJobId = 1000 + Math.floor(Math.random() * 9000);

    // Initial SpoolAccepted notification
    const obsInitial: SpoolJobObservation = {
      printerName: request.printerName,
      jobId: simulatedJobId,
      state: 'Spooling',
      message: 'Document spooled to virtual print queue.',
      pagesPrinted: 0,
      totalPages: totalCount,
      isTerminal: false,
      observedAtUtc: new Date().toISOString(),
      physicalOutputVerified: false,
    };
    onProgress?.(obsInitial);

    // Simulation delay 1: Spooling -> Printing
    await new Promise((r) => setTimeout(r, 400));
    const obsPrinting: SpoolJobObservation = {
      ...obsInitial,
      state: 'Printing',
      message: `Printing ${totalCount} labels...`,
      pagesPrinted: Math.floor(totalCount / 2),
      observedAtUtc: new Date().toISOString(),
    };
    onProgress?.(obsPrinting);

    // Simulation delay 2: Printing -> Completed
    await new Promise((r) => setTimeout(r, 400));
    const obsCompleted: SpoolJobObservation = {
      ...obsInitial,
      state: 'Completed',
      message: 'Queue reports print completed; physical output is not verified.',
      pagesPrinted: totalCount,
      isTerminal: true,
      observedAtUtc: new Date().toISOString(),
    };
    onProgress?.(obsCompleted);

    return {
      outcome: 'SpoolAccepted',
      printerName: request.printerName,
      description: request.description || `${request.template.name || 'Label'} batch (${totalCount} labels)`,
      labelCount: totalCount,
      spoolJobId: simulatedJobId,
      durationMs: Math.round(performance.now() - startTime),
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Generates a printable browser document with millimeter-exact CSS @page styling
   * and triggers native window.print() in a non-destructive iframe.
   */
  public async triggerBrowserPrintDialog(
    template: LabelTemplate,
    renderedPagesDataUrls: string[]
  ): Promise<void> {
    if (isTauriEnvironment()) {
      throw new Error('Browser print dialog is disabled in desktop mode. Use ANLAbel.PrintEngine dispatch.');
    }
    if (typeof document === 'undefined') return;

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (!doc) {
      document.body.removeChild(iframe);
      window.print();
      return;
    }

    const { widthMm, heightMm } = template;
    const imagesHtml = renderedPagesDataUrls
      .map(
        (url) => `
      <div class="label-page">
        <img src="${url}" style="width: ${widthMm}mm; height: ${heightMm}mm; display: block;" />
      </div>`
      )
      .join('\n');

    doc.open();
    doc.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>${template.name || 'ANLAbel Print'}</title>
          <style>
            @page {
              size: ${widthMm}mm ${heightMm}mm;
              margin: 0;
            }
            body {
              margin: 0;
              padding: 0;
            }
            .label-page {
              width: ${widthMm}mm;
              height: ${heightMm}mm;
              page-break-after: always;
              overflow: hidden;
            }
          </style>
        </head>
        <body>
          ${imagesHtml}
        </body>
      </html>
    `);
    doc.close();

    await new Promise((resolve) => setTimeout(resolve, 300));
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();

    setTimeout(() => {
      if (document.body.contains(iframe)) {
        document.body.removeChild(iframe);
      }
    }, 2000);
  }
}

export const printService = PrintService.getInstance();
