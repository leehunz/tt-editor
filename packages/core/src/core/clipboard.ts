import type { Range } from '../engine/core/selection.js';
import Delta from 'quill-delta';
import EngineClipboard from '../engine/modules/clipboard.js';
import { normalizeOps } from '../model/normalize.js';
import type { FormatDefinition } from '../model/extension.js';
import { dataNameOf } from '../model/html.js';
import type { FormatName, InsertOp } from '../model/types.js';
import { opsToHTML, opsToText } from '../render/render.js';
import type { Schema } from '../model/schema.js';
import { fontsOf } from './fonts.js';
import { schemaFor } from './formats.js';
import { imagesOf } from './images.js';
import {
  normalizeCode,
  normalizeSpaces,
  normalizeTables,
} from './office-html.js';
import { currentRange } from './selection.js';
import { cellAt, fillTable, openLineForTable } from './table.js';

/** 글자로도 가져오면 안 되는 요소. 엔진은 모르는 태그의 내용을 본문으로 취급한다. */
const DROPPED_ELEMENTS =
  'script, style, noscript, template, iframe, object, embed, svg, math, ' +
  'head, title, textarea, select, button';

interface ClipboardOptions {
  matchers: [];
  formats: readonly FormatName[];
  /** 병합된 셀처럼 일부를 잃는 표를 가져와도 되는지 묻는다. */
  confirmLoss: () => Promise<boolean>;
}

const hasNewline = ({ insert }: InsertOp) =>
  typeof insert === 'string' && insert.includes('\n');

/** 셀에 넣을 수 있게 한 줄로 만들고 단락 서식을 뗀다. */
function toSingleLine(ops: InsertOp[], schema: Schema): InsertOp[] {
  return ops.flatMap<InsertOp>(({ insert, attributes = {} }, i) => {
    if (typeof insert !== 'string') return [{ insert, attributes }];
    const isLast = i === ops.length - 1;
    const text = (isLast ? insert.replace(/\n+$/, '') : insert).replace(
      /[\n\t]+/g,
      ' ',
    );
    return text
      ? [{ insert: text, attributes: schema.pickInline(attributes) }]
      : [];
  });
}

/** 표 하나만 담긴 조각을 셀별 내용으로 나눈다. 다른 글이 섞여 있으면 `null`. */
function toGrid(ops: InsertOp[]): InsertOp[][][] | null {
  const grid: InsertOp[][][] = [];
  let cell: InsertOp[] = [];
  let table: string | undefined;
  let row: string | undefined;
  for (const op of ops) {
    if (!hasNewline(op)) {
      cell.push(op);
      continue;
    }
    const value = op.attributes?.table;
    if (!value || (table !== undefined && table !== value.id)) return null;
    table = value.id;
    if (row !== value.row) grid.push([]);
    row = value.row;
    // 셀 줄바꿈의 속성은 글자에 붙지 않으므로 이 op에는 줄바꿈만 있다.
    for (let i = 0; i < String(op.insert).length; i += 1) {
      grid[grid.length - 1].push(cell);
      cell = [];
    }
  }
  return cell.length === 0 && grid.length > 0 ? grid : null;
}

/** 다른 곳에서 복사한 요소를 확장이 자기 서식으로 읽는다. */
export const readForeignElement =
  (name: string, format: FormatDefinition) =>
  (node: Node, delta: Delta): Delta => {
    const element = node as HTMLElement;
    // 이 편집기가 남긴 요소는 엔진이 이미 읽었다.
    if (element.hasAttribute(dataNameOf(name))) return delta;
    const value = format.parse(format.fromElement?.(element));
    if (value == null) return delta;
    if (format.type === 'embed') return new Delta().insert({ [name]: value });
    return new Delta(
      delta.ops.map((op) => ({
        ...op,
        attributes: { [name]: value, ...op.attributes },
      })),
    );
  };

/** 엔진이 붙여넣은 HTML에서 스스로 읽는 서식. */
export const ENGINE_FORMATS = [
  'align',
  'background',
  'color',
  'direction',
  'size',
];

