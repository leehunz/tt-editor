import Delta from 'quill-delta';
import { BLOCK_TYPES, isAssetId, schemaOf } from '../model/schema.js';
import type { FormatDefinition } from '../model/extension.js';
import type { FormatName } from '../model/types.js';
import { sanitizeUrl } from '../model/url.js';
import type {
  CommandName,
  CommandPayloads,
  ImageProperties,
} from './command-types.js';
import type { Engine } from './engine.js';
import { fontsOf } from './fonts.js';
import { schemaFor } from './formats.js';
import {
  activeFormats,
  currentLines,
  currentRange,
  selectedImage,
} from './selection.js';
import { applyStep } from './step.js';
import {
  cellAt,
  deleteColumn,
  deleteRow,
  deleteTable,
  insertColumn,
  insertRow,
  insertTable,
  MAX_COLUMNS,
  MAX_ROWS,
  type TableCell,
  touchesTable,
} from './table.js';

/**
 * 실행할 수 있으면 실행 함수를, 없으면 `null`을 돌려준다. 실행 함수를 부르기 전에는
 * 포커스와 문서를 건드리지 않아야 `canExecute()`에도 쓸 수 있다.
 */
export type Command<P extends unknown[]> = (
  engine: Engine,
  isAllowed: (format: FormatName) => boolean,
  ...payload: P
) => (() => void) | null;

/** 일부에만 적용된 서식은 꺼진 것으로 보아, 한 번 누르면 전체에 적용되게 한다. */
const isOn = (engine: Engine, format: string) =>
  activeFormats(engine)[format] === true;

/** 글자 서식과 이미지는 코드 블록 안에 넣을 수 없다. */
const isInCode = (engine: Engine) => isOn(engine, 'code-block');

/**
 * 이미지나 삽입 요소를 넣을 수 있다. 선택을 지우면 남은 글이 첫 줄에 합쳐지므로, 여러
 * 줄을 골랐을 때는 첫 줄이 코드인지만 본다.
 */
export const canInsertEmbed = (engine: Engine) =>
  currentLines(engine)[0]?.statics.blotName !== 'code-block';

/** 셀은 한 줄에 하나뿐인 단락 종류라, 다른 종류로 바꾸면 표가 깨진다. */
const isInTable = (engine: Engine) => activeFormats(engine).table !== undefined;

/** 코드 블록으로 바꾸면 사라질 이미지나 삽입 요소가 선택한 줄에 있다. */
function hasEmbed(engine: Engine) {
  return currentLines(engine).some((line) =>
    line.delta().ops.some(({ insert }) => typeof insert === 'object'),
  );
}

const toggleInline =
  (format: FormatName): Command<[enabled?: boolean]> =>
  (engine, isAllowed, enabled) =>
    isAllowed(format) && !isInCode(engine)
      ? () => {
          engine.focus({ preventScroll: true });
          engine.format(format, enabled ?? !isOn(engine, format), 'user');
        }
      : null;

const off = (names: readonly string[]) =>
  Object.fromEntries(names.map((name) => [name, null]));

/** 선택한 줄의 단락 종류를 바꾼다. 목록이 아니면 들여쓰기도 함께 지운다. */
function setBlock(engine: Engine, format: FormatName, value: unknown) {
  const { index, length } = engine.getSelection(true);
  const removed = [
    ...(format === 'list' && value ? [] : ['indent']),
    // 코드 블록에는 확장의 단락 서식을 저장할 수 없다.
    ...(format === 'code-block' && value ? schemaFor(engine).customBlocks : []),
  ];
  const formats = { ...off(removed), [format]: value };
  engine.formatLine(index, length, formats, 'user');
}

/** 선택한 줄을 일반 단락으로 되돌린다. */
function clearBlock(engine: Engine) {
  const { index, length } = engine.getSelection(true);
  const active = activeFormats(engine);
  const used = [...BLOCK_TYPES, 'indent'].filter((name) => name in active);
  const formats = Object.fromEntries(used.map((name) => [name, false]));
  if (used.length > 0) engine.formatLine(index, length, formats, 'user');
}

const toggleBlock =
  (format: FormatName): Command<[enabled?: boolean]> =>
  (engine, isAllowed, enabled) =>
    isAllowed(format) &&
    !isInTable(engine) &&
    !(format === 'code-block' && hasEmbed(engine))
      ? () => setBlock(engine, format, enabled ?? !isOn(engine, format))
      : null;

const indent =
  (value: '+1' | '-1'): Command<[]> =>
  (engine, isAllowed) => {
    if (!isAllowed('indent')) return null;
    // 목록이 아닌 줄이 섞여 있으면 저장할 수 없는 들여쓰기가 생긴다.
    const { index, length } = currentRange(engine);
    const formats = engine.getFormat(index, length);
    const canMove = value === '+1' || activeFormats(engine).indent;
    return formats.list && canMove
      ? () => engine.format('indent', value, 'user')
      : null;
  };

