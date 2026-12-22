'use client';

import {
  type ChangeEvent,
  type ConflictEvent,
  createEditor,
  DocumentError,
  type EditorOptions,
  type SubmitRequestEvent,
  type TTDocument,
  type TTEditor as Editor,
} from '@tt-editor/core';
import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
} from 'react';

export interface TTEditorProps extends Omit<EditorOptions, 'document'> {
  /**
   * The document to open. Read once, on mount. Replace it later with `setDocument()` on
   * the ref, or change `key` to switch to another post.
   */
  initialDocument?: TTDocument;
  onChange?: (event: ChangeEvent, editor: Editor) => void;
  onConflict?: (event: ConflictEvent, editor: Editor) => void;
  /**
   * The user asked to send in chat. If it returns a promise, further requests are ignored
   * until it settles. Clear the content with `setDocument()` after sending succeeds.
   */
  onSubmit?: (event: SubmitRequestEvent, editor: Editor) => unknown;
  /** Files that were not put in the document. Handle them in your attachment area. */
  onFiles?: (files: File[], editor: Editor) => void;
  /**
   * `initialDocument` could not be opened. No editor is created and the ref stays `null`,
   * so the original cannot be overwritten. Without this prop the error is thrown.
   */
  onError?: (error: DocumentError) => void;
  className?: string;
  id?: string;
}

// 서버 렌더링에서 useLayoutEffect 경고를 피한다(React 18).
const useClientLayoutEffect =
  typeof document === 'undefined' ? useEffect : useLayoutEffect;

export const TTEditor = forwardRef<Editor | null, TTEditorProps>(
  function TTEditor(props, ref) {
    const { readOnly = false, className, id } = props;
    const hostRef = useRef<HTMLDivElement>(null);
    const editorRef = useRef<Editor | null>(null);
    // 콜백이 바뀔 때마다 편집기를 다시 만들지 않도록 최신 props만 참조한다.
    const latest = useRef(props);
    // Suspense나 Activity가 화면을 숨기면 React가 정리 함수를 부른다. 다시 보일 때 쓰던
    // 글에서 이어지게 한다.
    const draft = useRef<TTDocument>(undefined);

    useClientLayoutEffect(() => {
      latest.current = props;
    });

    // 부모의 effect에서 ref를 쓸 수 있도록 layout 단계에서 만든다. Strict Mode의
    // 재마운트에서는 정리 함수가 먼저 실행되므로 구독이 겹치지 않는다.
    useClientLayoutEffect(() => {
      const {
        initialDocument,
        onChange,
        onConflict,
        onSubmit,
        onFiles,
        onError,
        className,
        id,
        upload,
        imageUrl,
        ...options
      } = latest.current;
      let editor: Editor;
      try {
        editor = createEditor(hostRef.current!, {
          ...options,
          document: draft.current ?? initialDocument,
          // 있고 없음은 처음에 정해지지만 부르는 함수는 늘 최신 것이다.
          upload:
            upload &&
            ((file, signal) => (latest.current.upload ?? upload)(file, signal)),
          imageUrl:
            imageUrl &&
            ((assetId) => (latest.current.imageUrl ?? imageUrl)(assetId)),
        });
      } catch (error) {
        if (!(error instanceof DocumentError) || !latest.current.onError) {
          throw error;
        }
        latest.current.onError(error);
        return undefined;
      }
      editorRef.current = editor;
      editor.on('change', (event) => latest.current.onChange?.(event, editor));
      editor.on('conflict', (event) =>
        latest.current.onConflict?.(event, editor),
      );
      editor.on('submit', (event) => latest.current.onSubmit?.(event, editor));
      editor.on('files', (files) => latest.current.onFiles?.(files, editor));
      return () => {
        editorRef.current = null;
        draft.current = editor.getDocument();
        editor.destroy();
      };
    }, []);

    useImperativeHandle<Editor | null, Editor | null>(
      ref,
      () => editorRef.current,
      [],
    );

    useClientLayoutEffect(() => {
      editorRef.current?.setReadOnly(readOnly);
    }, [readOnly]);

    // 자식을 렌더링하지 않으므로 React가 편집 DOM을 건드리지 않는다.
    return <div ref={hostRef} className={className} id={id} />;
  },
);
