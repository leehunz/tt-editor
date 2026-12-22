import type { Blot, ParentBlot } from 'parchment';
import Delta, { AttributeMap } from 'quill-delta';
import Block from '../engine/blots/block.js';
import Container from '../engine/blots/container.js';
import Engine from '../engine/core.js';
import type { Range } from '../engine/core/selection.js';
import EngineKeyboard, { type Context } from '../engine/modules/keyboard.js';
import type { InsertOp, TableCell as CellValue } from '../model/types.js';
import { currentRange } from './selection.js';
import { applyStep } from './step.js';

export const MAX_ROWS = 100;
export const MAX_COLUMNS = 20;

/** 표와 행을 구별하는 값. 다른 글에 붙여도 겹치지 않게 난수로 만든다. */
export const createTableId = () => Math.random().toString(36).slice(2, 10);

/** 표의 셀은 `table` 속성을 가진 한 줄이다. */
export class TableCell extends Block {
  static override blotName = 'table';
  static override tagName = 'TD';

  static override create(value: CellValue) {
    const node = super.create() as HTMLElement;
    node.dataset.table = value.id;
    node.dataset.row = value.row;
    return node;
  }

  static override formats(node: HTMLElement): CellValue | undefined {
    const { table, row } = node.dataset;
    return table && row ? { id: table, row } : undefined;
  }

  static register() {
    Engine.register(TableRow);
    Engine.register(TableContainer);
  }

  override format(name: string, value: unknown) {
    if (name === 'table' && value) {
      const { id, row } = value as CellValue;
      this.domNode.dataset.table = id;
      this.domNode.dataset.row = row;
    } else {
      super.format(name, value);
    }
  }

  get value() {
    return TableCell.formats(this.domNode);
  }

  get row() {
    return this.parent as TableRow;
  }

  get table() {
    return this.row.parent as unknown as TableContainer;
  }
}

/** 표나 행에 속한 첫 셀. 표와 관계없는 줄이면 `null`. */
function firstCell(blot: Blot | null): TableCell | null {
  let current = blot;
  while (current instanceof CellGroup) current = current.children.head;
  return current instanceof TableCell ? current : null;
}

/**
 * 셀의 값에 맞춰 스스로 합치고 나뉘는 묶음. 문서에는 셀 줄만 있으므로 `<table>`과
 * `<tr>`은 언제나 셀에서 다시 만들어 낼 수 있어야 한다.
 */
abstract class CellGroup extends Container {
  /** 같은 묶음에 들어갈 셀끼리 같은 값. */
  protected abstract keyOf(blot: Blot | null): string | undefined;

  override checkMerge() {
    return (
      super.checkMerge() &&
      this.keyOf(this.children.tail) ===
        this.keyOf((this.next as unknown as ParentBlot).children.head)
    );
  }

  override optimize(context: { [key: string]: any }) {
    super.optimize(context);
    // 최적화 횟수에 한도가 있으므로 여러 번 나뉘더라도 한 번에 끝낸다.
    let group: ParentBlot = this;
    let child = this.children.head;
    while (child?.next) {
      const { next }: Blot = child;
      if (this.keyOf(child) !== this.keyOf(next)) {
        group = group.splitAfter(child) as unknown as ParentBlot;
      }
      child = next;
    }
    // 나뉘거나 값이 바뀌어 앞 묶음에 속하게 됐어도 앞 묶음은 바뀐 것이 없어
    // 스스로 합치지 않는다.
    const { prev } = this;
    if (prev instanceof CellGroup && prev.checkMerge()) prev.optimize(context);
  }
}

export class TableRow extends CellGroup {
  static override blotName = 'table-row';
  static override tagName = 'TR';

  protected keyOf(blot: Blot | null) {
    const value = firstCell(blot)?.value;
    return value && `${value.id}/${value.row}`;
  }

  override optimize(context: { [key: string]: any }) {
    super.optimize(context);
    // 셀이 단락으로 바뀌어 행과 표가 함께 나뉘면, 새 셀은 화면에 붙기 전에 옮겨져서
    // 엔진이 알아채지 못한다. <br>이 없는 셀에는 커서를 둘 수 없다.
    for (const cell of this.cells) {
      if (cell.children.length === 0) cell.optimize(context);
    }
  }

