# End-to-End Test Infrastructure Specification

## 1. Overview & Testing Philosophy

This document defines the formal architecture, methodology, verification oracles, and coverage matrix for the End-to-End (E2E) Test Suite of the **Modern Tauri v2 Label Designer & Batch Printing System (ANLAbel)**.

### Opaque-Box & Requirement-Derived Principles
1. **Zero Implementation Coupling**: Tests are strictly derived from user requirements documented in `ORIGINAL_REQUEST.md` and the system specifications in `PROJECT.md` and `AGENTS.md`. Tests interact solely with public interface contracts (IPC commands, file system archives, data formats, hardware printer byte streams, and UI behaviors).
2. **Definitive Expected Output Oracles**: Every test case compares system outputs against authoritative reference models:
   - Hardware printer language specifications: TSC TSPL/TSPL2 manual, Zebra ZPL II Programming Guide, and Epson ESC/POS Command Reference.
   - International standards: ISO/IEC 15417 (Code 128), ISO/IEC 15420 (EAN/UPC), ISO/IEC 18004 (QR Code), ISO/IEC 16022 (Data Matrix), GS1 General Specifications (AI rules and Modulo 10 check digit algorithms).
   - Avery Dennison standard media dimension definitions.
   - IEEE 754 floating point arithmetic and Excel-compatible calculation rules.
3. **Execution Portability**: The test harness runs across any standard Windows 11 development machine using Node.js without requiring private internal builds or mocking of untracked code.

---

## 2. Testing Methodologies

### 2.1 Category-Partition Method (Ostrand & Balcer)
Each functional feature is decomposed into functional units, identifying:
- **Parameters and Environmental Conditions**: e.g., print resolution (DPI), protocol dialect, data binding type, media geometry.
- **Categories**: Independent properties that influence behavior.
- **Choices (Partitions)**: Disjoint subsets of possible values for each category.
- **Property Constraints & Combinations**: Mutually exclusive or prerequisite constraints (e.g., raster graphics mode only applies to ESC/POS or continuous rolls).

### 2.2 Boundary Value Analysis (BVA) & Equivalence Partitioning
Equivalence classes are partitioned into valid and invalid sets. Test cases are placed strictly at the boundaries:
- Minimum, just above minimum, nominal, just below maximum, maximum, and out-of-range values.
- Dimension limits: 1 mm minimum label size, 0.1 mm precision, maximum roll width (104 mm / 4.09 inches standard, 215.9 mm A4/Letter).
- Coordinate limits: Negative canvas coordinates (clamping/warning), coordinates beyond physical printable area.
- DPI scaling: 203 DPI (8 dots/mm), 300 DPI (11.81 dots/mm), 600 DPI (23.62 dots/mm).
- String limits: Empty strings, 1-character strings, 10,000-character multi-line strings, non-BMP UTF-8 (emojis, CJK, Arabic bidirectional).
- Batch counts: 0 records, 1 record, 1,000 records, 5,000 records, 10,000 records.

### 2.3 Pairwise (Combinatorial) Interaction Testing
Defects often arise from unexpected interactions between two parameters rather than single-parameter failures. A 2-way orthogonal interaction matrix is exercised across:
- **Media Type**: `{Continuous Roll, Gap Roll, Black Mark Roll, Avery Sheet}`
- **Resolution**: `{203 DPI, 300 DPI, 600 DPI}`
- **Protocol**: `{TSPL/TSPL2, Zebra ZPL II, ESC/POS}`
- **Data Source**: `{Static Text, In-App Grid, External CSV, External XLSX}`
- **Rotation**: `{0°, 90°, 180°, 270°}`
- **Element Types**: `{Free Text, Bounded TextBox, 1D Barcode, 2D Barcode, Bitmap Image}`

### 2.4 Real-World Production Workloads
Simulation of five end-to-end industrial workflows:
1. **Chemical GHS Drum Labeling**: Large format (150 mm × 100 mm), multi-symbol red diamond hazard pictograms, Code 128 batch identifiers, multi-line risk phrases, TSPL printer protocol.
2. **High-Density Electronics SMT Reel**: Miniature size (20 mm × 10 mm), 600 DPI micro QR code and Data Matrix, auto-incrementing serial counter, JEDEC date code.
3. **Logistics & Warehousing SSCC-18 Pallet Label**: 4×6 inch (101.6 mm × 152.4 mm), GS1-128 barcode with Application Identifier `(00)` and verified Modulo 10 check digit, dynamic live sync from an active external warehouse Excel sheet.
4. **Retail Clothing Price Tag Batch on Perforated Avery A4 Sheets**: 3×8 grid (24 labels per sheet), starting at offset cell (Row 2, Col 3) to rescue partially printed stock, currency symbol formatting, EAN-13 barcodes.
5. **Pharmaceutical Serialization & Re-print Audit**: 30 mm × 15 mm vial labels, ECC 200 Data Matrix (GTIN + Lot + Expiry + Serial), persistent SQLite audit logging, and 1-click batch re-print reproducing exact raw byte output.

