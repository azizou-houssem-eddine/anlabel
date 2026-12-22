# ANLAbel v2.0.0 — Verification Status

All verification results below are from real automated test suites (no synthetic mock runners).

## Automated Test Suites

| Suite | Command | Scope |
|---|---|---|
| .NET Core/Printing/Data Unit Tests | `dotnet test src/ANLAbel.UnitTests/ANLAbel.UnitTests.csproj -c Release --no-build` | 781 unit tests |
| C# Sidecar RPC Tests | `dotnet test src/ANLAbel.PrintEngine.Tests/ANLAbel.PrintEngine.Tests.csproj -c Release --no-build` | 13 sidecar RPC & contract tests |
| Rust Bridge & Native Dialog Tests | `cargo test --manifest-path src-tauri/Cargo.toml` | 10 tests (JSON-RPC framing, timeouts, crash respawn, atomic save) |
| Frontend Ship-Readiness Tests | `npm --prefix frontend run test` | Fail-closed desktop contracts, PBKDF2 PIN, version sync, `.lblz`/`.anlabel` |
| Real Sidecar Binary E2E Tests | `node scripts/Test-SidecarUseCases.mjs` | 7 end-to-end tests against compiled `ANLAbel.PrintEngine-x86_64-pc-windows-msvc.exe` |

## Manual Release Gate

Physical thermal printer output, barcode wedge scanner burst, and clean Windows VM install/upgrade/uninstall must be signed off using [docs/RELEASE_CHECKLIST.md](docs/RELEASE_CHECKLIST.md).
