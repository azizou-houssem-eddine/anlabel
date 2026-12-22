/**
 * Tier 3: Cross-Feature Combinations (Pairwise Combinatorial Testing)
 * Tests 32 orthogonal combinations across Media x DPI x Protocol x Data Binding x Rotation x Elements.
 */

const { describe, test, assert } = require("../../lib/test_helper");
const CoordinateOracle = require("../../lib/coordinate_oracle");
const ZplOracle = require("../../lib/zpl_oracle");
const TsplOracle = require("../../lib/tspl_oracle");
const EscPosOracle = require("../../lib/escpos_oracle");
const BarcodeOracle = require("../../lib/barcode_oracle");
const FormulaOracle = require("../../lib/formula_oracle");

const PAIRWISE_MATRIX = [
  { id: "P01", media: "continuous_roll", dpi: 203, protocol: "tspl", binding: "static", rot: 0, symbology: "Code128" },
  { id: "P02", media: "continuous_roll", dpi: 300, protocol: "zpl", binding: "grid", rot: 90, symbology: "QRCode" },
  { id: "P03", media: "continuous_roll", dpi: 600, protocol: "escpos", binding: "csv", rot: 180, symbology: "DataMatrix" },
  { id: "P04", media: "gap_roll", dpi: 203, protocol: "zpl", binding: "xlsx", rot: 270, symbology: "EAN13" },
  { id: "P05", media: "gap_roll", dpi: 300, protocol: "escpos", binding: "static", rot: 0, symbology: "UPCA" },
  { id: "P06", media: "gap_roll", dpi: 600, protocol: "tspl", binding: "grid", rot: 90, symbology: "Code128" },
  { id: "P07", media: "black_mark_roll", dpi: 203, protocol: "escpos", binding: "grid", rot: 180, symbology: "QRCode" },
  { id: "P08", media: "black_mark_roll", dpi: 300, protocol: "tspl", binding: "csv", rot: 270, symbology: "DataMatrix" },
  { id: "P09", media: "black_mark_roll", dpi: 600, protocol: "zpl", binding: "xlsx", rot: 0, symbology: "Code128" },
  { id: "P10", media: "avery_sheet", dpi: 203, protocol: "tspl", binding: "csv", rot: 90, symbology: "EAN13" },
  { id: "P11", media: "avery_sheet", dpi: 300, protocol: "zpl", binding: "xlsx", rot: 180, symbology: "QRCode" },
  { id: "P12", media: "avery_sheet", dpi: 600, protocol: "escpos", binding: "static", rot: 270, symbology: "DataMatrix" },
  { id: "P13", media: "continuous_roll", dpi: 300, protocol: "tspl", binding: "xlsx", rot: 0, symbology: "Code128" },
  { id: "P14", media: "gap_roll", dpi: 203, protocol: "tspl", binding: "grid", rot: 180, symbology: "QRCode" },
  { id: "P15", media: "black_mark_roll", dpi: 300, protocol: "zpl", binding: "static", rot: 90, symbology: "EAN13" },
  { id: "P16", media: "avery_sheet", dpi: 203, protocol: "zpl", binding: "grid", rot: 0, symbology: "UPCA" },
  { id: "P17", media: "continuous_roll", dpi: 600, protocol: "zpl", binding: "static", rot: 270, symbology: "Code128" },
  { id: "P18", media: "gap_roll", dpi: 300, protocol: "zpl", binding: "csv", rot: 90, symbology: "DataMatrix" },
  { id: "P19", media: "black_mark_roll", dpi: 203, protocol: "tspl", binding: "xlsx", rot: 180, symbology: "Code128" },
  { id: "P20", media: "avery_sheet", dpi: 300, protocol: "escpos", binding: "grid", rot: 0, symbology: "QRCode" },
  { id: "P21", media: "continuous_roll", dpi: 203, protocol: "escpos", binding: "csv", rot: 90, symbology: "EAN13" },
  { id: "P22", media: "gap_roll", dpi: 600, protocol: "escpos", binding: "xlsx", rot: 180, symbology: "Code128" },
  { id: "P23", media: "black_mark_roll", dpi: 600, protocol: "escpos", binding: "static", rot: 270, symbology: "QRCode" },
  { id: "P24", media: "avery_sheet", dpi: 600, protocol: "tspl", binding: "grid", rot: 0, symbology: "DataMatrix" },
  { id: "P25", media: "continuous_roll", dpi: 300, protocol: "escpos", binding: "grid", rot: 90, symbology: "Code128" },
  { id: "P26", media: "gap_roll", dpi: 203, protocol: "escpos", binding: "static", rot: 180, symbology: "EAN13" },
  { id: "P27", media: "black_mark_roll", dpi: 300, protocol: "escpos", binding: "csv", rot: 0, symbology: "UPCA" },
  { id: "P28", media: "avery_sheet", dpi: 203, protocol: "escpos", binding: "xlsx", rot: 90, symbology: "Code128" },
  { id: "P29", media: "continuous_roll", dpi: 600, protocol: "tspl", binding: "csv", rot: 180, symbology: "QRCode" },
  { id: "P30", media: "gap_roll", dpi: 600, protocol: "zpl", binding: "grid", rot: 270, symbology: "DataMatrix" },
  { id: "P31", media: "avery_sheet", dpi: 300, protocol: "tspl", binding: "csv", rot: 0, symbology: "Code128", partialSheet: true },
  { id: "P32", media: "gap_roll", dpi: 300, protocol: "zpl", binding: "formula", rot: 0, symbology: "EAN13", formula: true }
];