---

## 3. Coverage Targets Across Tiers 1–4

| Tier | Name | Target Requirement | Description |
|------|------|--------------------|-------------|
| **Tier 1** | **Feature Coverage** | **>= 5 test cases per feature** across all 21 inventoried features (>= 105 total) | Verifies the primary happy path and essential contract expectations for each feature in the system inventory. |
| **Tier 2** | **Boundary & Corner Cases** | **>= 5 test cases per feature** across all 21 features (>= 105 total) | Verifies error handling, extreme limits, empty inputs, format corruptions, out-of-bounds coordinates, and stress conditions. |
| **Tier 3** | **Cross-Feature Combinations** | **>= 30 pairwise interaction test cases** covering combinatorial matrices | Tests orthogonal combinations of Media × DPI × Protocol × Data Binding × Rotation × Element Type. |
| **Tier 4** | **Real-World Scenarios** | **>= 5 end-to-end industrial application workflows** | Comprehensive multi-step simulations testing real user workflows from template design to batch spooling. |

---

## 4. Feature Inventory & Verification Oracles (Features 1–21)

### F1: Rust Toolchain & Tauri v2 Scaffolding
- **Contract**: Tauri configuration (`tauri.conf.json`), window properties, permission capabilities, bundle identifiers, and clean build.
- **Oracles**: Schema validation against Tauri v2 JSON schema, validation of bundle targets (`msi`, `nsis`), and WebView2 initialization contracts.

### F2: Native Win32 Spooler RAW Printing
- **Contract**: `print_raw_spool({ printer_name, doc_name, payload }) -> { job_id, bytes_written, success }`.
- **Oracles**: Win32 `DOC_INFO_1W` structure integrity (`pDataType = "RAW"`), byte count fidelity (`bytes_written == payload.length`), handle closing guarantees.

### F3: Windows Printer Queue Enumeration
- **Contract**: `get_system_printers() -> Vec<DiscoveredPrinter>`.
- **Oracles**: Valid printer flags (`PRINTER_ENUM_LOCAL`, `PRINTER_ENUM_CONNECTIONS`), non-empty printer name strings, port name mapping, default printer detection.

### F4: Direct Network TCP Socket Printing
- **Contract**: `print_raw_socket({ host, port: 9100, connect_timeout_ms, write_timeout_ms, payload }) -> SocketPrintResult`.
- **Oracles**: TCP 9100 framing, timeout enforcement on unreachable IPs (RFC 793 connect timeouts), socket disconnect handling.

### F5: TSC TSPL/TSPL2 Command Generator
- **Contract**: `generate_commands({ protocol: "tspl", dpi, template, record, copies })`.
- **Oracles**: TSPL standard syntax validation:
  - Header: `SIZE <w> mm, <h> mm\r\n` or `SIZE <w> dot, <h> dot\r\n`
  - Gap/Direction: `GAP <m> mm, <n> mm\r\n`, `DIRECTION 1\r\n`, `CLS\r\n`
  - Text: `TEXT x, y, "font", rotation, x-mult, y-mult, "content"\r\n`
  - Barcode: `BARCODE x, y, "code_type", height, human_readable, rotation, narrow, wide, "content"\r\n`
  - Output: `PRINT <copies>, 1\r\n`

### F6: Zebra ZPL II Command Generator
- **Contract**: `generate_commands({ protocol: "zpl", dpi, template, record, copies })`.
- **Oracles**: ZPL II syntax validation:
  - Envelope: Starts with `^XA` and terminates with `^XZ`.
  - Encoding: `^CI28` for UTF-8 support.
  - Media & Canvas: `^PW<width_dots>`, `^LL<height_dots>`.
  - Element Origins: `^FO<x>,<y>`.
  - Field Data: `^FD<content>^FS`.
  - Barcode: `^BC` (Code 128), `^BQ` (QR Code), `^BX` (Data Matrix).
  - Print Quantity: `^PQ<copies>`.