  get cells(): TableCell[] {
    return this.children.map((cell) => cell as TableCell);
  }
}

export class TableContainer extends CellGroup {
  static override blotName = 'table-container';
  static override tagName = 'TABLE';

  protected keyOf(blot: Blot | null) {
    return firstCell(blot)?.value?.id;
  }

  get rows(): TableRow[] {
    return this.children.map((row) => row as TableRow);
  }

  override optimize(context: { [key: string]: any }) {
    super.optimize(context);
    this.fillMissingCells();
  }

  /**
   * 행마다 셀 수를 맞춘다. 브라우저가 셀 일부를 직접 지우는 등 어떤 경로로 바뀌어도
   * 저장할 수 있는 표로 남기기 위한 마지막 안전장치다.
   */
  private fillMissingCells() {
    const { rows } = this;
    const id = this.keyOf(this);
    const isPartial =
      this.keyOf(this.prev) === id ||
      this.keyOf(this.next) === id ||
      rows.some((row) => row.checkMerge());
    // 아직 묶는 중이면 나중에 합쳐질 셀을 빠진 것으로 잘못 본다.
    if (rows.length === 0 || isPartial) return;
    const columns = Math.max(...rows.map((row) => row.children.length));
    for (const row of rows) {
      for (let count = row.children.length; count < columns; count += 1) {
        const value = firstCell(row)?.value;
        row.appendChild(this.scroll.create(TableCell.blotName, value));
      }
    }
  }
}

TableContainer.allowedChildren = [TableRow];
TableRow.allowedChildren = [TableCell];
TableRow.requiredContainer = TableContainer;
TableCell.requiredContainer = TableRow;

const isCell = (blot: unknown) => blot instanceof TableCell;

/** 범위에 셀이 있거나, 범위를 지웠을 때 앞의 글이 셀로 이어진다. */
export const touchesTable = (
  engine: Engine,
  { index, length }: { index: number; length: number },
) =>
  engine.getLines(index, length).some(isCell) ||
  cellAt(engine, index + length) !== null;

export function cellAt(engine: Engine, index: number): TableCell | null {
  const [line] = engine.getLine(index);
  return line instanceof TableCell ? line : null;
}

const offsetOf = (engine: Engine, blot: Blot) => blot.offset(engine.scroll);

/** 셀의 글 끝. */
const endOf = (engine: Engine, cell: TableCell) =>
  offsetOf(engine, cell) + cell.length() - 1;

const emptyRow = (id: string, columns: number): InsertOp => ({
  insert: '\n'.repeat(columns),
  attributes: { table: { id, row: createTableId() } },
});

/**
 * `index`에서 표를 시작할 수 있게 줄을 나누는 변경과, 뒤에 남는 빈 줄의 단락 서식을
 * 지우는 변경. 줄 가운데에 그대로 넣으면 앞뒤 글이 셀에 섞인다.
 */
export function openLineForTable(engine: Engine, index: number) {
  const [line, offset] = engine.getLine(index);
  const formats: Record<string, unknown> = line?.formats() ?? {};
  const isTailEmpty = !!line && offset === line.length() - 1;
  const reset = Object.fromEntries(
    Object.keys(formats).map((name) => [name, null]),
  );
  return {
    before: offset > 0 ? new Delta().insert('\n', formats) : new Delta(),
    after: isTailEmpty ? new Delta().retain(1, reset) : new Delta(),
  };
}

export function insertTable(engine: Engine, rows: number, columns: number) {
  const { index, length } = currentRange(engine);
  const at = index + length;
  const { before, after } = openLineForTable(engine, at);
  const id = createTableId();
  const table = Array.from({ length: rows }, () => emptyRow(id, columns));
  applyStep(
    engine,
    new Delta()
      .retain(at)
      .concat(before)
      .concat(new Delta(table))
      .concat(after),
    { select: [at + before.length()] },
  );
}

