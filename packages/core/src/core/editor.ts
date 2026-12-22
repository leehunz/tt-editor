import Delta, { type Op } from 'quill-delta';
import {
  createEmptyDocument,
  documentFromOps,
  parseDocument,
} from '../model/document.js';
import { normalizeOps } from '../model/normalize.js';
import { type Schema, schemaOf } from '../model/schema.js';
import {
  type ChangeDelta,
  DocumentError,
  type FontOption,
  type FormatName,
  type InsertOp,
  type TTDocument,
} from '../model/types.js';
import { type ImageUrl, renderHTML, renderText } from '../render/render.js';
import { createId } from '../ui/dom.js';
import { resolveMessages } from '../ui/messages.js';
import { PRESET_FORMATS } from '../ui/preset.js';
import { createUi, type EditorUi } from '../ui/ui.js';
import type { CommandName, CommandPayloads } from './command-types.js';
import {
  canInsertEmbed,
  type Command,
  commands,
  formatCommands,
} from './commands.js';
import type {
  ActiveFormats,
  ChangeSource,
  EditorEvents,
  EditorOptions,
  SetDocumentOptions,
  SetDocumentResult,
  TextRange,
  TTEditor,
} from './editor-types.js';
import { createEngine, type Engine } from './engine.js';
import type { Extension } from './extension.js';
import { checkFonts } from './fonts.js';
import { Images } from './images.js';
import { listenKeyboard, matchShortcut } from './keyboard.js';
import { activeFormats, currentRange } from './selection.js';

type Handlers = {
  [K in keyof EditorEvents]: Set<(event: EditorEvents[K]) => unknown>;
};

const mounted = new WeakSet<HTMLElement>();

/** 호스트나 확장의 함수가 던진 오류를 페이지에 알리고 편집기는 계속 동작한다. */
function guard<T>(run: () => T): T | undefined {
  try {
    return run();
  } catch (error) {
    reportError(error);
    return undefined;
  }
}

class Editor implements TTEditor {
  private engine: Engine;
  private host: HTMLElement;
  private container: HTMLElement;
  private formats?: readonly FormatName[];
  private images: Images;
  private imageUrl?: ImageUrl;
  private fonts: readonly FontOption[];
  private handlers: Handlers = {
    change: new Set(),
    conflict: new Set(),
    submit: new Set(),
    files: new Set(),
    keydown: new Set(),
    statechange: new Set(),
  };
  private extensions: readonly Extension[];
  private schema: Schema;
  private commands: ReadonlyMap<string, Command<any[]>>;
  /** 확장의 `setup()`이 돌려준 정리 함수. */
  private cleanups: (() => void)[] = [];
  private ui: EditorUi | null = null;
  private pendingSubmits = 0;
  private isStateQueued = false;
  private revision = 0;
  private isLoading = false;
  private isDestroyed = false;
  /** 조합을 시작한 자리. 엔진의 선택은 문서에 아직 없는 글자까지 센다. */
  private composingAt = 0;
  /** `destroy()`한 뒤에도 읽을 수 있게 남긴 마지막 문서. */
  private finalDocument: TTDocument | null = null;
  /** 조합을 확정한 뒤에 실행할 일. */
  private pendingActions: (() => void)[] = [];
  private composedCaret: ReturnType<Engine['selection']['getNativeRange']> =
    null;
  private pendingLoad: {
    document: TTDocument;
    expectedRevision: number;
  } | null = null;

