# ANLAbel Tauri v2 — Ship-Readiness Implementation Plan

**Status:** Active
**Created:** 2026-12-22
**Scope:** `frontend/` (React 19 + Konva + Zustand), `src-tauri/` (Rust/Tauri v2), `src/ANLAbel.PrintEngine` (C# JSON-RPC sidecar over the existing `ANLAbel.Printing/Core/Barcode/Data/Project` libraries).
**Out of scope (frozen):** the legacy WPF product in `src/ANLAbel.App` and its protected Text/TextBox contract (`AGENTS.md`). Do not modify it for this plan.

---

## 1. Definition of Ship-Ready

The Tauri v2 desktop app is shippable when a clean Windows 10/11 x64 machine can install it from the CI-produced installer, launch it, and complete every production workflow below **with zero simulated/mock paths in desktop mode**:

| # | Workflow | Ship gate |
|---|----------|-----------|
| 1 | Launch | Installed exe starts, spawns the bundled `ANLAbel.PrintEngine` sidecar, `system.ping` succeeds. |
| 2 | Printers | Real Windows queues come from C# `PrinterDiscoveryService`; no mock printer list. |
| 3 | Design | Canvas, Text/TextBox invariants, mm/DPI, snap, guides, undo/redo, barcodes, images work. |
| 4 | Templates | Native Open/Save dialogs read/write `.lblz` (real thumbnail, images, fonts) and import legacy `.anlabel` from the WPF app. |
| 5 | Data | In-app grid + CSV/XLSX/XLS loaded through the C# engine by file path; external file changes reload automatically. |
| 6 | Preflight | Blocking issues from C# `PrintPreflightValidator` are shown and block dispatch. |
| 7 | Print | Dispatch goes through C# `PrintService.PrintRowsWithResultAsync`; spool monitoring through `WindowsSpoolJobStatusReader`; any failure is surfaced as `Failed`/`Unknown`, never fake `SpoolAccepted`. |
| 8 | Preview | Print preview is rendered by the same C# renderer used for print (raster + hashes), not only the JS canvas. |
| 9 | Kiosk | Operator Station locks navigation behind a supervisor PIN, routes scanner/keypad to the same print path. |
| 10 | Audit | Every dispatch is persisted by the sidecar (survives app restart); 1-click reprint verifies the captured snapshot and records lineage. |
| 11 | Packaging | Versioned NSIS/MSI installer with icons, license, file associations, sidecar binary, uninstall. |
| 12 | Verification | CI runs real C#/Rust/frontend/package jobs; no synthetic "204/204" claim. Manual hardware checklist signed on ≥1 real thermal printer queue. |

---

## 2. Verified Current-State Gaps (evidence)

| Area | Gap | Evidence |
|------|-----|----------|
| Sidecar bridge | Tauri registers only `get_system_printers`, `print_raw_spool`, `print_raw_socket`; no `print_engine_call`; no sidecar spawn; `ANLAbel.PrintEngine` not in `ANLAbel.slnx`; no `externalBin`. | `src-tauri/src/lib.rs`, `src-tauri/tauri.conf.json`, `ANLAbel.slnx` |
| Missing commands | Frontend calls `print_engine_call`, `open_template_file_dialog`, `save_template_file_dialog` — none registered. | `printService.ts`, `excelImporter.ts`, `fileDialog.ts` |
| Silent fake success | On `print_engine_call` failure, `executePrint` catches and calls `simulateBrowserPrint()` → returns `SpoolAccepted` with a random job id. Printer discovery falls back to `MOCK_BROWSER_PRINTERS`; preflight falls back to a JS validator; file dialogs fall back to browser download. | `frontend/src/printing/printService.ts` |
| Directive violation | Raw TSPL editor / raw spool / raw TCP socket UI and Rust engines remain, contrary to follow-up directives (drop raw protocols, reuse `ANLAbel.Printing`). | `App.tsx`, `src-tauri/src/network`, `src-tauri/src/spooler` |
| Audit history | Stored in WebView IndexedDB/localStorage, not durable sidecar storage; `TEST_READY.md` claims SQLite. Two storage paths with duplicate logging risks. | `historyStore.ts`, `src-tauri/Cargo.toml` |
| Kiosk | Exit is a plain confirm dialog; no supervisor PIN; fullscreen uses browser API. | `OperatorStation.tsx`, `operatorStore.ts` |
| Data live sync | No file watcher / automatic reload on external CSV/XLSX change; desktop import path for Excel does not use a native path picker. | `frontend/src/data/**`, `excelImporter.ts` |
| Archive | Save passes `null` thumbnail (placeholder 1×1 PNG); no font asset embedding/loading (`role: 'font'` metadata unused); legacy `.anlabel` import unverified. | `Toolbar.tsx`, `lblzPackage.ts`, `thumbnailGenerator.ts` |
| Preview parity | Sidecar `print.preview` returns metadata only; kiosk/designer preview is the JS canvas. | `src/ANLAbel.PrintEngine/Program.cs` |
| Security | `csp: null`; `shell:default` capability for no reason; no dialog capability. | `tauri.conf.json`, `capabilities/default.json` |
| Versioning | Tauri `0.1.0`, WPF `0.266`, Cargo `0.1.0`, package `0.1.0`; no release script for Tauri. | `tauri.conf.json`, `Cargo.toml`, `eng/Version.props` |
| CI | Only .NET WPF build/tests. No frontend, Rust, sidecar publish, or installer job. | `.github/workflows/ci.yml` |
| Tests | `e2e-tests/` asserts on locally hard-coded mock objects (never imports app code); 204/204 in 0.07 s proves nothing. `TEST_READY.md` calls it "READY/VERIFIED". | `e2e-tests/specs/**`, `TEST_READY.md` |
| Repo | Zero commits; generated artifacts (`*.tsbuildinfo`, `vite.config.js/.d.ts`) tracked as untracked noise; misleading docs. | `git status` |
| Build host | No .NET SDK installed locally; C# changes must be verified in CI or after installing SDK 8. | `dotnet --list-sdks` |

---

## 3. Architecture Decisions

| ID | Decision | Rationale |
|----|----------|-----------|
| D1 | The C# `ANLAbel.PrintEngine` sidecar is the single source of truth for printer discovery, preflight, preview rasterization, print dispatch, spool monitoring, Excel/CSV loading, and audit persistence. Rust is a thin bridge: sidecar process lifecycle, JSON-RPC, native file dialogs. | User directive: reuse existing C# engine, zero re-creation. |
| D2 | Remove the raw protocol path (`print_raw_spool`, `print_raw_socket`, raw network/spooler Rust modules, raw payload UI). Original R1 raw features are superseded by later follow-up directives. | Explicit user directive; removes fail-open duplicate printing path. |
| D3 | Desktop builds fail closed. Mock printers, simulated prints, and browser download fallbacks are allowed only when `!isTauriEnvironment()` (browser dev preview), never inside the Tauri app. | A print app must never report success without printing. |
| D4 | Ship as **ANLAbel 2.0.0** (Tauri v2), replacing the WPF 0.266 app for new installs; keep `.anlabel` import and `.lblz` as native format. Installer must handle side-by-side/upgrade and file-association ownership explicitly. | Product continuity; avoids two "ANLAbel" apps fighting over queues/associations. |
| D5 | UI-layer TypeScript (Konva canvas, text layout, grid, formula preview, barcode preview) stays as the modern UI layer. Anything that affects printed output is validated by C# parity fixtures; client preflight is removed from desktop dispatch. | Keeps the modern UI while respecting reuse for the print path. |
| D6 | Audit history is persisted by the sidecar reusing `ANLAbel.Data.PrintLogs` (SQLite/durable store), with RPC methods for query/reprint. IndexedDB is not authoritative on desktop. | Requirement R5; durability and reprint proof. |
| D7 | Sidecar is bundled as a self-contained single-file win-x64 binary via Tauri `externalBin`, spawned with `CREATE_NO_WINDOW`. Requests are serialized inside Rust with per-method timeouts and crash recovery. | Reliability, no runtime prerequisite, stdout stays JSON-only. |

---

## 4. Workstreams and Tasks

### WS1 — Rust sidecar bridge (critical path)
- [x] `src-tauri/src/sidecar.rs`: `EngineClient` managing child process (`std::process::Command`, `CREATE_NO_WINDOW`), UTF-8 line-delimited JSON-RPC 2.0, request IDs, serialized mutex around write+read, timeouts (`system.ping` 5 s, `printer.discover` 15 s, `print.preflight`/`preview` 60 s, `print.dispatch` 10 min, `print.monitorSpool` 15 s, `data.*` 60 s, default 30 s), lazy spawn, kill+reset on timeout/EOF, stderr captured to app log, graceful `system.shutdown` on exit.
- [x] Sidecar path resolution: `ANLABEL_PRINT_ENGINE_PATH` env override → next to current exe (`ANLAbel.PrintEngine.exe`) → dev fallbacks (`src-tauri/binaries/ANLAbel.PrintEngine-x86_64-pc-windows-msvc.exe`, `src/ANLAbel.PrintEngine/bin/...`).
- [x] Register `print_engine_call(method, params) -> Result<serde_json::Value, String>` in `lib.rs`; map JSON-RPC `error` to `Err(message)`.
- [x] Remove `print_raw_spool`, `print_raw_socket`, `get_system_printers` commands and delete `src-tauri/src/network`, `src-tauri/src/spooler`, raw `models/print.rs`, `tests/adversarial_network_tests.rs`; drop `windows`, `thiserror`, `tauri-plugin-shell` deps.
- [x] Rust tests (`src-tauri/tests/sidecar_bridge_tests.rs` + unit tests): fake Node engine covering success, JSON-RPC error mapping, timeout+kill+respawn, crash/EOF recovery, sequential concurrency, large payload (≥1 MB), missing binary error. CI installs Node before `cargo test`.

### WS2 — Sidecar packaging & Tauri config
- [x] Add `src/ANLAbel.PrintEngine/ANLAbel.PrintEngine.csproj` to `ANLAbel.slnx` (CI compiles it).
- [x] `scripts/Build-Sidecar.ps1`: `dotnet publish src/ANLAbel.PrintEngine -c Release -r win-x64 --self-contained true -p:PublishSingleFile=true -p:IncludeNativeLibrariesForSelfExtract=true -p:DebugType=none -o src-tauri/binaries`, rename to `ANLAbel.PrintEngine-x86_64-pc-windows-msvc.exe`; ignore generated binary in `.gitignore`.
- [x] `tauri.conf.json`: version `2.0.0`, `bundle.externalBin: ["binaries/ANLAbel.PrintEngine"]`, targets `["nsis", "msi"]`, full icon set, publisher/copyright/license, `webviewInstallMode: downloadBootstrapper`, NSIS currentUser install mode, `.lblz`/`.anlabel` hints.
- [x] Add strict CSP (`default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' ipc: http://ipc.localhost`) and remove `shell:default` capability.
- [ ] Verify installer contains sidecar; works from paths with spaces and non-ASCII.

### WS3 — Native dialogs & archive completeness
- [ ] Rust commands using `tauri-plugin-dialog` (capability `dialog:default`):
  - `open_template_file_dialog() -> Result<Option<{path, bytes}>, String>` — filter `*.lblz`, `*.anlabel`; size limit 100 MB; cancel returns `None`.
  - `save_template_file_dialog(suggested_name, payload) -> Result<Option<String>, String>` — atomic temp-file + rename write; cancel returns `None`.
  - `open_data_file_dialog() -> Result<Option<String>, String>` — filters CSV/XLSX/XLS/XLSM; returns path for sidecar `data.*`.
- [ ] `fileDialog.ts`: in Tauri, cancel → `null`, error → throw visible error; **no** browser picker/download fallback. Browser tiers only when `!isTauriEnvironment()`.
- [ ] Toolbar save uses `captureCanvasThumbnail()` and passes real PNG blob so `thumbnail.png` is a true preview.
- [ ] Fonts: embed non-system fonts used by the template under `fonts/`, load via `FontFace` after unpack; or formally scope out with docs + removed acceptance claim. (Implement for R3 parity.)
- [ ] Legacy `.anlabel` import fixtures from WPF v0.266 (`{format, schemaVersion, template}` envelope); golden round-trip tests.

### WS4 — Print flow end-to-end & fail-closed frontend
- [ ] TS→C# template contract adapter + golden fixtures: serialize every `ObjectType` (Text, TextBox, shapes, line, barcodes, image) from TS and deserialize in C# `LabelTemplate` in sidecar tests; fix enum/property mismatches; no `as any` hand-waving.
- [ ] `printService.ts`:
  - `discoverPrinters`: Tauri → `print_engine_call('printer.discover')`; handle `{printers, errorMessage, isSuccess}`; map `PrinterPaperInfo` (`name,widthMm,heightMm,category`); remove mock/native fallbacks in Tauri.
  - `validatePreflight`: Tauri → sidecar only; map `{isSuccess, issues:[{rowNumber,objectName,objectType,message}]}`; errors → blocking failure.
  - `executePrint`: Tauri → `print_engine_call('print.dispatch', …)`; any rejection/error → `Failed` result + audit record; remove `simulateBrowserPrint` catch. Map full `PrintJobResult` (`outcome`, `spoolJobId`, hashes, `manifestFingerprint`, `userFacingStatus`).
  - `monitorSpoolJob`: map C# `SpoolJobObservation` (`printerName, jobId, state, message, pagesPrinted, totalPages, isTerminal, observedAtUtc, physicalOutputVerified, userFacingStatus`); errors → `Unknown` terminal observation.
  - Remove `triggerBrowserPrintDialog` from desktop path; keep browser demo functions only under `!isTauriEnvironment()`.
- [ ] `operatorStore.ts`: replace `invoke('get_system_printers')` with `printService.discoverPrinters()`.
- [ ] `App.tsx`: delete "Live Command Stream" raw tab, raw spool/socket cards and handlers; right panel shows sidecar/engine status + event log; printer selector stays.
- [ ] Preview parity: sidecar `print.previewRaster` (WPF `PreviewRasterizer`/shared renderer) returning base64 PNG + `documentHash`/`outputContractHash`/`dpiX`/`dpiY`; show in Preview/Kiosk before print; pass returned hash as `expectedOutputContractHash` to dispatch.

### WS5 — Durable audit history & reprint
- [ ] Sidecar JSON-RPC backed by existing `ANLAbel.Data.PrintLogs` stores: `history.query({page,pageSize,filter})`, `history.get(id)`, `history.record` (or automatic in `print.dispatch`), `history.reprint(id, expectedManifestFingerprint)` re-dispatching the captured snapshot; lineage `parentJobId`.
- [ ] Frontend `historyStore`: Tauri → sidecar RPCs (no IndexedDB as source of truth); single writer (avoid double logging); reprint calls sidecar and displays fail-closed mismatch errors.
- [ ] Verify schema/persistence across restart, pagination/filter/sort, CSV export, 1,000-entry cap behavior, corrupt snapshot rejection.

### WS6 — Operator Station hardening
- [ ] Supervisor PIN for exit and settings: setup + verify flow, PBKDF2 hash stored in app config (sidecar or Tauri store); lockout/throttle; default-off in dev.
- [ ] Fullscreen via Tauri window API (`getCurrentWindow().setFullscreen`), restoring on exit.
- [ ] Scanner listener, keypad, print button use the sidecar print path; blocking preflight reasons displayed; double-submit guard; queued print feedback.
- [ ] Manual wedge-scanner test (50 scans/s burst + human pause).

### WS7 — Data engine completion
- [ ] Desktop CSV/XLSX/XLS/XLSM open through `open_data_file_dialog` → sidecar `data.getSheetsWithPreview` / `data.loadSheet`; remove JSZip desktop fallback (dev browser only).
- [ ] External file live sync: sidecar `data.watchFile` / `data.unwatchFile` using `FileSystemWatcher` with debounce + Tauri events (`data://file-changed`) or sidecar event polling; frontend reloads preserving row/selection, surfaces reload/failed banners.
- [ ] Formula/binding parity fixtures TS vs C# (CONCAT, DATE_ADD, IF, PAD_LEFT, UPPER, COUNTER) so grid preview equals print output; document which engine is authoritative per path.

### WS8 — Sidecar protocol robustness
- [ ] `Program.cs`: ensure stdout is JSON-RPC only (stderr for logs), UTF-8 without BOM, serialize or guard shared static services, handle cancellation, validate inputs (paths, sizes), map all exceptions to JSON-RPC errors, add `system.info` (version, capability list).
- [ ] Document the RPC contract in `docs/print-engine-rpc.md` (methods, params, result shapes, error codes, timeouts).
- [ ] Sidecar tests: add `src/ANLAbel.PrintEngine.Tests` (or tests in `ANLAbel.UnitTests`) for template deserialization, DTO shapes, input validation, error mapping.

### WS9 — Raw path removal & documentation truth
- [ ] Delete raw modules/commands/tests/UI (see WS1/WS4); replace any diagnostic need with read-only sidecar status (engine version, queue count, last hashes).
- [ ] Rewrite `TEST_READY.md` / `PROJECT.md`: remove "204/204 verified" claim; reclassify synthetic specs as design checklists; mark milestones truthfully.
- [ ] Update `README.md`: separate legacy WPF vs Tauri v2; build/run/test instructions; architecture. Add `docs/TAURI_V2_ARCHITECTURE.md`.

### WS10 — Real verification replacing synthetic E2E
- [ ] Move `e2e-tests/specs` to docs/checklists or rewrite each spec to import real modules; delete the misleading runner report claim.
- [ ] Frontend tests: convert ad-hoc `frontend/test-m*.js/ts` into npm scripts (`npm test`); rewrite mock-class suites (`test-m5-contract.js`) to import real stores/modules; keep TS modules loadable via tsx/vitest.
- [ ] Integration smoke (Windows CI): build sidecar → spawn via Rust bridge harness or sidecar directly → scripted flow: `system.ping` → `data.loadSheet` fixture → `print.preflight` pass + blocking fixture → `print.previewRaster` → `history.query` → error cases. Add tauri-driver/WebDriver smoke if feasible for exe launch + `.lblz` open/save.
- [ ] Negative tests proving fail-closed: removing `print_engine_call` or sidecar must surface errors, never `SpoolAccepted`.
- [ ] Manual hardware checklist (`docs/RELEASE_CHECKLIST.md`): named thermal printer queue print + spool observation, media sizes, scanner, kiosk PIN, DPI scaling 100/150/200%, clean VM install/upgrade/uninstall.

### WS11 — Release engineering, CI, repo hygiene
- [ ] Single release version source (2.0.0) synced across `package.json`, `frontend/package.json`, `src-tauri/Cargo.toml`, `tauri.conf.json`, sidecar info + CI check that versions match. Keep WPF version script working only for WPF.
- [ ] `scripts/Build-TauriRelease.ps1`: sidecar publish → `npm ci` + frontend build/tests → `cargo test` → `npm run tauri build` → collect MSI/NSIS + SHA256 into `releases/ANLAbel-v2.0.0/`.
- [ ] CI workflow: jobs `dotnet` (slnx + unit + app regressions + sidecar tests), `frontend` (npm ci, build, tests), `rust` (fmt/clippy/test), `package` (tag/manual: sidecar + tauri bundle, upload artifacts). Pin .NET SDK matching `net8.0-windows`.
- [ ] Repo: add `.gitignore` rules (`*.tsbuildinfo`, `vite.config.js`, `vite.config.d.ts`, `src-tauri/binaries/`, `.agents/`, `*.bundle.mjs`), remove generated artifacts, baseline commit, push to GitHub, enable branch protection optional.
- [ ] Code signing decision (cert/Trusted Signing) or documented unsigned limitation.
- [ ] `CHANGELOG.md`, third-party license notices (`docs/license-notices.md` update for Tauri deps).

---

## 5. Sequencing & Exit Gates

```
P0  WS1 → WS2 → WS3 → WS4(dispatch/preflight)      [blocking: desktop usable & honest]
P1  WS8 + WS5 + WS6 + WS7 + WS4(preview raster)     [feature completeness]
P2  WS9 + WS11(security/config/repo)                [cleanup + hardening]
P3  WS10 + WS11(release/CI) → tag v2.0.0            [proof + package]
```

| Phase | Exit gate |
|-------|-----------|
| P0 | Installed exe launches sidecar; real queues listed; save/open `.lblz` works; printing a fixture template reaches C# `PrintService` and any failure is visible, never simulated. |
| P1 | Audit history survives restart + reprint verified; kiosk PIN; external data path picker + watcher; C# preview raster matches print scene. |
| P2 | Raw path gone, CSP/capabilities tightened, misleading docs corrected, repo committed and CI green for .NET/frontend/Rust. |
| P3 | CI produces installer artifact; clean-VM install/upgrade/uninstall passes; manual hardware checklist signed; tagged release published. |

---

## 6. Risks & Mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| TS `LabelTemplate` JSON ≠ C# `LabelTemplate` model (enums, nested style, images) | Sidecar rejects or misprints templates | Contract adapter + C# deserialization golden tests for every object type before relying on dispatch. |
| C# SDK absent on dev host | Sidecar edits unverified | Install .NET 8 SDK locally or rely on CI `dotnet` job; keep sidecar changes small and covered by CI compile. |
| Removing raw R1 features conflicts with original request wording | Scope disagreement | Documented decision D2; raw protocol mode can return post-ship as an explicit opt-in backed by C# code, not duplicate Rust engines. |
| Sidecar crash/hang during long batch | Frozen UI / partial print | Mutex + per-method timeout + kill/respawn; surface `Unknown` outcome and require operator reconciliation (never auto-retry). |
| Dispatch blocking for thousands of labels | UI timeout | Dedicated long timeout, busy/progress state, monitor spool after job id; no UI thread blocking (Tauri async command). |
| WebView2 missing on old Windows | Install failure | Tauri `downloadBootstrapper` install mode. |
| Audit migration from IndexedDB | Lost history for early testers | One-time export/import optional; pre-ship no real users, document reset. |
| Large docs/assets in repo | Slow clone | Keep; optional later cleanup of `docs/assets` only with owner approval. |

---

## 7. Ship Checklist (final)

- [ ] `dotnet build ANLAbel.slnx -c Release` + unit + regression + sidecar tests green
- [ ] `cargo fmt --check`, `cargo clippy -- -D warnings`, `cargo test` green
- [ ] `npm --prefix frontend run build` + frontend tests green
- [ ] CI package job produced NSIS + MSI installer artifacts
- [ ] Clean Windows VM install → launch → sidecar ping → real queue discovery
- [ ] Save/reopen `.lblz` (thumbnail + image + font), import legacy `.anlabel`
- [ ] Excel/CSV via sidecar + live reload on disk change
- [ ] Preflight blocking + dispatch + spool observation on named thermal printer (manual sign-off)
- [ ] C# preview raster = print scene
- [ ] Kiosk PIN exit + scanner + print + audit persistence/restart/reprint
- [ ] No mock/simulation path reachable in desktop build
- [ ] Version 2.0.0 consistent; README/CHANGELOG/license updated; misleading docs removed
- [ ] Repo committed, remote pushed, CI green
