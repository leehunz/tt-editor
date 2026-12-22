import type { ElementAttributes } from './html.js';

// 문서를 읽고 출력하는 데 필요한 확장만 여기에 둔다. 서버에서도 쓰므로 편집기와 DOM에
// 기대지 않는다. 명령과 도구 모음은 core/extension.ts에 있다.

/** A value stored in the document for an inline or block format. */
export type FormatValue = string | number | true;

interface FormatBase<T> {
  /**
   * Returns the normalized value, or `null`/`undefined` to reject it. Runs on every
   * document that is opened, saved, pasted or rendered, so treat the input as
   * untrusted. Never throw.
   */
  parse(value: unknown): T | null | undefined;
  /**
   * Reads the format from a pasted element that did not come from TT Editor. The
   * result goes through `parse()`.
   */
  fromElement?(element: HTMLElement): unknown;
}

/** A format on a run of text, such as a highlight. */
export interface InlineFormat<
  T extends FormatValue = any,
> extends FormatBase<T> {
  type: 'inline';
  /** Element that wraps the text. Defaults to `span`. */
  tag?: string;
  attributes?(value: T): ElementAttributes;
}

/** A format on a whole paragraph, such as alignment. Not available in code blocks. */
export interface BlockFormat<
  T extends FormatValue = any,
> extends FormatBase<T> {
  type: 'block';
  attributes(value: T): ElementAttributes;
}

/** An item that sits in the text like a single character, such as a mention. */
export interface EmbedFormat<T = any> extends FormatBase<T> {
  type: 'embed';
  render(value: T): EmbedElement;
}

export interface EmbedElement {
  tag: string;
  attributes?: ElementAttributes;
  /** Text inside the element. Also used by `renderText()`. */
  text?: string;
}

export type FormatDefinition = InlineFormat | BlockFormat | EmbedFormat;

/**
 * The part of an extension that the document depends on. Pass the same list to the
 * editor, `parseDocument()` and `renderHTML()`.
 */
export interface DocumentExtension {
  /**
   * Formats by name. The name is saved in documents, so it cannot change later. Use
   * lowercase letters, digits and `-`.
   */
  formats?: Readonly<Record<string, FormatDefinition>>;
}
