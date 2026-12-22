# Original User Request

## Initial Request — 2026-10-20T19:47:14Z

A modern, production-grade Windows desktop application for visual label design and high-speed batch printing, built with **Tauri v2** (Rust backend + React / TypeScript / Tailwind CSS / shadcn/ui frontend). The application surpasses AzureLabel by pairing a responsive Konva.js WYSIWYG design canvas with native Windows Spooler RAW printing (`winspool.drv` via the Rust `windows` crate), self-contained `.lblz` template archives, dual-mode data binding (in-app grid + external CSV/Excel sync), Excel-like formulas, an Operator Station kiosk mode, and direct hardware command generators for TSC TSPL/TSPL2, ESC/POS, and Zebra ZPL.

Working directory: d:/programation/label tool
Integrity mode: development

## Requirements

### R1. Tauri v2 Desktop Shell & Native Windows Spooler Integration
1. **Desktop Shell**: High-performance desktop application built on Tauri v2 utilizing the native Windows WebView2 runtime.
2. **Native Windows Spooler RAW Printing**: Rust backend interfaces directly with `winspool.drv` using the official `windows::Win32::Graphics::Printing` APIs (`OpenPrinterW`, `StartDocPrinterW` with `pDataType = RAW`, `WritePrinter`, `EndDocPrinter`, `ClosePrinter`). Pushes raw command bytes (TSPL, ESC/POS, ZPL) directly through installed Windows printer driver queues with zero driver rasterization overhead.
3. **Network & Direct Socket Printing**: Support direct raw TCP/IP socket printing (port 9100) for networked thermal printers.
4. **Live Command Stream Inspector**: Live debug panel allowing operators to inspect generated command streams and payload byte sizes before dispatching print jobs.

### R2. WYSIWYG Canvas (React + Konva.js) & Media Geometry
1. **Visual Canvas**: Drag-and-drop 2D design canvas built with React and Konva.js supporting millimeter-precise scaling, customizable DPI (203, 300, 600 DPI), magnetic snap-to-grid/objects, multi-element alignment/distribution, rotation (0°, 90°, 180°, 270°), zoom, and an undo/redo history stack.
2. **Media Geometry**: Full support for continuous rolls, gap/black-mark thermal rolls, and multi-label sheet media (Avery presets, custom N×M grids, with start-cell selection for printing on partially used sheets).
3. **Element Symbology**: Supports text with custom typography, shapes, dynamic auto-fit images, and 1D/2D barcodes (Code 128, EAN-13, UPC-A, Code 39, QR Code, Data Matrix, PDF417) with human-readable text toggles.

### R3. Self-Contained Template Archive (.lblz)
Label templates save and load as single-file zip archives (`.lblz`) containing `template.json`, embedded image assets, custom fonts, data field bindings, and an auto-generated raster thumbnail preview (`thumbnail.png`). Transferring a `.lblz` file between machines restores the complete template without broken external asset links.

### R4. Dual-Mode Data Engine & Excel-like Formulas
1. **Dual Data Modes**: Built-in editable spreadsheet grid for fast manual data entry, plus live binding to external CSV and Excel (.xlsx/.xls) files with automatic re-read upon disk change.
2. **Formula Engine**: Excel-compatible expression engine (`CONCAT`, `DATE_ADD`, `IF`, `PAD_LEFT`, `UPPER`), auto-incrementing serial counters with customizable padding/step, and GS1 check-digit calculations.

### R5. Production Utilities & Operator Station Mode
1. **Operator "Print Only" Station**: A locked-down kiosk interface hiding design tools and restricting warehouse/shop-floor workers to record selection, quantity adjustments, and print triggering.
2. **Print Audit History**: SQLite/local persistent audit log recording timestamps, template paths, record counts, target printer queues, and status, featuring a 1-click exact re-print function for past batches.

### R6. Automated Verification Harness & Synthetic Datasets
Include synthetic test datasets (multi-thousand record CSV/Excel files with Unicode and edge-case numbers) and automated tests:
1. Rust unit tests for Win32 print spooler communication, raw buffer formatting, and `.lblz` archive serialization.
2. Frontend unit/integration tests verifying barcode symbology validity, formula calculations, and canvas coordinate transformations.
3. Automated end-to-end build verification producing an executable desktop bundle.

## Acceptance Criteria

### Tauri v2 & Windows Spooler Execution
- [ ] Rust print engine successfully opens a named Windows printer queue in RAW mode (`DOC_INFO_1W` `pDataType = RAW`) and writes raw byte buffers without GDI raster distortion.
- [ ] Network TCP socket output cleanly transmits raw command streams to port 9100 with configurable timeouts.
- [ ] Live Command Stream Inspector accurately displays generated TSPL/ESC-POS/ZPL commands and exact byte counts.

