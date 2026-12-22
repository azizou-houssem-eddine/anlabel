# ANLAbel v2.0.0

Visual label designer, batch data-merge engine, and high-speed thermal printing desktop application for Windows 10/11 x64.

## Architecture (Tauri v2 + C# Sidecar)

- **`frontend/`**: React 19 + Konva + Zustand visual designer, Operator Station kiosk, DataGrid, and Print History UI.
- **`src-tauri/`**: Thin Rust/Tauri v2 shell managing the `ANLAbel.PrintEngine` sidecar process (`EngineClient` over line-delimited JSON-RPC 2.0) and native Windows file dialogs (`open_template_file_dialog`, `save_template_file_dialog`, `open_data_file_dialog`).
- **`src/ANLAbel.PrintEngine/`**: Self-contained .NET 8 win-x64 JSON-RPC 2.0 sidecar reusing `ANLAbel.Printing`, `ANLAbel.Core`, `ANLAbel.Data`, `ANLAbel.Barcode`, and `ANLAbel.Project`.
- **`src/ANLAbel.App/`**: Legacy WPF application (frozen; protected Text/TextBox contract in `AGENTS.md`).

See [docs/print-engine-rpc.md](docs/print-engine-rpc.md) for the JSON-RPC contract and [docs/TAURI_V2_SHIP_READINESS_PLAN.md](docs/TAURI_V2_SHIP_READINESS_PLAN.md) for architecture decisions.

## Build & Test

```powershell
# 1. Build & test .NET libraries + sidecar unit tests
dotnet build ANLAbel.slnx -c Release
dotnet test src/ANLAbel.UnitTests/ANLAbel.UnitTests.csproj -c Release --no-build
dotnet test src/ANLAbel.PrintEngine.Tests/ANLAbel.PrintEngine.Tests.csproj -c Release --no-build

# 2. Publish self-contained win-x64 sidecar
./scripts/Build-Sidecar.ps1

# 3. Run Rust bridge & dialog tests
cargo test --manifest-path src-tauri/Cargo.toml

# 4. Build & test frontend
npm --prefix frontend run build
npm --prefix frontend run test

# 5. Run real sidecar binary E2E use-case tests
node scripts/Test-SidecarUseCases.mjs

# 6. Full release build (NSIS + MSI + SHA256SUMS.txt)
./scripts/Build-TauriRelease.ps1
```
