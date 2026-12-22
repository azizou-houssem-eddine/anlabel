/**
 * Dataset Validator Oracle
 * Authoritative validator for synthetic CSV and XLSX datasets.
 */

const fs = require("fs");
const LblzOracle = require("./lblz_oracle");

class DatasetValidator {
  /**
   * RFC 4180 compliant CSV parser.
   */
  static parseCsv(csvText) {
    const rows = [];
    let currentRow = [];
    let currentCell = "";
    let insideQuotes = false;

    // Handle UTF-8 BOM
    if (csvText.charCodeAt(0) === 0xfeff) {
      csvText = csvText.slice(1);
    }

    for (let i = 0; i < csvText.length; i++) {
      const char = csvText[i];
      const nextChar = csvText[i + 1];

      if (char === '"') {
        if (insideQuotes && nextChar === '"') {
          currentCell += '"';
          i++; // Skip escaped quote
        } else {
          insideQuotes = !insideQuotes;
        }
      } else if (char === "," && !insideQuotes) {
        currentRow.push(currentCell);
        currentCell = "";
      } else if ((char === "\r" || char === "\n") && !insideQuotes) {
        if (char === "\r" && nextChar === "\n") {
          i++; // Skip LF
        }
        currentRow.push(currentCell);
        if (currentRow.length > 0 && !(currentRow.length === 1 && currentRow[0] === "")) {
          rows.push(currentRow);
        }
        currentRow = [];
        currentCell = "";
      } else {
        currentCell += char;
      }
    }

    if (currentCell.length > 0 || currentRow.length > 0) {
      currentRow.push(currentCell);
      rows.push(currentRow);
    }

    return rows;
  }

  /**
   * Validates CSV file integrity.
   */
  static validateCsvFile(filePath) {
    const content = fs.readFileSync(filePath, "utf8");
    const rows = this.parseCsv(content);

    if (rows.length < 2) {
      return { isValid: false, rowCount: rows.length, errors: ["CSV has fewer than 2 rows (header + 1 data row)"] };
    }

    const header = rows[0];
    const errors = [];
    const expectedColCount = header.length;

    for (let r = 1; r < rows.length; r++) {
      if (rows[r].length !== expectedColCount) {
        errors.push(`Row ${r + 1} has ${rows[r].length} columns, expected ${expectedColCount}`);
        if (errors.length > 10) break;
      }
    }

    return {
      isValid: errors.length === 0,
      header,
      rowCount: rows.length - 1,
      errors
    };
  }

  /**
   * Validates OpenXML .xlsx file integrity.
   */
  static validateXlsxFile(filePath) {
    const buffer = fs.readFileSync(filePath);
    const entries = LblzOracle.readZipEntries(buffer);
    const entryNames = entries.map(e => e.name);

    const errors = [];
    if (!entryNames.includes("[Content_Types].xml")) {
      errors.push("Missing [Content_Types].xml in XLSX archive");
    }
    if (!entryNames.includes("xl/workbook.xml")) {
      errors.push("Missing xl/workbook.xml in XLSX archive");
    }
    const sheetEntry = entries.find(e => e.name === "xl/worksheets/sheet1.xml");
    if (!sheetEntry) {
      errors.push("Missing xl/worksheets/sheet1.xml in XLSX archive");
    }

    let estimatedRows = 0;
    if (sheetEntry && sheetEntry.data) {
      const xml = sheetEntry.data.toString("utf8");
      const rowMatches = xml.match(/<row\s+r="/g);
      estimatedRows = rowMatches ? rowMatches.length : 0;
    }

    return {
      isValid: errors.length === 0,
      entryCount: entries.length,
      estimatedRows,
      errors
    };
  }
}

module.exports = DatasetValidator;
