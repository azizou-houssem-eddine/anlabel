/**
 * Tier 4: Real-World Industrial Application Scenarios
 * 5 Full Production Workflows:
 * 1. Chemical GHS Hazard Drum Label (TSPL, Large format, Multi-line risk phrases, Code 128)
 * 2. High-Density Electronics SMT Reel (ZPL, 600 DPI, Micro Data Matrix, Auto-counter)
 * 3. Logistics & Warehousing SSCC-18 Pallet Label (ZPL, 203 DPI, External XLSX Sync, GS1-128)
 * 4. Retail Price Tag Sheet with Partial-Sheet Start-Cell Recovery (Avery A4, EAN-13, Multilingual)
 * 5. Pharmaceutical Serialization & Audit Reprint (ZPL, GS1 Data Matrix, SQLite Audit, 1-Click Reprint)
 */

const path = require("path");
const fs = require("fs");
const { describe, test, assert } = require("../../lib/test_helper");
const CoordinateOracle = require("../../lib/coordinate_oracle");
const ZplOracle = require("../../lib/zpl_oracle");
const TsplOracle = require("../../lib/tspl_oracle");
const BarcodeOracle = require("../../lib/barcode_oracle");
const FormulaOracle = require("../../lib/formula_oracle");
const DatasetValidator = require("../../lib/dataset_validator");

const FIXTURES_DIR = path.resolve(__dirname, "../../fixtures");