  constructor(host: HTMLElement, options: EditorOptions) {
    this.host = host;
    this.formats = options.formats;
    this.imageUrl = options.imageUrl;
    this.fonts = options.fonts ?? [];
    this.extensions = options.extensions ?? [];
    this.schema = schemaOf(options.extensions);
    this.commands = collectCommands(this, this.extensions, this.schema);
    this.container = host.ownerDocument.createElement('div');
    this.container.classList.add('tt-editor');
    const body = host.ownerDocument.createElement('div');
    body.classList.add('tt-body');
    this.container.append(body);
    host.append(this.container);
    mounted.add(host);

    const isChat = options.preset === 'chat';
    this.engine = createEngine(body, {
      ...options,
      schema: this.schema,
      breakOnShiftEnter: isChat,
      confirmLoss: options.preset ? () => this.ui!.confirmLoss() : undefined,
      onFiles: this.receiveFiles,
    });
    this.images = new Images(this.engine, {
      upload: options.upload,
      imageUrl: options.imageUrl,
      onStatus: this.queueStateChange,
      onUploaded: (index, op) => {
        // 길이가 0인 retain은 compose()가 끝까지로 읽으므로 Delta가 빼게 한다.
        const { ops } = new Delta().retain(index).push(op);
        this.emitChange('user', { ops: ops as ChangeDelta['ops'] });
      },
    });
    const { root } = this.engine;
    root.setAttribute('role', 'textbox');
    root.setAttribute('aria-multiline', 'true');
    if (options.ariaLabel) root.setAttribute('aria-label', options.ariaLabel);
    const messages = resolveMessages(options.locale, options.messages);
    this.describe(
      options.preset
        ? [messages.toolbarHint, messages.leaveHint]
        : [messages.leaveHint],
    );
    if (options.preset) {
      if (isChat) root.setAttribute('enterkeyhint', 'send');
      this.ui = createUi(options.preset, body, {
        editor: this,
        container: this.container,
        messages,
        fonts: this.fonts,
        items: this.extensions.flatMap(({ toolbar = [] }) => toolbar),
        layout: options.toolbar,
        isAllowed: this.isAllowed,
        canUpload: this.images.canUpload,
        isSubmitting: () => this.pendingSubmits > 0,
        afterComposition: this.afterComposition,
        saveSelection: this.saveSelection,
      });
    }
    listenKeyboard(body, {
      run: (action) => this.execute(action),
      openLink: this.ui?.openLink,
      focusToolbar: this.ui?.focusToolbar,
      submit: isChat ? () => this.submit() : undefined,
      extension: this.createKeyHandler(),
    });
    this.setReadOnly(options.readOnly ?? false);
    if (options.document) this.load(options.document);
    this.ui?.update();

    this.engine.on('text-change', this.handleTextChange);
    this.engine.on('editor-change', this.queueStateChange);
    this.engine.on('composition-before-start', () => {
      // 엔진은 조합이 끝나야 빈 문서 여부를 갱신해서 안내 문구와 글자가 겹친다.
      root.classList.remove('ql-blank');
      this.composingAt = currentRange(this.engine).index;
    });
    this.engine.on('composition-before-end', () => {
      // 포커스를 뺀 채 조합을 확정하면 엔진이 DOM을 정리하면서 캐럿을 잃는다.
      this.composedCaret = this.engine.selection.getNativeRange();
    });
    this.engine.on('composition-end', () => {
      root.classList.toggle('ql-blank', this.engine.editor.isBlank());
      // 엔진이 조합 뒤 커서를 1ms 타이머로 되돌리므로 그다음에 실행한다.
      setTimeout(this.flushPending, 1);
    });
  }

  /** 편집기를 다 만든 뒤에 불러야 확장이 모든 기능을 쓸 수 있다. */
  setUpExtensions() {
    for (const { setup } of this.extensions) {
      const cleanup = setup?.(this);
      if (cleanup) this.cleanups.push(cleanup);
    }
  }

  getDocument() {
    if (this.finalDocument) return structuredClone(this.finalDocument);
    this.sync();
    return documentFromOps(this.readOps());
  }

  setDocument(
    input: TTDocument,
    { expectedRevision }: SetDocumentOptions = {},
  ): SetDocumentResult {
    if (this.isDestroyed) return { status: 'destroyed' };
    this.sync();
    const parsed = parseDocument(input, {
      formats: this.formats,
      extensions: this.extensions,
    });
    if (!parsed.ok) return { status: 'invalid', issues: parsed.issues };
    if (expectedRevision !== undefined && expectedRevision !== this.revision) {
      return { status: 'conflict', revision: this.revision };
    }
    if (this.engine.composition.isComposing) {
      // 조합 중에 DOM을 바꾸면 확정된 글자가 엉뚱한 위치에 들어간다.
      this.pendingLoad = {
        document: parsed.document,
        expectedRevision: this.revision,
      };
      return { status: 'deferred' };
    }
    this.load(parsed.document);
    return { status: 'applied', revision: this.revision };
  }

