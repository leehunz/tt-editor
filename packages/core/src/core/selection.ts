import type { Engine } from './engine.js';

type Formats = Record<string, unknown>;

/**
 * 지금 선택, 또는 포커스가 도구 모음에 가 있으면 마지막 선택. 엔진의
 * `getSelection(true)`와 달리 포커스를 옮기지 않아, 상태만 알아볼 때 쓸 수 있다.
 */
export function currentRange(engine: Engine) {
  const range = engine.getSelection() ?? engine.selection.savedRange;
  // 마지막 선택 뒤에 외부에서 더 짧은 문서로 바뀌었을 수 있다.
  const last = engine.getLength() - 1;
  const index = Math.min(range.index, last);
  return { index, length: Math.min(range.length, last - index) };
}

/** 선택에 걸친 줄. 엔진은 길이가 0인 범위에서 아무 줄도 돌려주지 않는다. */
export function currentLines(engine: Engine) {
  const { index, length } = currentRange(engine);
  return engine.getLines(index, Math.max(length, 1));
}

/** 값이 모두 같으면 그 값, 다르면 서로 다른 값의 배열(서식이 없는 곳은 `null`). */
function summarize(list: Formats[]) {
  const result: Formats = {};
  for (const name of new Set(list.flatMap((item) => Object.keys(item)))) {
    const values = [...new Set(list.map((item) => item[name] ?? null))];
    result[name] = values.length === 1 ? values[0] : values;
  }
  return result;
}

/** 셀마다 다른 표 ID 대신 표 안인지만 남긴다. */
const lineFormats = ({ table, ...formats }: Formats): Formats =>
  table ? { ...formats, table: true } : formats;

/** 이미지 하나만 골랐으면 그 속성. */
export function selectedImage(engine: Engine): Formats | null {
  const { index, length } = currentRange(engine);
  if (length !== 1) return null;
  const [op] = engine.getContents(index, 1).ops;
  return typeof op?.insert === 'object' && 'image' in op.insert
    ? (op.attributes ?? {})
    : null;
}

/**
 * 선택 범위의 서식. 엔진의 `getFormat()`은 일부에만 있는 서식을 빼고 돌려주고 빈
 * 줄이 끼면 글자 서식도 없다고 보아서, 도구 모음의 혼합 상태를 나타낼 수 없다.
 */
export function activeFormats(engine: Engine): Formats {
  const { index, length } = currentRange(engine);
  if (length === 0) {
    // 접힌 커서에는 문서에 없는 "다음 글자의 서식"이 있어 엔진에 묻는다. 커서 앞이
    // 이미지면 그 속성까지 섞여 온다.
    const { alt, width, ...formats } = engine.getFormat(index);
    return lineFormats(formats);
  }

  const selected = engine.getContents(index, length).ops;
  const texts = selected
    .filter(({ insert }) =>
      typeof insert === 'string'
        ? insert.replaceAll('\n', '') !== ''
        : insert && !('image' in insert),
    )
    .map((op) => op.attributes ?? {});
  // 단락 서식은 줄 끝의 줄바꿈에 있으므로 마지막 줄의 끝까지 읽는다.
  const [line, offset] = engine.getLine(index + length - 1);
  const end = index + length - 1 - offset + (line?.length() ?? 1);
  const lines = engine
    .getContents(index, end - index)
    .ops.filter(
      ({ insert }) => typeof insert === 'string' && insert.includes('\n'),
    )
    .map((op) => lineFormats(op.attributes ?? {}));
  const image = selectedImage(engine);
  const { alt = '', width = null, link } = image ?? {};
  return {
    ...summarize(texts),
    ...summarize(lines),
    ...(image && { image: { alt, width }, ...(link ? { link } : {}) }),
  };
}
