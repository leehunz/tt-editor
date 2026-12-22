import {
  BLOCK_TYPES,
  FORMAT_NAMES,
  isAssetId,
  isRecord,
  type Schema,
  schemaOf,
} from './schema.js';
import { TableTracker } from './table.js';
import type {
  Attributes,
  DocumentIssue,
  FormatName,
  InsertOp,
  IssueCode,
} from './types.js';

export interface NormalizeOptions {
  /** 허용할 서식. 생략하면 규격 전체를 허용한다. */
  formats?: readonly FormatName[];
  schema?: Schema;
  /** 문서 일부(붙여넣기 조각)이면 마지막 줄을 보충하지 않는다. */
  fragment?: boolean;
  /** 표의 일부만 읽을 때. 행마다 셀 수가 달라도 표로 남긴다. */
  allowsUnevenTables?: boolean;
  /** 저장 가능한 최대 글자 수(UTF-16 단위, 줄바꿈 포함). */
  maxLength?: number;
}

export interface NormalizeResult {
  /** 문제가 있는 부분을 버리고 남은 ops. */
  ops: InsertOp[];
  issues: DocumentIssue[];
}

/** 악의적인 입력이 오류 목록만으로 메모리를 채우지 못하게 한다. */
const MAX_ISSUES = 100;

const IMAGE_ONLY = 'alt and width can be used only on images.';

/**
 * ops를 검사하면서 정규형으로 바꾼다.
 *
 * 항상 "문제를 버린 결과"와 "버린 목록"을 함께 돌려준다. 저장·불러오기는 목록이
 * 비어 있을 때만 결과를 쓰고(손실 금지), 붙여넣기는 결과만 쓴다. 두 경로가 같은
 * 규칙을 쓰게 하려고 하나로 합쳤다.
 */
