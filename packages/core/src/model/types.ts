// 공개 타입이다. JSDoc이 사용자의 편집기에 그대로 보이므로 영어로 쓴다.

/** Name and version of the saved format. The version is independent of the SDK version. */
export const DOCUMENT_FORMAT = 'tt-delta';
export const DOCUMENT_VERSION = 1;

/** Attributes on text. */
export type InlineAttributes = {
  bold?: true;
  italic?: true;
  underline?: true;
  strike?: true;
  code?: true;
  link?: string;
  /** Font ID. The actual font comes from the `fonts` option. */
  font?: string;
};

/** Attributes on images. Images can also have a `link`. */
export type ImageAttributes = {
  /** Alternative text. */
  alt?: string;
  /** Display width in CSS pixels. Omitted for the original size. */
  width?: number;
};

/**
 * A table cell. Consecutive lines with the same `id` form a table, and those with the
 * same `row` form a row. The values only group cells; they carry no order or meaning.
 */
export type TableCell = { id: string; row: string };

/** Attributes on a newline, which apply to the whole paragraph. */
export type BlockAttributes = {
  header?: 1 | 2 | 3;
  list?: 'bullet' | 'ordered';
  blockquote?: true;
  'code-block'?: true;
  table?: TableCell;
  indent?: number;
};

type BuiltInAttributes = InlineAttributes & ImageAttributes & BlockAttributes;

/**
 * Attributes added by extensions. Empty by default; extend it with declaration merging.
 *
 * ```ts
 * declare module '@tt-editor/core' {
 *   interface CustomAttributes {
 *     highlight: 'yellow' | 'pink';
 *   }
 * }
 * ```
 */
export interface CustomAttributes {}

export type Attributes = BuiltInAttributes & Partial<CustomAttributes>;

/** What the `formats` option can turn on. `image` includes `alt` and `width`. */
export type FormatName =
  Exclude<keyof BuiltInAttributes, keyof ImageAttributes> | 'image';

/** The value is a permanent asset ID issued by the host, never a URL or token. */
export type ImageInsert = { image: string };

/** An embed added by an extension, such as `{ mention: { id: 'u1' } }`. */
export type EmbedInsert = { [name: string]: unknown; image?: never };

/** A font the user can choose. The host page loads web font files. */
export interface FontOption {
  /** Saved in documents. Changing it unlinks text that already uses the font. */
  id: string;
  /** Name shown in the list. */
  label: string;
  /** CSS `font-family` value. */
  family: string;
  /** Consecutive fonts with the same group are listed under this heading. */
  group?: string;
}

export interface InsertOp {
  insert: string | ImageInsert | EmbedInsert;
  attributes?: Attributes;
}

export interface TTDocument {
  format: typeof DOCUMENT_FORMAT;
  version: typeof DOCUMENT_VERSION;
  ops: InsertOp[];
}

/** Used only for changes. Saved documents contain only inserts. */
export type ChangeOp =
  | InsertOp
  | { retain: number; attributes?: Record<string, unknown> }
  | { delete: number };

export interface ChangeDelta {
  ops: ChangeOp[];
}

export type IssueCode =
  | 'invalid-structure'
  | 'unknown-version'
  | 'unknown-field'
  | 'unsupported-embed'
  | 'unsupported-attribute'
  | 'unsupported-value'
  | 'conflicting-attributes'
  | 'uneven-table'
  | 'too-long';

export interface DocumentIssue {
  code: IssueCode;
  /** Where the problem is, such as `ops[3].attributes.color`. */
  path: string;
  message: string;
}

export type ParseResult =
  | { ok: true; document: TTDocument }
  | { ok: false; issues: DocumentIssue[]; original: unknown };

export type ImportResult =
  | {
      ok: true;
      document: TTDocument;
      /** What a `lossy` import dropped. Empty when nothing was lost. */
      issues: DocumentIssue[];
    }
  | { ok: false; issues: DocumentIssue[]; original: unknown };

/** Thrown when a document cannot be read. Holds the original so the host can keep it. */
export class DocumentError extends Error {
  readonly issues: DocumentIssue[];
  readonly original: unknown;

  constructor(issues: DocumentIssue[], original: unknown) {
    super(
      `Unsupported document: ${issues
        .slice(0, 3)
        .map((issue) => `${issue.path} (${issue.code})`)
        .join(', ')}`,
    );
    this.name = 'DocumentError';
    this.issues = issues;
    this.original = original;
  }
}
