import type { ActiveFormats, TTEditor } from '../core/editor-types.js';
import type { MenuItem } from '../core/extension.js';
import { setSelectValue } from './dom.js';
import { openMenu } from './menu.js';
import type { Messages } from './messages.js';
import type { UiHost } from './ui.js';

interface BlockType {
  name: keyof Messages;
  format: 'header' | 'blockquote' | 'code-block';
  value: unknown;
  run(editor: TTEditor): boolean;
  /** 메뉴에서 미리 보여 줄 모양. */
  style?: MenuItem['style'];
}

const heading = (level: 1 | 2 | 3, fontSize: string): BlockType => ({
  name: `header${level}`,
  format: 'header',
  value: level,
  run: (editor) => editor.execute('header', level),
  style: { 'font-size': fontSize, 'font-weight': '700' },
});

const CHOICES: BlockType[] = [
  heading(1, '1.4em'),
  heading(2, '1.2em'),
  heading(3, '1.05em'),
  {
    name: 'blockquote',
    format: 'blockquote',
    value: true,
    run: (editor) => editor.execute('blockquote', true),
  },
  {
    name: 'codeBlock',
    format: 'code-block',
    value: true,
    run: (editor) => editor.execute('codeBlock', true),
    style: {
      'font-family':
        'ui-monospace, Consolas, Menlo, "Malgun Gothic", monospace',
    },
  },
];

/** 편집기에서 쓸 수 있는 문단 종류. 비어 있으면 고를 것이 없다. */
export const blockTypes = ({ isAllowed }: UiHost) =>
  CHOICES.filter(({ format }) => isAllowed(format));

/** 지금 문단 종류의 이름. 여러 종류가 섞여 있으면 `null`. */
function currentName(formats: ActiveFormats): keyof Messages | null {
  const names = ['header', 'blockquote', 'code-block'] as const;
  if (names.some((name) => Array.isArray(formats[name]))) return null;
  const current = CHOICES.find(
    ({ format, value }) => formats[format] === value,
  );
  return current?.name ?? 'paragraph';
}

export function showBlockType(
  { messages }: UiHost,
  button: HTMLElement,
  formats: ActiveFormats,
) {
  const name = currentName(formats);
  setSelectValue(button, messages.block, messages[name ?? 'blockMixed']);
}

export function openBlockMenu(host: UiHost, button: HTMLElement) {
  const { editor, messages } = host;
  const current = currentName(editor.getActiveFormats());
  openMenu(host, button, messages.block, [
    {
      label: messages.paragraph,
      isChecked: current === 'paragraph',
      run: () => editor.execute('header', null),
    },
    ...blockTypes(host).map(({ name, run, style }) => ({
      label: messages[name],
      isChecked: current === name,
      style,
      run: () => run(editor),
    })),
  ]);
}
