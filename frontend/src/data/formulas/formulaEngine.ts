/**
 * ANLAbel Production Formula Engine
 * High-performance, zero-dependency, Excel-compatible formula lexer, AST parser, and evaluator.
 * Supports standard Excel functions, operators (&, +, -, *, /, comparisons), AST caching,
 * and graceful error indicators (#VALUE!, #NAME?, #DIV/0!, #SYNTAX!, #REF!).
 */

import { DataRow } from '../types';

export type TokenType =
  | 'NUMBER'
  | 'STRING'
  | 'IDENTIFIER'
  | 'BRACKET_IDENTIFIER'
  | 'BRACE_IDENTIFIER'
  | 'OPERATOR'
  | 'PUNCTUATION'
  | 'EOF';

export interface Token {
  type: TokenType;
  value: string;
  position: number;
}

export type ASTNode =
  | LiteralNode
  | IdentifierNode
  | FunctionCallNode
  | BinaryOpNode
  | UnaryOpNode;

export interface LiteralNode {
  type: 'literal';
  value: string | number | boolean | null;
}

export interface IdentifierNode {
  type: 'identifier';
  name: string;
}

export interface FunctionCallNode {
  type: 'call';
  fn: string;
  args: ASTNode[];
}

export interface BinaryOpNode {
  type: 'binary';
  operator: string;
  left: ASTNode;
  right: ASTNode;
}

export interface UnaryOpNode {
  type: 'unary';
  operator: '+' | '-';
  argument: ASTNode;
}

export type FormulaErrorCode =
  | '#VALUE!'
  | '#NAME?'
  | '#DIV/0!'
  | '#SYNTAX!'
  | '#REF!'
  | '#ERROR!';

export interface FormulaEvaluationResult {
  value: string;
  rawValue: unknown;
  isError: boolean;
  errorMessage?: string;
  errorCode?: FormulaErrorCode;
  usedFields: string[];
}

export interface FormulaEngineOptions {
  strict?: boolean;
  emptyFieldFallback?: string;
}

// ============================================================================
// LEXER / TOKENIZER
// ============================================================================

export class FormulaLexer {
  private text: string;
  private pos: number = 0;
  private len: number;

  constructor(text: string) {
    this.text = text;
    this.len = text.length;
  }

