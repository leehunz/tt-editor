// 공개 타입이다. JSDoc이 사용자의 편집기에 그대로 보이므로 영어로 쓴다.
import type {
  ChangeDelta,
  DocumentIssue,
  FontOption,
  FormatName,
  InsertOp,
  TTDocument,
} from '../model/types.js';
import type { ImageUrl } from '../render/render.js';
import type { Locale, Messages } from '../ui/messages.js';
import type { PresetName } from '../ui/preset.js';
import type { CommandName, CommandPayloads } from './command-types.js';
import type { Extension, ToolbarName } from './extension.js';
import type { PendingUpload, UploadImage } from './image-types.js';

export type ChangeSource = 'user' | 'api' | 'load';

export interface ChangeEvent {
  /** Goes up by one on every change. Unrelated to a revision on your server. */
  revision: number;
  /** `load` is a replacement by `setDocument()`. Auto-save should ignore it. */
  source: ChangeSource;
  changeDelta: ChangeDelta;
}

export interface ConflictEvent {
  /** The external document that was not applied. */
  document: TTDocument;
  expectedRevision: number;
  /** Revision of the draft being edited. */
  revision: number;
}

export interface SubmitRequestEvent {
  document: TTDocument;
  /**
   * Revision at the time of the request. Pass it as `expectedRevision` to `setDocument()`
   * after sending, so text typed in the meantime is not erased.
   */
  revision: number;
  /** There is no text. The request is still sent, since there may be attachments. */
  isEmpty: boolean;
}

export interface EditorEvents {
  change: ChangeEvent;
  conflict: ConflictEvent;
  /**
   * The user asked to send. The content stays; clear it after sending succeeds. If the
   * handler returns a promise, further requests are ignored until it settles.
   */
  submit: SubmitRequestEvent;
  /**
   * Files that were not put in the document: every file in chat, and files other than
   * images in a board. Handle them in your attachment area.
   */
  files: File[];
  /**
   * A key was pressed in the content. Return `true` if you handled it, and the editor
   * ignores it. Not sent while a character is being composed.
   */
  keydown: KeyboardEvent;
  /**
   * The selection, active formats, undo state or uploads may have changed. For custom
   * toolbars.
   */
  statechange: void;
}

export interface EditorOptions {
  document?: TTDocument;
  /**
   * Layout. `board` keeps the toolbar on top and Enter starts a new paragraph. `chat`
   * folds the toolbar and Enter asks to send. Without it only the content is created.
   */
  preset?: PresetName;
  /**
   * Built-in formats to allow. Defaults to those of the preset, or to all of them.
   * Formats of `extensions` are always allowed.
   */
  formats?: readonly FormatName[];
  /** Added features. Read once, when the editor is created. */
  extensions?: readonly Extension[];
  /**
   * Toolbar layout as groups of item names, including those of `extensions`. Later groups
   * move to the "More" panel first when there is no room. By default all built-in items
   * are shown, followed by those of `extensions`.
   */
  toolbar?: readonly (readonly ToolbarName[])[];
  /**
   * Fonts to choose from. Without it there is no font list and the page's font is used;
   * fonts already set in the document are kept.
   */
  fonts?: readonly FontOption[];
  /** Language of the buttons and dialogs. Defaults to `ko`. */
  locale?: Locale;
  /** Replaces some of the texts of `locale`. */
  messages?: Partial<Messages>;
  /**
   * Stores an image and returns its permanent asset ID. Without it, image files go to the
   * `files` event. `signal` aborts when the image is removed.
   */
  upload?: UploadImage;
  /** Turns an asset ID into an image URL. The URL is not saved in the document. */
  imageUrl?: ImageUrl;
  readOnly?: boolean;
  placeholder?: string;
  /** Name of the editing area for screen readers. */
  ariaLabel?: string;
}

export interface SetDocumentOptions {
  /**
   * The last revision the host knows about. If the draft changed after it, nothing is
   * replaced and the status is `conflict`. Without it the document is always replaced.
   */
  expectedRevision?: number;
}

export type SetDocumentResult =
  | { status: 'applied'; revision: number }
  /**
   * Postponed because a character is being composed. It is applied afterwards, or reported
   * by the `conflict` event.
   */
  | { status: 'deferred' }
  | { status: 'conflict'; revision: number }
  | { status: 'invalid'; issues: DocumentIssue[] }
  | { status: 'destroyed' };

/** A position in the document. Newlines, images and embeds count as one character. */
export interface TextRange {
  index: number;
  length: number;
}

/**
 * The value if the whole selection has the same one, or an array of the different values,
 * with `null` for the part without the format. Formats that are not used are missing.
 */
export type ActiveFormats = {
  /** `true` inside a table, or an array with `null` if part of the selection is. */
  table?: unknown;
  /** Set when a single image is selected. */
  image?: { alt: string; width: number | null };
  [format: string]: unknown;
};

export interface TTEditor {
  /**
   * A snapshot that is safe to modify. A character being composed is included once it is
   * committed.
   */
  getDocument(): TTDocument;
  setDocument(
    document: TTDocument,
    options?: SetDocumentOptions,
  ): SetDocumentResult;
  /** Returns `false` without changing anything if the command cannot run now. */
  execute<K extends CommandName>(
    command: K,
    ...payload: CommandPayloads[K]
  ): boolean;
  /** Whether `execute()` would run. Does not touch the focus or the document. */
  canExecute<K extends CommandName>(
    command: K,
    ...payload: CommandPayloads[K]
  ): boolean;
  /** Uses the last selection if the focus is elsewhere. */
  getActiveFormats(): ActiveFormats;
  /** The last selection if the focus is elsewhere. */
  getSelection(): TextRange;
  /** Moves the focus to the editor and selects the range. */
  setSelection(range: TextRange): void;
  /** Part of the document. The last line has no newline unless the range includes it. */
  getContents(range: TextRange): InsertOp[];
  /** Position on the screen, for popups. `null` if it cannot be measured. */
  getBounds(range: TextRange): DOMRect | null;
  /**
   * Applies a change as a single undo step. Returns `false` without changing anything if
   * the result would not be a valid document.
   */
  applyDelta(delta: ChangeDelta): boolean;
  /** Commits the character being composed, then fires `submit`. */
  submit(): void;
  /**
   * Inserts image files at the selection and uploads them. Returns `false` if they cannot
   * be inserted.
   */
  uploadImages(files: File[]): boolean;
  /**
   * Images that are not in the document yet. Saving now would leave them out, so wait
   * until the list is empty. Every change fires `statechange`.
   */
  getUploads(): PendingUpload[];
  retryUpload(id: number): void;
  /** Stops the upload and removes the image. */
  removeUpload(id: number): void;
  /** Returns a function that unsubscribes. */
  on<K extends keyof EditorEvents>(
    event: K,
    handler: (event: EditorEvents[K]) => unknown,
  ): () => void;
  getHTML(): string;
  getText(): string;
  getRevision(): number;
  setReadOnly(readOnly: boolean): void;
  focus(): void;
  /** Releases everything and empties `element`. Safe to call more than once. */
  destroy(): void;
}