/**
 * 엔진이 같은 이름으로 읽은 값 중 확장이 모르는 것을 지운다. 남겨 두면 바깥 요소에서
 * 확장이 읽은 올바른 값까지 막는다.
 */
export const dropUnknownValue =
  (name: string, format: FormatDefinition) =>
  (_node: Node, delta: Delta): Delta =>
    new Delta(
      delta.ops.map((op) => {
        const { [name]: value, ...attributes } = op.attributes ?? {};
        return value === undefined || format.parse(value) != null
          ? op
          : { ...op, attributes };
      }),
    );

const isSameAddress = (a: string, b: string) => {
  // 서명된 주소는 받을 때마다 검색 문자열이 달라진다.
  const strip = (url: string) => {
    const { origin, pathname } = new URL(url, document.baseURI);
    return origin + pathname;
  };
  try {
    return a === b || strip(a) === strip(b);
  } catch {
    return false;
  }
};

/**
 * 붙여넣기 정책: 외부 HTML은 실행되지 않는 별도 문서에서 해석해 Delta로 바꾸고,
 * 저장 규격에 있는 서식만 남긴다. 외부 HTML이 편집 DOM에 직접 들어가는 일은 없다.
 */
export class Clipboard extends EngineClipboard {
  declare protected options: Partial<ClipboardOptions>;
  private isLossy = false;

  private isAllowed(format: FormatName) {
    return this.options.formats?.includes(format) ?? true;
  }

  protected override normalizeHTML(doc: Document) {
    super.normalizeHTML(doc);
    doc.body.querySelectorAll(DROPPED_ELEMENTS).forEach((el) => el.remove());
    doc.body.querySelectorAll('img').forEach((img) => {
      if (!this.isOwnImage(img)) img.remove();
      delete img.dataset.upload;
    });
    normalizeCode(doc);
    normalizeSpaces(doc);
    // 외부의 글꼴은 글마다 제각각이라 버린다. 엔진은 font-family도 글꼴로 읽으므로
    // 그대로 두면 이 편집기에서 복사한 글꼴 ID까지 덮는다.
    doc.body
      .querySelectorAll<HTMLElement>('[style*="font" i]')
      .forEach((element) => element.style.removeProperty('font-family'));
    this.isLossy = normalizeTables(doc, this.isAllowed('table'));
    // 규격에 없는 깊은 제목은 본문으로 만들기보다 가장 가까운 제목으로 남긴다.
    doc.body.querySelectorAll('h4, h5, h6').forEach((heading) => {
      const h3 = doc.createElement('h3');
      h3.append(...heading.childNodes);
      heading.replaceWith(h3);
    });
  }

  /**
   * 이 서비스의 자산인지 확인한다. 자산 ID는 서비스마다 따로 매기므로 다른 서비스에서
   * 복사한 ID를 그대로 믿으면 엉뚱한 이미지를 가리킨다.
   */
  private isOwnImage(img: HTMLImageElement) {
    const { assetId } = img.dataset;
    const url = assetId && imagesOf(this.quill)?.urlOf(assetId);
    return !!url && isSameAddress(url, img.getAttribute('src') ?? '');
  }

  override convert(
    content: { html?: string; text?: string },
    formats: Record<string, unknown> = {},
  ): Delta {
    this.isLossy = false;
    const { ops } = normalizeOps(super.convert(content, formats).ops, {
      formats: this.options.formats,
      schema: schemaFor(this.quill),
      fragment: true,
    });
    return new Delta(ops);
  }

  override onPaste(range: Range, content: { text?: string; html?: string }) {
    const { table, ...formats } = this.quill.getFormat(range.index);
    const pasted = this.convert(content, formats);
    const { confirmLoss } = this.options;
    if (!this.isLossy || !confirmLoss) {
      this.insert(range, pasted, !!content.html);
      return;
    }
    void confirmLoss().then((isConfirmed) => {
      // 묻는 사이에 외부에서 문서를 바꿨을 수 있어 선택을 다시 읽는다.
      if (isConfirmed) {
        this.insert(currentRange(this.quill) as Range, pasted, true);
      }
    });
  }