  public tokenize(): Token[] {
    const tokens: Token[] = [];

    while (this.pos < this.len) {
      const ch = this.text[this.pos];

      // Skip whitespace
      if (/\s/.test(ch)) {
        this.pos++;
        continue;
      }

      const startPos = this.pos;

      // Punctuation
      if (ch === '(' || ch === ')' || ch === ',') {
        tokens.push({ type: 'PUNCTUATION', value: ch, position: startPos });
        this.pos++;
        continue;
      }

      // Bracketed identifier: [Column Name]
      if (ch === '[') {
        this.pos++;
        let bracketContent = '';
        while (this.pos < this.len && this.text[this.pos] !== ']') {
          bracketContent += this.text[this.pos];
          this.pos++;
        }
        if (this.pos < this.len && this.text[this.pos] === ']') {
          this.pos++; // consume ']'
        }
        tokens.push({
          type: 'BRACKET_IDENTIFIER',
          value: bracketContent.trim(),
          position: startPos,
        });
        continue;
      }

      // Braced identifier: {ColumnName} or {{ColumnName}}
      if (ch === '{') {
        let isDouble = false;
        if (this.pos + 1 < this.len && this.text[this.pos + 1] === '{') {
          isDouble = true;
          this.pos += 2;
        } else {
          this.pos++;
        }

        let braceContent = '';
        while (this.pos < this.len) {
          if (isDouble && this.text[this.pos] === '}' && this.pos + 1 < this.len && this.text[this.pos + 1] === '}') {
            this.pos += 2;
            break;
          } else if (!isDouble && this.text[this.pos] === '}') {
            this.pos++;
            break;
          }
          braceContent += this.text[this.pos];
          this.pos++;
        }
        tokens.push({
          type: 'BRACE_IDENTIFIER',
          value: braceContent.trim(),
          position: startPos,
        });
        continue;
      }

      // String literal: "..." or '...'
      if (ch === '"' || ch === "'") {
        const quote = ch;
        this.pos++;
        let strVal = '';
        while (this.pos < this.len) {
          if (this.text[this.pos] === quote) {
            // Check for escaped quote ("" or '')
            if (this.pos + 1 < this.len && this.text[this.pos + 1] === quote) {
              strVal += quote;
              this.pos += 2;
            } else {
              this.pos++;
              break;
            }
          } else if (this.text[this.pos] === '\\' && this.pos + 1 < this.len) {
            this.pos++;
            strVal += this.text[this.pos];
            this.pos++;
          } else {
            strVal += this.text[this.pos];
            this.pos++;
          }
        }
        tokens.push({ type: 'STRING', value: strVal, position: startPos });
        continue;
      }

      // Numbers: digits with optional decimal point
      if (/\d/.test(ch) || (ch === '.' && this.pos + 1 < this.len && /\d/.test(this.text[this.pos + 1]))) {
        let numStr = '';
        let hasDot = false;
        while (this.pos < this.len) {
          const c = this.text[this.pos];
          if (/\d/.test(c)) {
            numStr += c;
            this.pos++;
          } else if (c === '.' && !hasDot) {
            hasDot = true;
            numStr += c;
            this.pos++;
          } else {
            break;
          }
        }
        tokens.push({ type: 'NUMBER', value: numStr, position: startPos });
        continue;
      }

      // Multi-character and single-character operators
      const twoChar = this.text.substring(this.pos, this.pos + 2);
      if (twoChar === '<=' || twoChar === '>=' || twoChar === '<>' || twoChar === '!=' || twoChar === '==') {
        tokens.push({ type: 'OPERATOR', value: twoChar, position: startPos });
        this.pos += 2;
        continue;
      }

      if (['+', '-', '*', '/', '%', '&', '=', '<', '>'].includes(ch)) {
        tokens.push({ type: 'OPERATOR', value: ch, position: startPos });
        this.pos++;
        continue;
      }

      // Alphanumeric identifier or function name
      if (/[A-Za-z_]/.test(ch)) {
        let ident = '';
        while (this.pos < this.len && /[A-Za-z0-9_]/.test(this.text[this.pos])) {
          ident += this.text[this.pos];
          this.pos++;
        }
        tokens.push({ type: 'IDENTIFIER', value: ident, position: startPos });
        continue;
      }

      // Unknown character fallback
      tokens.push({ type: 'OPERATOR', value: ch, position: startPos });
      this.pos++;
    }

    tokens.push({ type: 'EOF', value: '', position: this.pos });
    return tokens;
  }
}

// ============================================================================
// PARSER (PRECEDENCE CLIMBING)
// ============================================================================

export class FormulaParser {
  private tokens: Token[] = [];
  private currentIdx: number = 0;

  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  private peek(): Token {
    return this.tokens[this.currentIdx] || { type: 'EOF', value: '', position: -1 };
  }

  private consume(): Token {
    const token = this.peek();
    this.currentIdx++;
    return token;
  }

  private match(type: TokenType, value?: string): boolean {
    const token = this.peek();
    if (token.type !== type) return false;
    if (value !== undefined && token.value !== value) return false;
    this.consume();
    return true;
  }

  public parse(): ASTNode {
    const expr = this.parseExpression(0);
    const remaining = this.peek();
    if (remaining.type !== 'EOF') {
      throw new Error(`Unexpected token '${remaining.value}' at position ${remaining.position}`);
    }
    return expr;
  }

  private parseExpression(minPrecedence: number): ASTNode {
    let left = this.parsePrefix();

    while (true) {
      const token = this.peek();
      if (token.type !== 'OPERATOR') break;

      const prec = this.getBinaryPrecedence(token.value);
      if (prec < minPrecedence) break;

      const op = this.consume().value;
      const right = this.parseExpression(prec + 1);
      left = {
        type: 'binary',
        operator: op,
        left,
        right,
      };
    }

    return left;
  }

