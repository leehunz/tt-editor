import {
  type ChangeEvent,
  type ConflictEvent,
  createEditor,
  DocumentError,
  type EditorOptions,
  type Extension,
  type FontOption,
  type FormatName,
  type ImageUrl,
  type Locale,
  type Messages,
  type PresetName,
  type SubmitRequestEvent,
  type ToolbarName,
  type TTDocument,
  type TTEditor as Editor,
  type UploadImage,
} from '@tt-editor/core';
import {
  defineComponent,
  getCurrentInstance,
  h,
  onBeforeUnmount,
  onMounted,
  type PropType,
  shallowRef,
  toRaw,
  watch,
} from 'vue';

export const TTEditor = defineComponent({
  name: 'TTEditor',
  props: {
    /**
     * The document to open. Read once, on mount. Replace it later with `setDocument()` on
     * the exposed `editor`, or change `key` to switch to another post.
     */
    initialDocument: Object as PropType<TTDocument>,
    /**
     * Optional v-model. It reads the whole document on every change, so use `change` and
     * `getDocument()` for long posts.
     */
    modelValue: Object as PropType<TTDocument>,
    readOnly: Boolean,
    preset: String as PropType<PresetName>,
    formats: Array as PropType<readonly FormatName[]>,
    /** Added features. Read once, on mount. */
    extensions: Array as PropType<readonly Extension[]>,
    /** Toolbar layout as groups of item names. */
    toolbar: Array as PropType<readonly (readonly ToolbarName[])[]>,
    /** Fonts to choose from. Without it there is no font list. */
    fonts: Array as PropType<readonly FontOption[]>,
    locale: String as PropType<Locale>,
    messages: Object as PropType<Partial<Messages>>,
    placeholder: String,
    ariaLabel: String,
    /** Stores an image and returns its asset ID. */
    upload: Function as PropType<UploadImage>,
    /** Turns an asset ID into an image URL. */
    imageUrl: Function as PropType<ImageUrl>,
    // `emit()`은 처리 함수의 반환값을 버리므로 이벤트가 아니라 prop으로 받는다.
    /**
     * The user asked to send in chat (`@submit`). If it returns a promise, further requests
     * are ignored until it settles. Clear the content with `setDocument()` after sending
     * succeeds.
     */
    onSubmit: Function as PropType<
      (event: SubmitRequestEvent, editor: Editor) => unknown
    >,
  },
  emits: {
    change: (_event: ChangeEvent, _editor: Editor) => true,
    conflict: (_event: ConflictEvent, _editor: Editor) => true,
    /** Files that were not put in the document. Handle them in your attachment area. */
    files: (_files: File[], _editor: Editor) => true,
    /** A document could not be opened. If it was the first one, no editor is created. */
    error: (_error: DocumentError) => true,
    'update:modelValue': (_document: TTDocument) => true,
  },
  // 템플릿 ref로는 `editor`만 보이게 한다.
  expose: ['editor'],
  setup(props, { emit }) {
    const host = shallowRef<HTMLElement>();
    const editorRef = shallowRef<Editor | null>(null);
    const instance = getCurrentInstance();
    /** 선택 기능인 이벤트를 부모가 듣고 있는지 확인할 때 쓴다. */
    const vnodeProps = (): Record<string, unknown> =>
      instance?.vnode.props ?? {};
    /** v-model로 내보낸 값이 되돌아왔을 때 다시 적용하지 않기 위해 기억한다. */
    let lastModel = toRaw(props.modelValue);
    /** 부모가 바꾼 값을 적용하는 중이다. 이 변경은 되돌려 보내지 않는다. */
    let isApplying = false;

    const reportError = (error: unknown) => {
      if (!(error instanceof DocumentError) || !vnodeProps().onError) {
        throw error;
      }
      emit('error', error);
    };

    onMounted(() => {
      const { upload, imageUrl } = props;
      // 옵션이 늘면 여기서 빠뜨린 것을 타입 검사가 알려 준다.
      const options: Required<{ [K in keyof EditorOptions]: unknown }> &
        EditorOptions = {
        document: toRaw(props.modelValue ?? props.initialDocument),
        preset: props.preset,
        formats: props.formats,
        extensions: toRaw(props.extensions),
        toolbar: props.toolbar,
        fonts: props.fonts,
        locale: props.locale,
        messages: props.messages,
        placeholder: props.placeholder,
        ariaLabel: props.ariaLabel,
        // 있고 없음은 처음에 정해지지만 부르는 함수는 늘 최신 것이다.
        upload:
          upload && ((file, signal) => (props.upload ?? upload)(file, signal)),
        imageUrl:
          imageUrl && ((assetId) => (props.imageUrl ?? imageUrl)(assetId)),
        readOnly: props.readOnly,
      };
      let editor: Editor;
      try {
        editor = createEditor(host.value!, options);
      } catch (error) {
        reportError(error);
        return;
      }
      editorRef.value = editor;
      editor.on('change', (event) => {
        emit('change', event, editor);
        if (vnodeProps()['onUpdate:modelValue'] && !isApplying) {
          lastModel = editor.getDocument();
          emit('update:modelValue', lastModel);
        }
      });
      editor.on('conflict', (event) => emit('conflict', event, editor));
      editor.on('submit', (event) => props.onSubmit?.(event, editor));
      editor.on('files', (files) => emit('files', files, editor));
    });

    onBeforeUnmount(() => {
      editorRef.value?.destroy();
      editorRef.value = null;
    });

    watch(
      () => props.readOnly,
      (readOnly) => editorRef.value?.setReadOnly(readOnly),
    );

    watch(
      () => props.modelValue,
      (value) => {
        const model = toRaw(value);
        if (!model || model === lastModel || !editorRef.value) return;
        lastModel = model;
        isApplying = true;
        const result = editorRef.value.setDocument(model);
        isApplying = false;
        if (result.status === 'invalid') {
          reportError(new DocumentError(result.issues, model));
        }
      },
    );

    return { host, editor: editorRef };
  },
  render() {
    // 자식을 렌더링하지 않으므로 Vue가 편집 DOM을 건드리지 않는다.
    return h('div', { ref: 'host' });
  },
});