/**
 * 접힌 커서가 링크 안에 있으면 그 링크 전체를 대상으로 한다. 편집 DOM에서는 링크
 * 일부만 굵어도 `<a>`가 나뉘므로, 문서에서 주소가 같은 구간을 이어서 찾는다.
 */
function linkRange(engine: Engine) {
  const range = currentRange(engine);
  if (range.length > 0) return range;
  let start = 0;
  let end = 0;
  let current: unknown;
  for (const op of engine.getContents().ops) {
    const link = op.attributes?.link;
    if (link !== current) {
      if (current && range.index <= end) break;
      start = end;
      current = link;
    }
    end += typeof op.insert === 'string' ? op.insert.length : 1;
  }
  return current && start <= range.index && range.index <= end
    ? { index: start, length: end - start }
    : null;
}

/** 허용되지 않는 값이 있으면 `null`. */
function parseImageProperties({ alt, width }: ImageProperties) {
  const schema = schemaOf();
  const isValid =
    (alt === undefined || schema.parse('alt', alt) !== undefined) &&
    (width == null || schema.parse('width', width) !== undefined);
  return isValid
    ? {
        ...(alt !== undefined && { alt: alt || null }),
        ...(width !== undefined && { width }),
      }
    : null;
}

const inTable =
  <P extends unknown[]>(
    run: (engine: Engine, cell: TableCell, ...payload: P) => void,
    isValid: (...payload: P) => boolean = () => true,
  ): Command<P> =>
  (engine, _isAllowed, ...payload) => {
    const cell = cellAt(engine, currentRange(engine).index);
    return cell && isValid(...payload)
      ? () => run(engine, cell, ...payload)
      : null;
  };

const isCount = (value: number, max: number) =>
  Number.isInteger(value) && value >= 1 && value <= max;

/** 선택한 줄의 단락 서식과 선택한 글자의 서식을 지운다. 이미지와 표는 남긴다. */
function clearFormat(engine: Engine) {
  const { index, length } = engine.getSelection(true);
  const [line, offset] = engine.getLine(index + length);
  const rest = (line?.length() ?? 1) - offset;
  const schema = schemaFor(engine);
  const block = off(schema.names('block').filter((name) => name !== 'table'));
  const before = engine.getContents(index, length + rest);
  const after = before.compose(
    new Delta()
      .retain(length, { ...off(schema.names('inline')), ...block })
      .retain(rest, block),
  );
  engine.updateContents(
    new Delta().retain(index).concat(before.diff(after)),
    'user',
  );
}

