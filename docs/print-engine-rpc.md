# ANLAbel.PrintEngine JSON-RPC 2.0 Contract

Transport: line-delimited UTF-8 (no BOM) JSON-RPC 2.0 over `stdin`/`stdout`. All diagnostics write to `stderr` only.

## Methods & Timeouts

| Method | Timeout | Purpose |
|---|---|---|
| `system.ping` | 5 s | Liveness check (`{ status: "ok" }`). |
| `system.info` | 30 s | Returns engine name, version (`2.0.0`), framework (`net8.0-windows`), and capability list. |
| `system.shutdown` | 5 s | Graceful sidecar exit. |
| `printer.discover` | 15 s | Enumerates real Windows print queues and paper sizes via `PrinterDiscoveryService`. |
| `print.preflight` | 60 s | Runs `PrintPreflightValidator` across template + rows; returns `{ isSuccess, issues }`. |
| `print.preview` | 60 s | Computes preview plan metadata and contract hashes. |
| `print.previewRaster` | 60 s | Renders 300 DPI WPF PNG (`pngBase64`, `pixelWidth`, `pixelHeight`, `pngSha256`, `documentHash`, `outputContractHash`). |
| `print.dispatch` | 10 min | Dispatches batch via `PrintService.PrintRowsWithResultAsync` and records durable audit entry. |
| `print.monitorSpool` | 15 s | Queries `WindowsSpoolJobStatusReader` for spool job state. |
| `data.getSheetNames` / `data.getSheetsWithPreview` / `data.loadSheet` | 60 s | Reads CSV/XLSX/XLS/XLSM by file path via `ExcelDataService`. |
| `data.watchFile` / `data.unwatchFile` / `data.pollChanges` | 30 s | Tracks file modification stamps for live reload on disk edits. |
| `history.record` / `history.query` / `history.get` / `history.delete` / `history.clear` / `history.reprint` | 30 s | Durable audit persistence and manifest-verified 1-click reprint. |

## Standard Error Codes
- `-32700` Parse error
- `-32600` Invalid request
- `-32601` Method not found
- `-32602` Invalid params
- `-32603` Internal error
- `-32004` Not found
- `-32009` Manifest mismatch
- `-32010` Printer unavailable
- `-32011` Data read error
- `-32012` Audit store error
