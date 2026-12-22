/**
 * Adversarial Barcode & Rendering Stress Test Suite
 * Challenger M2-2 Empirical Verification
 */

import assert from 'node:assert';
import bwipjs from 'bwip-js';

// We import the compiled or direct logic of BarcodeValidator
// Let's implement the exact class logic or import it
import { BarcodeValidator } from './src/canvas/barcodeValidator.ts';

console.log('========================================================================');
console.log('>>> [CHALLENGER M2-2] Starting Adversarial Barcode Stress Tests...');
console.log('========================================================================\n');

let passCount = 0;
let failCount = 0;

function runTest(name, fn) {
  try {
    fn();
    console.log(`  [PASS] ${name}`);
    passCount++;
  } catch (err) {
    console.error(`  [FAIL] ${name}: ${err.message}`);
    failCount++;
  }
}

// --------------------------------------------------------------------------
// 1. GS1 EAN-13 Check Digit & Payload Stress Tests
// --------------------------------------------------------------------------
console.log('--- 1. GS1 EAN-13 Adversarial Stress Testing ---');

runTest('EAN-13 accepts valid 13-digit barcode with correct check digit (4006381333931)', () => {
  const res = BarcodeValidator.validate('Ean13', '4006381333931');
  assert.strictEqual(res.isValid, true);
  assert.strictEqual(res.normalizedData, '4006381333931');
});

runTest('EAN-13 auto-calculates 13th digit for valid 12-digit payload (400638133393 -> 1)', () => {
  const res = BarcodeValidator.validate('Ean13', '400638133393');
  assert.strictEqual(res.isValid, true);
  assert.strictEqual(res.normalizedData, '4006381333931');
});

runTest('EAN-13 REJECTS corrupt check digit (4006381333939 - expected 1, got 9)', () => {
  const res = BarcodeValidator.validate('Ean13', '4006381333939');
  assert.strictEqual(res.isValid, false);
  assert.ok(res.errorMessage.includes('Invalid EAN-13 check digit (expected 1)'), `Unexpected message: ${res.errorMessage}`);
});

runTest('EAN-13 REJECTS corrupt check digit off-by-one (4006381333932 - expected 1, got 2)', () => {
  const res = BarcodeValidator.validate('Ean13', '4006381333932');
  assert.strictEqual(res.isValid, false);
  assert.ok(res.errorMessage.includes('expected 1'));
});

runTest('EAN-13 REJECTS corrupt check digit 0 vs non-zero (0123456789012 vs valid 0123456789018 -> check is 8)', () => {
  // 012345678901 -> check digit:
  const expectedCheck = BarcodeValidator.calculateGs1CheckDigit('012345678901');
  assert.strictEqual(expectedCheck, 2);
  const res = BarcodeValidator.validate('Ean13', '0123456789019');
  assert.strictEqual(res.isValid, false);
  assert.ok(res.errorMessage.includes(`expected ${expectedCheck}`));
});

runTest('EAN-13 REJECTS non-numeric characters (400638133393X)', () => {
  const res = BarcodeValidator.validate('Ean13', '400638133393X');
  assert.strictEqual(res.isValid, false);
  assert.strictEqual(res.errorMessage, 'EAN-13 must contain only digits');
});

runTest('EAN-13 REJECTS truncated length (5 digits: 12345)', () => {
  const res = BarcodeValidator.validate('Ean13', '12345');
  assert.strictEqual(res.isValid, false);
  assert.strictEqual(res.errorMessage, 'EAN-13 must be exactly 12 or 13 digits');
});

runTest('EAN-13 REJECTS excessive length (14 digits: 40063813339311)', () => {
  const res = BarcodeValidator.validate('Ean13', '40063813339311');
  assert.strictEqual(res.isValid, false);
  assert.strictEqual(res.errorMessage, 'EAN-13 must be exactly 12 or 13 digits');
});

runTest('EAN-13 REJECTS empty / whitespace-only string', () => {
  const res = BarcodeValidator.validate('Ean13', '   ');
  assert.strictEqual(res.isValid, false);
  assert.strictEqual(res.errorMessage, 'Barcode data cannot be empty');
});

// --------------------------------------------------------------------------
// 2. UPC-A Check Digit & Payload Stress Tests
// --------------------------------------------------------------------------
console.log('\n--- 2. UPC-A Adversarial Stress Testing ---');

runTest('UPC-A accepts valid 12-digit barcode with correct check digit (012345678905)', () => {
  const res = BarcodeValidator.validate('UpcA', '012345678905');
  assert.strictEqual(res.isValid, true);
  assert.strictEqual(res.normalizedData, '012345678905');
});