export const commands: {
  [K in CommandName]: Command<CommandPayloads[K]>;
} = {
  bold: toggleInline('bold'),
  italic: toggleInline('italic'),
  underline: toggleInline('underline'),
  strike: toggleInline('strike'),
  code: toggleInline('code'),
  link: (engine, isAllowed, value, rawText = '') => {
    // 줄바꿈이 들어가면 단락이 나뉜다.
    const text = rawText.replace(/\s+/g, ' ').trim();
    const url = value === null ? null : sanitizeUrl(value);
    if (!isAllowed('link') || !canInsertEmbed(engine)) return null;
    if (value !== null && url === null) return null;
    const range = linkRange(engine);
    if (text && range && range.length > 0 && touchesTable(engine, range)) {
      // 여러 셀의 글을 하나로 바꾸면 셀의 경계가 사라진다.
      if (engine.getLines(range.index, range.length).length > 1) return null;
    }
    if (url && text) {
      const { index, length } = range ?? currentRange(engine);
      // 바꿔 쓰는 글자의 굵기 등은 유지한다.
      const formats = schemaFor(engine).pickInline(
        engine.getFormat(index, Math.min(length, 1)),
      );
      return () => {
        engine.updateContents(
          new Delta()
            .retain(index)
            .delete(length)
            .insert(text, { ...formats, link: url }),
          'user',
        );
        engine.setSelection(index + text.length, 0, 'silent');
      };
    }
    return range
      ? () => {
          engine.focus({ preventScroll: true });
          engine.formatText(
            range.index,
            range.length,
            { link: url ?? false },
            'user',
          );
        }
      : null;
  },
  font: (engine, isAllowed, id) =>
    isAllowed('font') &&
    !isInCode(engine) &&
    (id === null || fontsOf(engine).some((font) => font.id === id))
      ? () => {
          engine.focus({ preventScroll: true });
          engine.format('font', id ?? false, 'user');
        }
      : null,
  header: (engine, isAllowed, level) => {
    if (isInTable(engine)) return null;
    if (level === null) return () => clearBlock(engine);
    return isAllowed('header') && [1, 2, 3].includes(level)
      ? () => setBlock(engine, 'header', level)
      : null;
  },
  list: (engine, isAllowed, type) =>
    isAllowed('list') &&
    !isInTable(engine) &&
    ['bullet', 'ordered', null].includes(type)
      ? () => setBlock(engine, 'list', type ?? false)
      : null,
  blockquote: toggleBlock('blockquote'),
  codeBlock: toggleBlock('code-block'),
  indent: indent('+1'),
  outdent: indent('-1'),
  insertImage: (engine, isAllowed, assetId, properties = {}) => {
    const attributes = parseImageProperties(properties);
    if (!isAllowed('image') || !canInsertEmbed(engine)) return null;
    if (!isAssetId(assetId) || !attributes) return null;
    return () => {
      const range = engine.getSelection(true);
      const image = { image: assetId };
      const delta = new Delta().retain(range.index).insert(image, attributes);
      applyStep(engine, delta, { select: [range.index + 1], replace: range });
    };
  },
  updateImage: (engine, _isAllowed, properties) => {
    const attributes = parseImageProperties(properties);
    if (!attributes || !selectedImage(engine)) return null;
    const { index } = currentRange(engine);
    const delta = new Delta().retain(index).retain(1, attributes);
    return () => applyStep(engine, delta, { select: [index, 1] });
  },
  insertTable: (engine, isAllowed, rows, columns) =>
    isAllowed('table') &&
    !isInCode(engine) &&
    !isInTable(engine) &&
    isCount(rows, MAX_ROWS) &&
    isCount(columns, MAX_COLUMNS)
      ? () => insertTable(engine, rows, columns)
      : null,
  insertRow: inTable(insertRow, (position) =>
    ['above', 'below'].includes(position),
  ),
  insertColumn: inTable(insertColumn, (position) =>
    ['before', 'after'].includes(position),
  ),
  deleteRow: inTable(deleteRow),
  deleteColumn: inTable(deleteColumn),
  deleteTable: inTable(deleteTable),
  clearFormat: (engine) => () => clearFormat(engine),
  insertText: (engine, _isAllowed, text) =>
    typeof text === 'string' && text.length > 0
      ? () => {
          const range = engine.getSelection(true);
          const { index, length } = range;
          // 선택을 바꿔 쓸 때는 브라우저처럼 첫 글자의 서식을 잇는다.
          const { table, alt, width, ...formats } = engine.getFormat(
            index,
            Math.min(length, 1),
          );
          if (length > 0) {
            // 지우기와 넣기가 한 번의 실행 취소로 되돌아가게 한다.
            engine.history.cutoff();
            engine.keyboard.deleteRange(range);
          }
          const isCell = cellAt(engine, index) !== null;
          const inserted = text.replace(/\r\n?/g, '\n');
          // 셀은 한 단락만 담는다.
          const value = isCell ? inserted.replace(/\n+/g, ' ') : inserted;
          const attributes = isCell
            ? schemaFor(engine).pickInline(formats)
            : formats;
          engine.updateContents(
            new Delta().retain(index).insert(value, attributes),
            'user',
          );
          engine.setSelection(index + value.length, 0, 'silent');
        }
      : null,
  undo: (engine) =>
    engine.history.stack.undo.length > 0 ? () => engine.history.undo() : null,
  redo: (engine) =>
    engine.history.stack.redo.length > 0 ? () => engine.history.redo() : null,
};

/** 선택한 줄에 확장의 단락 서식을 붙인다. 저장할 수 없는 코드 블록의 줄은 건너뛴다. */
function formatBlocks(engine: Engine, name: string, value: unknown) {
  const delta = new Delta();
  let end = 0;
  for (const line of currentLines(engine)) {
    if (line.statics.blotName === 'code-block') continue;
    const newline = line.offset(engine.scroll) + line.length() - 1;
    delta.retain(newline - end).retain(1, { [name]: value });
    end = newline + 1;
  }
  engine.updateContents(delta, 'user');
}

/** `null`과 `false`는 끄기, 생략은 뒤집기다. 값이 여럿인 서식은 생략할 수 없다. */
const customFormat =
  (name: string, format: FormatDefinition): Command<[value?: unknown]> =>
  (engine, _isAllowed, value) => {
    const isRemoving =
      value === null ||
      value === false ||
      (value === undefined && isOn(engine, name));
    const parsed = isRemoving ? null : format.parse(value ?? true);
    if (isInCode(engine) || (!isRemoving && !parsed)) return null;
    return () => {
      engine.focus({ preventScroll: true });
      if (format.type === 'inline') engine.format(name, parsed, 'user');
      else formatBlocks(engine, name, parsed);
    };
  };

const customEmbed =
  (name: string, format: FormatDefinition): Command<[value: unknown]> =>
  (engine, _isAllowed, value) => {
    const parsed = format.parse(value);
    if (parsed == null || !canInsertEmbed(engine)) return null;
    return () => {
      const range = engine.getSelection(true);
      const delta = new Delta().retain(range.index).insert({ [name]: parsed });
      applyStep(engine, delta, { select: [range.index + 1], replace: range });
    };
  };

/** 확장의 서식마다 같은 이름의 명령을 만든다. */
export const formatCommands = (
  formats: ReadonlyMap<string, FormatDefinition>,
): [string, Command<any[]>][] =>
  [...formats].map(([name, format]) => [
    name,
    (format.type === 'embed' ? customEmbed : customFormat)(name, format),
  ]);
