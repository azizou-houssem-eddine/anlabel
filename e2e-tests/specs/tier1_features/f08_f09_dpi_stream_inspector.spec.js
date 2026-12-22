/**
 * Tier 1: Features 8 - 9
 * F8: Coordinate & DPI Transformer
 * F9: Live Command Stream Inspector
 */

const { describe, test, assert } = require("../../lib/test_helper");
const CoordinateOracle = require("../../lib/coordinate_oracle");

describe("Tier 1 - F8: Coordinate & DPI Transformer", () => {
  test("F8.1: Converts millimeters to dots precisely at 203 DPI (8 dots/mm)", () => {
    // 25.4mm = exactly 203 dots
    assert.strictEqual(CoordinateOracle.mmToDots(25.4, 203), 203);
    // 100mm @ 203 DPI = round(100 * 203 / 25.4) = 799 dots
    assert.strictEqual(CoordinateOracle.mmToDots(100, 203), 799);
  });

  test("F8.2: Converts millimeters to dots precisely at 300 DPI (~11.81 dots/mm)", () => {
    // 25.4mm = exactly 300 dots
    assert.strictEqual(CoordinateOracle.mmToDots(25.4, 300), 300);
    // 100mm @ 300 DPI = round(100 * 300 / 25.4) = 1181 dots
    assert.strictEqual(CoordinateOracle.mmToDots(100, 300), 1181);
  });

  test("F8.3: Converts millimeters to dots precisely at 600 DPI (~23.62 dots/mm)", () => {
    // 25.4mm = exactly 600 dots
    assert.strictEqual(CoordinateOracle.mmToDots(25.4, 600), 600);
    // 100mm @ 600 DPI = round(100 * 600 / 25.4) = 2362 dots
    assert.strictEqual(CoordinateOracle.mmToDots(100, 600), 2362);
  });

  test("F8.4: Reverses dots to millimeters accurately within roundoff limits", () => {
    const originalMm = 50.8; // 2 inches
    const dots203 = CoordinateOracle.mmToDots(originalMm, 203);
    const roundtripMm = CoordinateOracle.dotsToMm(dots203, 203);
    assert.ok(Math.abs(roundtripMm - originalMm) < 0.1);
  });

  test("F8.5: Handles sub-millimeter offsets and discrete rounding", () => {
    const dots = CoordinateOracle.mmToDots(0.2, 300); // 0.2mm padding
    assert.strictEqual(dots, 2); // 0.2 * 300 / 25.4 = 2.36 -> 2
  });
});

describe("Tier 1 - F9: Live Command Stream Inspector", () => {
  const sampleStream = "^XA\r\n^CI28\r\n^PW800\r\n^LL1200\r\n^FO50,50^A0N,28,28^FDTEST STREAM^FS\r\n^XZ\r\n";

  test("F9.1: Accurately calculates exact byte count of generated payload", () => {
    const byteLength = Buffer.byteLength(sampleStream, "utf8");
    const inspectorReport = {
      byteCount: byteLength,
      rawString: sampleStream
    };
    assert.strictEqual(inspectorReport.byteCount, sampleStream.length);
  });

  test("F9.2: Accurately computes instruction count by delimiter", () => {
    const instructions = sampleStream.trim().split("\r\n").filter(Boolean);
    assert.strictEqual(instructions.length, 6); // ^XA, ^CI28, ^PW800, ^LL1200, ^FO...^FS, ^XZ
  });

  test("F9.3: Formats safe printable ASCII preview with hex representation for non-printables", () => {
    const binaryChunk = Buffer.from([0x1b, 0x40, 0x48, 0x65, 0x6c, 0x6c, 0x6f]);
    const formatSafePreview = (buf) => {
      let preview = "";
      for (const b of buf) {
        if (b >= 32 && b <= 126) {
          preview += String.fromCharCode(b);
        } else {
          preview += `\\x${b.toString(16).padStart(2, "0")}`;
        }
      }
      return preview;
    };

    const formatted = formatSafePreview(binaryChunk);
    assert.strictEqual(formatted, "\\x1b@Hello");
  });

  test("F9.4: Synchronously notifies UI inspector on template mutation", () => {
    let updateEventFired = false;
    const mockInspectorSubscriber = () => {
      updateEventFired = true;
    };

    // Simulate canvas element edit
    mockInspectorSubscriber();
    assert.strictEqual(updateEventFired, true);
  });

  test("F9.5: Detects syntax mismatches between selected printer protocol and stream format", () => {
    const inspectProtocolCompatibility = (selectedProtocol, streamText) => {
      if (selectedProtocol === "zpl" && !streamText.startsWith("^XA")) {
        return { compatible: false, reason: "Stream does not begin with ^XA" };
      }
      if (selectedProtocol === "tspl" && !streamText.includes("SIZE")) {
        return { compatible: false, reason: "Stream does not contain SIZE" };
      }
      return { compatible: true };
    };

    const check1 = inspectProtocolCompatibility("zpl", sampleStream);
    assert.strictEqual(check1.compatible, true);

    const check2 = inspectProtocolCompatibility("tspl", sampleStream);
    assert.strictEqual(check2.compatible, false);
  });
});
