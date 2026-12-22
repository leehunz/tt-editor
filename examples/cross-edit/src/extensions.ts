// 확장 API의 사용 예. 테스트와 소개 사이트의 문서도 이 파일과 같은 방식을 쓴다.
import type { Extension, TTEditor } from '@tt-editor/core';

const COLORS = ['yellow', 'green', 'pink'] as const;
const ALIGNMENTS = ['left', 'center', 'right'] as const;

export type HighlightColor = (typeof COLORS)[number];
export type Alignment = Exclude<(typeof ALIGNMENTS)[number], 'left'>;
export interface Person {
  id: string;
  name: string;
}

declare module '@tt-editor/core' {
  interface CommandPayloads {
    highlight: [color: HighlightColor | null];
    align: [alignment: Alignment | null];
    mention: [person: Person];
  }
  interface CustomAttributes {
    highlight: HighlightColor;
    align: Alignment;
  }
}

const oneOf = <T extends string>(values: readonly T[], value: unknown) =>
  values.find((item) => item === value);

/** 글자 서식: 색을 고르는 형광펜. */
export const highlight: Extension = {
  formats: {
    highlight: {
      type: 'inline',
      tag: 'mark',
      parse: (value) => oneOf(COLORS, value),
      attributes: (color) => ({ class: `hl-${color}` }),
      fromElement: (element) => element.tagName === 'MARK' && 'yellow',
    },
  },
  toolbar: [
    {
      name: 'highlight',
      label: 'Highlight',
      icon: 'M4 20h16M7 15l8-8 3 3-8 8H7z',
      isActive: (editor) => {
        const value = editor.getActiveFormats().highlight;
        return Array.isArray(value) ? 'mixed' : value !== undefined;
      },
      isEnabled: (editor) => editor.canExecute('highlight', null),
      menu: (editor) => {
        const current = editor.getActiveFormats().highlight;
        return [
          {
            label: 'None',
            isChecked: current === undefined,
            run: () => editor.execute('highlight', null),
          },
          ...COLORS.map((color) => ({
            label: color,
            isChecked: current === color,
            run: () => editor.execute('highlight', color),
          })),
        ];
      },
    },
  ],
  shortcuts: {
    'Mod+Shift+H': (editor) => editor.execute('highlight', 'yellow'),
  },
};

/** 단락 서식: 정렬. 왼쪽은 기본값이므로 저장하지 않는다. */
export const align: Extension = {
  formats: {
    align: {
      type: 'block',
      parse: (value) => (value === 'left' ? null : oneOf(ALIGNMENTS, value)),
      attributes: (value) => ({ style: { 'text-align': value } }),
      fromElement: (element) => element.style.textAlign,
    },
  },
};

const parsePerson = (value: unknown): Person | null => {
  const { id, name } = (value ?? {}) as Partial<Person>;
  return typeof id === 'string' && typeof name === 'string'
    ? { id, name }
    : null;
};

/** 커서 바로 앞의 `@이름`. */
function readQuery(editor: TTEditor) {
  const { index, length } = editor.getSelection();
  if (length > 0) return null;
  const start = Math.max(0, index - 20);
  const before = editor
    .getContents({ index: start, length: index - start })
    .map(({ insert }) => (typeof insert === 'string' ? insert : ' '))
    .join('');
  const query = /(?:^|\s)@(\S*)$/.exec(before)?.[1];
  return query === undefined
    ? null
    : { text: query, index: index - query.length - 1 };
}

/** 삽입 요소: `@`를 치면 사람을 골라 넣는 멘션. */
export const mention = (people: readonly Person[]): Extension => ({
  formats: {
    mention: {
      type: 'embed',
      parse: parsePerson,
      render: ({ id, name }: Person) => ({
        tag: 'span',
        attributes: { class: 'mention', 'data-user': id },
        text: `@${name}`,
      }),
    },
  },
  setup(editor) {
    const popup = document.createElement('div');
    popup.className = 'mention-popup';
    popup.hidden = true;
    document.body.append(popup);

    const find = () => {
      const query = readQuery(editor);
      const person =
        query && people.find(({ name }) => name.startsWith(query.text));
      return person ? { query, person } : null;
    };
    const unsubscribe = [
      editor.on('statechange', () => {
        const found = find();
        popup.hidden = !found;
        if (!found) return;
        popup.textContent = found.person.name;
        const { index } = found.query;
        const bounds = editor.getBounds({ index, length: 1 });
        popup.style.left = `${bounds?.left ?? 0}px`;
        popup.style.top = `${bounds?.bottom ?? 0}px`;
      }),
      editor.on('keydown', (event) => {
        const found = event.key === 'Enter' && find();
        if (!found) return false;
        const { query, person } = found;
        return editor.applyDelta({
          ops: [
            ...(query.index > 0 ? [{ retain: query.index }] : []),
            { delete: query.text.length + 1 },
            { insert: { mention: { ...person } } },
            { insert: ' ' },
          ],
        });
      }),
    ];
    return () => {
      unsubscribe.forEach((off) => off());
      popup.remove();
    };
  },
});

export const extensions = [
  highlight,
  align,
  mention([
    { id: 'u1', name: '김하나' },
    { id: 'u2', name: '이두리' },
  ]),
];
