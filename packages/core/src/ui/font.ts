import type { ActiveFormats } from '../core/editor-types.js';
import { setSelectValue } from './dom.js';
import { openMenu } from './menu.js';
import type { UiHost } from './ui.js';

/** 글꼴 버튼에 지금 글꼴의 이름을 보여 준다. */
export function showFont(
  { fonts, messages }: UiHost,
  button: HTMLElement,
  { font: value }: ActiveFormats,
) {
  const current = Array.isArray(value)
    ? messages.fontMixed
    : // 목록에서 빠진 글꼴도 지정돼 있다는 것은 알 수 있게 ID를 보여 준다.
      (fonts.find(({ id }) => id === value)?.label ??
      (value ? String(value) : messages.fontDefault));
  setSelectValue(button, messages.font, current);
}

export function openFontMenu(host: UiHost, button: HTMLElement) {
  const { editor, fonts, messages } = host;
  const { font } = editor.getActiveFormats();
  const choose = (id: string | null) => () => editor.execute('font', id);
  openMenu(host, button, messages.font, [
    {
      label: messages.fontDefault,
      isChecked: font === undefined,
      run: choose(null),
    },
    ...fonts.map(({ id, label, family, group }) => ({
      group,
      label,
      style: { 'font-family': family },
      isChecked: font === id,
      run: choose(id),
    })),
  ]);
}