  private insert(range: Range, pasted: Delta, isHTML: boolean) {
    const { quill } = this;
    const ops = pasted.ops as InsertOp[];
    const { index } = range;
    const grid = cellAt(quill, index) && toGrid(ops);
    if (grid) {
      fillTable(quill, cellAt(quill, index)!, grid);
      return;
    }
    if (range.length > 0) {
      // 지우기와 넣기가 한 번의 실행 취소로 되돌아가게 한다.
      quill.history.cutoff();
      quill.keyboard.deleteRange(range);
    }
    if (cellAt(quill, index)) {
      const line = new Delta(toSingleLine(ops, schemaFor(quill)));
      quill.updateContents(new Delta().retain(index).concat(line), 'user');
      quill.setSelection(index + line.length(), 0, 'silent');
      quill.scrollSelectionIntoView();
      return;
    }

    let delta = new Delta().retain(index);
    const [line] = quill.getLine(index);
    const lineFormats: Record<string, unknown> = line?.formats() ?? {};
    const startsWithTable = !!ops.find(hasNewline)?.attributes?.table;
    const { before, after } = openLineForTable(quill, index);
    if (startsWithTable) delta = delta.concat(before);
    delta = delta.concat(pasted);
    const caret = delta.length();
    // 빈 줄에 여러 단락을 붙이면 마지막 단락이 그 줄의 줄바꿈을 물려받는다.
    // 그대로 두면 제목 자리에 붙인 글의 끝 단락이 제목이 된다.
    const isEmptyLine = range.length === 0 && line?.length() === 1;
    if (
      isHTML &&
      !lineFormats['code-block'] &&
      (startsWithTable || (isEmptyLine && ops.some(hasNewline)))
    ) {
      delta = delta.concat(after);
    }
    quill.updateContents(delta, 'user');
    quill.setSelection(caret, 0, 'silent');
    quill.scrollSelectionIntoView();
  }

  override onCopy(range: Range) {
    const images = imagesOf(this.quill);
    const contents = this.readSelection(range);
    const schema = schemaFor(this.quill);
    const { ops } = normalizeOps(images?.resolve(contents) ?? contents, {
      formats: this.options.formats,
      schema,
      fragment: true,
    });
    const imageUrl = (assetId: string) => {
      const url = images?.urlOf(assetId);
      // 다른 탭이나 앱에 붙여도 읽을 수 있게 전체 주소로 바꾼다.
      return url ? new URL(url, document.baseURI).href : null;
    };
    return {
      text: opsToText(ops, schema),
      html: opsToHTML(ops, {
        imageUrl,
        fonts: fontsOf(this.quill),
        schema,
      }),
    };
  }

  /** 표의 일부만 골랐으면 빈 셀을 채워 직사각형으로 만든다. */
  private readSelection({ index, length }: Range) {
    const { quill } = this;
    const contents = quill.getContents(index, length);
    const [first, last] = [index, index + length].map((at) =>
      cellAt(quill, at),
    );
    if (first === last) return contents.ops;
    const before = new Delta();
    const after = new Delta();
    if (first) {
      const skipped = first.row.children.indexOf(first);
      before.insert('\n'.repeat(skipped), { table: first.value });
    }
    // 선택이 셀 맨 앞에서 끝나면 그 셀은 고르지 않은 것이다.
    const isIncluded = last && index + length > last.offset(quill.scroll);
    const end = isIncluded ? last : (last?.prev as typeof last);
    if (end) {
      const rest = end.row.children.length - end.row.children.indexOf(end);
      const count = isIncluded ? rest : rest - 1;
      after.insert('\n'.repeat(count), { table: end.value });
    }
    return before.concat(contents).concat(after).ops;
  }
}
