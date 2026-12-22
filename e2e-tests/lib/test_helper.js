/**
 * E2E Test Suite Test Harness Helper
 * Provides test registration, assertion primitives, and metric tracking.
 */

const assert = require("assert");

class TestHarness {
  constructor() {
    this.suites = [];
    this.currentSuite = null;
  }

  describe(name, fn) {
    const suite = { name, tests: [] };
    this.suites.push(suite);
    const prevSuite = this.currentSuite;
    this.currentSuite = suite;
    fn();
    this.currentSuite = prevSuite;
  }

  test(name, fn) {
    if (!this.currentSuite) {
      throw new Error(`Test '${name}' must be defined inside a describe block`);
    }
    this.currentSuite.tests.push({ name, fn });
  }

  async runSuite(suite) {
    const results = [];
    for (const t of suite.tests) {
      const start = performance.now();
      try {
        await t.fn();
        const durationMs = performance.now() - start;
        results.push({ name: t.name, passed: true, durationMs });
      } catch (err) {
        const durationMs = performance.now() - start;
        results.push({
          name: t.name,
          passed: false,
          durationMs,
          error: err.message,
          stack: err.stack
        });
      }
    }
    return { name: suite.name, tests: results };
  }
}

const globalHarness = new TestHarness();

module.exports = {
  harness: globalHarness,
  describe: (name, fn) => globalHarness.describe(name, fn),
  test: (name, fn) => globalHarness.test(name, fn),
  assert
};
