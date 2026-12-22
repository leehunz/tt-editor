import type { CommandName, CommandPayloads } from '../core/command-types.js';
import type { ActiveFormats, TTEditor } from '../core/editor-types.js';
import type { ToolbarItem } from '../core/extension.js';
import { isApple, SHORTCUTS } from '../core/keyboard.js';
import type { FormatName } from '../model/types.js';
import { blockTypes, openBlockMenu, showBlockType } from './block.js';
import { createIconButton, createId, isDisabled, setDisabled } from './dom.js';
import { openFontMenu, showFont } from './font.js';
import type { IconName } from './icons.js';
import { editOrPickImage } from './image.js';
import { openLinkDialog } from './link-dialog.js';
import { openMenu } from './menu.js';
import type { Messages } from './messages.js';
import { editOrInsertTable } from './table.js';
import type { UiHost } from './ui.js';

type Popup = 'dialog' | 'menu';

interface Item {
  name: string;
  label(messages: Messages): string;
  /** 확장이 정한 아이콘. 없으면 `name`의 기본 아이콘을 쓴다. */
  icon?: string;
  /** 이 서식을 쓸 수 없는 편집기에서는 버튼을 만들지 않는다. */
  format?: FormatName;
  /** `format`만으로 정할 수 없을 때 버튼을 만들지 정한다. */
  isAvailable?(host: UiHost): boolean;
  /** 눌린 상태. 없으면 켜고 끄는 버튼이 아니다. */
  isActive?(editor: TTEditor, formats: ActiveFormats): boolean | 'mixed';
  /** 있으면 아이콘 앞에 지금 값을 글자로 보여 준다. */
  show?(host: UiHost, button: HTMLElement, formats: ActiveFormats): void;
  /** 누르면 열리는 것. */
  popup?: Popup | ((editor: TTEditor) => Popup);
  canRun(editor: TTEditor, host: UiHost): boolean;
  run(host: UiHost, isOn: boolean, button: HTMLElement): void;
}

type BuiltInName = IconName & keyof Messages;

const named = (name: BuiltInName) => ({
  name,
  label: (messages: Messages) => messages[name],
});

/** 선택한 곳 전체, 일부, 어디에도 없는 서식을 구별한다. */
const matching =
  (format: FormatName, matches: (value: unknown) => boolean) =>
  (_editor: TTEditor, formats: ActiveFormats) => {
    const value = formats[format];
    if (!Array.isArray(value)) return matches(value);
    return value.some(matches) && 'mixed';
  };

function command<K extends CommandName>(
  name: BuiltInName,
  id: K,
  payload: CommandPayloads[K],
  format?: FormatName,
): Item {
  return {
    ...named(name),
    format,
    canRun: (editor) => editor.canExecute(id, ...payload),
    run: ({ editor }) => editor.execute(id, ...payload),
  };
}

const toggle = (
  id: 'bold' | 'italic' | 'underline' | 'strike' | 'code',
): Item => ({
  ...command(id, id, [], id),
  isActive: matching(id, (value) => value === true),
});

/** 켜진 목록을 다시 누르면 일반 단락이 된다. */
const list = (value: 'bullet' | 'ordered'): Item => ({
  ...named(value),
  format: 'list',
  isActive: matching('list', (current) => current === value),
  canRun: (editor) => editor.canExecute('list', value),
  run: ({ editor }, isOn) => editor.execute('list', isOn ? null : value),
});

interface Group {
  /** 자리가 모자라면 큰 것부터 더보기로 옮긴다. 0은 늘 첫 줄에 남는다. */
  priority: number;
  items: Item[];
}

