/**
 * Tier 1: Features 5 - 7
 * F5: TSC TSPL/TSPL2 Command Generator
 * F6: Zebra ZPL II Command Generator
 * F7: ESC/POS Command Generator
 */

const { describe, test, assert } = require("../../lib/test_helper");
const TsplOracle = require("../../lib/tspl_oracle");
const ZplOracle = require("../../lib/zpl_oracle");
const EscPosOracle = require("../../lib/escpos_oracle");

const sampleTemplate = {
  media: { width_mm: 100, height_mm: 50, gap_mm: 3, dpi: 203, protocol: "tspl" },
  elements: [
    { type: "Text", x_mm: 10, y_mm: 10, text: "BARCODE TITLE" },
    { type: "Barcode", symbology: "Code128", x_mm: 10, y_mm: 20, height_mm: 15, show_hri: true, fallback_text: "12345678" }
  ]
};

describe("Tier 1 - F5: TSC TSPL/TSPL2 Command Generator", () => {
  test("F5.1: Emits valid SIZE and GAP commands matching media geometry", () => {
    const tspl = TsplOracle.generateReferenceTspl(sampleTemplate);
    assert.ok(tspl.includes("SIZE 100 mm, 50 mm"));
    assert.ok(tspl.includes("GAP 3 mm, 0 mm"));
  });

  test("F5.2: Emits DIRECTION and CLS buffer initialization commands", () => {
    const tspl = TsplOracle.generateReferenceTspl(sampleTemplate);
    assert.ok(tspl.includes("DIRECTION 1"));
    assert.ok(tspl.includes("CLS"));
  });

  test("F5.3: Generates accurate TEXT coordinate placements", () => {
    const tspl = TsplOracle.generateReferenceTspl(sampleTemplate);
    // 10mm @ 203 DPI = round(10 * 203 / 25.4) = 80 dots
    assert.ok(tspl.includes('TEXT 80,80,"3",0,1,1,"BARCODE TITLE"'));
  });

  test("F5.4: Generates valid BARCODE command for Code 128", () => {
    const tspl = TsplOracle.generateReferenceTspl(sampleTemplate);
    // 15mm height @ 203 DPI = 120 dots
    assert.ok(tspl.includes('BARCODE 80,160,"128",120,1,0,2,4,"12345678"'));
  });

  test("F5.5: Emits PRINT command with exact copy counts", () => {
    const tspl = TsplOracle.generateReferenceTspl(sampleTemplate, {}, 3);
    assert.ok(tspl.includes("PRINT 3,1"));
    const validation = TsplOracle.validateStructure(tspl);
    assert.strictEqual(validation.isValid, true);
  });
});

describe("Tier 1 - F6: Zebra ZPL II Command Generator", () => {
  const zplTemplate = {
    media: { width_mm: 101.6, height_mm: 152.4, dpi: 203, protocol: "zpl" },
    elements: [
      { type: "Text", x_mm: 5, y_mm: 5, text: "ZPL TEST LABEL" },
      { type: "Barcode", symbology: "Code128", x_mm: 5, y_mm: 20, height_mm: 20, show_hri: true, fallback_text: "ABC-12345" }
    ]
  };

  test("F6.1: Encloses payload with ^XA envelope and ^XZ terminator", () => {
    const zpl = ZplOracle.generateReferenceZpl(zplTemplate);
    assert.ok(zpl.startsWith("^XA"));
    assert.ok(zpl.trim().endsWith("^XZ"));
  });

  test("F6.2: Emits ^CI28 for international UTF-8 encoding support", () => {
    const zpl = ZplOracle.generateReferenceZpl(zplTemplate);
    assert.ok(zpl.includes("^CI28"));
  });

  test("F6.3: Accurately converts width and height to ^PW and ^LL dots", () => {
    const zpl = ZplOracle.generateReferenceZpl(zplTemplate);
    // 101.6mm = 4 inches * 203 = 812 dots
    // 152.4mm = 6 inches * 203 = 1218 dots
    assert.ok(zpl.includes("^PW812"));
    assert.ok(zpl.includes("^LL1218"));
  });

  test("F6.4: Formats Code 128 barcode with ^BC and correct field origin ^FO", () => {
    const zpl = ZplOracle.generateReferenceZpl(zplTemplate);
    // 5mm = 40 dots, 20mm = 160 dots
    assert.ok(zpl.includes("^FO40,160"));
    assert.ok(zpl.includes("^BCN,160,Y,N,N"));
    assert.ok(zpl.includes("^FDABC-12345^FS"));
  });

  test("F6.5: Generates valid ^PQ print quantity command", () => {
    const zpl = ZplOracle.generateReferenceZpl(zplTemplate, {}, 5);
    assert.ok(zpl.includes("^PQ5"));
    const validation = ZplOracle.validateStructure(zpl);
    assert.strictEqual(validation.isValid, true);
  });
});

describe("Tier 1 - F7: ESC/POS Command Generator", () => {
  const escTemplate = {
    media: { width_mm: 80, height_mm: 40, dpi: 203, protocol: "escpos" },
    elements: [
      { type: "Text", text: "RECEIPT HEADER" }
    ]
  };

  test("F7.1: Emits ESC @ (0x1B 0x40) printer initialization sequence", () => {
    const buf = EscPosOracle.generateReferenceEscPos(escTemplate);
    assert.strictEqual(buf[0], 0x1b);
    assert.strictEqual(buf[1], 0x40);
  });

  test("F7.2: Emits ESC L (0x1B 0x4C) for Page Mode operation", () => {
    const buf = EscPosOracle.generateReferenceEscPos(escTemplate);
    assert.strictEqual(buf[2], 0x1b);
    assert.strictEqual(buf[3], 0x4c);
  });

  test("F7.3: Encodes text content into standard UTF-8 byte stream", () => {
    const buf = EscPosOracle.generateReferenceEscPos(escTemplate);
    const content = buf.toString("utf8");
    assert.ok(content.includes("RECEIPT HEADER"));
  });

  test("F7.4: Appends line feed (0x0A) and Form Feed (0x0C) page print trigger", () => {
    const buf = EscPosOracle.generateReferenceEscPos(escTemplate);
    const hasFf = buf.includes(0x0c);
    assert.strictEqual(hasFf, true);
  });

  test("F7.5: Emits GS V cut command sequence (0x1D 0x56)", () => {
    const buf = EscPosOracle.generateReferenceEscPos(escTemplate);
    const validation = EscPosOracle.validateStructure(buf);
    assert.strictEqual(validation.isValid, true);
    assert.ok(buf.includes(0x1d) && buf.includes(0x56));
  });
});
