/**
 * TSC TSPL/TSPL2 Protocol Oracle
 * Authoritative reference parser, validator, and generator for TSPL printer command streams.
 */

const CoordinateOracle = require("./coordinate_oracle");

class TsplOracle {
  /**
   * Generates reference TSPL command string for a given template and record.
   */
  static generateReferenceTspl(template, record = {}, copies = 1) {
    const dpi = template.media?.dpi || 300;
    const wMm = template.media?.width_mm || 100;
    const hMm = template.media?.height_mm || 75;
    const gapMm = template.media?.gap_mm || 3;

    const commands = [];
    commands.push(`SIZE ${wMm} mm, ${hMm} mm`);
    if (template.media?.type === "continuous_roll") {
      commands.push("GAP 0 mm, 0 mm");
    } else {
      commands.push(`GAP ${gapMm} mm, 0 mm`);
    }
    commands.push("DIRECTION 1");
    commands.push("CLS");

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
        commands.push(`TEXT ${xDots},${yDots},"3",0,1,1,"${text}"`);
      } else if (el.type === "Barcode") {
        if (el.symbology === "Code128") {
          const hDots = CoordinateOracle.mmToDots(el.height_mm || 15, dpi);
          commands.push(`BARCODE ${xDots},${yDots},"128",${hDots},${el.show_hri ? 1 : 0},0,2,4,"${text}"`);
        } else if (el.symbology === "QRCode") {
          commands.push(`QRCODE ${xDots},${yDots},H,4,A,0,"${text}"`);
        }
      }
    }

    commands.push(`PRINT ${copies},1`);
    return commands.join("\r\n") + "\r\n";
  }

  /**
   * Validates structural compliance of a TSPL command stream.
   */
  static validateStructure(tspl) {
    const errors = [];
    if (!/SIZE\s+\d+(\.\d+)?\s*(mm|dot),\s*\d+(\.\d+)?\s*(mm|dot)/i.test(tspl)) {
      errors.push("Missing or malformed SIZE command");
    }
    if (!/GAP\s+\d+(\.\d+)?\s*(mm|dot),\s*\d+(\.\d+)?\s*(mm|dot)/i.test(tspl)) {
      errors.push("Missing or malformed GAP command");
    }
    if (!/CLS/i.test(tspl)) {
      errors.push("Missing CLS (clear buffer) command");
    }
    if (!/PRINT\s+\d+,\s*\d+/i.test(tspl)) {
      errors.push("Missing or malformed PRINT command");
    }

    return {
      isValid: errors.length === 0,
      errors
    };
  }
}

module.exports = TsplOracle;
