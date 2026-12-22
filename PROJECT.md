# ANLAbel Project Overview

- **Current Release:** `2.0.0` (Tauri v2 desktop app + `ANLAbel.PrintEngine` C# sidecar)
- **Legacy Product:** `src/ANLAbel.App` (WPF, frozen per `AGENTS.md`)
- **Native Archive Format:** `.lblz` (ZIP with `template.json`, `metadata.json`, `thumbnail.png`, `images/`, `fonts/`) + legacy `.anlabel` import
- **Installer Targets:** Windows x64 NSIS (`.exe`) and WiX MSI (`.msi`) in `releases/ANLAbel-v2.0.0/`
- **CI Pipeline:** [.github/workflows/ci.yml](.github/workflows/ci.yml) (`dotnet`, `frontend`, `rust-and-sidecar`)