runTest('UPC-A auto-calculates 12th digit for valid 11-digit payload (01234567890 -> 5)', () => {
  const res = BarcodeValidator.validate('UpcA', '01234567890');
  assert.strictEqual(res.isValid, true);
  assert.strictEqual(res.normalizedData, '012345678905');
});

runTest('UPC-A REJECTS corrupt check digit (012345678909 - expected 5, got 9)', () => {
  const res = BarcodeValidator.validate('UpcA', '012345678909');
  assert.strictEqual(res.isValid, false);
  assert.ok(res.errorMessage.includes('Invalid UPC-A check digit (expected 5)'), `Unexpected message: ${res.errorMessage}`);
});

runTest('UPC-A REJECTS corrupt check digit off-by-one (012345678904 - expected 5, got 4)', () => {
  const res = BarcodeValidator.validate('UpcA', '012345678904');
  assert.strictEqual(res.isValid, false);
  assert.ok(res.errorMessage.includes('expected 5'));
});

runTest('UPC-A REJECTS non-numeric characters (01234567890A)', () => {
  const res = BarcodeValidator.validate('UpcA', '01234567890A');
  assert.strictEqual(res.isValid, false);
  assert.strictEqual(res.errorMessage, 'UPC-A must contain only digits');
});

runTest('UPC-A REJECTS invalid length (10 digits: 0123456789)', () => {
  const res = BarcodeValidator.validate('UpcA', '0123456789');
  assert.strictEqual(res.isValid, false);
  assert.strictEqual(res.errorMessage, 'UPC-A must be exactly 11 or 12 digits');
});

runTest('UPC-A REJECTS excessive length (13 digits: 0123456789012)', () => {
  const res = BarcodeValidator.validate('UpcA', '0123456789012');
  assert.strictEqual(res.isValid, false);
  assert.strictEqual(res.errorMessage, 'UPC-A must be exactly 11 or 12 digits');
});

// --------------------------------------------------------------------------
// 3. Code 39 Character Set & Checksum Adversarial Testing
// --------------------------------------------------------------------------
console.log('\n--- 3. Code 39 Adversarial Stress Testing ---');

runTest('Code 39 accepts valid characters (0-9, A-Z, space, -, ., $, /, +, %)', () => {
  const res = BarcodeValidator.validate('Code39', 'CODE 39-TEST. $/+%');
  assert.strictEqual(res.isValid, true);
});

runTest('Code 39 auto-uppercases lowercase characters (standard behavior)', () => {
  const res = BarcodeValidator.validate('Code39', 'abc-123');
  assert.strictEqual(res.isValid, true);
  assert.strictEqual(res.normalizedData, 'ABC-123');
});

const invalidCode39Chars = ['@', '#', '!', '_', '^', '&', '*', '(', ')', '~', '`', '=', '{', '}', '[', ']', '|', '\\', ':', ';', '"', "'", '<', '>', '?'];

for (const ch of invalidCode39Chars) {
  runTest(`Code 39 REJECTS forbidden character '${ch}'`, () => {
    const res = BarcodeValidator.validate('Code39', `PROD${ch}123`);
    assert.strictEqual(res.isValid, false);
    assert.strictEqual(res.errorMessage, 'Invalid character in Code 39 data');
  });
}

runTest('Code 39 with checkDigitPolicy=Verify accepts correct Modulo 43 check char (CODE39 -> W)', () => {
  const res = BarcodeValidator.validate('Code39', 'CODE39W', { checkDigitPolicy: 'Verify' });
  assert.strictEqual(res.isValid, true);
});

runTest('Code 39 with checkDigitPolicy=Verify REJECTS corrupt Modulo 43 check char (CODE39X - expected W)', () => {
  const res = BarcodeValidator.validate('Code39', 'CODE39X', { checkDigitPolicy: 'Verify' });
  assert.strictEqual(res.isValid, false);
  assert.strictEqual(res.errorMessage, 'Invalid Code 39 Modulo 43 check digit');
});

// --------------------------------------------------------------------------
// 4. Oversized Payload & Crash Prevention (QR Code & Data Matrix)
// --------------------------------------------------------------------------
console.log('\n--- 4. Oversized Payload & Crash Prevention Testing ---');

runTest('QR Code accepts payload at capacity boundary (7,089 numeric chars)', () => {
  const payload = '1'.repeat(7089);
  const res = BarcodeValidator.validate('QRCode', payload);
  assert.strictEqual(res.isValid, true);
});

runTest('QR Code REJECTS payload exceeding maximum capacity (7,090 numeric chars)', () => {
  const payload = '1'.repeat(7090);
  const res = BarcodeValidator.validate('QRCode', payload);
  assert.strictEqual(res.isValid, false);
  assert.strictEqual(res.errorMessage, 'QR Code capacity exceeded (max 7089 numeric chars)');
});

