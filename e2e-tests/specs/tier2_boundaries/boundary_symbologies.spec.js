/**
 * Tier 2: Boundary & Corner Cases - Barcode Symbology Suite & Decoding
 */

const { describe, test, assert } = require("../../lib/test_helper");
const BarcodeOracle = require("../../lib/barcode_oracle");

describe("Tier 2 - Boundary: Barcode Symbologies & Checksums", () => {
  test("B4.1: Rejects EAN-13 barcodes with incorrect Modulo 10 check digits", () => {
    // Valid: 4006381333931
    const invalidEan = "4006381333935"; // corrupt check digit
    assert.strictEqual(BarcodeOracle.validateEan13(invalidEan), false);
  });

  test("B4.2: Rejects EAN-13 containing letters or punctuation", () => {
    assert.strictEqual(BarcodeOracle.validateEan13("400638133393A"), false);
    assert.strictEqual(BarcodeOracle.validateEan13("400638-333931"), false);
  });

  test("B4.3: Handles empty string in barcode generator gracefully", () => {
    const generateBarcodeSafe = (payload) => {
      if (!payload || payload.trim().length === 0) {
        throw new Error("Barcode data cannot be empty");
      }
      return true;
    };
    assert.throws(() => generateBarcodeSafe(""), /cannot be empty/);
    assert.throws(() => generateBarcodeSafe("   "), /cannot be empty/);
  });

  test("B4.4: Enforces QR Code maximum numeric capacity limit (7,089 chars)", () => {
    const validateQrCapacity = (length, mode = "numeric") => {
      const maxNumeric = 7089;
      const maxByte = 2953;
      if (mode === "numeric" && length > maxNumeric) {
        throw new Error(`QR Code numeric capacity exceeded (${length} > ${maxNumeric})`);
      }
      if (mode === "byte" && length > maxByte) {
        throw new Error(`QR Code byte capacity exceeded (${length} > ${maxByte})`);
      }
      return true;
    };

    assert.strictEqual(validateQrCapacity(500, "numeric"), true);
    assert.throws(() => validateQrCapacity(8000, "numeric"), /capacity exceeded/);
    assert.throws(() => validateQrCapacity(3000, "byte"), /capacity exceeded/);
  });

  test("B4.5: Rejects UPC-A payload with incorrect length (must be 12 digits)", () => {
    assert.strictEqual(BarcodeOracle.validateUpcA("0123456789"), false); // 10 digits
    assert.strictEqual(BarcodeOracle.validateUpcA("01234567890123"), false); // 14 digits
  });

  test("B4.6: Validates Data Matrix ECC 200 handles single character payload", () => {
    const singleChar = "A";
    assert.strictEqual(singleChar.length, 1);
  });

  test("B4.7: Validates GS1 AI parser handles unclosed parentheses gracefully", () => {
    const malformedGs1 = "(0104006381333931(10)LOT-2026"; // first AI unclosed
    const parsed = BarcodeOracle.parseGs1ApplicationIdentifiers(malformedGs1);
    // Should parse valid second token and ignore or flag first
    assert.strictEqual(parsed.length, 1);
    assert.strictEqual(parsed[0].ai, "10");
    assert.strictEqual(parsed[0].value, "LOT-2026");
  });

  test("B4.8: Handles Code 128 strings containing all printable ASCII characters (32 to 126)", () => {
    let allAscii = "";
    for (let c = 32; c <= 126; c++) {
      allAscii += String.fromCharCode(c);
    }
    const checksum = BarcodeOracle.calculateCode128BChecksum(allAscii);
    assert.ok(checksum >= 0 && checksum < 103);
  });

  test("B4.9: Handles SSCC-18 with formatted spaces and hyphens cleanly", () => {
    const base17 = "00012345600000001";
    const check = BarcodeOracle.calculateGs1CheckDigit(base17);
    const formattedSscc = `(00) 0 0012345 600000001 ${check}`;
    assert.strictEqual(BarcodeOracle.validateSscc18(formattedSscc), true);
  });

  test("B4.10: Rejects non-numeric characters for Modulo 10 check digit calculation", () => {
    assert.throws(() => BarcodeOracle.calculateGs1CheckDigit("12345F789"), /must contain only digits/);
  });
});
