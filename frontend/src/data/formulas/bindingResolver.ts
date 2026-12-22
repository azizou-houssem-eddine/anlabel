/**
 * ANLAbel Production Binding Resolver & Batch Spool Generator
 * Evaluates dynamic placeholders ({Col}, [Col], {{Col}}), formulas (=...), and
 * synchronizes resolved text and barcode payloads into LabelObject and LabelTemplate models.
 * Strictly adheres to AGENTS.md protected Text/TextBox invariants (Invariants 1, 2, 3):
 * Resolution NEVER mutates widthMm, heightMm, coordinates, padding, or styles.
 */

import { LabelTemplate, LabelObject } from '../../canvas/types';
import { FormulaEngine } from './formulaEngine';
import { DataRow } from '../types';

export interface ResolveOptions {
  strict?: boolean;
  emptyFieldFallback?: string;
  preserveUnmatchedPlaceholders?: boolean;
}

export interface ExtractedBindingInfo {
  expression: string;
  isFormula: boolean;
  hasPlaceholders: boolean;
  referencedFields: string[];
}

/**
 * Inspects whether a string is an Excel-style formula starting with '='.
 */
export function isFormula(text: string | null | undefined): boolean {
  if (!text) return false;
  return text.trim().startsWith('=');
}

/**
 * Checks if a string contains variable placeholders: {Col}, [Col], or {{Col}}.
 */
export function hasPlaceholders(text: string | null | undefined): boolean {
  if (!text) return false;
  return (
    /\{\{([^}]+)\}\}/.test(text) ||
    /\{([^{}]+)\}/.test(text) ||
    /\[([^\[\]]+)\]/.test(text)
  );
}

/**
 * Checks if a string has either a formula or field placeholders.
 */
export function hasBindings(text: string | null | undefined): boolean {
  return isFormula(text) || hasPlaceholders(text);
}

/**
 * Extracts all unique column/field names referenced in a formula or template string.
 */
export function extractBindingFields(expression: string | null | undefined): string[] {
  if (!expression || typeof expression !== 'string') return [];

  const fields = new Set<string>();
  const trimmed = expression.trim();

  if (trimmed.startsWith('=')) {
    // Formula expression: parse AST to extract identifiers
    try {
      const formulaBody = trimmed.slice(1).trim();
      const ast = FormulaEngine.getOrParseAst(formulaBody);

      const traverse = (node: any) => {
        if (!node) return;
        if (node.type === 'identifier') {
          // Exclude known boolean literals
          const nameUpper = String(node.name).toUpperCase();
          if (nameUpper !== 'TRUE' && nameUpper !== 'FALSE' && nameUpper !== 'NULL') {
            fields.add(node.name);
          }
        } else if (node.type === 'call') {
          if (node.fn === 'FIELD' && node.args.length > 0 && node.args[0].type === 'literal') {
            fields.add(String(node.args[0].value));
          }
          if (Array.isArray(node.args)) {
            node.args.forEach(traverse);
          }
        } else if (node.type === 'binary') {
          traverse(node.left);
          traverse(node.right);
        } else if (node.type === 'unary') {
          traverse(node.argument);
        }
      };

      traverse(ast);
    } catch {
      // If AST parse fails, fallback to regex scanning
      const bracketMatches = trimmed.matchAll(/\[([^\[\]]+)\]/g);
      for (const m of bracketMatches) fields.add(m[1].trim());
    }
  } else {
    // Template placeholders
    const mustacheMatches = trimmed.matchAll(/\{\{([^}]+)\}\}/g);
    for (const m of mustacheMatches) fields.add(m[1].trim());

    const curlyMatches = trimmed.matchAll(/\{([^{}]+)\}/g);
    for (const m of curlyMatches) fields.add(m[1].trim());

    const bracketMatches = trimmed.matchAll(/\[([^\[\]]+)\]/g);
    for (const m of bracketMatches) fields.add(m[1].trim());
  }

  return Array.from(fields);
}

/**
 * Returns comprehensive inspection metadata for a binding expression.
 */
export function inspectBinding(expression: string | null | undefined): ExtractedBindingInfo {
  const expr = expression ?? '';
  return {
    expression: expr,
    isFormula: isFormula(expr),
    hasPlaceholders: hasPlaceholders(expr),
    referencedFields: extractBindingFields(expr),
  };
}

/**
 * Resolves a single binding expression or template text against a DataRow and recordIndex.
 */
export function resolveBindingText(
  expression: string | null | undefined,
  record: DataRow = {},
  recordIndex: number = 0,
  options: ResolveOptions = {}
): string {
  if (!expression) return '';
  return FormulaEngine.evaluate(expression, record, recordIndex, options);
}

/**
 * Resolves a single LabelObject for visual rendering or print spooling.
 * Strictly immutable: returns a new object with updated `text` without altering dimensions or styles.
 */
export function resolveSingleObject(
  object: LabelObject,
  record: DataRow = {},
  recordIndex: number = 0,
  options: ResolveOptions = {}
): LabelObject {
  // Check if object has an active binding expression
  const expression = object.bindingExpression && object.bindingExpression.trim().length > 0
    ? object.bindingExpression
    : object.text;

  if (!hasBindings(expression)) {
    // No binding or formula present: return object unmodified
    return object;
  }

  const resolvedText = resolveBindingText(expression, record, recordIndex, options);

  // Return a cloned object with resolved text/data, preserving all layout invariants
  return {
    ...object,
    text: resolvedText,
  };
}

/**
 * Core Batch Generator:
 * Resolves all bound objects in a template for a specific data record and recordIndex.
 * Produces an array of fully-populated LabelObjects ready for Konva canvas render or C# Spooler RAW jobs.
 */
export function resolveRecordValues(
  template: LabelTemplate,
  record: DataRow = {},
  recordIndex: number = 0,
  options: ResolveOptions = {}
): LabelObject[] {
  if (!template || !template.objects) return [];

  return template.objects.map((obj: LabelObject) =>
    resolveSingleObject(obj, record, recordIndex, options)
  );
}

/**
 * Resolves a full LabelTemplate for a single record.
 */
export function resolveRecordTemplate(
  template: LabelTemplate,
  record: DataRow = {},
  recordIndex: number = 0,
  options: ResolveOptions = {}
): LabelTemplate {
  return {
    ...template,
    objects: resolveRecordValues(template, record, recordIndex, options),
  };
}

/**
 * Resolves an entire batch of records into an array of resolved templates.
 */
export function resolveBatch(
  template: LabelTemplate,
  records: DataRow[],
  options: ResolveOptions = {}
): LabelTemplate[] {
  return records.map((record, idx) =>
    resolveRecordTemplate(template, record, idx, options)
  );
}

/**
 * High-performance streaming generator for large print spool batches (e.g. 10,000+ labels).
 * Avoids allocating millions of DOM/Konva nodes simultaneously.
 */
export function* generateBatchObjects(
  template: LabelTemplate,
  records: DataRow[],
  options: ResolveOptions = {}
): Generator<{ recordIndex: number; objects: LabelObject[]; record: DataRow }> {
  for (let i = 0; i < records.length; i++) {
    yield {
      recordIndex: i,
      objects: resolveRecordValues(template, records[i], i, options),
      record: records[i],
    };
  }
}