  execute<K extends CommandName>(command: K, ...payload: CommandPayloads[K]) {
    const run = this.prepare(command, payload);
    if (!run) return false;
    // 한글은 마지막 글자가 늘 조합 중이므로 거절하지 않고, 조합을 확정한 뒤 실행한다.
    if (this.engine.composition.isComposing) {
      this.afterComposition(() => this.prepare(command, payload)?.());
    } else {
      run();
    }
    // 접힌 커서에서 켠 서식은 문서도 선택도 바꾸지 않아 엔진이 알려 주지 않는다.
    this.queueStateChange();
    return true;
  }

  canExecute<K extends CommandName>(
    command: K,
    ...payload: CommandPayloads[K]
  ) {
    return this.prepare(command, payload) !== null;
  }

  getSelection(): TextRange {
    if (this.isDestroyed) return { index: 0, length: 0 };
    this.sync();
    const { index, length } = this.engine.composition.isComposing
      ? { index: this.composingAt, length: 0 }
      : currentRange(this.engine);
    const start = this.images.toDocumentIndex(index);
    const end = this.images.toDocumentIndex(index + length);
    return { index: start, length: end - start };
  }

  setSelection(range: TextRange) {
    if (this.isDestroyed) return;
    this.afterComposition(() => {
      const { index, length } = this.toEngineRange(range);
      this.engine.focus({ preventScroll: true });
      this.engine.setSelection(index, length, 'user');
      this.engine.scrollSelectionIntoView();
    });
  }

  getContents(range: TextRange) {
    if (this.isDestroyed) return [];
    this.sync();
    return this.readOps(range);
  }

  getBounds(range: TextRange) {
    if (this.isDestroyed) return null;
    this.sync();
    const { index, length } = this.toEngineRange(range);
    const bounds = this.engine.getBounds(index, length);
    if (!bounds) return null;
    // 엔진은 편집기 왼쪽 위를 기준으로 한 위치를 준다.
    const origin = this.engine.container.getBoundingClientRect();
    return new DOMRect(
      origin.left + bounds.left,
      origin.top + bounds.top,
      bounds.width,
      bounds.height,
    );
  }

  applyDelta(delta: ChangeDelta) {
    if (this.isDestroyed || !this.engine.isEnabled()) return false;
    this.sync();
    const before = this.readOps();
    const change = this.checkDelta(before, delta);
    if (!change) return false;
    this.afterComposition(() => {
      // 조합을 확정하면서 늘어난 글자만큼 뒤로 옮긴다.
      const typed = new Delta(before).diff(new Delta(this.readOps()));
      const { history } = this.engine;
      history.cutoff();
      this.engine.updateContents(
        this.toEngineDelta(typed.transform(change, true)),
        'user',
      );
      history.cutoff();
    });
    return true;
  }

  getActiveFormats() {
    if (this.isDestroyed) return {};
    return activeFormats(this.engine) as ActiveFormats;
  }

  submit() {
    if (this.isDestroyed || !this.engine.isEnabled()) return;
    this.afterComposition(() => {
      // 조합을 기다리는 사이에 다른 요청이 먼저 시작됐을 수 있다.
      if (this.pendingSubmits > 0) return;
      const document = this.getDocument();
      const results = this.emit('submit', {
        document,
        revision: this.revision,
        isEmpty: document.ops.every(
          ({ insert }) => typeof insert === 'string' && insert.trim() === '',
        ),
      });
      for (const result of results) {
        if (typeof (result as PromiseLike<unknown>)?.then !== 'function') {
          continue;
        }
        this.pendingSubmits += 1;
        // 실패는 여기서 삼키지 않는다. 호스트가 처리하지 않았으면 브라우저가 알린다.
        void Promise.resolve(result).finally(() => {
          this.pendingSubmits -= 1;
          this.queueStateChange();
        });
      }
      this.queueStateChange();
    });
  }

  uploadImages(files: File[]) {
    if (this.isDestroyed || !this.engine.isEnabled() || files.length === 0) {
      return false;
    }
    if (!this.images.canUpload || !this.isAllowed('image')) return false;
    if (!canInsertEmbed(this.engine)) return false;
    this.afterComposition(() => {
      this.images.insert(this.engine.getSelection(true), files);
    });
    return true;
  }

