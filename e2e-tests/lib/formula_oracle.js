/**
 * Excel-Compatible Compiled Formula Oracle
 * Authoritative reference evaluator for expressions and functions.
 */

const BarcodeOracle = require("./barcode_oracle");

class FormulaOracle {
  /**
   * Evaluates built-in formula functions.
   */
  static CONCAT(...args) {
    return args.map(a => (a === null || a === undefined ? "" : String(a))).join("");
  }

  static UPPER(str) {
    return str === null || str === undefined ? "" : String(str).toUpperCase();
  }

  static PAD_LEFT(str, targetLength, padChar = "0") {
    const s = str === null || str === undefined ? "" : String(str);
    const char = padChar.length > 0 ? padChar[0] : "0";
    return s.padStart(targetLength, char);
  }

  static IF(condition, trueVal, falseVal) {
    const isTruthy = condition === true || condition === "true" || condition === 1 || condition === "1";
    return isTruthy ? trueVal : falseVal;
  }

  static DATE_ADD(dateStr, daysToAdd, outputFormat = "YYYY-MM-DD") {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) {
      throw new Error(`Invalid date string: ${dateStr}`);
    }
    d.setDate(d.getDate() + parseInt(daysToAdd, 10));

    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");

    if (outputFormat === "YYYY-MM-DD") {
      return `${yyyy}-${mm}-${dd}`;
    } else if (outputFormat === "DD/MM/YYYY") {
      return `${dd}/${mm}/${yyyy}`;
    }
    return `${yyyy}-${mm}-${dd}`;
  }

  static COUNTER(start = 1, step = 1, recordIndex = 0) {
    return parseInt(start, 10) + parseInt(step, 10) * parseInt(recordIndex, 10);
  }

  static GS1_CHECK_DIGIT(digits) {
    return String(BarcodeOracle.calculateGs1CheckDigit(String(digits)));
  }

  /**
   * Reference tokenizer & evaluator for formula syntax:
   * e.g. CONCAT('LOT-', PAD_LEFT(COUNTER(1, 1), 6, '0'), '-', GS1_CHECK_DIGIT('400638100001'))
   */
  static evaluate(expression, context = {}, recordIndex = 0) {
    if (typeof expression !== "string" || !expression.trim().startsWith("=")) {
      // Literal string or standard variable replacement: {{var}}
      return expression.replace(/\{\{([^}]+)\}\}/g, (_, key) => {
        return context[key.trim()] !== undefined ? context[key.trim()] : `{{${key}}}`;
      });
    }

    const expr = expression.trim().slice(1).trim(); // remove leading '='

    // Simple recursive parser for supported grammar
    return this._evaluateAst(this._parse(expr), context, recordIndex);
  }

  static _parse(expr) {
    expr = expr.trim();
    const fnMatch = expr.match(/^([A-Z_]+)\s*\((.*)\)$/s);
    if (!fnMatch) {
      // Literal or identifier
      if ((expr.startsWith('"') && expr.endsWith('"')) || (expr.startsWith("'") && expr.endsWith("'"))) {
        return { type: "literal", value: expr.slice(1, -1) };
      }
      if (/^-?\d+(\.\d+)?$/.test(expr)) {
        return { type: "literal", value: Number(expr) };
      }
      return { type: "identifier", name: expr };
    }

    const fnName = fnMatch[1];
    const argsContent = fnMatch[2];
    const args = this._splitArgs(argsContent).map(arg => this._parse(arg));
    return { type: "call", fn: fnName, args };
  }

  static _splitArgs(str) {
    const args = [];
    let current = "";
    let depth = 0;
    let inQuote = false;
    let quoteChar = "";

    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (!inQuote && (ch === '"' || ch === "'")) {
        inQuote = true;
        quoteChar = ch;
        current += ch;
      } else if (inQuote && ch === quoteChar) {
        inQuote = false;
        current += ch;
      } else if (!inQuote && ch === "(") {
        depth++;
        current += ch;
      } else if (!inQuote && ch === ")") {
        depth--;
        current += ch;
      } else if (!inQuote && ch === "," && depth === 0) {
        args.push(current.trim());
        current = "";
      } else {
        current += ch;
      }
    }
    if (current.trim().length > 0) {
      args.push(current.trim());
    }
    return args;
  }

  static _evaluateAst(ast, context, recordIndex) {
    if (ast.type === "literal") {
      return ast.value;
    }
    if (ast.type === "identifier") {
      if (ast.name in context) {
        return context[ast.name];
      }
      return ast.name;
    }
    if (ast.type === "call") {
      const evalArgs = ast.args.map(a => this._evaluateAst(a, context, recordIndex));
      switch (ast.fn) {
        case "CONCAT":
          return this.CONCAT(...evalArgs);
        case "UPPER":
          return this.UPPER(evalArgs[0]);
        case "PAD_LEFT":
          return this.PAD_LEFT(evalArgs[0], evalArgs[1], evalArgs[2]);
        case "IF":
          return this.IF(evalArgs[0], evalArgs[1], evalArgs[2]);
        case "DATE_ADD":
          return this.DATE_ADD(evalArgs[0], evalArgs[1], evalArgs[2]);
        case "COUNTER":
          return this.COUNTER(evalArgs[0], evalArgs[1], recordIndex);
        case "GS1_CHECK_DIGIT":
          return this.GS1_CHECK_DIGIT(evalArgs[0]);
        default:
          throw new Error(`Unknown formula function: ${ast.fn}`);
      }
    }
    throw new Error(`Invalid AST node type: ${ast.type}`);
  }
}

module.exports = FormulaOracle;
