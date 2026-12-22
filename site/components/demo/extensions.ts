// 문서의 "확장 만들기"에 나오는 예제를 실제로 쓰는 확장.
import type { Extension } from '@tt-editor/core';

declare module '@tt-editor/core' {
  interface CommandPayloads {
    highlight: [color: Color | null];
    align: [value: 'center' | 'right' | null];
  }
  interface CustomAttributes {
    highlight: Color;
    align: 'center' | 'right';
  }
}

type Color = 'yellow' | 'blue' | 'pink';

const TEXT = {
  en: {
    highlight: 'Highlighter',
    none: 'None',
    yellow: 'Yellow',
    blue: 'Blue',
    pink: 'Pink',
    center: 'Center',
  },
  ko: {
    highlight: '형광펜',
    none: '없음',
    yellow: '노랑',
    blue: '파랑',
    pink: '분홍',
    center: '가운데 정렬',
  },
};

const COLORS: Color[] = ['yellow', 'blue', 'pink'];

const highlight = (text: (typeof TEXT)['en']): Extension => ({
  formats: {
    highlight: {
      type: 'inline',
      tag: 'mark',
      parse: (value) => COLORS.find((color) => color === value),
      attributes: (color) => ({ class: `highlight-${color}` }),
    },
  },
  toolbar: [
    {
      name: 'highlight',
      label: text.highlight,
      icon: 'M4 21h16M7 14l8-9 4 4-9 8H7zM12 8.500l4 4',
      isActive(editor) {
        const { highlight } = editor.getActiveFormats();
        return Array.isArray(highlight) ? 'mixed' : highlight !== undefined;
      },
      isEnabled: (editor) => editor.canExecute('highlight', null),
      menu(editor) {
        const { highlight } = editor.getActiveFormats();
        return [null, ...COLORS].map((color) => ({
          label: text[color ?? 'none'],
          isChecked: highlight === (color ?? undefined),
          run: () => editor.execute('highlight', color),
        }));
      },
    },
  ],
});

const align = (text: (typeof TEXT)['en']): Extension => ({
  formats: {
    align: {
      type: 'block',
      parse: (value) =>
        value === 'center' || value === 'right' ? value : null,
      attributes: (value) => ({ style: { 'text-align': value } }),
      fromElement: (element) => element.style.textAlign,
    },
  },
  toolbar: [
    {
      name: 'center',
      label: text.center,
      icon: 'M4 5h16M7 10h10M4 15h16M7 20h10',
      isActive: (editor) => editor.getActiveFormats().align === 'center',
      isEnabled: (editor) => editor.canExecute('align', null),
      run: (editor) => {
        const isOn = editor.getActiveFormats().align === 'center';
        editor.execute('align', isOn ? null : 'center');
      },
    },
  ],
});

// 렌더링할 때마다 새로 만들지 않도록 언어마다 한 번만 만든다.
export const EXTENSIONS = {
  en: [highlight(TEXT.en), align(TEXT.en)],
  ko: [highlight(TEXT.ko), align(TEXT.ko)],
};
