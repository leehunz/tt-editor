import type { InsertOp, TableCell } from './types.js';

interface TrackedTable {
  /** 바꾼 뒤의 ID. */
  id: string;
  /** 첫 셀의 위치. */
  path: string;
  /** 셀 줄바꿈이 담긴 op. 빈 셀이 이어지면 같은 op가 여러 번 들어온다. */
  cells: Set<InsertOp>;
  rowCounts: number[];
  row: { original: string; id: string };
  rowIds: Set<string>;
}

const unusedId = (used: Set<string>, prefix: string) => {
  let number = used.size + 1;
  while (used.has(`${prefix}${number}`)) number += 1;
  return `${prefix}${number}`;
};

/**
 * 줄을 차례로 받아 표의 묶음을 확인한다. 떨어져 있는 표나 행이 같은 ID를 쓰면 뒤쪽을
 * 새 ID로 바꾼다. 그대로 두면 사이의 줄을 지웠을 때 둘이 하나로 합쳐진다.
 */
export class TableTracker {
  private tables: TrackedTable[] = [];
  private tableIds = new Set<string>();
  private current: (TrackedTable & { original: string }) | null = null;

  /** 마지막 줄이 표의 셀이다. */
  get isOpen() {
    return this.current !== null;
  }

  /** 다음 줄의 셀 속성을 돌려준다. 셀이 아니면 표가 끝난다. */
  nextLine(cell: TableCell | undefined, path: string): TableCell | undefined {
    if (!cell) {
      this.current = null;
      return undefined;
    }
    if (this.current?.original !== cell.id) {
      const id = this.tableIds.has(cell.id)
        ? unusedId(this.tableIds, 't')
        : cell.id;
      this.tableIds.add(id);
      this.current = {
        original: cell.id,
        id,
        path: `${path}.attributes.table`,
        cells: new Set(),
        rowCounts: [],
        row: { original: '', id: '' },
        rowIds: new Set(),
      };
      this.tables.push(this.current);
    }
    const { row, rowIds, rowCounts, id } = this.current;
    if (row.original !== cell.row) {
      row.original = cell.row;
      row.id = rowIds.has(cell.row) ? unusedId(rowIds, 'r') : cell.row;
      rowIds.add(row.id);
      rowCounts.push(0);
    }
    rowCounts[rowCounts.length - 1] += 1;
    return { id, row: row.id };
  }

  addCell(op: InsertOp) {
    this.current?.cells.add(op);
  }

  /** 행마다 셀 수가 다른 표를 돌려준다. */
  finish() {
    return this.tables.filter(({ rowCounts }) =>
      rowCounts.some((count) => count !== rowCounts[0]),
    );
  }
}