export function insertRow(
  engine: Engine,
  cell: TableCell,
  position: 'above' | 'below',
) {
  const { row } = cell;
  const at = offsetOf(engine, row) + (position === 'below' ? row.length() : 0);
  const added = emptyRow(cell.value!.id, row.children.length);
  applyStep(engine, new Delta().retain(at).push(added), { select: [at] });
}

/** 행마다 `column` 앞에 빈 셀을 넣거나, 그 셀을 지운다. */
function changeColumn(
  engine: Engine,
  { table }: TableCell,
  column: number,
  action: 'insert' | 'delete',
) {
  const delta = new Delta().retain(offsetOf(engine, table));
  for (const row of table.rows) {
    row.cells.forEach((cell, i) => {
      if (i === column && action === 'delete') {
        delta.delete(cell.length());
        return;
      }
      if (i === column) delta.insert('\n', { table: cell.value });
      delta.retain(cell.length());
    });
    if (column === row.children.length) {
      delta.insert('\n', { table: row.cells[0].value });
    }
  }
  return delta;
}

const columnOf = (cell: TableCell) => cell.row.children.indexOf(cell);

export function insertColumn(
  engine: Engine,
  cell: TableCell,
  position: 'before' | 'after',
) {
  const at =
    offsetOf(engine, cell) + (position === 'after' ? cell.length() : 0);
  const rowsAbove = cell.table.children.indexOf(cell.row);
  const column = columnOf(cell) + (position === 'after' ? 1 : 0);
  // 위쪽 행마다 셀이 하나씩 늘어난 만큼 밀린다.
  applyStep(engine, changeColumn(engine, cell, column, 'insert'), {
    select: [at + rowsAbove],
  });
}

export function deleteTable(engine: Engine, { table }: TableCell) {
  const at = offsetOf(engine, table);
  applyStep(engine, new Delta().retain(at).delete(table.length()), {
    select: [at],
  });
}

export function deleteRow(engine: Engine, cell: TableCell) {
  const { row, table } = cell;
  if (table.children.length === 1) {
    deleteTable(engine, cell);
    return;
  }
  const at = offsetOf(engine, row);
  // 마지막 행을 지우면 커서가 표 밖으로 나가므로 윗행에 둔다.
  const caret = row.next
    ? at
    : offsetOf(engine, (row.prev as unknown as TableRow).cells[0]);
  applyStep(engine, new Delta().retain(at).delete(row.length()), {
    select: [caret],
  });
}

export function deleteColumn(engine: Engine, cell: TableCell) {
  if (cell.row.children.length === 1) {
    deleteTable(engine, cell);
    return;
  }
  const delta = changeColumn(engine, cell, columnOf(cell), 'delete');
  const neighbor = cell.next ?? cell.prev;
  const caret = delta.transformPosition(offsetOf(engine, neighbor as Blot));
  applyStep(engine, delta, { select: [caret] });
}

/** 붙여넣은 표를 `cell`부터 덮어쓴다. 모자란 행과 열은 늘린다. */
export function fillTable(
  engine: Engine,
  cell: TableCell,
  grid: InsertOp[][][],
) {
  const { table, row } = cell;
  const top = table.children.indexOf(row);
  const left = columnOf(cell);
  const width = Math.max(...grid.map((line) => line.length));
  const columns = Math.max(row.children.length, left + width);
  const delta = new Delta().retain(offsetOf(engine, table));
  const insertCell = (content: InsertOp[] | undefined, value: CellValue) => {
    content?.forEach((op) => delta.insert(op.insert, op.attributes));
    delta.insert('\n', { table: value });
  };
  table.rows.forEach((target, r) => {
    const source = grid[r - top];
    const { cells } = target;
    cells.forEach((current, c) => {
      const content = source?.[c - left];
      if (content) {
        delta.delete(current.length() - 1);
        content.forEach((op) => delta.insert(op.insert, op.attributes));
        delta.retain(1);
      } else {
        delta.retain(current.length());
      }
    });
    for (let c = cells.length; c < columns; c += 1) {
      insertCell(source?.[c - left], cells[0].value!);
    }
  });
  for (const source of grid.slice(table.children.length - top)) {
    const value = { id: cell.value!.id, row: createTableId() };
    for (let c = 0; c < columns; c += 1) insertCell(source[c - left], value);
  }
  applyStep(engine, delta, { select: [offsetOf(engine, cell)] });
}

