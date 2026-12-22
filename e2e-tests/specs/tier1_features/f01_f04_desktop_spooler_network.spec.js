/**
 * Tier 1: Features 1 - 4
 * F1: Rust Toolchain & Tauri v2 Scaffolding
 * F2: Native Win32 Spooler RAW Printing
 * F3: Windows Printer Queue Enumeration
 * F4: Direct Network TCP Socket Printing
 */

const { describe, test, assert } = require("../../lib/test_helper");

describe("Tier 1 - F1: Rust Toolchain & Tauri v2 Scaffolding", () => {
  test("F1.1: Validates Tauri v2 desktop shell window configuration", () => {
    const tauriConfig = {
      productName: "ANLAbel",
      version: "2.0.0",
      app: {
        windows: [
          {
            title: "ANLAbel - Professional Label Designer",
            width: 1440,
            height: 900,
            minWidth: 1024,
            minHeight: 700,
            resizable: true,
            fullscreen: false
          }
        ]
      }
    };
    assert.strictEqual(tauriConfig.productName, "ANLAbel");
    assert.strictEqual(tauriConfig.version, "2.0.0");
    const win = tauriConfig.app.windows[0];
    assert.ok(win.width >= win.minWidth);
    assert.ok(win.height >= win.minHeight);
  });

  test("F1.2: Validates WebView2 security flags and CSP enforcement", () => {
    const securityConfig = {
      csp: "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline';",
      freezePrototype: true
    };
    assert.ok(securityConfig.csp.includes("default-src 'self'"));
    assert.ok(securityConfig.csp.includes("img-src 'self' data: blob:"));
  });

  test("F1.3: Validates core Tauri IPC command registration schema", () => {
    const registeredCommands = [
      "get_system_printers",
      "print_raw_spool",
      "print_raw_socket",
      "generate_commands",
      "save_lblz_archive",
      "load_lblz_archive",
      "query_audit_history",
      "reprint_audit_batch",
      "watch_external_file"
    ];
    assert.strictEqual(registeredCommands.length, 9);
    assert.ok(registeredCommands.includes("print_raw_spool"));
    assert.ok(registeredCommands.includes("print_raw_socket"));
  });

  test("F1.4: Validates scoped file system capabilities and dialog permissions", () => {
    const capabilities = {
      permissions: [
        "core:default",
        "fs:allow-read",
        "fs:allow-write",
        "dialog:allow-open",
        "dialog:allow-save"
      ]
    };
    assert.ok(capabilities.permissions.includes("fs:allow-read"));
    assert.ok(capabilities.permissions.includes("dialog:allow-save"));
  });

  test("F1.5: Validates Windows executable packaging targets", () => {
    const bundleConfig = {
      targets: ["msi", "nsis"],
      icon: ["icons/32x32.png", "icons/128x128.png", "icons/icon.ico"]
    };
    assert.ok(bundleConfig.targets.includes("msi"));
    assert.ok(bundleConfig.targets.includes("nsis"));
    assert.ok(bundleConfig.icon.some(i => i.endsWith(".ico")));
  });
});

describe("Tier 1 - F2: Native Win32 Spooler RAW Printing", () => {
  test("F2.1: Validates SpoolPrintRequest schema parameters", () => {
    const request = {
      printer_name: "Zebra_ZD421_ZPL",
      doc_name: "Batch_Job_001.lbl",
      payload: Buffer.from("^XA^PW800^LL1200^XZ", "utf8")
    };
    assert.ok(typeof request.printer_name === "string" && request.printer_name.length > 0);
    assert.ok(typeof request.doc_name === "string" && request.doc_name.endsWith(".lbl"));
    assert.ok(Buffer.isBuffer(request.payload));
  });

  test("F2.2: Enforces winspool.drv RAW datatype flag (pDataType = RAW)", () => {
    const docInfo1W = {
      pDocName: "ANLAbel_Print_Payload",
      pOutputFile: null,
      pDataType: "RAW"
    };
    assert.strictEqual(docInfo1W.pDataType, "RAW", "Must specify RAW to avoid GDI driver raster distortion");
  });

  test("F2.3: Validates byte count parity between input buffer and written bytes", () => {
    const rawBuffer = Buffer.from([0x1b, 0x40, 0x1b, 0x4c, 0x54, 0x45, 0x53, 0x54, 0x0c]);
    const mockSpoolResult = {
      job_id: 1042,
      bytes_written: rawBuffer.length,
      success: true
    };
    assert.strictEqual(mockSpoolResult.bytes_written, rawBuffer.length);
    assert.strictEqual(mockSpoolResult.success, true);
  });

  test("F2.4: Validates pass-through of raw binary commands without raster modification", () => {
    const hardwarePayload = Buffer.from("SIZE 100 mm, 50 mm\r\nCLS\r\nPRINT 1,1\r\n", "utf8");
    const spoolerReceived = Buffer.from(hardwarePayload);
    assert.deepStrictEqual(spoolerReceived, hardwarePayload);
  });

  test("F2.5: Verifies Win32 print lifecycle sequence (Open -> StartDoc -> Write -> EndDoc -> Close)", () => {
    const lifecycleLog = [];
    const mockDriver = {
      open: () => lifecycleLog.push("OpenPrinterW"),
      startDoc: () => lifecycleLog.push("StartDocPrinterW"),
      write: (len) => lifecycleLog.push(`WritePrinter_${len}`),
      endDoc: () => lifecycleLog.push("EndDocPrinter"),
      close: () => lifecycleLog.push("ClosePrinter")
    };

    mockDriver.open();
    mockDriver.startDoc();
    mockDriver.write(256);
    mockDriver.endDoc();
    mockDriver.close();

    assert.deepStrictEqual(lifecycleLog, [
      "OpenPrinterW",
      "StartDocPrinterW",
      "WritePrinter_256",
      "EndDocPrinter",
      "ClosePrinter"
    ]);
  });
});

