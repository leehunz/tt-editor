import { parseDocument } from '../model/document.js';
import type { DocumentExtension } from '../model/extension.js';
import {
  attributesToHTML,
  elementToHTML,
  embedAttributes,
  escapeHTML,
  formatAttributes,
  mergeAttributes,
} from '../model/html.js';
import { type Schema, schemaOf } from '../model/schema.js';
import {
  DocumentError,
  type Attributes,
  type FontOption,
  type ImageInsert,
  type InsertOp,
  type TTDocument,
} from '../model/types.js';
import { sanitizeUrl } from '../model/url.js';

/** Turns an asset ID into an image URL. Return `null` if it is gone or not permitted. */
export type ImageUrl = (assetId: string) => string | null;

export interface RenderOptions {
  /** Required for documents with images. */
  imageUrl?: ImageUrl;
  /**
   * Adds the matching `font-family` as an inline style. Without it only `data-tt-font` is
   * written, so a page that forbids inline styles can use `[data-tt-font='...']` rules.
   */
  fonts?: readonly Pick<FontOption, 'id' | 'family'>[];
  /** The extensions the document was written with. */
  extensions?: readonly DocumentExtension[];
}

/** 문서 검증을 마친 뒤 내부에서 쓰는 옵션. */
type OpsRenderOptions = Omit<RenderOptions, 'extensions'> & { schema: Schema };

interface Segment {
  content: InsertOp['insert'];
  attributes: Attributes;
}

interface Line {
  segments: Segment[];
  /** 줄바꿈의 단락 속성. 줄바꿈 없이 끝난 조각이면 `null`. */
  block: Attributes | null;
}

/** 바깥쪽부터 감싸는 순서. 링크는 여러 조각을 묶어야 해서 따로 처리한다. */
const INLINE_TAGS = [
  ['bold', 'strong'],
  ['italic', 'em'],
  ['underline', 'u'],
  ['strike', 's'],
  ['code', 'code'],
] as const;

function toLines(ops: readonly InsertOp[]): Line[] {
  const lines: Line[] = [];
  let segments: Segment[] = [];
  for (const { insert, attributes = {} } of ops) {
    if (typeof insert !== 'string') {
      segments.push({ content: insert, attributes });
      continue;
    }
    insert.split('\n').forEach((text, i, parts) => {
      if (text) segments.push({ content: text, attributes });
      if (i < parts.length - 1) {
        lines.push({ segments, block: attributes });
        segments = [];
      }
    });
  }
  if (segments.length > 0) lines.push({ segments, block: null });
  return lines;
}

/**
 * HTML은 연속 공백과 줄 앞뒤 공백을 접으므로, 접힐 공백만 줄바꿈 없는 공백으로
 * 바꾼다. 전부 바꾸면 긴 문장이 줄바꿈되지 않는다.
 */
function preserveSpaces(segments: Segment[]): Segment[] {
  let collapsible = true;
  return segments.map(({ content, attributes }, index) => {
    if (typeof content !== 'string') {
      collapsible = false;
      return { content, attributes };
    }
    const text = content;
    const isLast = index === segments.length - 1;
    let result = '';
    for (let i = 0; i < text.length; i += 1) {
      const trailing = isLast && i === text.length - 1;
      if (text[i] === ' ' && (collapsible || trailing)) {
        result += '\u00a0';
        collapsible = false;
      } else {
        result += text[i];
        collapsible = text[i] === ' ';
      }
    }
    return { content: result, attributes };
  });
}

function renderImage(
  { image }: ImageInsert,
  { alt = '', width }: Attributes,
  { imageUrl }: OpsRenderOptions,
) {
  if (!imageUrl) {
    throw new Error(
      'The imageUrl option is required to render a document with images.',
    );
  }
  const url = imageUrl(image);
  // 주소가 없어도 대체 텍스트로 이미지가 있던 자리를 알린다.
  const src = url === null ? '' : ` src="${escapeHTML(url)}"`;
  const size = width === undefined ? '' : ` width="${Number(width)}"`;
  return `<img${src} alt="${escapeHTML(alt)}"${size} data-asset-id="${escapeHTML(image)}">`;
}

function renderFont(html: string, font: string, { fonts }: OpsRenderOptions) {
  const family = fonts?.find(({ id }) => id === font)?.family;
  const style = family ? ` style="font-family: ${escapeHTML(family)}"` : '';
  return `<span data-tt-font="${escapeHTML(font)}"${style}>${html}</span>`;
}