  private parsePrefix(): ASTNode {
    const token = this.peek();

    // Unary operator: + or -
    if (token.type === 'OPERATOR' && (token.value === '+' || token.value === '-')) {
      const op = this.consume().value as '+' | '-';
      const arg = this.parseExpression(50);
      return {
        type: 'unary',
        operator: op,
        argument: arg,
      };
    }

    // Parenthesized expression: (expr)
    if (token.type === 'PUNCTUATION' && token.value === '(') {
      this.consume(); // '('
      const expr = this.parseExpression(0);
      if (!this.match('PUNCTUATION', ')')) {
        throw new Error(`Expected ')' matching '(' at position ${token.position}`);
      }
      return expr;
    }

    // Literal number
    if (token.type === 'NUMBER') {
      this.consume();
      return { type: 'literal', value: Number(token.value) };
    }

    // Literal string
    if (token.type === 'STRING') {
      this.consume();
      return { type: 'literal', value: token.value };
    }

    // Bracket identifier: [ColumnName]
    if (token.type === 'BRACKET_IDENTIFIER') {
      this.consume();
      return { type: 'identifier', name: token.value };
    }

    // Brace identifier: {ColumnName}
    if (token.type === 'BRACE_IDENTIFIER') {
      this.consume();
      return { type: 'identifier', name: token.value };
    }

    // Identifier or Function call
    if (token.type === 'IDENTIFIER') {
      const identToken = this.consume();
      const nextToken = this.peek();

      // Function call: IDENTIFIER '(' ... ')'
      if (nextToken.type === 'PUNCTUATION' && nextToken.value === '(') {
        this.consume(); // '('
        const args: ASTNode[] = [];
        if (!this.match('PUNCTUATION', ')')) {
          while (true) {
            args.push(this.parseExpression(0));
            if (this.match('PUNCTUATION', ')')) break;
            if (!this.match('PUNCTUATION', ',')) {
              const errToken = this.peek();
              throw new Error(`Expected ',' or ')' at position ${errToken.position}, got '${errToken.value}'`);
            }
          }
        }
        return {
          type: 'call',
          fn: identToken.value.toUpperCase(),
          args,
        };
      }

      // Boolean constants
      if (identToken.value.toUpperCase() === 'TRUE') {
        return { type: 'literal', value: true };
      }
      if (identToken.value.toUpperCase() === 'FALSE') {
        return { type: 'literal', value: false };
      }
      if (identToken.value.toUpperCase() === 'NULL') {
        return { type: 'literal', value: null };
      }

      // Column reference by identifier name
      return { type: 'identifier', name: identToken.value };
    }

    throw new Error(`Unexpected token '${token.value}' at position ${token.position}`);
  }

  private getBinaryPrecedence(op: string): number {
    switch (op) {
      case '=':
      case '==':
      case '<>':
      case '!=':
      case '<':
      case '<=':
      case '>':
      case '>=':
        return 10;
      case '&':
        return 20;
      case '+':
      case '-':
        return 30;
      case '*':
      case '/':
      case '%':
        return 40;
      default:
        return -1;
    }
  }
}

// ============================================================================
// BUILT-IN FUNCTIONS REPOSITORY
// ============================================================================

export class FormulaFunctions {
  public static CONCAT(...args: unknown[]): string {
    return args
      .map((a) => (a === null || a === undefined ? '' : String(a)))
      .join('');
  }

  public static UPPER(val: unknown): string {
    return val === null || val === undefined ? '' : String(val).toUpperCase();
  }

  public static LOWER(val: unknown): string {
    return val === null || val === undefined ? '' : String(val).toLowerCase();
  }

  public static TRIM(val: unknown): string {
    return val === null || val === undefined ? '' : String(val).trim();
  }

  public static LEFT(val: unknown, length: unknown): string {
    const s = val === null || val === undefined ? '' : String(val);
    const n = Math.max(0, parseInt(String(length ?? 0), 10));
    return s.slice(0, n);
  }

