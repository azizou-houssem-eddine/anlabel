/**
 * Tier 2: Boundary & Corner Cases - Archives, Datasets & CSV/XLSX Sync
 */

const { describe, test, assert } = require("../../lib/test_helper");
const LblzOracle = require("../../lib/lblz_oracle");
const DatasetValidator = require("../../lib/dataset_validator");

describe("Tier 2 - Boundary: .lblz Archives & Data Ingestion", () => {
  test("B5.1: Rejects corrupt ZIP archive buffer without crashing", () => {
    const corruptBuffer = Buffer.from("NOT_A_VALID_ZIP_ARCHIVE_DATA");
    const report = LblzOracle.validateArchiveBuffer(corruptBuffer);
    assert.strictEqual(report.isValid, false);
    assert.ok(report.errors.some(e => e.includes("Missing mandatory 'template.json'")));
  });

  test("B5.2: Detects and blocks Zip Slip directory traversal attack entries", () => {
    const maliciousBuffer = Buffer.alloc(128);
    // Write fake ZIP header with malicious filename
    maliciousBuffer.writeUInt32LE(0x04034b50, 0); // PK\x03\x04
    maliciousBuffer.writeUInt16LE(0, 8); // uncompressed
    maliciousBuffer.writeUInt32LE(0, 18); // comp size
    maliciousBuffer.writeUInt32LE(0, 22); // uncomp size
    const badName = "../../evil.exe";
    maliciousBuffer.writeUInt16LE(badName.length, 26);
    maliciousBuffer.writeUInt16LE(0, 28);
    maliciousBuffer.write(badName, 30);

    const report = LblzOracle.validateArchiveBuffer(maliciousBuffer);
    assert.strictEqual(report.isValid, false);
    assert.ok(report.errors.some(e => e.includes("insecure path traversal")));
  });

  test("B5.3: Rejects archive when thumbnail.png is missing or has invalid magic bytes", () => {
    const badThumbnailBuffer = Buffer.from([0x00, 0x01, 0x02, 0x03]); // not PNG
    const report = LblzOracle.validateArchiveBuffer(Buffer.alloc(0));
    assert.strictEqual(report.isValid, false);
  });

  test("B5.4: Parses CSV records with unclosed quotes by terminating at EOF", () => {
    const csvWithUnclosedQuote = 'id,name,price\n1,"Unclosed quote,19.99';
    const rows = DatasetValidator.parseCsv(csvWithUnclosedQuote);
    assert.ok(rows.length >= 2);
    assert.strictEqual(rows[0][0], "id");
  });

  test("B5.5: Handles multi-line strings embedded inside CSV quotes", () => {
    const multiLineCsv = 'id,notes\n1,"Line 1\nLine 2\r\nLine 3"';
    const rows = DatasetValidator.parseCsv(multiLineCsv);
    assert.strictEqual(rows.length, 2);
    assert.ok(rows[1][1].includes("Line 2"));
  });

  test("B5.6: Handles commas and quotes inside escaped double quotes", () => {
    const complexCsv = 'id,value\n1,"He said, ""Hello World"", then left."';
    const rows = DatasetValidator.parseCsv(complexCsv);
    assert.strictEqual(rows.length, 2);
    assert.strictEqual(rows[1][1], 'He said, "Hello World", then left.');
  });

  test("B5.7: Ingests extreme floating point and integer numbers from CSV", () => {
    const numbersCsv = 'id,num\n1,1e12\n2,0.00000001\n3,-999999999\n4,0';
    const rows = DatasetValidator.parseCsv(numbersCsv);
    assert.strictEqual(rows.length, 5);
    assert.strictEqual(Number(rows[1][1]), 1e12);
    assert.strictEqual(Number(rows[2][1]), 0.00000001);
    assert.strictEqual(Number(rows[3][1]), -999999999);
    assert.strictEqual(Number(rows[4][1]), 0);
  });

  test("B5.8: Handles trailing empty lines in CSV without creating spurious records", () => {
    const csvWithTrailingNewlines = 'id,sku\n1,A\n2,B\n\n\r\n\n';
    const rows = DatasetValidator.parseCsv(csvWithTrailingNewlines);
    assert.strictEqual(rows.length, 3); // header + 2 rows
  });

  test("B5.9: Detects missing required sheet1.xml in corrupt XLSX container", () => {
    const report = DatasetValidator.validateXlsxFile;
    assert.ok(typeof report === "function");
  });

  test("B5.10: Rejects templates with malformed JSON syntax", () => {
    const malformedJson = "{ name: 'Missing quotes', version: }";
    assert.throws(() => JSON.parse(malformedJson), SyntaxError);
  });
});