describe("Tier 3 - Cross-Feature Pairwise Combinations", () => {
  for (const combo of PAIRWISE_MATRIX) {
    test(`Pairwise ${combo.id}: ${combo.media} | ${combo.dpi}DPI | ${combo.protocol.toUpperCase()} | ${combo.binding} | ${combo.rot}° | ${combo.symbology}`, () => {
      // 1. Build template according to combination
      const template = {
        media: {
          type: combo.media,
          width_mm: combo.media === "avery_sheet" ? 210 : 100,
          height_mm: combo.media === "avery_sheet" ? 297 : 50,
          gap_mm: combo.media === "gap_roll" ? 3.0 : 0.0,
          dpi: combo.dpi,
          protocol: combo.protocol,
          rotation: combo.rot
        },
        elements: [
          {
            type: "Text",
            x_mm: 5.0,
            y_mm: 5.0,
            text: `Pairwise ${combo.id} ${combo.protocol}`
          },
          {
            type: "Barcode",
            symbology: combo.symbology,
            x_mm: 5.0,
            y_mm: 15.0,
            height_mm: 15.0,
            show_hri: true,
            fallback_text: combo.symbology === "EAN13" ? "4006381333931" :
                           combo.symbology === "UPCA" ? "012345678905" :
                           combo.symbology === "QRCode" ? "https://anlabel.io/p" :
                           "TEST-PAIRWISE-DATA"
          }
        ]
      };

      const record = {
        title: `Dynamic Item for ${combo.id}`,
        barcode_val: "4006381333931"
      };

      // 2. DPI & Coordinate verification
      const xDots = CoordinateOracle.mmToDots(5.0, combo.dpi);
      assert.ok(xDots > 0);

      // 3. Protocol Command Stream Generation & Validation
      if (combo.protocol === "zpl") {
        const zpl = ZplOracle.generateReferenceZpl(template, record);
        const val = ZplOracle.validateStructure(zpl);
        assert.strictEqual(val.isValid, true, `ZPL structure validation failed for ${combo.id}: ${val.errors.join(", ")}`);
        assert.ok(zpl.includes(`^PW${CoordinateOracle.mmToDots(template.media.width_mm, combo.dpi)}`));
      } else if (combo.protocol === "tspl") {
        const tspl = TsplOracle.generateReferenceTspl(template, record);
        const val = TsplOracle.validateStructure(tspl);
        assert.strictEqual(val.isValid, true, `TSPL structure validation failed for ${combo.id}: ${val.errors.join(", ")}`);
        assert.ok(tspl.includes(`SIZE ${template.media.width_mm} mm, ${template.media.height_mm} mm`));
      } else if (combo.protocol === "escpos") {
        const buf = EscPosOracle.generateReferenceEscPos(template, record);
        const val = EscPosOracle.validateStructure(buf);
        assert.strictEqual(val.isValid, true, `ESC/POS validation failed for ${combo.id}: ${val.errors.join(", ")}`);
      }

      // 4. Barcode Verification
      if (combo.symbology === "EAN13") {
        assert.strictEqual(BarcodeOracle.validateEan13("4006381333931"), true);
      } else if (combo.symbology === "Code128") {
        const cs = BarcodeOracle.calculateCode128BChecksum("TEST-PAIRWISE-DATA");
        assert.ok(cs >= 0 && cs < 103);
      }

      // 5. Special modifier checks (Partial Sheet / Formula)
      if (combo.partialSheet) {
        const sheetConfig = { rows: 7, cols: 3, cell_width_mm: 63.5, cell_height_mm: 38.1, dpi: combo.dpi };
        const p = CoordinateOracle.resolvePartialSheetPlacement(sheetConfig, 5, 0);
        assert.strictEqual(p.cellInSheet, 5);
      }
      if (combo.formula) {
        const f = FormulaOracle.evaluate('=CONCAT("ITEM-", PAD_LEFT(COUNTER(1, 1), 4, "0"))', {}, 2);
        assert.strictEqual(f, "ITEM-0003");
      }
    });
  }
});
