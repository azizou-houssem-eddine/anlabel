/**
 * Barcode & Symbology Verification Oracle
 * Authoritative reference implementation for barcode checksums and encoding validation.
 */

class BarcodeOracle {
  /**
   * Calculates GS1 Modulo 10 Check Digit for numeric strings of arbitrary length.
   * Standard algorithm: weights alternate between 3 and 1 from right to left.
   */
  static calculateGs1CheckDigit(digitsStr) {
    if (!/^\d+$/.test(digitsStr)) {
      throw new Error(`GS1 string must contain only digits: received '${digitsStr}'`);
    }

    let sum = 0;
    const len = digitsStr.length;
    for (let i = 0; i < len; i++) {
      const digit = parseInt(digitsStr[len - 1 - i], 10);
      const weight = i % 2 === 0 ? 3 : 1;
      sum += digit * weight;
    }

    const remainder = sum % 10;
    return remainder === 0 ? 0 : 10 - remainder;
  }

  /**
   * Validates full GS1 string (including the trailing check digit).
   */
  static validateGs1(digitsWithCheck) {
    if (!/^\d+$/.test(digitsWithCheck) || digitsWithCheck.length < 2) {
      return false;
    }
    const payload = digitsWithCheck.slice(0, -1);
    const expectedCheck = this.calculateGs1CheckDigit(payload);
    const actualCheck = parseInt(digitsWithCheck.slice(-1), 10);
    return expectedCheck === actualCheck;
  }

  /**
   * Calculates Code 128 Modulo 103 Checksum.
   * Standard: (StartCodeValue + sum(index * charValue)) % 103
   */
  static calculateCode128BChecksum(text) {
    const START_B = 104;
    let sum = START_B;
    for (let i = 0; i < text.length; i++) {
      const code = text.charCodeAt(i) - 32;
      sum += (i + 1) * code;
    }
    return sum % 103;
  }

  /**
   * Validates EAN-13 structure: exactly 13 numeric digits with valid Modulo 10 check digit.
   */
  static validateEan13(ean) {
    if (typeof ean !== "string" || ean.length !== 13 || !/^\d{13}$/.test(ean)) {
      return false;
    }
    return this.validateGs1(ean);
  }

  /**
   * Validates UPC-A structure: exactly 12 numeric digits with valid Modulo 10 check digit.
   */
  static validateUpcA(upc) {
    if (typeof upc !== "string" || upc.length !== 12 || !/^\d{12}$/.test(upc)) {
      return false;
    }
    return this.validateGs1(upc);
  }

  /**
   * Validates SSCC-18 (Serial Shipping Container Code) structure: exactly 18 digits.
   */
  static validateSscc18(sscc) {
    const clean = sscc.replace(/[\(\)\s-]/g, "");
    if (clean.length !== 18 && clean.length !== 20) { // 20 if includes AI '00'
      return false;
    }
    const digits = clean.length === 20 ? clean.slice(2) : clean;
    return this.validateGs1(digits);
  }

  /**
   * Validates GS1 Application Identifier (AI) syntax.
   */
  static parseGs1ApplicationIdentifiers(dataStr) {
    const aiPattern = /\((\d{2,4})\)([^\(]+)/g;
    const matches = [];
    let match;
    while ((match = aiPattern.exec(dataStr)) !== null) {
      matches.push({ ai: match[1], value: match[2].trim() });
    }
    return matches;
  }
}

module.exports = BarcodeOracle;