  getUploads() {
    return this.isDestroyed ? [] : this.images.pending();
  }

  retryUpload(id: number) {
    if (!this.isDestroyed) this.images.retry(id);
  }

  removeUpload(id: number) {
    if (!this.isDestroyed) this.images.remove(id);
  }

  on<K extends keyof EditorEvents>(
    event: K,
    handler: (event: EditorEvents[K]) => unknown,
  ) {
    const handlers = this.handlers[event] as Set<
      (event: EditorEvents[K]) => unknown
    >;
    // 같은 함수를 두 번 등록해도 각각 해제할 수 있도록 매번 감싼다.
    const listener = (value: EditorEvents[K]) => handler(value);
    handlers.add(listener);
    return () => {
      handlers.delete(listener);
    };
  }

  getHTML() {
    const { imageUrl, fonts, extensions } = this;
    return renderHTML(this.getDocument(), { imageUrl, fonts, extensions });
  }

  getText() {
    return renderText(this.getDocument(), { extensions: this.extensions });
  }

  getRevision() {
    this.sync();
    return this.revision;
  }

  setReadOnly(readOnly: boolean) {
    if (this.isDestroyed) return;
    this.engine.enable(!readOnly);
    this.engine.root.setAttribute('aria-readonly', String(readOnly));
    this.ui?.setReadOnly(readOnly);
    this.queueStateChange();
  }

  focus() {
    if (!this.isDestroyed) this.engine.focus();
  }

  destroy() {
    if (this.isDestroyed) return;
    // 화면을 떠나면서 저장하는 코드가 정리 뒤에 실행될 수 있다.
    this.finalDocument = this.getDocument();
    this.isDestroyed = true;
    this.pendingActions = [];
    this.pendingLoad = null;
    this.cleanups.forEach((cleanup) => guard(cleanup));
    Object.values(this.handlers).forEach((handlers) => handlers.clear());
    this.ui?.destroy();
    this.images.reset();
    this.engine.destroy();
    this.container.remove();
    mounted.delete(this.host);
  }

  /** 지금 실행할 수 있으면 실행 함수를 돌려준다. */
  private prepare(name: string, payload: unknown[]) {
    const command = this.commands.get(name);
    if (!command) throw new Error(`Unknown command: ${name}`);
    if (this.isDestroyed || !this.engine.isEnabled()) return null;
    return command(this.engine, this.isAllowed, ...payload);
  }

  /** 엔진의 내용을 문서의 ops로 읽는다. */
  private readOps(range?: TextRange): InsertOp[] {
    const end = this.engine.getLength();
    const { index, length } = range
      ? this.toEngineRange(range, end)
      : { index: 0, length: end };
    const contents = this.engine.getContents(index, length).ops;
    const { ops, issues } = normalizeOps(this.images.resolve(contents), {
      formats: this.formats,
      schema: this.schema,
      fragment: range !== undefined,
      allowsUnevenTables: range !== undefined,
    });
    // 여기서 걸리면 엔진이 규격 밖의 상태를 만든 SDK 버그다. 조용히 넘기지 않는다.
    if (issues.length > 0) {
      console.error('[tt-editor] Invalid editor state', issues);
    }
    return ops;
  }

  /** `last`를 넘는 위치는 잘라 낸다. 커서는 마지막 줄바꿈 뒤에 둘 수 없다. */
  private toEngineRange(
    { index, length }: TextRange,
    last = this.engine.getLength() - 1,
  ): TextRange {
    const clamp = (at: number) => Math.max(0, Math.min(at, last));
    let start = clamp(this.images.toEngineIndex(index));
    const end = clamp(this.images.toEngineIndex(index + length));
    // 문서에 없는 이미지로 시작하는 범위를 고르면, 바꿔 쓸 때 그 이미지가 지워진다.
    const hidden = this.images.hiddenIndexes();
    while (start < end && hidden.includes(start)) start += 1;
    return { index: start, length: end - start };
  }