### F7: ESC/POS Command Generator
- **Contract**: `generate_commands({ protocol: "escpos", dpi, template, record, copies })`.
- **Oracles**: ESC/POS byte sequence validation:
  - Initialize: `0x1B 0x40` (`ESC @`).
  - Page Mode: `0x1B 0x4C` (`ESC L`), print area `0x1B 0x57` (`ESC W`).
  - Feed & Cut: `0x1D 0x56` (`GS V`).

### F8: Coordinate & DPI Transformer
- **Contract**: Exact millimeter to dot conversion:
  $$\text{dots} = \text{round}\left(\text{mm} \times \frac{\text{DPI}}{25.4}\right)$$
- **Oracles**:
  - 203 DPI: $1\text{ mm} \approx 7.9921\text{ dots} \to 8\text{ dots/mm}$. 100 mm = 799 dots.
  - 300 DPI: $1\text{ mm} \approx 11.811\text{ dots}$. 100 mm = 1181 dots.
  - 600 DPI: $1\text{ mm} \approx 23.622\text{ dots}$. 100 mm = 2362 dots.
  - Sheet cell offset calculation:
    $$X_{\text{dot}} = \text{round}\left((\text{MarginLeft} + \text{Col} \times (\text{CellWidth} + \text{PitchH}) + X_{\text{element}}) \times \frac{\text{DPI}}{25.4}\right)$$

### F9: Live Command Stream Inspector
- **Contract**: Live UI and data stream inspector calculating exact byte sizes, instruction counts, and ASCII safe hex preview.
- **Oracles**: `byte_count == byte_buffer.byteLength`, instruction count matches command statement delimiters (`\n` or `^`), binary non-printable byte substitution.

### F10: Konva.js WYSIWYG 2D Canvas
- **Contract**: 5-layer visual hierarchy (Background/Grid, Guidelines, Elements, Adorners/Selection, Hover Preview), zoom (25% to 800%), undo/redo history stack.
- **Oracles**: Coordinate transformation matrix invertibility, history stack immutability (push/undo/redo snapshot fidelity).

### F11: Protected Text / TextBox Contract (AGENTS.md)
- **Contract**: Inviolable architectural separation:
  - `Text`: Content-owned, free-flowing. Frame follows content. Dragging border compresses glyph scale (`TextSizing = FixedFrame`). Never wraps or clips; no overflow error.
  - `TextBox`: Frame-owned. User explicitly defines Width and Height. Content reflows and wraps inside the frame. Clips at frame boundary in designer, preview, and print.
- **Oracles**: Frame geometry invariants under text mutations, clipping rectangle enforcement, drag release preservation.

### F12: 1D & 2D Barcode Symbology Suite
- **Contract**: Accurate generation of Code 128, EAN-13, UPC-A, Code 39, QR Code, Data Matrix, PDF417.
- **Oracles**: ISO symbology check algorithms:
  - EAN-13 / UPC-A Modulo 10 checksum verification:
    $$\text{CheckDigit} = (10 - (\sum \text{odd} + 3 \times \sum \text{even}) \pmod{10}) \pmod{10}$$
  - Code 128 Modulo 103 checksum calculation.
  - QR Code error correction levels (L: 7%, M: 15%, Q: 25%, H: 30%).

### F13: Programmatic Barcode Verification
- **Contract**: Round-trip verification where generated barcode matrices or bit patterns decode back to original source data.
- **Oracles**: Decoder match rate == 100%, payload equivalence including ASCII control characters (FNC1, GS separators).

### F14: Media Geometry & Avery Sheets
- **Contract**: Geometric positioning for Continuous rolls, Gap rolls (with standard 3 mm gap), Black Mark rolls, and standard Avery sheets (e.g., Avery 5160, Avery L7160).
- **Oracles**: Zero cumulative drift across 100 consecutive labels on gap media; exact pitch calculation on sheet grids.

### F15: Partial-Sheet Start-Cell Recovery
- **Contract**: User selects starting cell index $k \in [0, N \times M - 1]$ on a sheet. The print engine skips cells $0 \dots k-1$ and renders subsequent records starting exactly at cell $k$.
- **Oracles**: Record 0 lands at Cell $k$; layout margins and cell boundaries match untouched template; unused cells produce zero printer raster or command operations.

### F16: Self-Contained .lblz Archive Engine
- **Contract**: ZIP container containing `template.json`, `thumbnail.png`, embedded image/font assets under `assets/`, and embedded data under `data/`.
- **Oracles**: Standard ZIP RFC 1951/1952 decompression, SHA-256 hash preservation of embedded assets, zero dangling external file paths.

