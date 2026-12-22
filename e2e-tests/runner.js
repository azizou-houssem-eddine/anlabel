#!/usr/bin/env node

/**
 * Master E2E Test Suite Runner
 * Executes Tiers 1-4 with metrics, tier breakdowns, and deterministic exit codes.
 */

const fs = require("fs");
const path = require("path");
const { harness } = require("./lib/test_helper");

// ANSI color codes
const RESET = "\x1b[0m";
const BOLD = "\x1b[1m";
const GREEN = "\x1b[32m";
const RED = "\x1b[31m";
const YELLOW = "\x1b[33m";
const CYAN = "\x1b[36m";
const GRAY = "\x1b[90m";

// Load test specifications
const SPEC_GROUPS = {
  tier1: [
    "./specs/tier1_features/f01_f04_desktop_spooler_network.spec.js",
    "./specs/tier1_features/f05_f07_hardware_protocols.spec.js",
    "./specs/tier1_features/f08_f09_dpi_stream_inspector.spec.js",
    "./specs/tier1_features/f10_f11_canvas_text_contract.spec.js",
    "./specs/tier1_features/f12_f13_barcodes_verification.spec.js",
    "./specs/tier1_features/f14_f15_media_sheets_recovery.spec.js",
    "./specs/tier1_features/f16_f18_archive_data_sync.spec.js",
    "./specs/tier1_features/f19_f21_formula_kiosk_audit.spec.js"
  ],
  tier2: [
    "./specs/tier2_boundaries/boundary_protocols_spooler.spec.js",
    "./specs/tier2_boundaries/boundary_geometry_dpi.spec.js",
    "./specs/tier2_boundaries/boundary_text_boxes.spec.js",
    "./specs/tier2_boundaries/boundary_symbologies.spec.js",
    "./specs/tier2_boundaries/boundary_archives_data.spec.js",
    "./specs/tier2_boundaries/boundary_formulas_kiosk_audit.spec.js"
  ],
  tier3: [
    "./specs/tier3_pairwise/cross_feature_combinations.spec.js"
  ],
  tier4: [
    "./specs/tier4_real_world/real_world_scenarios.spec.js"
  ]
};

// Parse command line arguments (e.g. --tier 1)
const args = process.argv.slice(2);
let targetTier = null;
const tierArgIdx = args.indexOf("--tier");
if (tierArgIdx !== -1 && args[tierArgIdx + 1]) {
  targetTier = `tier${args[tierArgIdx + 1]}`;
}

async function main() {
  console.log(`\n${BOLD}${CYAN}========================================================================${RESET}`);
  console.log(`${BOLD}${CYAN}  ANLAbel Modern Tauri v2 E2E Test Suite (Tiers 1 - 4)${RESET}`);
  console.log(`${BOLD}${CYAN}========================================================================${RESET}\n`);

  const selectedTiers = targetTier ? [targetTier] : ["tier1", "tier2", "tier3", "tier4"];
  const suiteResultsByTier = {};

  let totalTests = 0;
  let totalPassed = 0;
  let totalFailed = 0;
  const startTime = performance.now();

  for (const tierKey of selectedTiers) {
    const files = SPEC_GROUPS[tierKey] || [];
    console.log(`${BOLD}${YELLOW}>>> Running [${tierKey.toUpperCase()}] (${files.length} spec files)${RESET}`);

    // Track starting index of suites for this tier
    const initialSuiteCount = harness.suites.length;

    // Require spec files to register suites
    for (const f of files) {
      require(path.resolve(__dirname, f));
    }

    const tierSuites = harness.suites.slice(initialSuiteCount);
    suiteResultsByTier[tierKey] = [];

    for (const suite of tierSuites) {
      console.log(`\n  ${BOLD}${suite.name}${RESET}`);
      const suiteRes = await harness.runSuite(suite);
      suiteResultsByTier[tierKey].push(suiteRes);

      for (const t of suiteRes.tests) {
        totalTests++;
        if (t.passed) {
          totalPassed++;
          console.log(`    ${GREEN}✓ PASS${RESET}  ${t.name} ${GRAY}(${t.durationMs.toFixed(2)}ms)${RESET}`);
        } else {
          totalFailed++;
          console.log(`    ${RED}✗ FAIL${RESET}  ${t.name} ${GRAY}(${t.durationMs.toFixed(2)}ms)${RESET}`);
          console.log(`      ${RED}Error: ${t.error}${RESET}`);
          if (t.stack) {
            console.log(`      ${GRAY}${t.stack.split("\n").slice(1, 3).join("\n      ")}${RESET}`);
          }
        }
      }
    }
    console.log("");
  }

  const totalDurationMs = performance.now() - startTime;

  // Print Summary Table
  console.log(`${BOLD}${CYAN}========================================================================${RESET}`);
  console.log(`${BOLD}                      E2E TEST SUITE SUMMARY${RESET}`);
  console.log(`${BOLD}${CYAN}========================================================================${RESET}`);

  for (const [tier, suites] of Object.entries(suiteResultsByTier)) {
    let tierTotal = 0;
    let tierPass = 0;
    let tierFail = 0;
    for (const s of suites) {
      for (const t of s.tests) {
        tierTotal++;
        if (t.passed) tierPass++;
        else tierFail++;
      }
    }
    const statusColor = tierFail === 0 ? GREEN : RED;
    console.log(`  ${BOLD}${tier.toUpperCase()}:${RESET} ${tierTotal.toString().padStart(3)} tests | ${GREEN}${tierPass} passed${RESET} | ${statusColor}${tierFail} failed${RESET}`);
  }

  console.log(`${BOLD}${CYAN}------------------------------------------------------------------------${RESET}`);
  const finalColor = totalFailed === 0 ? GREEN : RED;
  console.log(`  ${BOLD}TOTAL:${RESET}  ${totalTests} tests executed across ${Object.keys(suiteResultsByTier).length} tiers`);
  console.log(`  ${BOLD}STATUS:${RESET} ${finalColor}${totalFailed === 0 ? "ALL TESTS PASSED (100%)" : `${totalFailed} FAILURES DETECTED`}${RESET}`);
  console.log(`  ${BOLD}DURATION:${RESET} ${(totalDurationMs / 1000).toFixed(2)} seconds`);
  console.log(`${BOLD}${CYAN}========================================================================${RESET}\n`);

  // Write JSON report
  const reportPath = path.resolve(__dirname, "test-results.json");
  const reportData = {
    timestamp: new Date().toISOString(),
    totalTests,
    totalPassed,
    totalFailed,
    durationMs: totalDurationMs,
    resultsByTier: suiteResultsByTier
  };
  fs.writeFileSync(reportPath, JSON.stringify(reportData, null, 2), "utf8");
  console.log(`${GRAY}Report saved to ${reportPath}${RESET}\n`);

  if (totalFailed > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

main().catch((err) => {
  console.error(`${RED}Fatal runner error: ${err.message}${RESET}`);
  console.error(err.stack);
  process.exit(1);
});
