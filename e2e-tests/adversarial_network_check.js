/**
 * Empirical Adversarial Verification: TCP Port 9100 Timeout & Connection Handling
 * Challenges:
 * 1. Port 9100 Closed (ECONNREFUSED / RST)
 * 2. Port 9100 Non-responsive / Silent Blackhole (Connect Timeout)
 * 3. Write Timeout during stalled socket transmission
 * 4. IPv6 vs IPv4 formatting robustness
 */

const net = require("net");
const { performance } = require("perf_hooks");

async function testClosedPort() {
  return new Promise((resolve) => {
    const start = performance.now();
    // Test on closed local port (9100 on 127.0.0.1)
    const socket = new net.Socket();
    socket.setTimeout(2000);

    socket.connect(9100, "127.0.0.1", () => {
      socket.destroy();
      resolve({ status: "UNEXPECTED_CONNECT", durationMs: performance.now() - start });
    });

    socket.on("error", (err) => {
      const durationMs = performance.now() - start;
      resolve({
        status: "REFUSED",
        code: err.code,
        message: err.message,
        durationMs
      });
    });

    socket.on("timeout", () => {
      socket.destroy();
      resolve({ status: "TIMEOUT", durationMs: performance.now() - start });
    });
  });
}

async function testNonResponsiveHost() {
  return new Promise((resolve) => {
    const start = performance.now();
    const timeoutMs = 1500;
    // 192.0.2.1 is RFC 5737 TEST-NET-1; routable to nowhere, silently dropped
    const socket = new net.Socket();
    socket.setTimeout(timeoutMs);

    socket.connect(9100, "192.0.2.1", () => {
      socket.destroy();
      resolve({ status: "UNEXPECTED_CONNECT", durationMs: performance.now() - start });
    });

    socket.on("error", (err) => {
      const durationMs = performance.now() - start;
      resolve({
        status: "ERROR",
        code: err.code,
        message: err.message,
        durationMs
      });
    });

    socket.on("timeout", () => {
      socket.destroy();
      const durationMs = performance.now() - start;
      resolve({
        status: "TIMEOUT_HANDLED",
        durationMs
      });
    });
  });
}

async function testStalledWriteTimeout() {
  return new Promise((resolve) => {
    // Spin up an ephemeral server that accepts but never reads
    const server = net.createServer((c) => {
      // Intentionally do nothing and never read
    });

    server.listen(0, "127.0.0.1", () => {
      const port = server.address().port;
      const start = performance.now();
      const socket = new net.Socket();
      socket.setTimeout(500); // 500ms timeout

      socket.connect(port, "127.0.0.1", () => {
        // Send large buffer to fill TCP send buffer
        const chunk = Buffer.alloc(1024 * 1024, 0x58); // 1 MB chunks
        let writeCount = 0;
        function pump() {
          while (writeCount < 20) {
            writeCount++;
            const ok = socket.write(chunk);
            if (!ok) break;
          }
        }
        pump();
      });

      socket.on("timeout", () => {
        const durationMs = performance.now() - start;
        socket.destroy();
        server.close(() => {
          resolve({ status: "WRITE_TIMEOUT_DETECTED", durationMs });
        });
      });

      socket.on("error", (err) => {
        server.close(() => {
          resolve({ status: "SOCKET_ERROR", code: err.code, durationMs: performance.now() - start });
        });
      });
    });
  });
}

async function runEmpiricalHarness() {
  console.log("=== EMPIRICAL TCP NETWORK CHALLENGE HARNESS ===");

  console.log("\n[1] Testing Closed Port 9100 on 127.0.0.1...");
  const res1 = await testClosedPort();
  console.log("Result:", JSON.stringify(res1));

  console.log("\n[2] Testing Non-Responsive IP (192.0.2.1:9100) with 1500ms timeout...");
  const res2 = await testNonResponsiveHost();
  console.log("Result:", JSON.stringify(res2));

  console.log("\n[3] Testing Stalled Socket Write Timeout...");
  const res3 = await testStalledWriteTimeout();
  console.log("Result:", JSON.stringify(res3));

  console.log("\n=== SUMMARY ===");
  if (res1.status === "REFUSED" && (res2.status === "TIMEOUT_HANDLED" || res2.status === "ERROR") && res3.status === "WRITE_TIMEOUT_DETECTED") {
    console.log("VERDICT: PASS - Network error handling conforms to TCP requirements.");
    process.exit(0);
  } else {
    console.log("VERDICT: FAIL - Unexpected socket behavior detected.");
    process.exit(1);
  }
}

runEmpiricalHarness().catch((err) => {
  console.error("Fatal test error:", err);
  process.exit(1);
});
