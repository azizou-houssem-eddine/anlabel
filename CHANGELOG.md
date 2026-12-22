# Changelog

## [2.0.0] - 2026-12-22

### Added
- Tauri v2 desktop shell (`src-tauri`) with Rust JSON-RPC 2.0 sidecar bridge (`EngineClient`) and native Windows file dialogs (`open_template_file_dialog`, `save_template_file_dialog`, `open_data_file_dialog`).
- Self-contained `ANLAbel.PrintEngine` win-x64 sidecar exposing 21 JSON-RPC methods over `ANLAbel.Printing`, `ANLAbel.Data`, and `ANLAbel.Core`: `system.*`, `printer.discover`, `print.preflight`, `print.preview`, `print.previewRaster`, `print.dispatch`, `print.monitorSpool`, `data.*`, and `history.*`.
- Fail-closed desktop printing, printer discovery, preflight validation, and file dialogs (zero silent mock/simulation fallbacks in desktop mode).
- Real canvas PNG thumbnail capture on `.lblz` save.
- Durable sidecar audit history (`history.query`, `history.reprint`, `history.clear`).
- Operator Station Tauri fullscreen API integration and PBKDF2-SHA256 Supervisor PIN exit guard with lockout.
- Automated verification suites: Rust bridge tests (`cargo test`), frontend ship-readiness tests (`npm --prefix frontend run test`), and real sidecar binary use-case tests (`scripts/Test-SidecarUseCases.mjs`).
- Windows NSIS (`.exe`) and WiX MSI (`.msi`) installer packaging via `scripts/Build-TauriRelease.ps1` and GitHub Actions CI.

### Removed
- Raw TSPL/WinSpool/TCP-9100 Rust modules (`src-tauri/src/network`, `src-tauri/src/spooler`) and raw command stream UI from `App.tsx`.