  public static RIGHT(val: unknown, length: unknown): string {
    const s = val === null || val === undefined ? '' : String(val);
    const n = Math.max(0, parseInt(String(length ?? 0), 10));
    if (n === 0) return '';
    return s.slice(-n);
  }

  public static MID(val: unknown, start: unknown, length: unknown): string {
    const s = val === null || val === undefined ? '' : String(val);
    const startIdx = Math.max(1, parseInt(String(start ?? 1), 10)) - 1;
    const len = Math.max(0, parseInt(String(length ?? 0), 10));
    return s.substring(startIdx, startIdx + len);
  }

  public static PAD_LEFT(val: unknown, targetLength: unknown, padChar: unknown = '0'): string {
    const s = val === null || val === undefined ? '' : String(val);
    const len = Math.max(0, parseInt(String(targetLength ?? 0), 10));
    const pad = padChar !== null && padChar !== undefined && String(padChar).length > 0 ? String(padChar)[0] : '0';
    return s.padStart(len, pad);
  }

  public static PAD_RIGHT(val: unknown, targetLength: unknown, padChar: unknown = ' '): string {
    const s = val === null || val === undefined ? '' : String(val);
    const len = Math.max(0, parseInt(String(targetLength ?? 0), 10));
    const pad = padChar !== null && padChar !== undefined && String(padChar).length > 0 ? String(padChar)[0] : ' ';
    return s.padEnd(len, pad);
  }

  public static LEN(val: unknown): number {
    return val === null || val === undefined ? 0 : String(val).length;
  }

  public static REPLACE(val: unknown, search: unknown, replacement: unknown): string {
    const s = val === null || val === undefined ? '' : String(val);
    const findStr = search === null || search === undefined ? '' : String(search);
    const repStr = replacement === null || replacement === undefined ? '' : String(replacement);
    return s.split(findStr).join(repStr);
  }

  public static SUBSTITUTE(val: unknown, oldText: unknown, newText: unknown): string {
    return this.REPLACE(val, oldText, newText);
  }

  public static IF(condition: unknown, trueVal: unknown, falseVal: unknown): unknown {
    const isTruthy =
      condition === true ||
      condition === 'true' ||
      condition === 'TRUE' ||
      condition === 1 ||
      condition === '1' ||
      (typeof condition === 'number' && !isNaN(condition) && condition !== 0);

    return isTruthy ? trueVal : falseVal;
  }

  public static ROUND(num: unknown, digits: unknown = 0): number {
    const n = Number(num);
    if (isNaN(n)) return 0;
    const d = parseInt(String(digits ?? 0), 10);
    const factor = Math.pow(10, d);
    return Math.round(n * factor) / factor;
  }

  public static ABS(num: unknown): number {
    const n = Number(num);
    return isNaN(n) ? 0 : Math.abs(n);
  }

  public static MIN(...args: unknown[]): number {
    const nums = args.map((a) => Number(a)).filter((n) => !isNaN(n));
    return nums.length > 0 ? Math.min(...nums) : 0;
  }

  public static MAX(...args: unknown[]): number {
    const nums = args.map((a) => Number(a)).filter((n) => !isNaN(n));
    return nums.length > 0 ? Math.max(...nums) : 0;
  }

  public static MOD(num: unknown, divisor: unknown): number {
    const n = Number(num);
    const d = Number(divisor);
    if (isNaN(n) || isNaN(d) || d === 0) return 0;
    return n % d;
  }

  public static FLOOR(num: unknown): number {
    const n = Number(num);
    return isNaN(n) ? 0 : Math.floor(n);
  }

  public static CEIL(num: unknown): number {
    const n = Number(num);
    return isNaN(n) ? 0 : Math.ceil(n);
  }

  public static INT(num: unknown): number {
    const n = Number(num);
    return isNaN(n) ? 0 : Math.trunc(n);
  }