### F17: In-App Spreadsheet Data Grid
- **Contract**: High-performance grid table supporting cell editing, row additions, copy/paste from tab-delimited Excel buffers.
- **Oracles**: Tab/newline clipboard parsing, column header binding resolution.

### F18: External CSV & Excel Live Sync
- **Contract**: Ingestion of `.csv` (RFC 4180 compliant) and `.xlsx` (OpenXML) files, with auto-reload upon file system modification timestamp change.
- **Oracles**: UTF-8 and UTF-16 BOM detection, quote escaping, formula evaluation on import, change notification event triggering.

### F19: Excel-Compatible Compiled Formula Engine
- **Contract**: Fast expression evaluation supporting:
  - `CONCAT(a, b, ...)`: String concatenation.
  - `DATE_ADD(date_str, days, format)`: Date arithmetic.
  - `IF(cond, true_val, false_val)`: Ternary branch.
  - `PAD_LEFT(str, len, char)`: Zero/space padding.
  - `UPPER(str)`: Case conversion.
  - `COUNTER(start, step)`: Auto-incrementing counter.
  - `GS1_CHECK_DIGIT(str)`: Modulo 10 calculation.
- **Oracles**: Deterministic expected output values; batch execution benchmark: 1,000 records evaluated in $< 2000\text{ ms}$ (target: $< 20\text{ ms}$).

### F20: Operator Station Kiosk Mode
- **Contract**: Fullscreen locked-down UI hiding canvas, designer controls, and menu bars. Displays only record table, preview pane, quantity selector, and large Print button.
- **Oracles**: UI state machine assertions: `isEditingDisabled == true`, barcode scanner keyboard hook listener active.

### F21: SQLite Print Audit History & 1-Click Reprint
- **Contract**: SQLite table `print_audit_log` storing `id`, `timestamp_utc`, `template_name`, `template_snapshot`, `record_count`, `printer_name`, `protocol`, `raw_payload`.
- **Oracles**: SQL schema verification, ACID persistence check, 1-click reprint payload byte-for-byte identity ($P_{\text{reprint}} \equiv P_{\text{original}}$).

---

## 5. Synthetic Dataset Architecture (`e2e-tests/fixtures/`)

The synthetic datasets must thoroughly stress all ingestion, binding, parsing, and rendering pathways.

### 5.1 Dataset Inventory
1. **`synthetic_1000_records.csv`**:
   - 1,000 rows, 12 columns: `id`, `sku`, `product_name`, `category`, `price`, `currency`, `manufacturing_date`, `expiry_date`, `lot_number`, `serial_number`, `barcode_gtin`, `notes`.
   - International Unicode coverage: English, Vietnamese (`Áo sơ mi cao cấp`), Simplified Chinese (`精密电子元件`), Traditional Chinese (`工業零件`), Japanese Kanji & Kana (`高品質センサ`), Arabic RTL (`قطع غيار أصلية`), German umlauts (`Geprüfte Qualität`), French accents (`Produit de qualité supérieure`).
2. **`synthetic_5000_records.csv`**:
   - 5,000 rows for high-volume batch spooling and formula throughput stress testing.
3. **`edge_cases.csv`**:
   - Delimiters within quotes: `"Smith, John", "Item, Type A", "Line 1\nLine 2"`.
   - Escaped quotes: `"He said, ""Approved"" to proceed"`.
   - Empty values, nulls, and trailing delimiters.
   - Extreme number boundaries: `0`, `-1`, `999999999999`, `0.00000001`, `1e12`.
   - Ultra-long text strings (5,000+ characters) to test TextBox wrapping and clipping limits.
4. **`inventory_batch.xlsx`**:
   - Valid OpenXML spreadsheet with multiple columns, date formatted cells, numeric values, and text strings.
5. **Sample Templates (`sample_templates/*.json`)**:
   - Canonical templates representing standard industrial applications.

---

## 6. Execution Command & Runner Architecture

The test suite is structured as a zero-dependency, high-speed test runner in `e2e-tests/runner.js` with modular test specs in `e2e-tests/specs/`:

```powershell
# Run the complete test suite
node e2e-tests/runner.js

# Or with npm
cd e2e-tests
npm test
```

Runner capabilities:
- Colorized console reporting with timing metrics.
- Granular breakdown across Tiers 1, 2, 3, and 4.
- Deterministic exit codes (0 for 100% pass, 1 for any failure).
- JSON summary output (`e2e-tests/test-results.json`).
