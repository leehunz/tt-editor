import type { CommandName, CommandPayloads } from '../core/command-types.js';
import type { MenuItem } from '../core/extension.js';
import { createDialog } from './dialog.js';
import { openMenu } from './menu.js';
import type { Messages } from './messages.js';
import type { UiHost } from './ui.js';

/**
 * 마우스나 손가락으로 표 크기를 고르는 칸. 같은 값을 입력란에서도 정할 수 있으므로
 * 키보드와 스크린 리더에는 드러내지 않는다.
 */
function createSizePicker(
  rows: HTMLInputElement,
  columns: HTMLInputElement,
  onPick: () => void,
) {
  const picker = document.createElement('div');
  picker.className = 'tt-size-picker';
  picker.setAttribute('aria-hidden', 'true');
  const cells = Array.from({ length: 6 * 10 }, (_, i) => {
    const element = document.createElement('span');
    picker.append(element);
    return { element, row: Math.floor(i / 10) + 1, column: (i % 10) + 1 };
  });
  const update = () => {
    for (const { element, row, column } of cells) {
      const isInside =
        row <= Number(rows.value) && column <= Number(columns.value);
      element.classList.toggle('tt-picked', isInside);
    }
  };
  const pick = ({ target }: Event) => {
    const cell = cells.find(({ element }) => element === target);
    if (!cell) return false;
    rows.value = String(cell.row);
    columns.value = String(cell.column);
    update();
    return true;
  };
  // 훑어보기만 하고 벗어나면 입력해 둔 값으로 돌아간다.
  let typed = [rows.value, columns.value];
  picker.addEventListener('pointerenter', () => {
    typed = [rows.value, columns.value];
  });
  picker.addEventListener('pointerleave', () => {
    [rows.value, columns.value] = typed;
    update();
  });
  picker.addEventListener('pointermove', pick);
  picker.addEventListener('click', (event) => {
    if (pick(event)) onPick();
  });
  rows.addEventListener('input', update);
  columns.addEventListener('input', update);
  update();
  return picker;
}

function openInsertDialog(host: UiHost) {
  const { editor, messages } = host;
  const dialog = createDialog(host, messages.tableInsert);
  const rows = dialog.addField(messages.tableRows, '3');
  const columns = dialog.addField(messages.tableColumns, '3');
  rows.inputMode = 'numeric';
  columns.inputMode = 'numeric';
  const row = document.createElement('div');
  row.className = 'tt-field-row';
  row.append(rows.parentElement!, columns.parentElement!);
  const picker = createSizePicker(rows, columns, () => apply());
  dialog.add(picker, row);
  dialog.addAction(messages.cancel, () => dialog.close());
  const apply = () => {
    const size = [Number(rows.value), Number(columns.value)] as const;
    if (!editor.canExecute('insertTable', ...size)) {
      const isRowValid = editor.canExecute('insertTable', size[0], 1);
      dialog.showError(isRowValid ? columns : rows, messages.tableInvalid);
      return;
    }
    dialog.close(() => editor.execute('insertTable', ...size));
  };
  dialog.addAction(messages.apply, apply, true);
  dialog.open(rows);
}

const item =
  <K extends CommandName>(
    name: keyof Messages,
    command: K,
    ...payload: CommandPayloads[K]
  ) =>
  ({ editor, messages }: UiHost): MenuItem => ({
    label: messages[name],
    run: () => editor.execute(command, ...payload),
  });

const startGroup =
  (create: (host: UiHost) => MenuItem) =>
  (host: UiHost): MenuItem => ({ ...create(host), startsGroup: true });

const MENU = [
  item('rowAbove', 'insertRow', 'above'),
  item('rowBelow', 'insertRow', 'below'),
  item('columnBefore', 'insertColumn', 'before'),
  item('columnAfter', 'insertColumn', 'after'),
  startGroup(item('deleteRow', 'deleteRow')),
  item('deleteColumn', 'deleteColumn'),
  item('deleteTable', 'deleteTable'),
];

/** 표 안이면 행과 열을 고치는 메뉴를, 밖이면 표를 넣는 대화상자를 연다. */
export function editOrInsertTable(host: UiHost, button: HTMLElement) {
  if (host.editor.canExecute('deleteTable')) {
    const items = MENU.map((create) => create(host));
    openMenu(host, button, host.messages.table, items);
  } else {
    openInsertDialog(host);
  }
}