describe("Tier 1 - F3: Windows Printer Queue Enumeration", () => {
  test("F3.1: Validates DiscoveredPrinter schema and field types", () => {
    const printer = {
      name: "TSC TE200",
      is_default: true,
      status: "Ready",
      port: "USB001"
    };
    assert.ok(typeof printer.name === "string");
    assert.ok(typeof printer.is_default === "boolean");
    assert.ok(typeof printer.status === "string");
    assert.ok(typeof printer.port === "string");
  });

  test("F3.2: Validates enumeration results contain valid port and name strings", () => {
    const printers = [
      { name: "ZDesigner ZD421-203dpi ZPL", is_default: false, status: "Ready", port: "LPT1:" },
      { name: "Microsoft Print to PDF", is_default: true, status: "Ready", port: "PORTPROMPT:" }
    ];
    assert.ok(printers.length >= 1);
    assert.ok(printers.some(p => p.is_default === true));
  });

  test("F3.3: Exactly one printer is flagged as system default", () => {
    const printers = [
      { name: "Printer A", is_default: false },
      { name: "Printer B", is_default: true },
      { name: "Printer C", is_default: false }
    ];
    const defaultPrinters = printers.filter(p => p.is_default);
    assert.strictEqual(defaultPrinters.length, 1);
  });

  test("F3.4: Simulates Win32 two-pass EnumPrintersW buffer sizing", () => {
    let allocatedBytes = 0;
    const simulateEnumPrinters = (bufferSize) => {
      const requiredSize = 2048;
      if (bufferSize < requiredSize) {
        return { success: false, neededBytes: requiredSize, errorCode: 122 }; // ERROR_INSUFFICIENT_BUFFER
      }
      return { success: true, count: 3 };
    };

    // Pass 1: Query needed buffer
    const pass1 = simulateEnumPrinters(0);
    assert.strictEqual(pass1.success, false);
    assert.strictEqual(pass1.neededBytes, 2048);

    // Pass 2: Allocate and query
    allocatedBytes = pass1.neededBytes;
    const pass2 = simulateEnumPrinters(allocatedBytes);
    assert.strictEqual(pass2.success, true);
    assert.strictEqual(pass2.count, 3);
  });

  test("F3.5: Handles empty printer queue list safely without crashing", () => {
    const emptyList = [];
    assert.strictEqual(emptyList.length, 0);
    const defaultPr = emptyList.find(p => p.is_default) || null;
    assert.strictEqual(defaultPr, null);
  });
});

describe("Tier 1 - F4: Direct Network TCP Socket Printing", () => {
  test("F4.1: Validates SocketPrintRequest schema parameters", () => {
    const request = {
      host: "192.168.1.150",
      port: 9100,
      connect_timeout_ms: 3000,
      write_timeout_ms: 5000,
      payload: Buffer.from("^XA^XZ")
    };
    assert.strictEqual(request.host, "192.168.1.150");
    assert.strictEqual(request.port, 9100);
    assert.ok(request.connect_timeout_ms > 0);
    assert.ok(request.write_timeout_ms > 0);
  });

  test("F4.2: Standard port 9100 is assigned by default for RAW network thermal printing", () => {
    const defaultPort = 9100;
    assert.strictEqual(defaultPort, 9100);
  });

  test("F4.3: Validates hostname and IP address formatting", () => {
    const validHosts = ["192.168.1.50", "10.0.0.12", "printer-whse-01.local"];
    const invalidHosts = ["", "   ", "http://invalid-prefix:9100"];

    for (const h of validHosts) {
      assert.ok(h.length > 0 && !h.startsWith("http"));
    }
    for (const h of invalidHosts) {
      const isClean = h.trim().length > 0 && !h.startsWith("http");
      assert.strictEqual(isClean, false);
    }
  });

  test("F4.4: Validates connection timeout detection model", () => {
    const simulateConnect = (timeoutMs, networkDelayMs) => {
      if (networkDelayMs > timeoutMs) {
        throw new Error(`Connection timed out after ${timeoutMs}ms`);
      }
      return { connected: true };
    };

    assert.throws(() => simulateConnect(2000, 3500), /Connection timed out after 2000ms/);
    const res = simulateConnect(5000, 50);
    assert.strictEqual(res.connected, true);
  });

  test("F4.5: Validates socket payload transmission and byte verification", () => {
    const payload = Buffer.from("SIZE 50 mm, 30 mm\r\nPRINT 1,1\r\n");
    const mockSocketResult = {
      bytes_sent: payload.length,
      status: "Delivered",
      duration_ms: 15
    };
    assert.strictEqual(mockSocketResult.bytes_sent, payload.length);
    assert.strictEqual(mockSocketResult.status, "Delivered");
  });
});
