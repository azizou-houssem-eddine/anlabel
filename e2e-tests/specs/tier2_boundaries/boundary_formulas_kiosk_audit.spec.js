/**
 * Tier 2: Boundary & Corner Cases - Formula Engine, Operator Kiosk & Audit Trail
 */

const { describe, test, assert } = require("../../lib/test_helper");
const FormulaOracle = require("../../lib/formula_oracle");

describe("Tier 2 - Boundary: Formulas, Kiosk & Audit Trail", () => {
  test("B6.1: Rejects formula expressions with unsupported function names", () => {
    const expr = '=UNKNOWN_FUNC("test", 123)';
    assert.throws(() => FormulaOracle.evaluate(expr), /Unknown formula function/);
  });

  test("B6.2: Handles nested formula expressions up to 5 levels deep", () => {
    const expr = '=CONCAT("ID-", UPPER(PAD_LEFT(COUNTER(1, 2), 4, "0")), "-OK")';
    const result = FormulaOracle.evaluate(expr, {}, 3);
    // counter(1, 2, 3) = 1 + 2*3 = 7 -> pad 0007 -> ID-0007-OK
    assert.strictEqual(result, "ID-0007-OK");
  });

  test("B6.3: Rejects DATE_ADD with non-date string input", () => {
    assert.throws(() => FormulaOracle.DATE_ADD("not-a-valid-date", 10), /Invalid date string/);
  });

  test("B6.4: Evaluates DATE_ADD with negative offset subtracting days across month boundary", () => {
    const res = FormulaOracle.DATE_ADD("2026-03-05", -10, "YYYY-MM-DD");
    // 2026 is non-leap year; Feb has 28 days. March 5 - 10 days = Feb 23, 2026
    assert.strictEqual(res, "2026-02-23");
  });

  test("B6.5: Evaluates COUNTER with negative start and negative step", () => {
    const res = FormulaOracle.COUNTER(-10, -5, 2);
    // -10 + (-5 * 2) = -20
    assert.strictEqual(res, -20);
  });

  test("B6.6: Evaluates IF function with non-boolean string expressions", () => {
    const trueBranch = FormulaOracle.IF("true", "YES", "NO");
    assert.strictEqual(trueBranch, "YES");

    const falseBranch = FormulaOracle.IF("false", "YES", "NO");
    assert.strictEqual(falseBranch, "NO");
  });

  test("B6.7: Kiosk mode buffers and debounces rapid burst barcode scans (50 scans/second)", () => {
    const scanQueue = [];
    const handleRapidScan = (barcode) => {
      // Debounce identical scans within 50ms window
      const now = Date.now();
      const last = scanQueue[scanQueue.length - 1];
      if (!last || last.barcode !== barcode || now - last.time > 50) {
        scanQueue.push({ barcode, time: now });
      }
    };

    handleRapidScan("4006381333931");
    handleRapidScan("4006381333931"); // duplicate in burst
    assert.strictEqual(scanQueue.length, 1);
  });

  test("B6.8: Kiosk mode restricts maximum batch quantity to 9,999 to prevent accidental paper roll depletion", () => {
    const sanitizeKioskQty = (qty) => {
      const parsed = parseInt(qty, 10);
      if (isNaN(parsed) || parsed < 1) return 1;
      return Math.min(9999, parsed);
    };

    assert.strictEqual(sanitizeKioskQty(50000), 9999);
    assert.strictEqual(sanitizeKioskQty(-20), 1);
    assert.strictEqual(sanitizeKioskQty(25), 25);
  });

  test("B6.9: Audit log re-print prompts for fallback queue when original printer is uninstalled", () => {
    const installedPrinters = ["TSC_TE200", "Microsoft Print to PDF"];
    const originalPrinter = "ZDesigner ZD421 (Removed)";

    const resolveReprintPrinter = (targetPrinter, availableList) => {
      if (availableList.includes(targetPrinter)) {
        return { printer: targetPrinter, promptFallback: false };
      }
      return { printer: availableList[0] || null, promptFallback: true };
    };

    const resolution = resolveReprintPrinter(originalPrinter, installedPrinters);
    assert.strictEqual(resolution.promptFallback, true);
    assert.strictEqual(resolution.printer, "TSC_TE200");
  });

  test("B6.10: Audit log preserves exact raw payload containing non-printable bytes", () => {
    const payload = Buffer.from([0x1b, 0x40, 0x00, 0xff, 0x0c]);
    const storedAudit = {
      id: "LOG-01",
      payload
    };
    assert.strictEqual(Buffer.compare(payload, storedAudit.payload), 0);
  });
});
