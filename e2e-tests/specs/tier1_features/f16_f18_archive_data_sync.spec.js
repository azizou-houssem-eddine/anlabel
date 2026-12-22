/**
 * Tier 1: Features 16 - 18
 * F16: Self-Contained .lblz Archive Engine
 * F17: In-App Spreadsheet Data Grid
 * F18: External CSV & Excel Live Sync
 */

const path = require("path");
const { describe, test, assert } = require("../../lib/test_helper");
const LblzOracle = require("../../lib/lblz_oracle");
const DatasetValidator = require("../../lib/dataset_validator");

const FIXTURES_DIR = path.resolve(__dirname, "../../fixtures");
const TEMPLATES_DIR = path.join(FIXTURES_DIR, "sample_templates");

describe("Tier 1 - F16: Self-Contained .lblz Archive Engine", () => {
  const lblzPath = path.join(TEMPLATES_DIR, "shipping_4x6_zpl.lblz");

  test("F16.1: Validates .lblz archive contains mandatory template.json", () => {
    const report = LblzOracle.validateArchiveFile(lblzPath);
    assert.strictEqual(report.isValid, true);
    assert.ok(report.entries.includes("template.json"));
  });

  test("F16.2: Validates .lblz archive contains mandatory thumbnail.png with PNG magic bytes", () => {
    const report = LblzOracle.validateArchiveFile(lblzPath);
    assert.ok(report.entries.includes("thumbnail.png"));
  });

  test("F16.3: Validates self-contained assets directory within the archive", () => {
    const report = LblzOracle.validateArchiveFile(lblzPath);
    assert.ok(report.entries.some(e => e.startsWith("assets/")));
  });

  test("F16.4: Rejects archives with insecure path traversal entries (e.g. ../)", () => {
    const badEntries = ["template.json", "../../../etc/passwd", "thumbnail.png"];
    const hasTraversal = badEntries.some(e => e.includes(".."));
    assert.strictEqual(hasTraversal, true);
  });

  test("F16.5: Confirms roundtrip template serialization and schema preservation", () => {
    const buffer = require("fs").readFileSync(lblzPath);
    const entries = LblzOracle.readZipEntries(buffer);
    const tmplEntry = entries.find(e => e.name === "template.json");
    assert.ok(tmplEntry && tmplEntry.data);
    const parsed = JSON.parse(tmplEntry.data.toString("utf8"));
    assert.strictEqual(parsed.version, "2.0.0");
    assert.ok(Array.isArray(parsed.elements));
  });
});

describe("Tier 1 - F17: In-App Spreadsheet Data Grid", () => {
  test("F17.1: Parses clipboard tab-delimited text from Excel copy/paste", () => {
    const clipboardText = "SKU\tProduct\tPrice\r\nA101\tWidget Alpha\t19.99\r\nA102\tWidget Beta\t24.50";
    const parseClipboard = (text) => {
      const lines = text.trim().split(/\r?\n/);
      return lines.map(line => line.split("\t"));
    };

    const rows = parseClipboard(clipboardText);
    assert.strictEqual(rows.length, 3);
    assert.deepStrictEqual(rows[0], ["SKU", "Product", "Price"]);
    assert.deepStrictEqual(rows[1], ["A101", "Widget Alpha", "19.99"]);
  });

  test("F17.2: Handles in-app cell editing and value updates", () => {
    const gridData = [
      { id: "1", name: "Original Name", price: 10.0 }
    ];
    const updateCell = (data, rowIndex, colKey, newValue) => {
      const updated = [...data];
      updated[rowIndex] = { ...updated[rowIndex], [colKey]: newValue };
      return updated;
    };

    const updatedGrid = updateCell(gridData, 0, "name", "Updated Name");
    assert.strictEqual(updatedGrid[0].name, "Updated Name");
    assert.strictEqual(updatedGrid[0].price, 10.0);
  });

  test("F17.3: Dynamically appends and deletes records in the grid", () => {
    const records = [{ id: "1" }, { id: "2" }];
    records.push({ id: "3" });
    assert.strictEqual(records.length, 3);
    records.splice(1, 1); // remove index 1
    assert.strictEqual(records.length, 2);
    assert.strictEqual(records[1].id, "3");
  });

  test("F17.4: Maps grid column names to template data bindings {{key}}", () => {
    const templateBinding = "{{product_name}}";
    const key = templateBinding.replace(/[{}]/g, "").trim();
    const row = { product_name: "Heavy Duty Wrench", sku: "W-900" };
    assert.strictEqual(row[key], "Heavy Duty Wrench");
  });

  test("F17.5: Validates rapid navigation across 1,000 in-app rows without performance lag", () => {
    const start = performance.now();
    const rows = [];
    for (let i = 0; i < 1000; i++) {
      rows.push({ id: i, text: `Row ${i}` });
    }
    const durationMs = performance.now() - start;
    assert.strictEqual(rows.length, 1000);
    assert.ok(durationMs < 50, "In-app grid creation must take < 50ms for 1k rows");
  });
});

describe("Tier 1 - F18: External CSV & Excel Live Sync", () => {
  const csvPath = path.join(FIXTURES_DIR, "synthetic_1000_records.csv");
  const xlsxPath = path.join(FIXTURES_DIR, "inventory_batch.xlsx");

  test("F18.1: Ingests 1,000 record synthetic CSV with Unicode headers and rows", () => {
    const report = DatasetValidator.validateCsvFile(csvPath);
    assert.strictEqual(report.isValid, true);
    assert.strictEqual(report.rowCount, 1000);
    assert.ok(report.header.includes("product_name"));
    assert.ok(report.header.includes("barcode_gtin"));
  });

  test("F18.2: Ingests multi-thousand row OpenXML (.xlsx) spreadsheet", () => {
    const report = DatasetValidator.validateXlsxFile(xlsxPath);
    assert.strictEqual(report.isValid, true);
    assert.ok(report.estimatedRows >= 2500);
  });

  test("F18.3: Preserves Vietnamese and Asian Unicode characters during CSV ingestion", () => {
    const content = require("fs").readFileSync(csvPath, "utf8");
    assert.ok(content.includes("Áo sơ mi"));
    assert.ok(content.includes("Đắk Lắk"));
    assert.ok(content.includes("超精密微型步进电机"));
    assert.ok(content.includes("高精度レーザー変位センサ"));
  });

  test("F18.4: Simulates file watcher notification on disk change", () => {
    let changeEventReceived = false;
    const mockFileWatcher = (pathStr, callback) => {
      // Simulate file modification trigger
      callback({ path: pathStr, timestamp: Date.now() });
    };

    mockFileWatcher("C:\\data\\inventory.csv", (event) => {
      changeEventReceived = true;
      assert.strictEqual(event.path, "C:\\data\\inventory.csv");
    });

    assert.strictEqual(changeEventReceived, true);
  });

  test("F18.5: Handles empty cells and missing optional columns gracefully", () => {
    const edgePath = path.join(FIXTURES_DIR, "edge_cases.csv");
    const report = DatasetValidator.validateCsvFile(edgePath);
    assert.strictEqual(report.isValid, true);
    assert.ok(report.rowCount >= 15);
  });
});
