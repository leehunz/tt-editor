// 공개 타입이다. 엔진 타입이 섞이면 안 된다(command-types.ts와 같은 이유).
import type { DocumentExtension } from '../model/extension.js';
import type { TTEditor } from './editor-types.js';

/**
 * Decides whether a command can run. Return a function that performs it, or `null` if it
 * cannot run now. Do not change the document or the focus before the returned function is
 * called; `canExecute()` only checks the result.
 */
export type CommandDefinition = (
  editor: TTEditor,
  ...payload: any[]
) => (() => void) | null;

export interface MenuItem {
  label: string;
  run(): void;
  /** Marks the current value in a menu of choices. Omit it in a menu of actions. */
  isChecked?: boolean;
  /** CSS that previews how the choice will look, such as `{ 'font-size': '1.4em' }`. */
  style?: Readonly<Record<string, string>>;
  /** Draws a line above this item. */
  startsGroup?: boolean;
  /** Consecutive items with the same group are listed under this heading. */
  group?: string;
}

type BuiltInToolbarName =
  | 'undo'
  | 'redo'
  | 'block'
  | 'font'
  | 'bold'
  | 'italic'
  | 'underline'
  | 'strike'
  | 'code'
  | 'clearFormat'
  | 'link'
  | 'image'
  | 'table'
  | 'bullet'
  | 'ordered'
  | 'outdent'
  | 'indent';

/** A built-in item, or the `name` of a `ToolbarItem`. */
export type ToolbarName = BuiltInToolbarName | (string & {});

/** A button in the toolbar. */
export interface ToolbarItem {
  /** Used in the `toolbar` option. */
  name: string;
  /** Tooltip and accessible name. */
  label: string;
  /** SVG path data for a 24×24 icon, drawn as a line. */
  icon: string;
  /** Makes this a toggle button. `'mixed'` means part of the selection is on. */
  isActive?(editor: TTEditor): boolean | 'mixed';
  isEnabled?(editor: TTEditor): boolean;
  /** Called on click. `button` can anchor your own popup. */
  run?(editor: TTEditor, button: HTMLElement): void;
  /** Opens a menu instead of calling `run`. */
  menu?(editor: TTEditor): MenuItem[];
}

/**
 * Adds features to an editor. The parts are independent; use only the ones you need.
 * Servers that read the documents need only `formats`.
 */
export interface Extension extends DocumentExtension {
  /**
   * Commands for `execute()`. Every format already has a command with its own name; define
   * one here to replace it.
   */
  commands?: Readonly<Record<string, CommandDefinition>>;
  toolbar?: readonly ToolbarItem[];
  /**
   * Keyboard shortcuts such as `Mod+Shift+H`. `Mod` is ⌘ on Apple devices and Ctrl
   * elsewhere. They take priority over the built-in ones.
   */
  shortcuts?: Readonly<Record<string, (editor: TTEditor) => unknown>>;
  /**
   * Called once the editor is ready. Subscribe to events here. The returned function runs
   * on `destroy()`.
   */
  setup?(editor: TTEditor): (() => void) | void;
}