/** 화면에 놓이는 순서. */
const GROUPS: Group[] = [
  {
    priority: 4,
    items: [command('undo', 'undo', []), command('redo', 'redo', [])],
  },
  {
    priority: 1,
    items: [
      {
        ...named('block'),
        popup: 'menu',
        isAvailable: (host) => blockTypes(host).length > 0,
        show: showBlockType,
        canRun: (editor) => editor.canExecute('header', null),
        run: (host, _isOn, button) => openBlockMenu(host, button),
      },
    ],
  },
  {
    priority: 5,
    items: [
      {
        ...named('font'),
        format: 'font',
        popup: 'menu',
        isAvailable: ({ fonts }) => fonts.length > 0,
        show: showFont,
        canRun: (editor) => editor.canExecute('font', null),
        run: (host, _isOn, button) => openFontMenu(host, button),
      },
    ],
  },
  {
    priority: 0,
    items: [
      toggle('bold'),
      toggle('italic'),
      toggle('underline'),
      toggle('strike'),
    ],
  },
  {
    priority: 6,
    items: [toggle('code'), command('clearFormat', 'clearFormat', [])],
  },
  {
    priority: 2,
    items: [
      {
        ...named('link'),
        format: 'link',
        popup: 'dialog',
        isActive: matching('link', (value) => typeof value === 'string'),
        canRun: (editor) =>
          editor.canExecute('link', 'https://example.com', 'a'),
        run: openLinkDialog,
      },
      {
        ...named('image'),
        format: 'image',
        isActive: matching('image', (value) => value !== undefined),
        canRun: (editor, { canUpload }) =>
          editor.canExecute('updateImage', {}) ||
          (canUpload && editor.canExecute('insertImage', 'a')),
        run: editOrPickImage,
      },
      {
        ...named('table'),
        format: 'table',
        // 표 밖에서는 크기를 정하는 대화상자가, 안에서는 메뉴가 열린다.
        popup: (editor) =>
          editor.canExecute('deleteTable') ? 'menu' : 'dialog',
        isActive: matching('table', (value) => value === true),
        canRun: (editor) =>
          editor.canExecute('deleteTable') ||
          editor.canExecute('insertTable', 1, 1),
        run: (host, _isOn, button) => editOrInsertTable(host, button),
      },
    ],
  },
  {
    priority: 3,
    items: [
      list('bullet'),
      list('ordered'),
      command('outdent', 'outdent', [], 'indent'),
      command('indent', 'indent', [], 'indent'),
    ],
  },
];

/** 확장이 더한 도구. */
const customItem = (item: ToolbarItem): Item => ({
  name: item.name,
  icon: item.icon,
  label: () => item.label,
  popup: item.menu && 'menu',
  isActive: item.isActive && ((editor) => item.isActive!(editor)),
  canRun: (editor) => item.isEnabled?.(editor) ?? true,
  run(host, _isOn, button) {
    const { editor } = host;
    if (item.menu) openMenu(host, button, item.label, item.menu(editor));
    else item.run?.(editor, button);
  },
});

/** 기본 배치이거나 호스트가 정한 배치. 뒤 묶음일수록 먼저 더보기로 간다. */
function resolveGroups({ items, layout }: UiHost): Group[] {
  const custom = items.map(customItem);
  const all = new Map<string, Item>();
  for (const item of [...GROUPS.flatMap((group) => group.items), ...custom]) {
    if (all.has(item.name)) {
      throw new Error(`Toolbar item name is in use: ${item.name}`);
    }
    all.set(item.name, item);
  }
  if (!layout) return [...GROUPS, { priority: 3.5, items: custom }];
  return layout.map((names, priority) => ({
    priority,
    items: names.map((name) => {
      const item = all.get(name);
      if (!item) throw new Error(`Unknown toolbar item: ${name}`);
      return item;
    }),
  }));
}

export interface Toolbar {
  element: HTMLElement;
  /** 선택한 곳의 서식과 실행 가능 여부를 버튼에 반영한다. */
  update(): void;
  focus(): void;
  destroy(): void;
}