export function normalizeOps(
  input: readonly unknown[],
  options: NormalizeOptions = {},
): NormalizeResult {
  const allowed = new Set<string>(options.formats ?? FORMAT_NAMES);
  const { schema = schemaOf() } = options;
  const issues: DocumentIssue[] = [];
  const ops: InsertOp[] = [];
  const tables = new TableTracker();
  let line: {
    insert: InsertOp['insert'];
    attributes: Attributes;
    path: string;
  }[] = [];
  let length = 0;

  const report = (code: IssueCode, path: string, message: string) => {
    if (issues.length < MAX_ISSUES) issues.push({ code, path, message });
  };

  const push = (insert: InsertOp['insert'], attributes: Attributes) => {
    const sorted = schema.sort(attributes);
    const last = ops[ops.length - 1];
    length += typeof insert === 'string' ? insert.length : 1;
    if (
      typeof insert === 'string' &&
      typeof last?.insert === 'string' &&
      JSON.stringify(last.attributes ?? {}) === JSON.stringify(sorted)
    ) {
      last.insert += insert;
    } else {
      ops.push(
        Object.keys(sorted).length > 0
          ? { insert, attributes: sorted }
          : { insert },
      );
    }
  };

  const flushLine = (block: Attributes | null, blockPath = '') => {
    for (const { insert, attributes, path } of line) {
      if (!block?.['code-block']) {
        push(insert, attributes);
        continue;
      }
      const isText = typeof insert === 'string';
      if (!isText || Object.keys(attributes).length > 0) {
        report(
          'conflicting-attributes',
          isText ? `${path}.attributes` : `${path}.insert`,
          'Code blocks can contain only plain text.',
        );
      }
      if (isText) push(insert, {});
    }
    line = [];
    if (!block) return;
    if (block['code-block']) {
      for (const name of schema.customBlocks) {
        if (!(name in block)) continue;
        report(
          'conflicting-attributes',
          `${blockPath}.attributes.${name}`,
          `${name} cannot be used in a code block.`,
        );
        const { [name]: _, ...rest } = block as Record<string, unknown>;
        block = rest;
      }
    }
    const table = tables.nextLine(block.table, blockPath);
    push('\n', table ? { ...block, table } : block);
    if (table) tables.addCell(ops[ops.length - 1]);
  };

  input.forEach((op, index) => {
    const path = `ops[${index}]`;
    if (!isRecord(op)) {
      report('invalid-structure', path, 'An op must be an object.');
      return;
    }
    if ('retain' in op || 'delete' in op) {
      report(
        'invalid-structure',
        path,
        'A saved document may contain only insert ops.',
      );
      return;
    }
    for (const key of Object.keys(op)) {
      if (key !== 'insert' && key !== 'attributes') {
        report('unknown-field', `${path}.${key}`, 'Unknown field.');
      }
    }
    let embed: Exclude<InsertOp['insert'], string> | null = null;
    if (isRecord(op.insert)) {
      const [name = '', ...others] = Object.keys(op.insert);
      const isImage = name === 'image' && allowed.has('image');
      const value = op.insert[name];
      const parsed = isImage
        ? isAssetId(value)
          ? value
          : undefined
        : schema.parseEmbed(name, value);
      if (others.length > 0 || parsed === undefined) {
        const isKnown = isImage || schema.embed(name);
        report(
          'unsupported-embed',
          `${path}.insert`,
          others.length > 0 || !isKnown
            ? `Unsupported embed: ${name || '(empty object)'}`
            : isImage
              ? 'An image must be saved as an asset ID, not a URL.'
              : `Value not allowed for ${name}.`,
        );
        return;
      }
      // 확장이 받은 객체를 그대로 돌려주면 입력과 결과가 같은 객체를 쓰게 된다.
      embed = { [name]: structuredClone(parsed) };
    } else if (typeof op.insert !== 'string') {
      report(
        'invalid-structure',
        `${path}.insert`,
        'insert must be a string or an embed object.',
      );
      return;
    }
    if (op.attributes != null && !isRecord(op.attributes)) {
      report(
        'invalid-structure',
        `${path}.attributes`,
        'attributes must be an object.',
      );
      return;
    }

    const inline: Attributes = {};
    const imageOnly: Attributes = {};
    const block: Attributes = {};
    for (const [name, value] of Object.entries(op.attributes ?? {})) {
      // Quill Delta에서 null과 false는 "서식 없음"과 같은 뜻이다.
      if (value == null || value === false) continue;
      if (name === 'alt' && value === '') continue;
      const attributePath = `${path}.attributes.${name}`;
      if (!schema.isAttribute(name) || !schema.isAllowed(name, allowed)) {
        report(
          'unsupported-attribute',
          attributePath,
          `Unsupported format: ${name}`,
        );
        continue;
      }
      const parsed = schema.parse(name, value);
      if (parsed === undefined) {
        report(
          'unsupported-value',
          attributePath,
          `Value not allowed for ${name}.`,
        );
        continue;
      }
      const scope = schema.scopeOf(name);
      Object.assign(
        scope === 'inline' ? inline : scope === 'image' ? imageOnly : block,
        { [name]: parsed },
      );
    }

    const types = BLOCK_TYPES.filter((name) => block[name] !== undefined);
    if (types.length > 1) {
      report(
        'conflicting-attributes',
        `${path}.attributes`,
        `A paragraph can have only one of these: ${types.join(', ')}`,
      );
      types.slice(1).forEach((name) => delete block[name]);
    }
    if (block.indent !== undefined && block.list === undefined) {
      report(
        'conflicting-attributes',
        `${path}.attributes.indent`,
        'indent can be used only in lists.',
      );
      delete block.indent;
    }

    const misplaced = (names: Attributes, message: string) => {
      if (Object.keys(names).length === 0) return;
      report('conflicting-attributes', `${path}.attributes`, message);
    };
    if (embed !== null) {
      misplaced(block, 'Block formats belong on the newline.');
      // 여러 줄을 골라 굵게 하면 이미지에도 붙는다. 보이는 차이가 없으므로 뺀다.
      const { link } = inline;
      if ('image' in embed) {
        const attributes = { ...(link && { link }), ...imageOnly };
        line.push({ insert: embed, attributes, path });
      } else {
        misplaced(imageOnly, IMAGE_ONLY);
        line.push({ insert: embed, attributes: inline, path });
      }
      return;
    }
    misplaced(imageOnly, IMAGE_ONLY);

    const segments = String(op.insert).replace(/\r\n?/g, '\n').split('\n');
    segments.forEach((text, i) => {
      const terminated = i < segments.length - 1;
      if (text) {
        line.push({ insert: text, attributes: inline, path });
        // 줄바꿈 없이 글자에만 붙은 단락 속성은 어느 단락의 것인지 정할 수 없다.
        if (!terminated) {
          misplaced(block, 'Block formats belong on the newline.');
        }
      }
      if (terminated) flushLine(block, path);
    });
  });

  if (options.fragment) {
    flushLine(null);
  } else if (line.length > 0 || ops.length === 0 || tables.isOpen) {
    // 문서가 표로 끝나면 표 아래에 글을 쓸 자리가 없다.
    flushLine({});
  }

  if (options.maxLength !== undefined && length > options.maxLength) {
    report(
      'too-long',
      'ops',
      `The document has ${length} characters; the limit is ${options.maxLength}.`,
    );
  }

  const uneven = tables.finish();
  if (uneven.length === 0 || options.allowsUnevenTables) return { ops, issues };
  for (const { path, cells } of uneven) {
    report(
      'uneven-table',
      path,
      'Every row of a table must have the same number of cells.',
    );
    // 셀의 글은 남기고 표만 푼다.
    cells.forEach((op) => delete op.attributes);
  }
  return { ops: normalizeOps(ops, { schema, fragment: true }).ops, issues };
}