const isImage = (content: InsertOp['insert']): content is ImageInsert =>
  typeof content !== 'string' && content.image !== undefined;

/** 확장이 더한 삽입 요소. 문서를 검증했으므로 정의가 늘 있다. */
function customEmbed(content: InsertOp['insert'], schema: Schema) {
  const [[name, value]] = Object.entries(content);
  return { name, value, element: schema.embed(name)!.render(value) };
}

function renderCustomEmbed(content: InsertOp['insert'], schema: Schema) {
  const { name, value, element } = customEmbed(content, schema);
  const { tag, attributes = {}, text = '' } = element;
  const inner = elementToHTML(tag, attributes, escapeHTML(text));
  return elementToHTML('span', embedAttributes(name, value), inner);
}

function renderSegment(
  { content, attributes }: Segment,
  options: OpsRenderOptions,
): string {
  const { schema } = options;
  if (isImage(content)) return renderImage(content, attributes, options);
  let html =
    typeof content === 'string'
      ? escapeHTML(content).replaceAll('\u00a0', '&nbsp;')
      : renderCustomEmbed(content, schema);
  // 편집 화면과 같은 순서로 감싼다. 확장의 글자 서식이 가장 안쪽이다.
  for (const [name, value] of Object.entries(attributes).sort()) {
    const format = schema.formats.get(name);
    if (format?.type !== 'inline') continue;
    const wrapper = formatAttributes(name, format, value);
    html = elementToHTML(format.tag ?? 'span', wrapper, html);
  }
  if (attributes.font) html = renderFont(html, attributes.font, options);
  return INLINE_TAGS.reduceRight(
    (inner, [name, tag]) =>
      attributes[name] ? `<${tag}>${inner}</${tag}>` : inner,
    html,
  );
}

/** 확장의 단락 서식을 단락 요소의 속성으로 쓴다. */
function renderBlockAttributes(block: Attributes | null, schema: Schema) {
  const list = Object.entries(block ?? {}).flatMap(([name, value]) => {
    const format = schema.formats.get(name);
    return format?.type === 'block'
      ? [formatAttributes(name, format, value)]
      : [];
  });
  return list.length > 0 ? attributesToHTML(mergeAttributes(list)) : '';
}

function renderInline(line: Line, options: OpsRenderOptions): string {
  const segments = preserveSpaces(line.segments);
  let html = '';
  for (let i = 0; i < segments.length;) {
    const { link } = segments[i].attributes;
    let content = '';
    // 링크 일부만 굵어도 앵커가 둘로 나뉘지 않도록 같은 링크를 묶는다.
    do {
      content += renderSegment(segments[i], options);
      i += 1;
    } while (i < segments.length && segments[i].attributes.link === link);
    const href = sanitizeUrl(link);
    html += href
      ? `<a href="${escapeHTML(href)}" target="_blank" rel="noopener noreferrer">${content}</a>`
      : content;
  }
  return html || '<br>';
}

function renderList(lines: Line[], options: OpsRenderOptions): string {
  const open: ('ul' | 'ol')[] = [];
  let html = '';
  for (const line of lines) {
    const tag = line.block?.list === 'ordered' ? 'ol' : 'ul';
    // 단계를 건너뛴 들여쓰기는 빈 항목을 만들지 않고 바로 아래 단계로 붙인다.
    const depth = Math.min(line.block?.indent ?? 0, open.length);
    while (open.length > depth + 1) html += `</li></${open.pop()}>`;
    if (open.length === depth + 1) {
      if (open[depth] === tag) {
        html += '</li>';
      } else {
        html += `</li></${open.pop()}>`;
      }
    }
    if (open.length === depth) {
      html += `<${tag}>`;
      open.push(tag);
    }
    const attributes = renderBlockAttributes(line.block, options.schema);
    html += `<li${attributes}>${renderInline(line, options)}`;
  }
  while (open.length > 0) html += `</li></${open.pop()}>`;
  return html;
}

/** 이어진 줄을 표와 행으로 묶는다. */
function toRows(lines: Line[]): Line[][] {
  const rows: Line[][] = [];
  lines.forEach((line, i) => {
    if (i === 0 || lines[i - 1].block?.table?.row !== line.block?.table?.row) {
      rows.push([]);
    }
    rows[rows.length - 1].push(line);
  });
  return rows;
}

