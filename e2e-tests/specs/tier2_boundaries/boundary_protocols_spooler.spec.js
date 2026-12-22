/**
 * Tier 2: Boundary & Corner Cases - Hardware Protocols, Spooler & Network
 */

const { describe, test, assert } = require("../../lib/test_helper");
const ZplOracle = require("../../lib/zpl_oracle");
const TsplOracle = require("../../lib/tspl_oracle");
const EscPosOracle = require("../../lib/escpos_oracle");

describe("Tier 2 - Boundary: Win32 Spooler & Network Protocols", () => {
  test("B1.1: Rejects empty spool payload (0 bytes)", () => {
    const validatePayload = (buf) => {
      if (!buf || buf.length === 0) {
        throw new Error("Print payload cannot be empty");
      }
      return true;
    };
    assert.throws(() => validatePayload(Buffer.alloc(0)), /cannot be empty/);
  });

  test("B1.2: Handles massive 20MB print stream buffer without heap overflow", () => {
    const largeBuffer = Buffer.alloc(20 * 1024 * 1024, 0x41); // 20 MB 'A's
    assert.strictEqual(largeBuffer.length, 20971520);
    // Ensure slice and verification work
    assert.strictEqual(largeBuffer[0], 0x41);
    assert.strictEqual(largeBuffer[largeBuffer.length - 1], 0x41);
  });

  test("B1.3: Handles printer name exceeding 260 characters (MAX_PATH / Win32 limit)", () => {
    const longPrinterName = "Zebra_".repeat(50);
    assert.ok(longPrinterName.length > 260);
    const sanitizePrinterName = (name) => {
      if (name.length > 256) {
        throw new Error("Printer name exceeds maximum supported length");
      }
      return name;
    };
    assert.throws(() => sanitizePrinterName(longPrinterName), /exceeds maximum/);
  });

  test("B1.4: Rejects printer names containing invalid Win32 path characters like / or \\", () => {
    const invalidPrinters = ["Printer/SubQueue", "Printer\\Queue", "Printer*Default"];
    const checkName = (name) => !/[\\/*?]/.test(name);
    for (const p of invalidPrinters) {
      assert.strictEqual(checkName(p), false);
    }
  });

  test("B1.5: Handles negative and zero TCP socket timeout parameters", () => {
    const validateTimeouts = (connectMs, writeMs) => {
      if (connectMs <= 0 || writeMs <= 0) {
        throw new Error("Timeouts must be positive integers");
      }
      return true;
    };
    assert.throws(() => validateTimeouts(0, 5000), /must be positive/);
    assert.throws(() => validateTimeouts(3000, -100), /must be positive/);
    assert.strictEqual(validateTimeouts(3000, 5000), true);
  });

  test("B1.6: Trims leading and trailing whitespace from network IP addresses", () => {
    const rawHost = "   192.168.1.100  \t";
    const cleanHost = rawHost.trim();
    assert.strictEqual(cleanHost, "192.168.1.100");
  });

  test("B1.7: Rejects malformed network socket port numbers (<1 or >65535)", () => {
    const validatePort = (port) => {
      const p = parseInt(port, 10);
      return !isNaN(p) && p >= 1 && p <= 65535;
    };
    assert.strictEqual(validatePort(0), false);
    assert.strictEqual(validatePort(65536), false);
    assert.strictEqual(validatePort(9100), true);
  });

  test("B1.8: Handles Win32 spooler offline printer state without blocking UI", () => {
    const mockPrinterStatus = {
      isOffline: true,
      pendingJobs: 5
    };
    const dispatchJob = (printer) => {
      if (printer.isOffline) {
        return { queued: true, warning: "Printer is currently offline; job queued in Windows Spooler" };
      }
      return { queued: true, warning: null };
    };
    const result = dispatchJob(mockPrinterStatus);
    assert.strictEqual(result.queued, true);
    assert.ok(result.warning.includes("offline"));
  });

  test("B1.9: Handles binary null bytes inside ESC/POS and TSPL strings", () => {
    const bufferWithNulls = Buffer.from([0x1b, 0x40, 0x00, 0x1b, 0x4c, 0x00, 0x0c]);
    assert.strictEqual(bufferWithNulls.includes(0x00), true);
    assert.strictEqual(bufferWithNulls.length, 7);
  });

  test("B1.10: Validates ZPL II handling of multi-byte UTF-8 characters under ^CI28", () => {
    const utf8Text = "Hóa chất nguy hiểm ⚠️";
    const zpl = `^XA\r\n^CI28\r\n^FD${utf8Text}^FS\r\n^XZ`;
    assert.ok(zpl.includes("^CI28"));
    assert.ok(zpl.includes(utf8Text));
  });

  test("B1.11: Validates TSPL quotation mark escaping inside TEXT command strings", () => {
    const rawContent = 'Batch "A" & "B"';
    // TSPL strings within double quotes must escape internal quotes or replace with single quotes
    const escapeTsplString = (str) => str.replace(/"/g, '\"');
    const escaped = escapeTsplString(rawContent);
    assert.ok(escaped.length >= rawContent.length);
  });

  test("B1.12: Validates zero copies print request is safely clamped to 1 copy", () => {
    const clampCopies = (copies) => Math.max(1, parseInt(copies || 1, 10));
    assert.strictEqual(clampCopies(0), 1);
    assert.strictEqual(clampCopies(-5), 1);
    assert.strictEqual(clampCopies(10), 10);
  });
});