### Canvas & Barcode Symbology
- [ ] Canvas accurately renders elements at 203, 300, and 600 DPI matching physical millimeter/inch dimensions.
- [ ] All 1D (Code 128, EAN-13, UPC-A, Code 39) and 2D (QR Code, Data Matrix, PDF417) barcodes generate scan-valid symbology verified programmatically against reference decoders.
- [ ] Partially used label sheets correctly offset printing to start at the user-selected cell without corrupting page layout.

### Data Engine & Expressions
- [ ] Embedded spreadsheet grid and external CSV/Excel import seamlessly populate variable canvas elements.
- [ ] Expression engine successfully computes string operations, date arithmetic, conditional logic, and auto-incrementing counters across 1,000+ records in under 2 seconds.

### Packaging & Utility Features
- [ ] Saving a template produces a valid `.lblz` archive that can be reopened in an isolated environment with 100% asset fidelity.
- [ ] Operator Station mode cleanly hides canvas editing tools and restricts the interface to print execution.
- [ ] Print history reliably logs jobs and enables 1-click re-printing of previous batches.
- [ ] Test suite executes cleanly and passes 100% of automated tests.


## Follow-up — 2026-10-20T20:19:18Z

USER DIRECTIVE: Do not rewrite printing. The cloned repository (ANLAbel) already has working, production-grade printing in `src/ANLAbel.Printing` (PrintService.cs, WindowsSpoolJobStatusReader.cs, PrintPreflightValidator.cs, LabelVisualRenderer.cs, etc.) and core models in `src/ANLAbel.Core`. 

Preserve and reuse the existing C# printing engine instead of rewriting it from scratch in Rust. Align all milestones to leverage the existing `ANLAbel.Printing` and `ANLAbel.Core` code.


## Follow-up — 2026-10-20T20:20:06Z

Architecture confirmed:
1. Shell: Tauri v2 + React / Tailwind CSS / shadcn/ui + Konva.js visual canvas.
2. Printing & Core Engine: The existing `src/ANLAbel.Printing` and `src/ANLAbel.Core` C# assemblies are packaged as a native C# background sidecar (`ANLAbel.PrintEngine`) that Tauri communicates with via standard IPC / JSON-RPC.
3. No rewriting of printing logic: The C# sidecar directly executes `PrintService.cs`, `WindowsSpoolJobStatusReader.cs`, and `PrintPreflightValidator.cs`.

Re-align Milestone 1 and all subsequent milestones to wrap and execute the existing C# engine.


## Follow-up — 2026-10-20T20:28:58Z

CRITICAL USER DIRECTIVE:
"stick with it do not over engeneer whats already implemented do not need to reimpliment"

1. CANCEL / DROP all raw protocol generation (TSPL, ESC/POS, ZPL). Do NOT write protocol generators or mock socket protocols.
2. Stick 100% with the existing `src/ANLAbel.Printing` driver-based printing engine (`PrintService.cs`, `PrintPreflightValidator.cs`, `WindowsSpoolJobStatusReader.cs`, `LabelVisualRenderer.cs`).
3. Focus strictly on:
   - Modernizing the UI layout and experience (better, more usable than AzureLabel / classic WPF).
   - Packaging the existing C# engine cleanly.
   - Preserving all existing functionality without reinventing wheels.


## Follow-up — 2026-10-20T20:31:13Z

CRITICAL USER DIRECTIVE:
"not only that but no over engneering everything that we would implement and is already implemented we wouldn't remake"

RULE OF ABSOLUTE REUSE (ZERO RE-CREATION):
1. Barcodes: Reuse `src/ANLAbel.Barcode/` directly. DO NOT rewrite barcode generators.
2. Excel / CSV Data: Reuse `src/ANLAbel.Data/` directly. DO NOT rewrite CSV/Excel parsers.
3. Geometry & Models: Reuse `src/ANLAbel.Core/` directly. DO NOT recreate template or coordinate schemas.
4. Printing & Spooler: Reuse `src/ANLAbel.Printing/` directly.
5. Project Persistence: Reuse `src/ANLAbel.Project/` directly.

Only touch and build what does NOT exist:
- Modern UI layer (replacing dated WPF aesthetics with modern styling/usability).
- High-value utility gaps: `.lblz` bundle packaging, operator print-only kiosk mode, and print audit log.
Everything else is strictly imported and called as-is. Stop all re-implementations.


## Follow-up — 2026-10-21T15:04:34Z

Server resumed after restart. Please revive all monitors, verify Milestone 1 Gate (worker_m1_it2 remediation completed with cargo test and npm build passing), and advance to Milestone 2 (Modern Canvas & Symbologies). Continue autonomous execution.


## Follow-up — 2026-10-21T15:58:15Z

Server resumed after restart. Please revive monitors and advance execution.
Status: Milestone 2 (Modern Canvas & Symbologies) has been fully audited with verdict CLEAN (npm build clean, 28/28 cargo tests, 204/204 e2e tests, 55/55 barcode tests, and 18/18 canvas tests passing).
Proceed to Milestone 3 (Media Geometry & .lblz Archive Bundle). Continue autonomous execution.