  public static FORMAT(num: unknown, pattern: unknown): string {
    const n = Number(num);
    const pat = String(pattern ?? '');

    if (isNaN(n)) {
      return num === null || num === undefined ? '' : String(num);
    }

    // Pattern: zero-padded integer like "00000"
    if (/^0+$/.test(pat)) {
      const intVal = Math.floor(Math.abs(n));
      const padded = String(intVal).padStart(pat.length, '0');
      return n < 0 ? `-${padded}` : padded;
    }

    // Pattern: currency "$0.00" or "$#,##0.00"
    if (pat.startsWith('$') || pat.includes('$')) {
      const hasDecimals = pat.includes('.');
      const decimals = hasDecimals ? (pat.split('.')[1].match(/0/g) || []).length : 0;
      const formattedNumber = n.toLocaleString('en-US', {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      });
      return `$${formattedNumber}`;
    }

    // Pattern: decimals like "0.00" or "0.0"
    if (/^0\.0+$/.test(pat)) {
      const decimals = pat.split('.')[1].length;
      return n.toFixed(decimals);
    }

    // Pattern: percentage like "0.0%" or "0%"
    if (pat.endsWith('%')) {
      const subPat = pat.slice(0, -1);
      const decimals = subPat.includes('.') ? subPat.split('.')[1].length : 0;
      return `${(n * 100).toFixed(decimals)}%`;
    }

    return String(n);
  }

  public static DATEFORMAT(dateVal: unknown, pattern: unknown = 'YYYY-MM-DD'): string {
    if (dateVal === null || dateVal === undefined || String(dateVal).trim() === '') {
      return '';
    }

    const d = new Date(String(dateVal));
    if (isNaN(d.getTime())) {
      throw new Error(`Invalid date string: ${dateVal}`);
    }

    const yyyy = d.getFullYear();
    const yy = String(yyyy).slice(-2);
    const m = d.getMonth() + 1;
    const mm = String(m).padStart(2, '0');
    const day = d.getDate();
    const dd = String(day).padStart(2, '0');
    const h = d.getHours();
    const hh = String(h).padStart(2, '0');
    const min = d.getMinutes();
    const minmin = String(min).padStart(2, '0');
    const s = d.getSeconds();
    const ss = String(s).padStart(2, '0');

    let out = String(pattern);
    out = out.replace(/\bYYYY\b/g, String(yyyy));
    out = out.replace(/\bYY\b/g, yy);
    out = out.replace(/\bMM\b/g, mm);
    out = out.replace(/\bM\b/g, String(m));
    out = out.replace(/\bDD\b/g, dd);
    out = out.replace(/\bD\b/g, String(day));
    out = out.replace(/\bHH\b/g, hh);
    out = out.replace(/\bH\b/g, String(h));
    out = out.replace(/\bmm\b/g, minmin);
    out = out.replace(/\bm\b/g, String(min));
    out = out.replace(/\bss\b/g, ss);
    out = out.replace(/\bs\b/g, String(s));

    return out;
  }

  public static DATE_ADD(dateStr: unknown, daysToAdd: unknown, outputFormat: unknown = 'YYYY-MM-DD'): string {
    const raw = String(dateStr ?? '');
    const d = new Date(raw);
    if (isNaN(d.getTime())) {
      throw new Error(`Invalid date string: ${raw}`);
    }

    const offset = parseInt(String(daysToAdd ?? 0), 10);
    d.setDate(d.getDate() + offset);

    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');

    const fmt = String(outputFormat);
    if (fmt === 'DD/MM/YYYY') {
      return `${dd}/${mm}/${yyyy}`;
    } else if (fmt === 'MM/DD/YYYY') {
      return `${mm}/${dd}/${yyyy}`;
    }
    return `${yyyy}-${mm}-${dd}`;
  }

  public static TODAY(): string {
    const d = new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }

  public static NOW(): string {
    const d = new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    const ss = String(d.getSeconds()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd} ${hh}:${min}:${ss}`;
  }

  public static COUNTER(start: unknown = 1, step: unknown = 1, recordIndex: number = 0): number {
    const s = parseInt(String(start ?? 1), 10);
    const st = parseInt(String(step ?? 1), 10);
    const idx = parseInt(String(recordIndex ?? 0), 10);
    return s + st * idx;
  }

  public static RECORD_INDEX(recordIndex: number = 0, base: unknown = 1): number {
    const b = parseInt(String(base ?? 1), 10);
    return recordIndex + b;
  }

  public static GS1_CHECK_DIGIT(digits: unknown): string {
    const str = String(digits ?? '').trim();
    if (!/^\d+$/.test(str)) {
      throw new Error(`GS1 string must contain only digits: received '${str}'`);
    }

    let sum = 0;
    const len = str.length;
    for (let i = 0; i < len; i++) {
      const digit = parseInt(str[len - 1 - i], 10);
      const weight = i % 2 === 0 ? 3 : 1;
      sum += digit * weight;
    }

    const remainder = sum % 10;
    const check = remainder === 0 ? 0 : 10 - remainder;
    return String(check);
  }

  public static COALESCE(...args: unknown[]): unknown {
    for (const a of args) {
      if (a !== null && a !== undefined && String(a).trim() !== '') {
        return a;
      }
    }
    return '';
  }
}

// ============================================================================
// FORMULA EVALUATOR & ENGINE
// ============================================================================

export class FormulaEngine {
  private static astCache = new Map<string, ASTNode>();
  private static MAX_CACHE_SIZE = 1000;

  /**
   * Evaluates expression and returns string result. Never throws unless strict=true.
   */
  public static evaluate(
    expression: string,
    context: DataRow = {},
    recordIndex: number = 0,
    options: FormulaEngineOptions = {}
  ): string {
    const detailed = this.evaluateDetailed(expression, context, recordIndex, options);
    return detailed.value;
  }

  /**
   * Strict evaluator matching test harness or debug inspector assertions.
   */
  public static evaluateStrict(
    expression: string,
    context: DataRow = {},
    recordIndex: number = 0
  ): unknown {
    const detailed = this.evaluateDetailed(expression, context, recordIndex, { strict: true });
    if (detailed.isError) {
      throw new Error(detailed.errorMessage || detailed.errorCode || 'Formula error');
    }
    return detailed.rawValue;
  }

  /**
   * Detailed evaluation returning AST resolution metadata, used fields, and error codes.
   */
  public static evaluateDetailed(
    expression: string,
    context: DataRow = {},
    recordIndex: number = 0,
    options: FormulaEngineOptions = {}
  ): FormulaEvaluationResult {
    const usedFields: string[] = [];

    if (typeof expression !== 'string' || expression.trim() === '') {
      return {
        value: '',
        rawValue: '',
        isError: false,
        usedFields,
      };
    }

    const trimmed = expression.trim();

    // If does not start with '=', treat as template string replacement or literal
    if (!trimmed.startsWith('=')) {
      return this.evaluateTemplateString(trimmed, context, usedFields);
    }

    const formulaBody = trimmed.slice(1).trim();

    try {
      const ast = this.getOrParseAst(formulaBody);
      const rawValue = this.evaluateAstNode(ast, context, recordIndex, usedFields, options);

      return {
        value: rawValue === null || rawValue === undefined ? '' : String(rawValue),
        rawValue,
        isError: false,
        usedFields,
      };
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      let errorCode: FormulaErrorCode = '#ERROR!';

      if (errorMsg.includes('Unknown formula function')) {
        errorCode = '#NAME?';
      } else if (errorMsg.includes('Invalid date string') || errorMsg.includes('GS1 string')) {
        errorCode = '#VALUE!';
      } else if (errorMsg.includes('Division by zero')) {
        errorCode = '#DIV/0!';
      } else if (errorMsg.includes('Expected') || errorMsg.includes('Unexpected token')) {
        errorCode = '#SYNTAX!';
      }

      if (options.strict) {
        throw err;
      }

      return {
        value: errorCode,
        rawValue: errorCode,
        isError: true,
        errorMessage: errorMsg,
        errorCode,
        usedFields,
      };
    }
  }

  /**
   * Template string placeholder replacer: handles {{Col}}, {Col}, and [Col].
   */
  private static evaluateTemplateString(
    text: string,
    context: DataRow,
    usedFields: string[]
  ): FormulaEvaluationResult {
    // 1. Double mustache: {{key}}
    let result = text.replace(/\{\{([^}]+)\}\}/g, (_, key) => {
      const cleanKey = key.trim();
      usedFields.push(cleanKey);
      const val = this.resolveFieldValue(context, cleanKey);
      return val !== undefined && val !== null ? String(val) : `{{${key}}}`;
    });

    // 2. Single curly: {key}
    result = result.replace(/\{([^{}]+)\}/g, (match, key) => {
      const cleanKey = key.trim();
      usedFields.push(cleanKey);
      const val = this.resolveFieldValue(context, cleanKey);
      return val !== undefined && val !== null ? String(val) : match;
    });

    // 3. Brackets: [key]
    result = result.replace(/\[([^\[\]]+)\]/g, (match, key) => {
      const cleanKey = key.trim();
      const val = this.resolveFieldValue(context, cleanKey);
      if (val !== undefined && val !== null) {
        usedFields.push(cleanKey);
        return String(val);
      }
      return match;
    });

    return {
      value: result,
      rawValue: result,
      isError: false,
      usedFields,
    };
  }

  /**
   * Compiles and caches parsed AST.
   */
  public static getOrParseAst(formula: string): ASTNode {
    const cached = this.astCache.get(formula);
    if (cached) return cached;

    const lexer = new FormulaLexer(formula);
    const tokens = lexer.tokenize();
    const parser = new FormulaParser(tokens);
    const ast = parser.parse();

    if (this.astCache.size >= this.MAX_CACHE_SIZE) {
      // Evict oldest entry
      const firstKey = this.astCache.keys().next().value;
      if (firstKey) this.astCache.delete(firstKey);
    }

    this.astCache.set(formula, ast);
    return ast;
  }

  public static clearCache(): void {
    this.astCache.clear();
  }

  /**
   * Recursive AST node evaluator.
   */
  private static evaluateAstNode(
    node: ASTNode,
    context: DataRow,
    recordIndex: number,
    usedFields: string[],
    options: FormulaEngineOptions
  ): unknown {
    switch (node.type) {
      case 'literal':
        return node.value;

      case 'identifier': {
        const fieldName = node.name;
        usedFields.push(fieldName);
        const resolved = this.resolveFieldValue(context, fieldName);
        if (resolved !== undefined && resolved !== null) {
          return resolved;
        }
        if (options.emptyFieldFallback !== undefined) {
          return options.emptyFieldFallback;
        }
        // If field exists in context with null/undefined value
        if (context && Object.keys(context).length > 0) {
          return '';
        }
        return fieldName;
      }

      case 'unary': {
        const val = this.evaluateAstNode(node.argument, context, recordIndex, usedFields, options);
        const num = Number(val);
        if (isNaN(num)) throw new Error(`Cannot apply unary operator ${node.operator} to ${val}`);
        return node.operator === '-' ? -num : num;
      }

      case 'binary': {
        // String concatenation operator '&'
        if (node.operator === '&') {
          const left = this.evaluateAstNode(node.left, context, recordIndex, usedFields, options);
          const right = this.evaluateAstNode(node.right, context, recordIndex, usedFields, options);
          const leftStr = left === null || left === undefined ? '' : String(left);
          const rightStr = right === null || right === undefined ? '' : String(right);
          return leftStr + rightStr;
        }

        const leftVal = this.evaluateAstNode(node.left, context, recordIndex, usedFields, options);
        const rightVal = this.evaluateAstNode(node.right, context, recordIndex, usedFields, options);

        // Arithmetic
        if (['+', '-', '*', '/', '%'].includes(node.operator)) {
          const lNum = Number(leftVal);
          const rNum = Number(rightVal);

          if (node.operator === '+') {
            // If neither is number, concatenate
            if (isNaN(lNum) && isNaN(rNum)) {
              return String(leftVal ?? '') + String(rightVal ?? '');
            }
            return (isNaN(lNum) ? 0 : lNum) + (isNaN(rNum) ? 0 : rNum);
          }

          if (isNaN(lNum) || isNaN(rNum)) {
            throw new Error(`Invalid numeric operands for ${node.operator}: ${leftVal}, ${rightVal}`);
          }

          switch (node.operator) {
            case '-':
              return lNum - rNum;
            case '*':
              return lNum * rNum;
            case '/':
              if (rNum === 0) throw new Error('Division by zero');
              return lNum / rNum;
            case '%':
              if (rNum === 0) throw new Error('Division by zero');
              return lNum % rNum;
          }
        }

        // Comparisons
        switch (node.operator) {
          case '=':
          case '==':
            return leftVal == rightVal;
          case '<>':
          case '!=':
            return leftVal != rightVal;
          case '<':
            return (leftVal as any) < (rightVal as any);
          case '<=':
            return (leftVal as any) <= (rightVal as any);
          case '>':
            return (leftVal as any) > (rightVal as any);
          case '>=':
            return (leftVal as any) >= (rightVal as any);
          default:
            throw new Error(`Unsupported binary operator: ${node.operator}`);
        }
      }

      case 'call': {
        const fnName = node.fn.toUpperCase();

        // Special system functions injecting recordIndex
        if (fnName === 'COUNTER') {
          const start = node.args.length > 0 ? this.evaluateAstNode(node.args[0], context, recordIndex, usedFields, options) : 1;
          const step = node.args.length > 1 ? this.evaluateAstNode(node.args[1], context, recordIndex, usedFields, options) : 1;
          return FormulaFunctions.COUNTER(start, step, recordIndex);
        }

        if (fnName === 'RECORD_INDEX') {
          const base = node.args.length > 0 ? this.evaluateAstNode(node.args[0], context, recordIndex, usedFields, options) : 1;
          return FormulaFunctions.RECORD_INDEX(recordIndex, base);
        }

        if (fnName === 'FIELD') {
          if (node.args.length === 0) throw new Error('FIELD function expects column name argument');
          const argVal = this.evaluateAstNode(node.args[0], context, recordIndex, usedFields, options);
          const colName = String(argVal ?? '').trim();
          usedFields.push(colName);
          return this.resolveFieldValue(context, colName) ?? '';
        }

        // Evaluate standard arguments
        const evalArgs = node.args.map((a) =>
          this.evaluateAstNode(a, context, recordIndex, usedFields, options)
        );

        const fn = (FormulaFunctions as unknown as Record<string, unknown>)[fnName];
        if (typeof fn !== 'function') {
          throw new Error(`Unknown formula function: ${fnName}`);
        }

        return (fn as (...args: unknown[]) => unknown).apply(FormulaFunctions, evalArgs);
      }

      default:
        throw new Error(`Invalid AST node type: ${(node as any).type}`);
    }
  }

  /**
   * Resilient, case-insensitive, normalized field lookup across context.
   */
  public static resolveFieldValue(context: DataRow, fieldName: string): unknown {
    if (!context || typeof context !== 'object') return undefined;

    // 1. Direct exact match
    if (fieldName in context) {
      return context[fieldName];
    }

    // 2. Case-insensitive match
    const lowerKey = fieldName.toLowerCase();
    for (const k of Object.keys(context)) {
      if (k.toLowerCase() === lowerKey) {
        return context[k];
      }
    }

    // 3. Normalized match (strip spaces, underscores, hyphens)
    const normalizedTarget = lowerKey.replace(/[\s_\-]/g, '');
    for (const k of Object.keys(context)) {
      if (k.toLowerCase().replace(/[\s_\-]/g, '') === normalizedTarget) {
        return context[k];
      }
    }

    return undefined;
  }
}
