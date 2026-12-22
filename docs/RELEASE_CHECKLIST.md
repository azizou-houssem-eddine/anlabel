# ANLAbel v2.0.0 Manual Hardware & Release Sign-Off Checklist

Run on a clean Windows 10/11 x64 machine with at least one real thermal printer queue installed.

- [ ] Install from CI-produced NSIS (`.exe`) or MSI (`.msi`) installer into a path containing spaces.
- [ ] Launch ANLAbel; confirm `ANLAbel.PrintEngine v2.0.0` status is green in Hardware Queue panel.
- [ ] Confirm real Windows printer queues appear (zero mock printers).
- [ ] Create/edit a label, save as `.lblz`, reopen `.lblz`, and import a legacy `.anlabel` file.
- [ ] Load a CSV/XLSX dataset via native file dialog; modify the file on disk and verify live reload.
- [ ] Trigger blocking preflight (e.g., empty barcode) and verify print dispatch is blocked.
- [ ] Print to a real thermal printer queue; verify physical output matches C# `print.previewRaster` and spooler status updates.
- [ ] Enter Operator Station Kiosk, verify fullscreen, barcode wedge scan burst, and Supervisor PIN exit.
- [ ] Restart app; verify Print History persisted in sidecar audit store and 1-click reprint succeeds.
- [ ] Uninstall cleanly via Windows Apps & Features.