function renderTable(lines: Line[], options: OpsRenderOptions): string {
  const rows = toRows(lines).map((row) => {
    const cells = row.map((cell) => {
      const attributes = renderBlockAttributes(cell.block, options.schema);
      return `<td${attributes}>${renderInline(cell, options)}</td>`;
    });
    return `<tr>${cells.join('')}</tr>`;
  });
  return `<table><tbody>${rows.join('')}</tbody></table>`;
}

/** 이미 정규화된 ops를 HTML로 바꾼다. 허용된 태그와 속성만 만든다. */
export function opsToHTML(
  ops: readonly InsertOp[],
  options: OpsRenderOptions,
): string {
  const lines = toLines(ops);
  /** 줄 하나를 단락 요소로 쓴다. */
  const renderLine = (line: Line, tag: string) => {
    const attributes = renderBlockAttributes(line.block, options.schema);
    return `<${tag}${attributes}>${renderInline(line, options)}</${tag}>`;
  };
  // 한 줄 안의 일부만 복사한 경우에는 단락으로 감싸지 않는다.
  if (lines.length === 1 && lines[0].block === null) {
    return renderInline(lines[0], options);
  }

  /** `start`부터 같은 단락 종류가 이어지는 줄을 모은다. */
  const takeWhile = (start: number, name: keyof Attributes) => {
    let end = start;
    while (end < lines.length && lines[end].block?.[name]) end += 1;
    return lines.slice(start, end);
  };

  let html = '';
  for (let i = 0; i < lines.length;) {
    const block = lines[i].block ?? {};
    let group = [lines[i]];
    if (block.list) {
      group = takeWhile(i, 'list');
      html += renderList(group, options);
    } else if (block.table) {
      const { id } = block.table;
      let end = i + 1;
      while (lines[end]?.block?.table?.id === id) end += 1;
      group = lines.slice(i, end);
      html += renderTable(group, options);
    } else if (block['code-block']) {
      group = takeWhile(i, 'code-block');
      const code = group.map((line) =>
        // 코드 블록에는 글자만 있다.
        line.segments
          .map(({ content }) => escapeHTML(String(content)))
          .join(''),
      );
      html += `<pre><code>${code.join('\n')}</code></pre>`;
    } else if (block.blockquote) {
      group = takeWhile(i, 'blockquote');
      const quoted = group.map((line) => renderLine(line, 'p'));
      html += `<blockquote>${quoted.join('')}</blockquote>`;
    } else {
      const tag = block.header ? `h${Number(block.header)}` : 'p';
      html += renderLine(lines[i], tag);
    }
    i += group.length;
  }
  return html;
}

/**
 * 표는 스프레드시트에 붙일 수 있게 셀을 탭으로, 이미지는 대체 텍스트로 쓴다.
 */
export function opsToText(ops: readonly InsertOp[], schema: Schema): string {
  const lines = toLines(ops);
  return lines
    .map(({ segments, block }, i) => {
      const text = segments
        .map(({ content, attributes }) => {
          if (typeof content === 'string') return content;
          if (isImage(content)) return attributes.alt ?? '';
          return customEmbed(content, schema).element.text ?? '';
        })
        .join('');
      const table = block?.table;
      const next = lines[i + 1]?.block?.table;
      const isSameRow =
        table && next?.id === table.id && next.row === table.row;
      return text + (block === null ? '' : isSameRow ? '\t' : '\n');
    })
    .join('');
}

function requireDocument(
  input: TTDocument,
  extensions?: readonly DocumentExtension[],
): TTDocument {
  const result = parseDocument(input, { extensions });
  if (!result.ok) throw new DocumentError(result.issues, result.original);
  return result.document;
}

/**
 * Renders a document as HTML for reading. Uses no browser API, so servers and browsers
 * give the same result.
 * @throws {DocumentError} If any part cannot be understood. Nothing is dropped silently.
 * @throws {Error} If the document has images and `imageUrl` is missing.
 */
export function renderHTML(
  document: TTDocument,
  { extensions, ...options }: RenderOptions = {},
): string {
  const { ops } = requireDocument(document, extensions);
  return opsToHTML(ops, { ...options, schema: schemaOf(extensions) });
}

/** Renders a document as plain text, without the last newline. */
export function renderText(
  document: TTDocument,
  { extensions }: Pick<RenderOptions, 'extensions'> = {},
): string {
  const { ops } = requireDocument(document, extensions);
  return opsToText(ops, schemaOf(extensions)).slice(0, -1);
}
