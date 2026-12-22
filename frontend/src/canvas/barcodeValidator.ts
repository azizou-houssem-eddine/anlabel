/**
 * Barcode Symbology & Checksum Validator
 * Parity with e2e-tests/lib/barcode_oracle.js and ANLAbel.Core.Barcode
 */

import { BarcodeSymbology, BarcodeApplicationProfile, BarcodeCheckDigitPolicy } from './types';

export interface BarcodeValidationResult {
  isValid: boolean;
  errorMessage?: string;
  normalizedData: string;
  displayHriText: string;
}

export class BarcodeValidator {
  /**
   * GS1 Modulo 10 check digit calculation matching reference BarcodeOracle.
   * Alternating weights: 3 and 1 from right to left.
   */
  static calculateGs1CheckDigit(digitsStr: string): number {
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
   * Code 39 Modulo 43 check character calculation.
   */
  static computeCode39CheckDigit(body: string): string {
    const ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-. $/+%';
    let sum = 0;
    for (const char of body.toUpperCase()) {
      const idx = ALPHABET.indexOf(char);
      if (idx === -1) throw new Error(`Invalid Code 39 char '${char}'`);
      sum += idx;
    }
    return ALPHABET[sum % 43];
  }

  /**
   * Code 128 Subset B Modulo 103 Checksum.
   */
  static calculateCode128BChecksum(text: string): number {
    let sum = 104; // Start Code B value
    for (let i = 0; i < text.length; i++) {
      const code = text.charCodeAt(i) - 32;
      sum += (i + 1) * code;
    }
    return sum % 103;
  }

  /**
   * Comprehensive validation for symbology, length, and check digit.
   */
  static validate(
    symbology: BarcodeSymbology,
    data: string,
    options: {
      profile?: BarcodeApplicationProfile;
      checkDigitPolicy?: BarcodeCheckDigitPolicy;
      showCheckDigit?: boolean;
    } = {}
  ): BarcodeValidationResult {
    const raw = (data || '').trim();
    if (!raw) {
      return { isValid: false, errorMessage: 'Barcode data cannot be empty', normalizedData: '', displayHriText: '' };
    }

    let normalized = raw;
    let hriText = raw;

    switch (symbology) {
      case 'Code128': {
        // Enforce printable ASCII (32 to 126)
        for (let i = 0; i < raw.length; i++) {
          const code = raw.charCodeAt(i);
          if (code < 32 || code > 126) {
            return {
              isValid: false,
              errorMessage: 'Code 128 accepts ASCII 32 to 126 only',
              normalizedData: raw,
              displayHriText: raw,
            };
          }
        }
        break;
      }

      case 'Ean13': {
        if (!/^\d+$/.test(raw)) {
          return {
            isValid: false,
            errorMessage: 'EAN-13 must contain only digits',
            normalizedData: raw,
            displayHriText: raw,
          };
        }
        if (raw.length === 12) {
          const check = this.calculateGs1CheckDigit(raw);
          normalized = raw + check;
          hriText = normalized;
        } else if (raw.length === 13) {
          const base = raw.slice(0, 12);
          const expected = this.calculateGs1CheckDigit(base);
          const actual = parseInt(raw[12], 10);
          if (expected !== actual) {
            return {
              isValid: false,
              errorMessage: `Invalid EAN-13 check digit (expected ${expected})`,
              normalizedData: raw,
              displayHriText: raw,
            };
          }
        } else {
          return {
            isValid: false,
            errorMessage: 'EAN-13 must be exactly 12 or 13 digits',
            normalizedData: raw,
            displayHriText: raw,
          };
        }
        break;
      }

      case 'UpcA': {
        if (!/^\d+$/.test(raw)) {
          return {
            isValid: false,
            errorMessage: 'UPC-A must contain only digits',
            normalizedData: raw,
            displayHriText: raw,
          };
        }
        if (raw.length === 11) {
          const check = this.calculateGs1CheckDigit(raw);
          normalized = raw + check;
          hriText = normalized;
        } else if (raw.length === 12) {
          const base = raw.slice(0, 11);
          const expected = this.calculateGs1CheckDigit(base);
          const actual = parseInt(raw[11], 10);
          if (expected !== actual) {
            return {
              isValid: false,
              errorMessage: `Invalid UPC-A check digit (expected ${expected})`,
              normalizedData: raw,
              displayHriText: raw,
            };
          }
        } else {
          return {
            isValid: false,
            errorMessage: 'UPC-A must be exactly 11 or 12 digits',
            normalizedData: raw,
            displayHriText: raw,
          };
        }
        break;
      }

      case 'Code39': {
        normalized = raw.toUpperCase();
        const validChars = /^[0-9A-Z\-. $/+%]+$/;
        if (!validChars.test(normalized)) {
          return {
            isValid: false,
            errorMessage: 'Invalid character in Code 39 data',
            normalizedData: normalized,
            displayHriText: normalized,
          };
        }
        if (options.checkDigitPolicy === 'Verify' && normalized.length >= 2) {
          const base = normalized.slice(0, -1);
          const expected = this.computeCode39CheckDigit(base);
          if (normalized.slice(-1) !== expected) {
            return {
              isValid: false,
              errorMessage: 'Invalid Code 39 Modulo 43 check digit',
              normalizedData: normalized,
              displayHriText: normalized,
            };
          }
        }
        if (options.showCheckDigit === false && options.checkDigitPolicy !== 'None' && normalized.length >= 2) {
          hriText = normalized.slice(0, -1);
        }
        break;
      }

      case 'QRCode': {
        if (raw.length > 7089) {
          return {
            isValid: false,
            errorMessage: 'QR Code capacity exceeded (max 7089 numeric chars)',
            normalizedData: raw,
            displayHriText: raw,
          };
        }
        break;
      }

      case 'DataMatrix': {
        if (raw.length === 0) {
          return {
            isValid: false,
            errorMessage: 'Data Matrix data cannot be empty',
            normalizedData: raw,
            displayHriText: raw,
          };
        }
        break;
      }

      case 'Pdf417': {
        if (raw.length === 0) {
          return {
            isValid: false,
            errorMessage: 'PDF417 data cannot be empty',
            normalizedData: raw,
            displayHriText: raw,
          };
        }
        break;
      }

      case 'ITF': {
        if (!/^\d+$/.test(raw)) {
          return {
            isValid: false,
            errorMessage: 'ITF must contain only numeric digits',
            normalizedData: raw,
            displayHriText: raw,
          };
        }
        break;
      }
    }

    return { isValid: true, normalizedData: normalized, displayHriText: hriText };
  }
}