/** 다음(이전) 셀로 간다. 마지막 셀에서는 행을 늘린다. */
function moveToNextCell(engine: Engine, cell: TableCell, isBackward: boolean) {
  const { row } = cell;
  const sibling = isBackward ? cell.prev : cell.next;
  const nextRow = (isBackward ? row.prev : row.next) as TableRow | null;
  const target =
    sibling ?? (isBackward ? nextRow?.children.tail : nextRow?.children.head);
  if (target instanceof TableCell) {
    engine.setSelection(endOf(engine, target), 0, 'user');
  } else if (!isBackward) {
    insertRow(engine, cell, 'below');
  }
}

/** 아랫행의 같은 열로 간다. 마지막 행에서는 표 아래 단락으로 나간다. */
function moveDown(engine: Engine, cell: TableCell) {
  const { row, table } = cell;
  const below = (row.next as unknown as TableRow | null)?.cells[columnOf(cell)];
  engine.setSelection(
    below ? endOf(engine, below) : offsetOf(engine, table) + table.length(),
    0,
    'user',
  );
}

/**
 * 문서 맨 앞이나 표 사이에는 커서를 둘 줄이 없다. 표의 끝 행에서 화살표를 더 누르면
 * 빈 단락을 만든다. 그 밖의 이동은 브라우저에 맡긴다.
 */
function leaveByArrow(engine: Engine, range: Range, isUp: boolean) {
  const cell = cellAt(engine, range.index);
  if (!cell) return true;
  const { row, table } = cell;
  if (isUp ? row.prev : row.next) return true;
  const neighbor = isUp ? table.prev : table.next;
  if (neighbor && !(neighbor instanceof TableContainer)) return true;
  // 셀 안에서 줄이 접혀 있으면 아직 셀 안을 움직이는 중이다.
  const edge = isUp ? offsetOf(engine, cell) : endOf(engine, cell);
  const [current, last] = [range.index, edge].map(
    (index) => engine.getBounds(index)?.top ?? 0,
  );
  if (Math.abs(current - last) > 2) return true;
  const at = offsetOf(engine, table) + (isUp ? 0 : table.length());
  applyStep(engine, new Delta().retain(at).insert('\n'), { select: [at] });
  return false;
}

type Handler = (
  this: { quill: Engine },
  range: Range,
  context: Context,
) => boolean | void;

const inCell = (
  run: (engine: Engine, cell: TableCell, context: Context) => void,
): Handler =>
  function (range, context) {
    const cell = cellAt(this.quill, range.index);
    if (!cell) return true;
    run(this.quill, cell, context);
    return false;
  };

/** 엔진의 표 단축키를 바꾼다. 엔진의 것은 이 저장소에 없는 표 모듈에 기댄다. */
export const tableBindings = {
  'table tab': {
    key: 'Tab',
    shiftKey: null,
    format: ['table'],
    handler: inCell((engine, cell, { event }) =>
      moveToNextCell(engine, cell, event.shiftKey),
    ),
  },
  'table enter': {
    key: 'Enter',
    shiftKey: null,
    format: ['table'],
    handler: inCell(moveDown),
  },
  'table up': {
    key: 'ArrowUp',
    collapsed: true,
    format: ['table'],
    handler(this: { quill: Engine }, range: Range) {
      return leaveByArrow(this.quill, range, true);
    },
  },
  'table down': {
    key: 'ArrowDown',
    collapsed: true,
    format: ['table'],
    handler(this: { quill: Engine }, range: Range) {
      return leaveByArrow(this.quill, range, false);
    },
  },
};

