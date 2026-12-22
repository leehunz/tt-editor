import type { MenuItem } from '../core/extension.js';
import { createId } from './dom.js';
import type { UiHost } from './ui.js';

function createGroup(name: string) {
  const group = document.createElement('div');
  group.className = 'tt-menu-section';
  group.setAttribute('role', 'group');
  const title = document.createElement('div');
  title.className = 'tt-menu-title';
  title.id = createId('group');
  title.textContent = name;
  group.setAttribute('aria-labelledby', title.id);
  group.append(title);
  return group;
}

/** 버튼 아래에 메뉴를 연다. 바깥을 누르거나 Esc를 누르면 브라우저가 닫는다. */
export function openMenu(
  { container }: UiHost,
  button: HTMLElement,
  label: string,
  items: MenuItem[],
) {
  const menu = document.createElement('div');
  menu.className = 'tt-menu';
  menu.popover = 'auto';
  menu.setAttribute('role', 'menu');
  menu.setAttribute('aria-label', label);
  const buttons = items.map((item) => {
    const element = document.createElement('button');
    element.type = 'button';
    if (item.isChecked === undefined) {
      element.setAttribute('role', 'menuitem');
    } else {
      element.setAttribute('role', 'menuitemradio');
      element.setAttribute('aria-checked', String(item.isChecked));
    }
    element.tabIndex = -1;
    element.textContent = item.label;
    for (const [name, value] of Object.entries(item.style ?? {})) {
      element.style.setProperty(name, value);
    }
    if (item.startsGroup) element.classList.add('tt-menu-group');
    element.addEventListener('click', () => {
      menu.hidePopover();
      item.run();
    });
    return element;
  });
  let parent = menu;
  items.forEach(({ group }, i) => {
    if (group !== items[i - 1]?.group) {
      parent = group ? createGroup(group) : menu;
      if (group) menu.append(parent);
    }
    parent.append(buttons[i]);
  });
  menu.addEventListener('keydown', (event) => {
    event.stopPropagation();
    if (event.key === 'Tab') {
      event.preventDefault();
      menu.hidePopover();
      return;
    }
    const index = buttons.indexOf(event.target as HTMLButtonElement);
    const next = {
      ArrowDown: (index + 1) % buttons.length,
      ArrowUp: (index - 1 + buttons.length) % buttons.length,
      Home: 0,
      End: buttons.length - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    buttons[next].focus();
  });
  menu.addEventListener('toggle', (event) => {
    if (event.newState !== 'closed') return;
    menu.remove();
    button.setAttribute('aria-expanded', 'false');
  });

  container.append(menu);
  menu.showPopover();
  // 화면 오른쪽이나 아래로 넘치지 않는 곳에 둔다.
  const { left, top, bottom } = button.getBoundingClientRect();
  const { clientWidth, clientHeight } = document.documentElement;
  const x = Math.min(left, clientWidth - menu.offsetWidth - 8);
  const height = menu.offsetHeight + 4;
  const isBelow = bottom + height <= clientHeight;
  const y = isBelow ? bottom + 4 : Math.max(0, top - height);
  menu.style.left = `${Math.max(8, x)}px`;
  menu.style.top = `${y}px`;
  button.setAttribute('aria-expanded', 'true');
  (buttons[items.findIndex((item) => item.isChecked)] ?? buttons[0])?.focus();
}