runTest('QR Code REJECTS extreme payload (50,000 chars)', () => {
  const payload = 'A'.repeat(50000);
  const res = BarcodeValidator.validate('QRCode', payload);
  assert.strictEqual(res.isValid, false);
  assert.strictEqual(res.errorMessage, 'QR Code capacity exceeded (max 7089 numeric chars)');
});

runTest('Data Matrix REJECTS empty string', () => {
  const res = BarcodeValidator.validate('DataMatrix', '');
  assert.strictEqual(res.isValid, false);
  assert.strictEqual(res.errorMessage, 'Barcode data cannot be empty');
});

runTest('bwip-js rendering does NOT crash on oversized Data Matrix (catches error gracefully)', async () => {
  // ISO/IEC 16022 maximum capacity for Data Matrix ECC 200 is 3,116 digits or 2,335 alphanumeric chars.
  // Feed an oversized payload of 10,000 characters to bwipjs.toBuffer / bwipjs.toCanvas.
  const oversizedPayload = 'A'.repeat(10000);

  let caughtError = null;
  let canvasCrashed = false;

  try {
    // Replicate BarcodeObject.tsx's try/catch block
    await new Promise((resolve, reject) => {
      bwipjs.toBuffer(
        {
          bcid: 'datamatrix',
          text: oversizedPayload,
          scale: 3,
        },
        (err, png) => {
          if (err) {
            caughtError = err;
            // Graceful handling as in BarcodeObject: setBarcodeImage(null)
            resolve(null);
          } else {
            resolve(png);
          }
        }
      );
    });
  } catch (err) {
    canvasCrashed = true;
  }

  assert.strictEqual(canvasCrashed, false, 'Uncaught exception occurred!');
  assert.ok(caughtError !== null, 'bwip-js should have signaled error for oversized Data Matrix');
  console.log(`    (bwip-js reported: "${caughtError.message || caughtError}")`);
});

runTest('bwip-js rendering does NOT crash on oversized QR code if forced through', async () => {
  const oversizedPayload = 'X'.repeat(8000);

  let caughtError = null;
  let canvasCrashed = false;

  try {
    await new Promise((resolve) => {
      bwipjs.toBuffer(
        {
          bcid: 'qrcode',
          text: oversizedPayload,
          scale: 3,
        },
        (err, png) => {
          if (err) {
            caughtError = err;
            resolve(null);
          } else {
            resolve(png);
          }
        }
      );
    });
  } catch (err) {
    canvasCrashed = true;
  }

  assert.strictEqual(canvasCrashed, false, 'Uncaught exception occurred!');
  assert.ok(caughtError !== null, 'bwip-js should have signaled error for oversized QR code');
  console.log(`    (bwip-js reported: "${caughtError.message || caughtError}")`);
});

// --------------------------------------------------------------------------
// 5. Code 128 Character Set & Non-Printable ASCII Adversarial Testing
// --------------------------------------------------------------------------
console.log('\n--- 5. Code 128 ASCII Range Adversarial Testing ---');

runTest('Code 128 accepts valid printable ASCII 32-126', () => {
  const res = BarcodeValidator.validate('Code128', 'Valid-128_String!@#$%^&*()');
  assert.strictEqual(res.isValid, true);
});

runTest('Code 128 REJECTS control characters < 32 (e.g. newline \\n)', () => {
  const res = BarcodeValidator.validate('Code128', 'Line1\nLine2');
  assert.strictEqual(res.isValid, false);
  assert.strictEqual(res.errorMessage, 'Code 128 accepts ASCII 32 to 126 only');
});

runTest('Code 128 REJECTS control characters < 32 (e.g. carriage return \\r or tab \\t)', () => {
  const res1 = BarcodeValidator.validate('Code128', 'Hello\tWorld');
  assert.strictEqual(res1.isValid, false);
  const res2 = BarcodeValidator.validate('Code128', 'Null\0Byte');
  assert.strictEqual(res2.isValid, false);
});

runTest('Code 128 REJECTS non-ASCII / Unicode characters (e.g. é, ü, 🚀)', () => {
  const res1 = BarcodeValidator.validate('Code128', 'Café');
  assert.strictEqual(res1.isValid, false);
  assert.strictEqual(res1.errorMessage, 'Code 128 accepts ASCII 32 to 126 only');

  const res2 = BarcodeValidator.validate('Code128', 'Barcode🚀');
  assert.strictEqual(res2.isValid, false);
});

// --------------------------------------------------------------------------
// Summary
// --------------------------------------------------------------------------
console.log('\n========================================================================');
console.log(`ADVERSARIAL STRESS TEST SUMMARY: ${passCount} passed, ${failCount} failed`);
console.log('========================================================================');

if (failCount > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