  /** 문서 위치로 쓴 변경을 엔진 위치로 바꾼다. 올리는 중인 이미지는 건너뛴다. */
  private toEngineDelta(delta: Delta) {
    const hidden = this.images.hiddenIndexes();
    if (hidden.length === 0) return delta;
    const result = new Delta();
    let position = 0;
    for (const op of delta.ops) {
      if (op.insert !== undefined) {
        result.push(op);
        continue;
      }
      let rest = op.delete ?? (op.retain as number);
      while (rest > 0) {
        if (hidden.includes(position)) {
          result.retain(1);
          position += 1;
          continue;
        }
        const next = hidden.find((at) => at > position) ?? Infinity;
        const length = Math.min(rest, next - position);
        if (op.delete) result.delete(length);
        else result.retain(length, op.attributes);
        position += length;
        rest -= length;
      }
    }
    return result;
  }

  /**
   * 적용한 결과가 올바른 문서인 변경만 정규화해서 돌려준다. 확장이 잘못된 변경을
   * 만들어도 저장할 수 없는 상태가 되지 않는다.
   */
  private checkDelta(before: InsertOp[], delta: ChangeDelta) {
    const after = new Delta(before).compose(new Delta(delta.ops as Op[]));
    const { ops, issues } = normalizeOps(after.ops, {
      formats: this.formats,
      schema: this.schema,
    });
    if (issues.length > 0) return null;
    return new Delta(before).diff(new Delta(ops));
  }

  /** `keydown`을 듣는 쪽이 처리하지 않은 키만 확장의 단축키로 읽는다. */
  private createKeyHandler() {
    const shortcuts = this.extensions.flatMap(({ shortcuts = {} }) =>
      Object.entries(shortcuts).map(([shortcut, run]) => ({
        matches: matchShortcut(shortcut),
        run,
      })),
    );
    return (event: KeyboardEvent) => {
      if (this.emit('keydown', event).includes(true)) return true;
      const shortcut = shortcuts.find(({ matches }) => matches(event));
      shortcut?.run(this);
      return shortcut !== undefined;
    };
  }

  private receiveFiles = (
    range: { index: number; length: number },
    files: File[],
  ) => {
    const canUpload = this.images.canUpload && this.isAllowed('image');
    const isImage = (file: File) => canUpload && file.type.startsWith('image/');
    const images = files.filter(isImage);
    const others = files.filter((file) => !isImage(file));
    if (images.length > 0) {
      // 끌어다 놓은 자리는 선택과 다를 수 있다.
      this.engine.setSelection(range.index, range.length, 'silent');
      this.uploadImages(images);
    }
    if (others.length > 0) this.emit('files', others);
  };

  private isAllowed = (format: FormatName) =>
    this.formats === undefined || this.formats.includes(format);

  /** 본문 사용법을 화면에는 보이지 않는 설명으로 연결한다. */
  private describe(hints: string[]) {
    const element = this.host.ownerDocument.createElement('p');
    element.id = createId('hint');
    element.hidden = true;
    element.textContent = hints.join(' ');
    this.container.append(element);
    this.engine.root.setAttribute('aria-describedby', element.id);
  }

  private afterComposition = (run: () => void) => {
    if (!this.engine.composition.isComposing) {
      run();
      return;
    }
    this.pendingActions.push(() => {
      this.restoreComposedCaret();
      run();
    });
    this.engine.root.blur();
  };

  private saveSelection = () => {
    const { index, length } = currentRange(this.engine);
    return () => {
      if (!this.isDestroyed) this.engine.setSelection(index, length, 'silent');
    };
  };

  /** 한 번의 입력에 엔진 이벤트가 여러 번 오므로 모아서 한 번만 알린다. */
  private queueStateChange = () => {
    if (this.isStateQueued) return;
    this.isStateQueued = true;
    queueMicrotask(() => {
      this.isStateQueued = false;
      if (this.isDestroyed) return;
      this.ui?.update();
      this.emit('statechange', undefined);
    });
  };

  /** 확정된 글자 바로 뒤로 캐럿을 되돌리며 포커스를 준다. */
  private restoreComposedCaret() {
    const caret = this.composedCaret;
    const { selection, root } = this.engine;
    if (!caret || !root.contains(caret.start.node)) return;
    const { index, length } = selection.normalizedToRange(caret);
    this.engine.setSelection(index, length, 'silent');
  }

