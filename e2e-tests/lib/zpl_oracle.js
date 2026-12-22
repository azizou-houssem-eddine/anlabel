/**
 * Zebra ZPL II Protocol Oracle
 * Authoritative reference parser, validator, and generator for ZPL II printer byte streams.
 */

const CoordinateOracle = require("./coordinate_oracle");

class ZplOracle {
  /**
   * Generates reference ZPL II command string for a given template and record.
   */
  static generateReferenceZpl(template, record = {}, copies = 1) {
    const dpi = template.media?.dpi || 203;
    const widthDots = CoordinateOracle.mmToDots(template.media?.width_mm || 101.6, dpi);
    const heightDots = CoordinateOracle.mmToDots(template.media?.height_mm || 152.4, dpi);

    const commands = [];
    commands.push("^XA");
    commands.push("^CI28"); // UTF-8 encoding table
    commands.push(`^PW${widthDots}`);
    commands.push(`^LL${heightDots}`);

    for (const el of template.elements || []) {
      const xDots = CoordinateOracle.mmToDots(el.x_mm || 0, dpi);
      const yDots = CoordinateOracle.mmToDots(el.y_mm || 0, dpi);

      let text = el.fallback_text || el.text || "";
      if (el.binding && record) {
        const key = el.binding.replace(/[{}]/g, "").trim();
        if (record[key] !== undefined) {
          text = record[key];
        }
      }

      if (el.type === "Text" || el.type === "TextBox") {
        commands.push(`^FO${xDots},${yDots}`);
        commands.push("^A0N,28,28");
        commands.push(`^FD${text}^FS`);
      } else if (el.type === "Barcode") {
        commands.push(`^FO${xDots},${yDots}`);
        if (el.symbology === "Code128") {
          const hDots = CoordinateOracle.mmToDots(el.height_mm || 15, dpi);
          commands.push(`^BCN,${hDots},${el.show_hri ? "Y" : "N"},N,N`);
          commands.push(`^FD${text}^FS`);
        } else if (el.symbology === "QRCode") {
          commands.push("^BQN,2,5");
          commands.push(`^FDQA,${text}^FS`);
        } else if (el.symbology === "DataMatrix") {
          commands.push("^BXN,5,200");
          commands.push(`^FD${text}^FS`);
        }
      }
    }

    commands.push(`^PQ${copies}`);
    commands.push("^XZ");

    return commands.join("\r\n") + "\r\n";
  }

  /**
   * Validates structural compliance of a ZPL command stream.
   */
  static validateStructure(zpl) {
    const errors = [];
    const trimmed = zpl.trim();

    if (!trimmed.startsWith("^XA")) {
      errors.push("Missing ^XA start envelope");
    }
    if (!trimmed.endsWith("^XZ")) {
      errors.push("Missing ^XZ termination envelope");
    }
    if (!zpl.includes("^CI28")) {
      errors.push("Missing ^CI28 UTF-8 encoding specification");
    }
    if (!/\^PW\d+/.test(zpl)) {
      errors.push("Missing or invalid ^PW (print width)");
    }
    if (!/\^LL\d+/.test(zpl)) {
      errors.push("Missing or invalid ^LL (label length)");
    }
    if (!/\^PQ\d+/.test(zpl)) {
      errors.push("Missing or invalid ^PQ (print quantity)");
    }

    return {
      isValid: errors.length === 0,
      errors
    };
  }

  /**
   * Extracts all field data items (^FD...^FS).
   */
  static extractFieldData(zpl) {
    const regex = /\^FD([^\\^]*)\^FS/g;
    const fields = [];
    let match;
    while ((match = regex.exec(zpl)) !== null) {
      fields.push(match[1]);
    }
    return fields;
  }
}

module.exports = ZplOracle;