export function createToolbar(host: UiHost): Toolbar {
  const { editor, messages, isAllowed } = host;
  const element = document.createElement('div');
  element.className = 'tt-toolbar';
  element.setAttribute('role', 'toolbar');
  element.setAttribute('aria-label', messages.toolbar);
  const row = document.createElement('div');
  row.className = 'tt-toolbar-row';
  const panel = document.createElement('div');
  panel.className = 'tt-toolbar-row tt-toolbar-more';
  panel.id = createId('more');
  panel.hidden = true;
  element.append(row, panel);

  const entries: { item: Item; button: HTMLButtonElement }[] = [];
  const created = resolveGroups(host)
    .map(({ priority, items }) => {
      const group = document.createElement('div');
      group.className = 'tt-group';
      for (const item of items) {
        if (item.format && !isAllowed(item.format)) continue;
        if (item.isAvailable && !item.isAvailable(host)) continue;
        const button = createIconButton(
          item.name,
          item.label(messages),
          item.icon,
        );
        if (item.show) {
          const value = document.createElement('span');
          value.className = 'tt-select-value';
          button.classList.add('tt-select');
          button.prepend(value);
        }
        if (item.name in SHORTCUTS) {
          const key = SHORTCUTS[item.name as keyof typeof SHORTCUTS];
          const apple = isApple();
          button.title += apple ? ` (⌘${key})` : ` (Ctrl+${key})`;
          button.setAttribute(
            'aria-keyshortcuts',
            `${apple ? 'Meta' : 'Control'}+${key}`,
          );
        }
        button.addEventListener('click', () => {
          if (isDisabled(button)) return;
          // 한글은 마지막 글자가 늘 조합 중이므로 확정한 뒤의 상태로 실행한다.
          host.afterComposition(() => {
            const formats = editor.getActiveFormats();
            const isOn = item.isActive?.(editor, formats) === true;
            item.run(host, isOn, button);
          });
        });
        entries.push({ item, button });
        group.append(button);
      }
      return { group, priority };
    })
    .filter(({ group }) => group.childElementCount > 0);
  const groups = created.map(({ group }) => group);
  /** 더보기로 옮기는 순서. 가장 자주 쓰는 묶음은 옮기지 않는다. */
  const removable = [...created]
    .sort((a, b) => b.priority - a.priority)
    .slice(0, -1)
    .map(({ group }) => group);

  const more = createIconButton('more', messages.more);
  more.classList.add('tt-more');
  more.setAttribute('aria-controls', panel.id);
  const setExpanded = (isExpanded: boolean) => {
    panel.hidden = !isExpanded;
    more.setAttribute('aria-expanded', String(isExpanded));
  };
  setExpanded(false);
  more.addEventListener('click', () => setExpanded(!!panel.hidden));
  row.append(...groups, more);

  /** 한 줄에 들어가지 않으면 덜 쓰는 묶음부터 더보기로 옮긴다. */
  const layout = () => {
    const focused = document.activeElement;
    more.hidden = true;
    more.before(...groups);
    if (row.scrollWidth > row.clientWidth) {
      more.hidden = false;
      const moved = new Set<HTMLElement>();
      for (const group of removable) {
        moved.add(group);
        panel.append(...groups.filter((other) => moved.has(other)));
        if (row.scrollWidth <= row.clientWidth) break;
      }
    } else {
      setExpanded(false);
    }
    // 옮긴 버튼에 있던 포커스를 되돌린다.
    if (focused instanceof HTMLElement && element.contains(focused)) {
      focused.focus();
    }
    setCurrent(current);
  };

  // 도구 모음은 Tab으로 한 번만 멈추고 안에서는 화살표로 움직인다.
  const reachable = () =>
    [...element.querySelectorAll<HTMLButtonElement>('button')].filter(
      (button) => !button.hidden && !button.closest('[hidden]'),
    );
  // 실행 취소는 처음에 늘 꺼져 있으므로 그다음 도구에서 시작한다.
  let current: HTMLButtonElement =
    entries.find(({ item }) => !['undo', 'redo'].includes(item.name))?.button ??
    more;
  const setCurrent = (button: HTMLButtonElement) => {
    const buttons = reachable();
    // 더보기를 접어 사라진 버튼은 Tab으로 들어올 수 없다.
    current = buttons.includes(button) ? button : (buttons[0] ?? button);
    for (const other of element.querySelectorAll('button')) {
      other.tabIndex = other === current ? 0 : -1;
    }
  };
  setCurrent(current);
  element.addEventListener('focusin', (event) => {
    if (event.target instanceof HTMLButtonElement) setCurrent(event.target);
  });
  element.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation(); // 편집기를 담은 호스트의 모달까지 닫히지 않게 한다.
      editor.focus();
      return;
    }
    const buttons = reachable();
    const index = buttons.indexOf(current);
    const next = {
      ArrowRight: (index + 1) % buttons.length,
      ArrowLeft: (index - 1 + buttons.length) % buttons.length,
      Home: 0,
      End: buttons.length - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    buttons[next].focus();
  });

  let width = 0;
  const observer = new ResizeObserver(() => {
    if (row.clientWidth === width) return;
    width = row.clientWidth;
    if (width > 0) layout();
  });
  // 도구 모음 전체를 보면 더보기를 접을 때 자기 높이를 바꾸게 되어 브라우저가
  // 오류("ResizeObserver loop")를 낸다. 첫 줄은 폭만 바뀐다.
  observer.observe(row);

  return {
    element,
    update() {
      const formats = editor.getActiveFormats();
      for (const { item, button } of entries) {
        setDisabled(button, !item.canRun(editor, host));
        if (item.popup) {
          const { popup } = item;
          const kind = typeof popup === 'string' ? popup : popup(editor);
          button.setAttribute('aria-haspopup', kind);
        }
        if (item.isActive) {
          const isActive = item.isActive(editor, formats);
          button.setAttribute('aria-pressed', String(isActive));
        }
        item.show?.(host, button, formats);
      }
    },
    focus: () => current.focus(),
    destroy: () => observer.disconnect(),
  };
}
