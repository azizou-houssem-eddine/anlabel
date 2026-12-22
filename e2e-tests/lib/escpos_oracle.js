/**
 * Epson ESC/POS Protocol Oracle
 * Authoritative reference validator and generator for ESC/POS printer byte streams.
 */

class EscPosOracle {
  static CMD_ESC = 0x1b;
  static CMD_GS = 0x1d;

  /**
   * Generates reference ESC/POS byte buffer for a given template and record.
   */
  static generateReferenceEscPos(template, record = {}, copies = 1) {
    const bytes = [];

    // Initialize printer: ESC @ (0x1B 0x40)
    bytes.push(this.CMD_ESC, 0x40);

    // Enter Page Mode: ESC L (0x1B 0x4C)
    bytes.push(this.CMD_ESC, 0x4c);

    // Text data
    for (const el of template.elements || []) {
      let text = el.fallback_text || el.text || "";
      if (el.binding && record) {
        const key = el.binding.replace(/[{}]/g, "").trim();
        if (record[key] !== undefined) {
          text = record[key];
        }
      }

      const textBytes = Buffer.from(text, "utf-8");
      bytes.push(...textBytes);
      bytes.push(0x0a); // LF
    }

    // Print and return to standard mode: FF (0x0C)
    bytes.push(0x0c);

    // Feed and cut: GS V 66 0 (0x1D 0x56 0x42 0x00)
    bytes.push(this.CMD_GS, 0x56, 0x42, 0x00);

    return Buffer.from(bytes);
  }

  /**
   * Validates structural compliance of an ESC/POS byte buffer.
   */
  static validateStructure(buffer) {
    const errors = [];
    if (!Buffer.isBuffer(buffer)) {
      buffer = Buffer.from(buffer);
    }

    if (buffer.length < 4) {
      errors.push("Payload buffer too short for ESC/POS protocol framing");
      return { isValid: false, errors };
    }

    // Check initialization: ESC @ (0x1B 0x40)
    let hasInit = false;
    for (let i = 0; i < buffer.length - 1; i++) {
      if (buffer[i] === this.CMD_ESC && buffer[i + 1] === 0x40) {
        hasInit = true;
        break;
      }
    }
    if (!hasInit) {
      errors.push("Missing ESC @ (0x1B 0x40) printer initialization command");
    }

    // Check cut or feed command
    let hasCutOrFeed = false;
    for (let i = 0; i < buffer.length - 1; i++) {
      if (
        (buffer[i] === this.CMD_GS && buffer[i + 1] === 0x56) || // GS V
        buffer[i] === 0x0c || // FF
        (buffer[i] === this.CMD_ESC && buffer[i + 1] === 0x64) // ESC d
      ) {
        hasCutOrFeed = true;
        break;
      }
    }
    if (!hasCutOrFeed) {
      errors.push("Missing print execution / feed / cut command");
    }

    return {
      isValid: errors.length === 0,
      errors
    };
  }
}

module.exports = EscPosOracle;
