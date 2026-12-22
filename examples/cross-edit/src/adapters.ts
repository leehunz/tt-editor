// 어댑터의 속성·이벤트 계약을 확인하는 화면. tests/e2e/adapters.spec.ts가 조작한다.
import type { TTDocument, TTEditor as Editor } from '@tt-editor/core';
import '@tt-editor/core/style.css';
import { TTEditor as ReactEditor } from '@tt-editor/react';
import { TTEditor as VueEditor } from '@tt-editor/vue';
import {
  createElement,
  StrictMode,
  Suspense,
  useEffect,
  useRef,
  useState,
} from 'react';
import { createRoot } from 'react-dom/client';
import { createApp, h, nextTick, ref, shallowRef } from 'vue';

const doc = (text: string): TTDocument => ({
  format: 'tt-delta',
  version: 1,
  ops: [{ insert: `${text}\n` }],
});

const log = {
  reactRefInEffect: [] as boolean[],
  submits: [] as string[],
  files: [] as string[],
  vueUpdates: 0,
  vueChanges: [] as string[],
};

interface ReactState {
  readOnly?: boolean;
  shown?: boolean;
  /** 옆의 컴포넌트가 데이터를 기다려 편집기까지 잠시 숨는다. */
  suspended?: boolean;
}

let setReactState: (state: ReactState) => void;
let reactEditor: () => Editor | null;
const never = new Promise(() => {});

function Sibling({ suspended }: { suspended: boolean }) {
  if (suspended) throw never;
  return null;
}
let finishSubmit: (value?: unknown) => void = () => {};

function App() {
  const editorRef = useRef<Editor>(null);
  const [state, setState] = useState({
    readOnly: false,
    shown: true,
    suspended: false,
  });
  reactEditor = () => editorRef.current;
  setReactState = (next) => setState((old) => ({ ...old, ...next }));
  useEffect(() => {
    log.reactRefInEffect.push(editorRef.current !== null);
  }, []);
  const editor = state.shown
    ? createElement(ReactEditor, {
        ref: editorRef,
        initialDocument: doc('리액트'),
        readOnly: state.readOnly,
        ariaLabel: 'React',
        preset: 'chat',
        locale: 'en',
        messages: { send: 'Go' },
        onSubmit: (_event, editor) => {
          log.submits.push(`React ${state.readOnly} ${editor.getText()}`);
          return new Promise((resolve) => (finishSubmit = resolve));
        },
        onFiles: (files, editor) =>
          log.files.push(`${editor.getText()} ${files[0].name}`),
      })
    : null;
  return createElement(
    Suspense,
    { fallback: '기다리는 중' },
    editor,
    createElement(Sibling, { suspended: state.suspended }),
  );
}
createRoot(document.querySelector('#react')!).render(
  createElement(StrictMode, null, createElement(App)),
);

const model = shallowRef(doc('뷰'));
const readOnly = ref(false);
const shown = ref(true);
const vueEditor = shallowRef<InstanceType<typeof VueEditor>>();
createApp(() =>
  shown.value
    ? h(VueEditor, {
        ref: vueEditor,
        modelValue: model.value,
        'onUpdate:modelValue': (value: TTDocument) => {
          log.vueUpdates += 1;
          model.value = value;
        },
        onChange: (event) => log.vueChanges.push(event.source),
        readOnly: readOnly.value,
        ariaLabel: 'Vue',
        preset: 'chat',
        locale: 'en',
        messages: { send: 'Go' },
        onSubmit: (_event, editor) => {
          log.submits.push(`Vue ${readOnly.value} ${editor.getText()}`);
          return new Promise((resolve) => (finishSubmit = resolve));
        },
        onFiles: (files, editor) =>
          log.files.push(`${editor.getText()} ${files[0].name}`),
      })
    : null,
).mount('#vue');

const controls = {
  log,
  doc,
  model,
  nextTick,
  reactEditor: () => reactEditor(),
  vueEditor: () => vueEditor.value!.editor!,
  finishSubmit: () => finishSubmit(),
  setReact: (state: ReactState) => setReactState(state),
  setVue(state: { readOnly?: boolean; shown?: boolean; text?: string }) {
    if (state.readOnly !== undefined) readOnly.value = state.readOnly;
    if (state.shown !== undefined) shown.value = state.shown;
    if (state.text !== undefined) model.value = doc(state.text);
  },
};

declare global {
  interface Window {
    controls: typeof controls;
  }
}
window.controls = controls;
document.documentElement.dataset.ready = 'true';