  /**
   * DOM에는 있지만 아직 MutationObserver로 전달되지 않은 입력을 반영한다. 호스트가
   * `input` 이벤트 안에서 문서를 읽어도 마지막 글자가 빠지지 않는다.
   */
  private sync() {
    if (this.isDestroyed || this.engine.composition.isComposing) return;
    this.engine.scroll.update('user');
  }

  private load(document: TTDocument) {
    this.isLoading = true;
    try {
      this.engine.setContents(document.ops, 'api');
    } finally {
      this.isLoading = false;
    }
    // 불러오기 이전으로 실행 취소하면 다른 문서의 내용이 섞인다.
    this.engine.history.clear();
    this.images.reset();
  }

  private handleTextChange = (
    delta: Delta,
    previous: Delta,
    source: 'user' | 'api',
  ) => {
    const { ops } = this.images.resolveChange(delta, previous);
    this.emitChange(this.isLoading ? 'load' : source, {
      ops: structuredClone(ops) as ChangeDelta['ops'],
    });
    if (!this.isDestroyed) this.images.sync();
  };

  private emitChange(source: ChangeSource, changeDelta: ChangeDelta) {
    this.revision += 1;
    this.emit('change', { revision: this.revision, source, changeDelta });
  }

  private flushPending = () => {
    if (this.isDestroyed || this.engine.composition.isComposing) return;
    const actions = this.pendingActions;
    this.pendingActions = [];
    actions.forEach((action) => action());

    const load = this.pendingLoad;
    this.pendingLoad = null;
    if (!load) return;
    if (load.expectedRevision === this.revision) {
      this.load(load.document);
    } else {
      this.emit('conflict', { ...load, revision: this.revision });
    }
  };

  private emit<K extends keyof EditorEvents>(event: K, value: EditorEvents[K]) {
    const handlers = this.handlers[event] as Set<
      (event: EditorEvents[K]) => unknown
    >;
    // 한 처리 함수의 오류가 편집기의 나머지 일이나 다른 처리 함수를 막지 않게 한다.
    return [...handlers].map((handler) => guard(() => handler(value)));
  }
}

/** 기본 명령에 확장의 명령을 더한다. */
function collectCommands(
  editor: TTEditor,
  extensions: readonly Extension[],
  schema: Schema,
) {
  const added = new Map<string, Command<any[]>>();
  for (const { commands: definitions = {} } of extensions) {
    for (const [name, define] of Object.entries(definitions)) {
      if (added.has(name)) throw new Error(`Command is defined twice: ${name}`);
      added.set(name, (_engine, _isAllowed, ...payload) =>
        define(editor, ...payload),
      );
    }
  }
  const all = new Map([...formatCommands(schema.formats), ...added]);
  for (const [name, command] of Object.entries(commands)) {
    if (all.has(name)) throw new Error(`Command name is in use: ${name}`);
    all.set(name, command as Command<any[]>);
  }
  return all;
}

/**
 * Creates an editor inside `element`. Browser only.
 * @throws {DocumentError} If this editor cannot open `options.document`. An empty editor
 *   would erase the original on the next save, so none is created.
 */
export function createEditor(
  element: HTMLElement,
  options: EditorOptions = {},
): TTEditor {
  if (mounted.has(element)) {
    throw new Error(
      'This element already has an editor. Call destroy() on it first.',
    );
  }
  checkFonts(options.fonts ?? []);
  const { extensions, preset } = options;
  const formats = options.formats ?? (preset && PRESET_FORMATS[preset]);
  const parsed = parseDocument(options.document ?? createEmptyDocument(), {
    formats,
    extensions,
  });
  if (!parsed.ok) throw new DocumentError(parsed.issues, parsed.original);
  const children = [...element.childNodes];
  let editor: Editor | undefined;
  try {
    editor = new Editor(element, {
      ...options,
      formats,
      document: parsed.document,
    });
    editor.setUpExtensions();
    return editor;
  } catch (error) {
    // 만들다 만 편집기를 남기지 않아야 설정을 고쳐 다시 만들 수 있다.
    editor?.destroy();
    element.replaceChildren(...children);
    mounted.delete(element);
    throw error;
  }
}