/** 셀의 경계를 지우지 않는 키보드. 경계가 사라지면 뒤쪽 셀이 한 칸씩 밀린다. */
export class Keyboard extends EngineKeyboard {
  constructor(...args: ConstructorParameters<typeof EngineKeyboard>) {
    super(...args);
    // Android 자판은 keydown 대신 이 이벤트로 줄을 바꾼다.
    this.quill.root.addEventListener('beforeinput', (event) => {
      if (!['insertParagraph', 'insertLineBreak'].includes(event.inputType)) {
        return;
      }
      const cell = cellAt(this.quill, currentRange(this.quill).index);
      if (!cell) return;
      event.preventDefault();
      moveDown(this.quill, cell);
    });
  }

  override deleteRange(range: Range) {
    const { quill } = this;
    const { index } = range;
    if (!touchesTable(quill, range)) {
      super.deleteRange(range);
      return;
    }
    const end = Math.min(index + range.length, quill.getLength() - 1);
    const lines = quill.getLines(index, end - index);

    /** 표 전체가 선택된 셀은 지우고, 일부만 선택된 표에서는 글만 지운다. */
    const isKept = (cell: TableCell | null) => {
      if (!cell) return false;
      const start = offsetOf(quill, cell.table);
      return start < index || start + cell.table.length() > end;
    };
    const delta = new Delta().retain(index);
    /** 지금까지 지운 자리 앞에 남은 글이 있다. */
    let hasText = false;
    for (const line of lines) {
      const start = offsetOf(quill, line);
      const newline = start + line.length() - 1;
      const from = Math.max(start, index);
      hasText ||= from > start;
      delta.delete(Math.min(newline, end) - from);
      if (end <= newline) break;
      const cell = line instanceof TableCell ? line : null;
      if (isKept(cell)) {
        delta.retain(1);
        hasText = false;
      } else if (hasText && isKept(cellAt(quill, newline + 1))) {
        // 줄바꿈까지 지우면 남은 글이 다음 줄의 셀로 들어간다.
        delta.retain(1, cell ? { table: null } : undefined);
        hasText = false;
      } else {
        delta.delete(1);
      }
    }
    const [first] = lines;
    const [last] = quill.getLine(end);
    const formats =
      !first || !last || first === last || isCell(first) || isCell(last)
        ? {}
        : AttributeMap.diff(last.formats(), first.formats());
    quill.updateContents(delta, 'user');
    if (formats && Object.keys(formats).length > 0) {
      quill.formatLine(index, 1, formats, 'user');
    }
    quill.setSelection(index, 0, 'silent');
  }

  override handleBackspace(range: Range, context: Context) {
    const { quill } = this;
    const { index } = range;
    if (context.offset === 0) {
      if (cellAt(quill, index)) return;
      if (index > 0 && cellAt(quill, index - 1)) {
        this.removeEmptyLine(index);
        quill.setSelection(index - 1, 0, 'user');
        return;
      }
    }
    super.handleBackspace(range, context);
  }

  override handleDelete(range: Range, context: Context) {
    const { quill } = this;
    const { index } = range;
    if (context.offset === context.line.length() - 1) {
      if (cellAt(quill, index)) return;
      if (index + 1 < quill.getLength() && cellAt(quill, index + 1)) {
        const isRemoved = this.removeEmptyLine(index);
        quill.setSelection(isRemoved ? index : index + 1, 0, 'user');
        return;
      }
    }
    super.handleDelete(range, context);
  }

  override handleEnter(range: Range, context: Context) {
    const { quill } = this;
    if (range.length === 0 || !touchesTable(quill, range)) {
      super.handleEnter(range, context);
      return;
    }
    this.deleteRange(range);
    const { index } = range;
    if (cellAt(quill, index)) return;
    const collapsed = { index, length: 0 } as Range;
    const format = quill.getFormat(index);
    super.handleEnter(collapsed, { ...context, format });
  }

  /** 표와 맞닿은 빈 줄을 지운다. 표 사이나 문서 끝의 줄은 커서를 둘 곳이라 남긴다. */
  private removeEmptyLine(index: number) {
    const { quill } = this;
    const [line] = quill.getLine(index);
    const isNeeded =
      index + 1 >= quill.getLength() ||
      (index > 0 && cellAt(quill, index - 1) && cellAt(quill, index + 1));
    if (!line || line.length() > 1 || isNeeded) return false;
    quill.deleteText(index, 1, 'user');
    return true;
  }
}
