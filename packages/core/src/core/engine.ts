import Engine from '../engine/core.js';
import Blockquote from '../engine/formats/blockquote.js';
import Bold from '../engine/formats/bold.js';
import CodeBlock, { Code } from '../engine/formats/code.js';
import Header from '../engine/formats/header.js';
import Indent from '../engine/formats/indent.js';
import Italic from '../engine/formats/italic.js';
import EngineLink from '../engine/formats/link.js';
import List from '../engine/formats/list.js';
import Strike from '../engine/formats/strike.js';
import Underline from '../engine/formats/underline.js';
import { globalRegistry } from '../engine/core/quill.js';
import type { Range } from '../engine/core/selection.js';
import createRegistryWithFormats from '../engine/core/utils/createRegistryWithFormats.js';
import EngineUploader from '../engine/modules/uploader.js';
import { FORMAT_NAMES, type Schema } from '../model/schema.js';
import type { FontOption, FormatName } from '../model/types.js';
import { sanitizeUrl } from '../model/url.js';
import {
  Clipboard,
  dropUnknownValue,
  ENGINE_FORMATS,
  readForeignElement,
} from './clipboard.js';
import { Font, setFonts } from './fonts.js';
import { registerFormats, setSchema } from './formats.js';
import { ImageBlot } from './images.js';
import { Keyboard, tableBindings, TableCell } from './table.js';

/** 저장 규격과 편집 DOM이 같은 URL 규칙을 쓰게 한다. */
class Link extends EngineLink {
  static override sanitize(url: string) {
    return sanitizeUrl(url) ?? this.SANITIZED_URL;
  }
}

/** 붙여넣거나 끌어다 놓은 파일을 종류와 관계없이 모두 넘긴다. */
class Uploader extends EngineUploader {
  override upload(range: Range, files: FileList | File[]) {
    if (files.length === 0 || !this.quill.isEnabled()) return;
    this.options.handler!.call(this, range, [...files]);
  }
}

// 이 등록부는 패키지에 포함된 엔진 사본의 것이라 호스트의 Quill과 섞이지 않는다.
Engine.register(
  {
    'formats/bold': Bold,
    'formats/italic': Italic,
    'formats/underline': Underline,
    'formats/strike': Strike,
    'formats/code': Code,
    'formats/link': Link,
    'formats/font': Font,
    'formats/header': Header,
    'formats/list': List,
    'formats/blockquote': Blockquote,
    'formats/code-block': CodeBlock,
    'formats/indent': Indent,
    'formats/table': TableCell,
    'formats/image': ImageBlot,
    'modules/clipboard': Clipboard,
    'modules/keyboard': Keyboard,
    'modules/uploader': Uploader,
  },
  true,
);

type Handler = (
  this: { quill: Engine },
  range: { index: number; length: number },
  context: { collapsed: boolean; offset: number },
) => boolean | void;

const indentBy = (value: '+1' | '-1'): Handler =>
  function (_range, context) {
    if (context.collapsed && context.offset !== 0) return true;
    this.quill.format('indent', value, 'user');
    return false;
  };

/** 엔진 기본 단축키 중 저장 규격이나 접근성과 맞지 않는 것만 바꾼다. */
const bindings = {
  // 들여쓰기는 목록에서만 저장할 수 있다.
  indent: { key: 'Tab', format: ['list'], handler: indentBy('+1') },
  outdent: {
    key: 'Tab',
    shiftKey: true,
    format: ['list'],
    handler: indentBy('-1'),
  },
  // 일반 단락에서 Tab을 가로채면 키보드 사용자가 편집기를 벗어날 수 없다.
  tab: null,
  'remove tab': null,
  // 체크리스트는 규격에 없다.
  'checklist enter': null,
  ...tableBindings,
  'list autofill': { prefix: /^\s*?(\d+\.|-|\*)$/ },
};

export interface EngineOptions {
  formats?: readonly FormatName[];
  schema: Schema;
  fonts?: readonly FontOption[];
  placeholder?: string;
  readOnly?: boolean;
  /** Enter를 전송에 쓰는 편집기. Shift+Enter가 Enter의 일을 대신한다. */
  breakOnShiftEnter?: boolean;
  /** 일부를 잃는 표를 붙여넣기 전에 묻는다. 없으면 묻지 않고 가져온다. */
  confirmLoss?: () => Promise<boolean>;
  /** 붙여넣거나 끌어다 놓은 파일. */
  onFiles(range: Range, files: File[]): void;
}

const ELEMENT_NODE = 1; // 서버에는 `Node`가 없다.

export function createEngine(element: HTMLElement, options: EngineOptions) {
  const { formats = FORMAT_NAMES, schema } = options;
  const registry = createRegistryWithFormats(
    [...formats],
    globalRegistry,
    console,
  );
  registerFormats(registry, schema);
  const engine = new Engine(element, {
    registry,
    placeholder: options.placeholder,
    readOnly: options.readOnly,
    modules: {
      clipboard: { formats, confirmLoss: options.confirmLoss },
      keyboard: { bindings },
      uploader: { handler: options.onFiles },
    },
  });
  setSchema(engine, schema);
  setFonts(engine, options.fonts ?? []);
  for (const [name, format] of schema.formats) {
    const { matchers } = engine.clipboard;
    // 먼저 붙은 값이 남으므로 엔진보다 확장이 먼저 읽게 한다.
    if (format.fromElement) {
      matchers.unshift([ELEMENT_NODE, readForeignElement(name, format)]);
    }
    if (ENGINE_FORMATS.includes(name)) {
      matchers.push([ELEMENT_NODE, dropUnknownValue(name, format)]);
    }
  }
  if (options.breakOnShiftEnter) {
    // 그러지 않으면 빈 목록 항목에서 목록을 끝내는 동작 등이 Shift+Enter에는 없다.
    engine.keyboard.bindings.Enter.forEach((binding) => {
      binding.shiftKey = null;
    });
  }
  return engine;
}

export type { Engine };
