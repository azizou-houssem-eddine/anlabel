# Project: Modern Tauri v2 Label Designer & Batch Printing System

## Rule of Absolute Reuse (Zero Re-Creation)
Per explicit user directives:
> "not only that but no over engneering everything that we would implement and is already implemented we wouldn't remake"

All existing, production-grade C# subsystems are preserved and reused directly:
1. **Printing & Spooler**: Reuse `src/ANLAbel.Printing/` directly (`PrintService.cs`, `PrintPreflightValidator.cs`, `WindowsSpoolJobStatusReader.cs`, `LabelVisualRenderer.cs`, `PrinterDiscoveryService.cs`). Zero rewrite of printing logic.
2. **Barcodes**: Reuse `src/ANLAbel.Barcode/` directly. Zero rewrite of barcode generators.
3. **Data Ingestion & Spreadsheets**: Reuse `src/ANLAbel.Data/` directly (`ExcelDataReader`, `PrintLogService`). Zero rewrite of CSV/Excel parsers.
4. **Core Geometry, Models & Formulas**: Reuse `src/ANLAbel.Core/` directly (`LabelTemplate`, `LabelObject`, `MmConverter`, `SnapCandidateSelector`, formula evaluator). Zero recreation of models.
5. **Template Persistence**: Reuse `src/ANLAbel.Project/` directly.

Only touch and build what does NOT exist in the C# codebase:
1. **Modern UI Layer**: Sleek, responsive, fluid desktop interface replacing dated WPF aesthetics (Tauri v2 + React 19 + Tailwind CSS + shadcn/ui + Konva.js visual canvas).
2. **High-Value Utility Gaps**:
   - `.lblz` single-file archive container (ZIP bundling `template.json`, `thumbnail.png`, embedded assets, fonts, and data).
   - Operator "Print Only" Station kiosk mode (locked-down UI, scanner auto-focus, touch quantity keypad, big print button).
   - Persistent print audit history log with 1-click batch re-print.

```
d:\programation\label tool\
├── src-tauri\                         # Tauri v2 Desktop Host & Bridge
│   ├── src\
│   │   ├── main.rs                    # Desktop shell entry
│   │   ├── lib.rs                     # Tauri command dispatcher
│   │   ├── sidecar\                   # ANLAbel.PrintEngine bridge
│   │   └── archive\                   # .lblz ZIP archive manager
│   └── tauri.conf.json
├── src\ANLAbel.PrintEngine\           # Native C# Host Bridging Existing Libraries
│   ├── ANLAbel.PrintEngine.csproj     # References ANLAbel.Printing, ANLAbel.Core, ANLAbel.Barcode, ANLAbel.Data
│   └── Program.cs                     # JSON-RPC listener executing PrintService, Preflight & Discovery
├── src\ANLAbel.Printing\              # REUSED AS-IS (No rewrite)
├── src\ANLAbel.Core\                  # REUSED AS-IS (No rewrite)
├── src\ANLAbel.Barcode\               # REUSED AS-IS (No rewrite)
├── src\ANLAbel.Data\                  # REUSED AS-IS (No rewrite)
├── src\ANLAbel.Project\               # REUSED AS-IS (No rewrite)
├── frontend\                          # Modern React 19 + Konva.js Desktop UI
│   ├── src\
│   │   ├── canvas\                    # Konva WYSIWYG 2D canvas (mm coordinates, 203/300/600 DPI)
│   │   ├── operator\                  # Operator Station kiosk mode ("Print Only")
│   │   ├── history\                   # Print audit history & 1-click reprint UI
│   │   └── stores\                    # Zustand state stores
│   └── package.json
└── e2e-tests\                         # Opaque-box E2E test suite (204 tests, TEST_READY.md)
```

## Streamlined Milestones

| # | Name | Scope | Dependencies | Status |
|---|------|-------|-------------|--------|
| M1 | Desktop Shell & C# Core Bridge | Tauri v2 shell, React foundation, `ANLAbel.PrintEngine` bridge to `ANLAbel.Printing` | none | DONE |
| M2 | Modern Canvas & Barcode Integration | Konva 2D WYSIWYG canvas, protected Text/TextBox contract, integrated with `ANLAbel.Core` & `ANLAbel.Barcode` | M1 | DONE |
| M3 | Media Geometry & .lblz Archive | Continuous/gap rolls, Avery sheet presets with start-cell offset, ZIP `.lblz` template packaging | M2 | DONE |
| M4 | High-Performance Data & Formulas | In-app data grid & CSV/Excel sync integrating `ANLAbel.Data` | M2 | DONE |
| M5 | Modern Operator Kiosk & Audit Log | Kiosk mode UI, scanner auto-focus, print history, 1-click batch re-print | M1, M4 | IN_PROGRESS |
| M6 | E2E Verification & Final Delivery | Validation against 204 automated tests (TEST_READY.md) and final delivery | M1-M5 | PLANNED |