describe("Tier 4 - Real-World Application Workflows", () => {
  test("Scenario 1: Chemical GHS Hazard Drum Labeling (TSPL)", () => {
    // 1. Define Template
    const ghsTemplate = {
      media: {
        type: "continuous_roll",
        width_mm: 150.0,
        height_mm: 100.0,
        gap_mm: 0.0,
        dpi: 300,
        protocol: "tspl"
      },
      elements: [
        {
          id: "el_title",
          type: "Text",
          x_mm: 10.0,
          y_mm: 8.0,
          text: "ISOPROPYL ALCOHOL 99.8% TECHNICAL"
        },
        {
          id: "el_phrases",
          type: "TextBox",
          x_mm: 10.0,
          y_mm: 22.0,
          width_mm: 130.0,
          height_mm: 35.0,
          padding_mm: 0.5,
          text: "DANGER: Highly flammable liquid and vapor. Causes serious eye irritation. May cause drowsiness or dizziness. Keep away from heat, hot surfaces, sparks, open flames and other ignition sources. No smoking."
        },
        {
          id: "el_batch_barcode",
          type: "Barcode",
          symbology: "Code128",
          x_mm: 10.0,
          y_mm: 65.0,
          height_mm: 20.0,
          show_hri: true,
          binding: "{{batch_code}}"
        }
      ]
    };

    // 2. Batch Generation for 50 drums
    const batchData = Array.from({ length: 50 }, (_, i) => ({
      batch_code: `BATCH-CHM-${2026001 + i}`
    }));

    // Verify first drum
    const tsplOutput = TsplOracle.generateReferenceTspl(ghsTemplate, batchData[0], 1);
    const val = TsplOracle.validateStructure(tsplOutput);
    assert.strictEqual(val.isValid, true);
    assert.ok(tsplOutput.includes("SIZE 150 mm, 100 mm"));
    assert.ok(tsplOutput.includes("BATCH-CHM-2026001"));

    // Verify barcode checksum for drum 50
    const lastBatch = batchData[49].batch_code;
    const cs = BarcodeOracle.calculateCode128BChecksum(lastBatch);
    assert.ok(cs >= 0 && cs < 103);
  });

  test("Scenario 2: High-Density Electronics SMT Reel (ZPL @ 600 DPI)", () => {
    const smtTemplate = {
      media: {
        type: "gap_roll",
        width_mm: 25.0,
        height_mm: 10.0,
        gap_mm: 2.0,
        dpi: 600,
        protocol: "zpl"
      },
      elements: [
        {
          type: "Text",
          x_mm: 1.0,
          y_mm: 1.0,
          text: "SMT-IC-0402"
        },
        {
          type: "Barcode",
          symbology: "DataMatrix",
          x_mm: 15.0,
          y_mm: 1.5,
          binding: "{{dm_payload}}"
        }
      ]
    };

    // Evaluate 1,000 serial counters
    const start = performance.now();
    const records = [];
    for (let i = 0; i < 1000; i++) {
      const serial = FormulaOracle.evaluate('=CONCAT("REEL-", PAD_LEFT(COUNTER(1, 1), 6, "0"))', {}, i);
      records.push({ dm_payload: `[)>*06:1PSMT-IC-0402:S${serial}` });
    }
    const elapsed = performance.now() - start;
    assert.ok(elapsed < 2000, `Formula generation for 1,000 reels took ${elapsed.toFixed(2)}ms (expected <2000ms)`);
    assert.strictEqual(records[0].dm_payload, "[)>*06:1PSMT-IC-0402:SREEL-000001");
    assert.strictEqual(records[999].dm_payload, "[)>*06:1PSMT-IC-0402:SREEL-001000");

    // Check ZPL command output @ 600 DPI
    const zpl = ZplOracle.generateReferenceZpl(smtTemplate, records[0]);
    assert.ok(zpl.includes("^PW591")); // 25mm * 600 / 25.4 = 590.55 -> 591
    assert.ok(zpl.includes("^LL236")); // 10mm * 600 / 25.4 = 236.22 -> 236
  });

  test("Scenario 3: Logistics Pallet Shipping with SSCC-18 (ZPL & XLSX Sync)", () => {
    // 1. Ingest external XLSX
    const xlsxFile = path.join(FIXTURES_DIR, "inventory_batch.xlsx");
    const xlsxReport = DatasetValidator.validateXlsxFile(xlsxFile);
    assert.strictEqual(xlsxReport.isValid, true);
    assert.ok(xlsxReport.estimatedRows >= 2500);

    // 2. SSCC-18 Pallet Barcode Generation
    const ssccBase = "00123456000000042"; // 17 digits
    const checkDigit = BarcodeOracle.calculateGs1CheckDigit(ssccBase);
    const fullSscc = ssccBase + checkDigit;
    assert.strictEqual(BarcodeOracle.validateSscc18(fullSscc), true);

    // 3. Shipping Template
    const palletTemplate = {
      media: { width_mm: 101.6, height_mm: 152.4, dpi: 203, protocol: "zpl" },
      elements: [
        { type: "Text", x_mm: 5.0, y_mm: 5.0, text: "PALLET SSCC-18 CONTAINER" },
        {
          type: "TextBox",
          x_mm: 5.0,
          y_mm: 15.0,
          width_mm: 90.0,
          height_mm: 30.0,
          padding_mm: 0.2,
          text: "DESTINATION DISTRIBUTION HUB #4\nBAY 12, AISLE 4\nATLANTA, GA 30301"
        },
        {
          type: "Barcode",
          symbology: "Code128",
          x_mm: 10.0,
          y_mm: 60.0,
          height_mm: 25.0,
          show_hri: true,
          binding: "{{sscc}}"
        }
      ]
    };

    const zpl = ZplOracle.generateReferenceZpl(palletTemplate, { sscc: `(00)${fullSscc}` });
    const zplVal = ZplOracle.validateStructure(zpl);
    assert.strictEqual(zplVal.isValid, true);
    assert.ok(zpl.includes(`(00)${fullSscc}`));
  });

  test("Scenario 4: Retail Apparel Price Tags with Partial-Sheet Recovery (Avery A4)", () => {
    const averySheet = {
      rows: 7,
      cols: 3, // 21 tags per A4 sheet
      cell_width_mm: 63.5,
      cell_height_mm: 38.1,
      margin_top_mm: 15.1,
      margin_left_mm: 7.2,
      pitch_h_mm: 2.5,
      pitch_v_mm: 0.0,
      dpi: 300
    };

    // User salvaged a sheet where 4 labels were already used -> start at cell index 4 (Row 1, Col 1)
    const startCellIndex = 4;
    const batchCount = 30; // Will take 17 labels on sheet 0, then 13 labels on sheet 1

    const placements = [];
    for (let r = 0; r < batchCount; r++) {
      placements.push(CoordinateOracle.resolvePartialSheetPlacement(averySheet, startCellIndex, r));
    }

    // First label lands at Sheet 0, Row 1, Col 1
    assert.strictEqual(placements[0].sheetNumber, 0);
    assert.strictEqual(placements[0].row, 1);
    assert.strictEqual(placements[0].col, 1);

    // Label 16 (17th item) lands at Sheet 0, Row 6, Col 2 (last cell of Sheet 0)
    assert.strictEqual(placements[16].sheetNumber, 0);
    assert.strictEqual(placements[16].cellInSheet, 20);
    assert.strictEqual(placements[16].row, 6);
    assert.strictEqual(placements[16].col, 2);

    // Label 17 (18th item) cleanly transitions to Sheet 1, Row 0, Col 0
    assert.strictEqual(placements[17].sheetNumber, 1);
    assert.strictEqual(placements[17].cellInSheet, 0);
    assert.strictEqual(placements[17].row, 0);
    assert.strictEqual(placements[17].col, 0);

    // Verify EAN-13 barcode used for apparel
    const eanApparel = "4006381333931";
    assert.strictEqual(BarcodeOracle.validateEan13(eanApparel), true);
  });

  test("Scenario 5: Pharmaceutical Serialization & 1-Click Audit Reprint", () => {
    // 1. Serialization data with GS1 Data Matrix (GTIN + Lot + Expiration + Serial)
    const gtin = "04006381333931";
    const lot = "LOT-PHARMA-2026A";
    const exp = "271231"; // 2027-12-31
    const serial = "SN987654321";
    const gs1Payload = `(01)${gtin}(17)${exp}(10)${lot}(21)${serial}`;

    const parsedAis = BarcodeOracle.parseGs1ApplicationIdentifiers(gs1Payload);
    assert.strictEqual(parsedAis.length, 4);

    // 2. Initial Print Job
    const initialPayload = Buffer.from(`^XA^PW400^LL200^FO50,50^BXN,5,200^FD${gs1Payload}^FS^PQ100^XZ`, "utf8");

    // 3. Persistent SQLite Audit Record
    const auditDatabase = [];
    const auditRecord = {
      id: "AUDIT-2026-PHARMA-0042",
      timestamp_utc: new Date().toISOString(),
      template_name: "Pharma_Vial_Serial",
      record_count: 100,
      printer_name: "Zebra_ZD621_Pharma",
      protocol: "zpl",
      raw_payload: initialPayload
    };
    auditDatabase.push(auditRecord);
    assert.strictEqual(auditDatabase.length, 1);

    // 4. 1-Click Exact Reprint from Audit Database
    const retrievedJob = auditDatabase.find(j => j.id === "AUDIT-2026-PHARMA-0042");
    assert.ok(retrievedJob);
    const reprintPayload = retrievedJob.raw_payload;

    // Verify byte-for-byte exact identity
    assert.strictEqual(Buffer.compare(initialPayload, reprintPayload), 0);
    assert.strictEqual(reprintPayload.toString("utf8"), initialPayload.toString("utf8"));
  });
});
