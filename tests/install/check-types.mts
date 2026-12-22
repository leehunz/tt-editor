// 설치한 패키지의 타입을 `module: nodenext`, `skipLibCheck: false`로 확인한다.
// scripts/install-test.mjs가 설치한 앱으로 옮겨 실행한다.
import {
  createEditor,
  type EditorOptions,
  type Extension,
  type FontOption,
  type TTEditor as Editor,
} from '@tt-editor/core';
import { fromQuillDelta, parseDocument } from '@tt-editor/core/model';
import { renderHTML, renderText } from '@tt-editor/core/render';
import { TTEditor, type TTEditorProps } from '@tt-editor/react';

// 확장이 명령과 속성의 타입을 넓힐 수 있어야 한다.
declare module '@tt-editor/core' {
  interface CommandPayloads {
    highlight: [enabled?: boolean];
  }
  interface CustomAttributes {
    highlight: true;
  }
}
const highlight: Extension = {
  formats: {
    highlight: {
      type: 'inline',
      tag: 'mark',
      parse: (value) => (value === true ? value : null),
    },
  },
  toolbar: [
    {
      name: 'highlight',
      label: 'Highlight',
      icon: 'M4 21h16M7 14l8-9 4 4-9 8H7z',
      isActive: (editor) => !!editor.getActiveFormats().highlight,
      run: (editor) => editor.execute('highlight'),
    },
  ],
  shortcuts: {
    'Mod+Shift+H': (editor) => editor.execute('highlight'),
  },
};
// @ts-expect-error 선언한 값만 받는다.
export const wrong = (editor: Editor) => editor.execute('highlight', 'red');

const fonts: FontOption[] = [{ id: 'a', label: 'A', family: 'serif' }];
const options: EditorOptions = {
  preset: 'board',
  fonts,
  extensions: [highlight],
};
export const open = (element: HTMLElement): Editor =>
  createEditor(element, options);
export const props: TTEditorProps = { onChange: ({ revision }) => revision };
export { TTEditor };

const parsed = parseDocument({});
if (parsed.ok) {
  const html: string = renderHTML(parsed.document, {
    fonts,
    extensions: [highlight],
  });
  const text: string = renderText(parsed.document);
  console.log(html, text);
}
const imported = fromQuillDelta([], { lossy: true });
console.log(imported.issues[0]?.path);
