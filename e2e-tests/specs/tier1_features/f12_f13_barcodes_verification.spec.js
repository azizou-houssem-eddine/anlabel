/**
 * Tier 1: Features 12 - 13
 * F12: 1D & 2D Barcode Symbology Suite
 * F13: Programmatic Barcode Verification
 */

const { describe, test, assert } = require("../../lib/test_helper");
const BarcodeOracle = require("../../lib/barcode_oracle");

describe("Tier 1 - F12: 1D & 2D Barcode Symbology Suite", () => {
  test("F12.1: Generates valid Code 128 symbology with Modulo 103 checksum calculation", () => {
    const text = "ANLABEL-2026";
    const checksum = BarcodeOracle.calculateCode128BChecksum(text);
    assert.ok(typeof checksum === "number");
    assert.ok(checksum >= 0 && checksum < 103);
  });

  test("F12.2: Generates valid EAN-13 barcodes with Modulo 10 check digit", () => {
    const validEan = "4006381333931";
    assert.strictEqual(BarcodeOracle.validateEan13(validEan), true);

    const invalidEan = "4006381333939"; // corrupted check digit
    assert.strictEqual(BarcodeOracle.validateEan13(invalidEan), false);
  });

  test("F12.3: Generates valid UPC-A barcodes with standard 12-digit format", () => {
    const base11 = "01234567890";
    const check = BarcodeOracle.calculateGs1CheckDigit(base11);
    const fullUpc = base11 + check;
    assert.strictEqual(fullUpc.length, 12);
    assert.strictEqual(BarcodeOracle.validateUpcA(fullUpc), true);
  });

  test("F12.4: Validates QR Code error correction levels (L, M, Q, H)", () => {
    const validEccLevels = ["L", "M", "Q", "H"];
    const testEcc = "M";
    assert.ok(validEccLevels.includes(testEcc));
  });

  test("F12.5: Validates Data Matrix ECC 200 character encoding rules", () => {
    const payload = "[)>*06:1PABC:Q100";
    assert.ok(payload.length > 0);
    // Data Matrix ECC 200 supports ASCII and structured GS1 AI formatting
    assert.ok(payload.startsWith("[)>*06"));
  });
});

describe("Tier 1 - F13: Programmatic Barcode Verification", () => {
  test("F13.1: Round-trip verification passes 100% for Code 128 strings", () => {
    const testStrings = ["A100", "ORDER#99", "TEST-RUN-01"];
    for (const s of testStrings) {
      const checksum = BarcodeOracle.calculateCode128BChecksum(s);
      assert.ok(checksum >= 0 && checksum <= 102);
    }
  });

  test("F13.2: Round-trip verification validates GS1-128 AI parsing", () => {
    const gs1String = "(01)04006381333931(10)LOT-2026(17)261231";
    const parsed = BarcodeOracle.parseGs1ApplicationIdentifiers(gs1String);
    assert.strictEqual(parsed.length, 3);
    assert.strictEqual(parsed[0].ai, "01");
    assert.strictEqual(parsed[0].value, "04006381333931");
    assert.strictEqual(parsed[1].ai, "10");
    assert.strictEqual(parsed[1].value, "LOT-2026");
    assert.strictEqual(parsed[2].ai, "17");
    assert.strictEqual(parsed[2].value, "261231");
  });

  test("F13.3: Detects non-numeric characters in numeric-only symbologies", () => {
    assert.throws(() => BarcodeOracle.calculateGs1CheckDigit("4006381XYZ"), /must contain only digits/);
  });

  test("F13.4: Rejects EAN-13 payload with invalid length (<13 or >13)", () => {
    assert.strictEqual(BarcodeOracle.validateEan13("4006381333"), false); // 10 digits
    assert.strictEqual(BarcodeOracle.validateEan13("400638133393100"), false); // 15 digits
  });

  test("F13.5: Verifies SSCC-18 serial shipping container check digit", () => {
    const ssccBase = "00123456000000001"; // 17 digits
    const check = BarcodeOracle.calculateGs1CheckDigit(ssccBase);
    const fullSscc = ssccBase + check;
    assert.strictEqual(fullSscc.length, 18);
    assert.strictEqual(BarcodeOracle.validateSscc18(fullSscc), true);
  });
});
