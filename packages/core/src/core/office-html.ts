import { createTableId } from './table.js';

/** 이보다 큰 표는 셀마다 요소를 만들면 편집기가 멈춘다. */
const MAX_CELLS = 10_000;

const LINE_ELEMENTS =
  'address, article, aside, blockquote, caption, dd, div, dl, dt, figure, ' +
  'figcaption, footer, form, h1, h2, h3, h4, h5, h6, header, hr, li, main, ' +
  'nav, ol, p, pre, section, table, tbody, td, tfoot, th, thead, tr, ul';

/** 셀은 한 단락만 담으므로 줄을 나누는 요소를 공백으로 바꾼다. */
function flattenCell(cell: Element) {
  cell.querySelectorAll('br').forEach((br) => br.replaceWith(' '));
  cell.querySelectorAll(LINE_ELEMENTS).forEach((element) => {
    element.replaceWith(' ', ...element.childNodes, ' ');
  });
  // 나뉜 글자 노드를 합쳐야 이어진 공백이 하나로 줄어든다.
  cell.normalize();
}

/**
 * 병합된 셀을 펼친 격자. 내용은 왼쪽 위 칸에만 두고 나머지는 빈칸으로 남긴다.
 * 너무 크면 `null`.
 */
function expandMerged(rows: HTMLTableRowElement[]) {
  const grid: (HTMLTableCellElement | null)[][] = rows.map(() => []);
  let isMerged = false;
  let count = 0;
  for (const [r, row] of rows.entries()) {
    let column = 0;
    for (const cell of row.cells) {
      while (grid[r][column] !== undefined) column += 1;
      const height = Math.min(cell.rowSpan || rows.length, rows.length - r);
      const width = cell.colSpan;
      // Excel은 옆 칸으로 넘친 글도 colspan으로 쓴다. 병합이 아니다.
      const isOverflow = /mso-ignore:\s*colspan/i.test(
        cell.getAttribute('style') ?? '',
      );
      isMerged ||= height > 1 || (width > 1 && !isOverflow);
      count += height * width;
      if (count > MAX_CELLS) return null;
      for (let y = r; y < r + height; y += 1) {
        for (let x = column; x < column + width; x += 1) {
          grid[y][x] = y === r && x === column ? cell : null;
        }
      }
    }
  }
  const columns = Math.max(0, ...grid.map((cells) => cells.length));
  if (columns * grid.length > MAX_CELLS) return null;
  return {
    isMerged,
    cells: grid.map((cells) =>
      Array.from({ length: columns }, (_, x) => cells[x] ?? null),
    ),
  };
}

/** 표를 쓸 수 없으면 행마다 한 줄로 남긴다. */
function toLines(doc: Document, rows: HTMLTableRowElement[]) {
  return rows.map((row) => {
    const line = doc.createElement('p');
    [...row.cells].forEach((cell, i) => {
      flattenCell(cell);
      if (i > 0) line.append(' ');
      line.append(...cell.childNodes);
    });
    return line;
  });
}

/**
 * 붙여넣은 문서의 표를 저장할 수 있는 직사각형 표로 바꾼다. 병합된 셀이나 표 안의
 * 표를 풀었으면 `true`를 돌려준다.
 */
export function normalizeTables(doc: Document, isAllowed: boolean): boolean {
  let isLossy = false;
  for (;;) {
    // 문서 순서로 찾으므로 바깥쪽 표가 먼저 나온다.
    const table = doc.querySelector<HTMLTableElement>('table:not([data-tt])');
    if (!table) return isLossy;
    const rows = [...table.rows].filter((row) => row.cells.length > 0);
    const caption = table.caption ? [...table.caption.childNodes] : [];
    if (caption.length > 0) {
      const line = doc.createElement('p');
      line.append(...caption);
      table.before(line);
    }
    const [first] = rows;
    if (rows.length <= 1 && (first?.cells.length ?? 0) <= 1) {
      // 메일과 웹페이지의 배치용 표, 또는 Excel에서 복사한 셀 하나.
      table.replaceWith(...(first?.cells[0].childNodes ?? []));
      continue;
    }
    const grid = isAllowed ? expandMerged(rows) : null;
    if (!grid) {
      table.replaceWith(...toLines(doc, rows));
      continue;
    }
    isLossy ||= grid.isMerged || table.querySelector('table') !== null;
    const result = doc.createElement('table');
    result.dataset.tt = '';
    const id = createTableId();
    for (const cells of grid.cells) {
      const row = result.insertRow();
      const rowId = createTableId();
      for (const cell of cells) {
        const target = row.insertCell();
        target.dataset.table = id;
        target.dataset.row = rowId;
        if (!cell) continue;
        flattenCell(cell);
        target.append(...cell.childNodes);
        // 셀에 붙은 서식과 확장이 남긴 값을 엔진이 읽을 수 있게 옮긴다. 들여쓰기는
        // 탭으로 바뀌므로 뺀다.
        target.style.cssText = cell.style.cssText;
        target.style.removeProperty('text-indent');
        for (const { name, value } of cell.attributes) {
          if (name.startsWith('data-tt-')) target.setAttribute(name, value);
        }
        // 머리글 셀은 규격에 없어 굵은 글자로 남긴다.
        if (cell.tagName === 'TH') target.style.fontWeight = 'bold';
      }
    }
    table.replaceWith(result);
  }
}

/**
 * Office는 이어진 공백을 따로 표시한다. 원본 HTML의 줄바꿈이 그 안에 들어가면 엔진이
 * 의미 없는 공백으로 보고 버려서 앞뒤 단어가 붙는다.
 */
export function normalizeSpaces(doc: Document) {
  doc
    .querySelectorAll<HTMLElement>('[style*="mso-spacerun"]')
    .forEach((element) => {
      element.textContent = element.textContent.replace(/[\r\n]\s*/g, ' ');
    });
}

/** VS Code는 코드를 `<pre>`가 아닌 고정폭 `<div>`로 복사한다. */
export function normalizeCode(doc: Document) {
  doc
    .querySelectorAll<HTMLElement>('div[style*="white-space"]')
    .forEach((element) => {
      const { whiteSpace, fontFamily } = element.style;
      if (!whiteSpace.startsWith('pre')) return;
      if (!/mono|consolas|courier|menlo/i.test(fontFamily)) return;
      // 줄마다 요소로 나뉘어 있을 때만 줄로 읽는다. 글자가 섞여 있으면 잃는다.
      const nodes = [...element.childNodes];
      const isLines =
        nodes.length > 0 &&
        nodes.every((node) => ['DIV', 'BR'].includes(node.nodeName));
      const pre = doc.createElement('pre');
      pre.textContent = isLines
        ? nodes.map((line) => line.textContent).join('\n')
        : element.textContent;
      element.replaceWith(pre);
    });
}
