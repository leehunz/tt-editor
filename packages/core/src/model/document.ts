import type { DocumentExtension } from './extension.js';
import { normalizeOps } from './normalize.js';
import { convertQuillOps } from './quill.js';
import { isRecord, schemaOf } from './schema.js';
import {
  DOCUMENT_FORMAT,
  DOCUMENT_VERSION,
  type DocumentIssue,
  type FormatName,
  type ImportResult,
  type InsertOp,
  type ParseResult,
  type TTDocument,
} from './types.js';

export interface ParseOptions {
  /** Allowed built-in formats. Use it to check a document for a restricted editor. */
  formats?: readonly FormatName[];
  /** The extensions the document was written with. */
  extensions?: readonly DocumentExtension[];
  /** Maximum length in UTF-16 code units, including newlines. */
  maxLength?: number;
}

export interface ImportOptions extends ParseOptions {
  /**
   * Drops what is not supported instead of failing. The dropped items are returned in
   * `issues`; tell the user before you overwrite the original.
   */
  lossy?: boolean;
}

export function documentFromOps(ops: InsertOp[]): TTDocument {
  return { format: DOCUMENT_FORMAT, version: DOCUMENT_VERSION, ops };
}

/** An empty document is a single newline. */
export function createEmptyDocument(): TTDocument {
  return documentFromOps([{ insert: '\n' }]);
}

/**
 * Validates and normalizes untrusted input. Works on servers. If any part cannot be
 * understood, nothing is changed and the original is returned.
 */
export function parseDocument(
  input: unknown,
  { extensions, ...options }: ParseOptions = {},
): ParseResult {
  const fail = (...issues: DocumentIssue[]): ParseResult => ({
    ok: false,
    issues,
    original: input,
  });

  if (!isRecord(input) || input.format !== DOCUMENT_FORMAT) {
    return fail({
      code: 'invalid-structure',
      path: 'format',
      message: `format must be "${DOCUMENT_FORMAT}".`,
    });
  }
  if (input.version !== DOCUMENT_VERSION) {
    return fail({
      code: 'unknown-version',
      path: 'version',
      message: `This SDK supports only document version ${DOCUMENT_VERSION}.`,
    });
  }
  if (!Array.isArray(input.ops)) {
    return fail({
      code: 'invalid-structure',
      path: 'ops',
      message: 'ops must be an array.',
    });
  }
  const unknownFields = Object.keys(input)
    .filter((key) => !['format', 'version', 'ops'].includes(key))
    .map<DocumentIssue>((key) => ({
      code: 'unknown-field',
      path: key,
      message: 'Unknown field.',
    }));
  const { ops, issues } = normalizeOps(input.ops, {
    ...options,
    schema: schemaOf(extensions),
  });
  if (unknownFields.length + issues.length > 0) {
    return fail(...unknownFields, ...issues);
  }
  return { ok: true, document: documentFromOps(ops) };
}

/**
 * Converts a Quill Delta (`{ ops }` or an array of ops). Replace image URLs with asset
 * IDs first.
 */
export function fromQuillDelta(
  delta: unknown,
  { lossy = false, extensions, ...options }: ImportOptions = {},
): ImportResult {
  const input = isRecord(delta) ? delta.ops : delta;
  if (!Array.isArray(input)) {
    return {
      ok: false,
      issues: [
        {
          code: 'invalid-structure',
          path: 'ops',
          message: 'The Quill Delta has no ops array.',
        },
      ],
      original: delta,
    };
  }
  const { ops, issues } = normalizeOps(convertQuillOps(input), {
    ...options,
    schema: schemaOf(extensions),
  });
  // 길이 초과는 버려서 해결할 수 있는 문제가 아니다.
  const blocked = issues.length > 0 && !lossy;
  if (blocked || issues.some((issue) => issue.code === 'too-long')) {
    return { ok: false, issues, original: delta };
  }
  return { ok: true, document: documentFromOps(ops), issues };
}

/**
 * For use with Delta tools. The ops are copied as they are, so a Quill editor cannot
 * open the tables and images.
 */
export function toQuillDelta(document: TTDocument): { ops: InsertOp[] } {
  return { ops: structuredClone(document.ops) };
}
