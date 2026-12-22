// 공개 타입이다. 엔진 타입이 섞이면 `moduleResolution: nodenext`를 쓰는 앱에서
// quill-delta의 타입 선언 때문에 오류가 나므로 commands.ts와 분리한다.

/**
 * Arguments of each command. Omit the value of an on/off format to toggle it. Declare the
 * commands of your extensions with declaration merging:
 *
 * ```ts
 * declare module '@tt-editor/core' {
 *   interface CommandPayloads {
 *     highlight: [color: 'yellow' | 'pink' | null];
 *   }
 * }
 * ```
 */
export interface CommandPayloads {
  bold: [enabled?: boolean];
  italic: [enabled?: boolean];
  underline: [enabled?: boolean];
  strike: [enabled?: boolean];
  code: [enabled?: boolean];
  /**
   * `null` removes the link. `text` replaces the selection, or the link at the cursor. It
   * is required when there is neither.
   */
  link: [url: string | null, text?: string];
  /** ID of a font in the `fonts` option. `null` goes back to the default font. */
  font: [id: string | null];
  /** `null` turns headings, lists, quotes and code blocks back into normal text. */
  header: [level: 1 | 2 | 3 | null];
  list: [type: 'bullet' | 'ordered' | null];
  blockquote: [enabled?: boolean];
  codeBlock: [enabled?: boolean];
  indent: [];
  outdent: [];
  /** Inserts an asset that is already uploaded. For files, use `uploadImages()`. */
  insertImage: [assetId: string, attributes?: ImageProperties];
  /** Changes the selected image. Omitted attributes stay as they are. */
  updateImage: [attributes: ImageProperties];
  /** Up to 100 rows and 20 columns. */
  insertTable: [rows: number, columns: number];
  insertRow: [position: 'above' | 'below'];
  insertColumn: [position: 'before' | 'after'];
  /** Deleting the last row or column removes the table. */
  deleteRow: [];
  deleteColumn: [];
  deleteTable: [];
  clearFormat: [];
  insertText: [text: string];
  undo: [];
  redo: [];
}

export interface ImageProperties {
  /** Alternative text. */
  alt?: string;
  /** Display width in pixels. `null` for the original size. */
  width?: number | null;
}

export type CommandName = keyof CommandPayloads;
