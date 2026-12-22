import type {
  DocumentExtension,
  EmbedFormat,
  FormatDefinition,
} from './extension.js';
import type { Attributes, FormatName, TableCell } from './types.js';
import { sanitizeUrl } from './url.js';

interface AttributeSpec {
  scope: 'inline' | 'image' | 'block';
  /** 허용된 값이면 정규화한 값을, 아니면 `undefined`를 돌려준다. */
  parse(value: unknown): unknown;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const flag = (value: unknown) => (value === true ? true : undefined);

const oneOf =
  (...allowed: unknown[]) =>
  (value: unknown) =>
    allowed.includes(value) ? value : undefined;

const TABLE_ID = /^[\w-]{1,64}$/;

function parseTable(value: unknown): TableCell | undefined {
  if (!isRecord(value) || Object.keys(value).length !== 2) return undefined;
  const { id, row } = value;
  return typeof id === 'string' &&
    typeof row === 'string' &&
    TABLE_ID.test(id) &&
    TABLE_ID.test(row)
    ? { id, row }
    : undefined;
}

/** 글꼴 이름이 아니라 ID만 받아, 문서의 값이 CSS로 해석되지 않게 한다. */
export const isFontId = (value: unknown): value is string =>
  typeof value === 'string' && /^[\w-]{1,64}$/.test(value);

export const MAX_IMAGE_WIDTH = 10_000;
export const MAX_ALT_LENGTH = 1000;

/**
 * 문서 버전 1의 속성 표. 키 순서가 정규화된 문서의 속성 순서이기도 하다.
 * 사람이 읽는 규격은 site/content의 document-format.mdx에 있으며 함께 갱신해야 한다.
 */
export const BUILT_IN = {
  bold: { scope: 'inline', parse: flag },
  italic: { scope: 'inline', parse: flag },
  underline: { scope: 'inline', parse: flag },
  strike: { scope: 'inline', parse: flag },
  code: { scope: 'inline', parse: flag },
  link: { scope: 'inline', parse: (value) => sanitizeUrl(value) ?? undefined },
  font: {
    scope: 'inline',
    parse: (value) => (isFontId(value) ? value : undefined),
  },
  alt: {
    scope: 'image',
    parse: (value) =>
      typeof value === 'string' && value.length <= MAX_ALT_LENGTH
        ? value
        : undefined,
  },
  width: {
    scope: 'image',
    parse: (value) =>
      Number.isInteger(value) &&
      Number(value) >= 1 &&
      Number(value) <= MAX_IMAGE_WIDTH
        ? value
        : undefined,
  },
  header: { scope: 'block', parse: oneOf(1, 2, 3) },
  list: { scope: 'block', parse: oneOf('bullet', 'ordered') },
  blockquote: { scope: 'block', parse: flag },
  'code-block': { scope: 'block', parse: flag },
  table: { scope: 'block', parse: parseTable },
  indent: { scope: 'block', parse: oneOf(1, 2, 3, 4, 5, 6, 7, 8) },
} satisfies Record<string, AttributeSpec>;

const IMAGE_ATTRIBUTES = ['alt', 'width'];

export const FORMAT_NAMES: readonly FormatName[] = [
  ...(Object.keys(BUILT_IN).filter(
    (name) => !IMAGE_ATTRIBUTES.includes(name),
  ) as FormatName[]),
  'image',
];

/** 엔진의 블롯이나 DOM 속성과 이름이 같으면 엔진이 둘을 구별하지 못한다. */
const RESERVED_NAMES =
  /^(?:block|break|class|container|cursor|embed|id|image|inline|scroll|style|text)$|-container$|^table-/;

/** 한 줄에 하나만 올 수 있는 단락 종류. */
export const BLOCK_TYPES = [
  'header',
  'list',
  'blockquote',
  'code-block',
  'table',
] as const satisfies readonly FormatName[];

/** 규격의 속성에 확장의 서식을 더한 것. 편집기, 검증, 출력이 같은 표를 쓴다. */
export class Schema {
  /** 확장이 더한 서식. */
  readonly formats = new Map<string, FormatDefinition>();
  private readonly attributes = new Map<string, AttributeSpec>(
    Object.entries(BUILT_IN),
  );

  constructor(extensions: readonly DocumentExtension[]) {
    for (const { formats = {} } of extensions) {
      for (const [name, format] of Object.entries(formats)) {
        this.add(name, format);
      }
    }
  }

  private add(name: string, format: FormatDefinition) {
    if (!/^[a-z][a-z0-9-]{0,63}$/.test(name)) {
      throw new Error(
        `Format names may use only lowercase letters, digits and "-": ${name}`,
      );
    }
    if (RESERVED_NAMES.test(name) || name in BUILT_IN) {
      throw new Error(`Format name is already in use: ${name}`);
    }
    if (this.formats.has(name)) {
      throw new Error(`Format is defined twice: ${name}`);
    }
    this.formats.set(name, format);
    if (format.type === 'embed') return;
    this.attributes.set(name, {
      scope: format.type,
      // 엔진은 비어 있는 값을 서식이 없는 것으로 본다.
      parse: (value) => format.parse(value) || undefined,
    });
  }

  isAttribute(name: string) {
    return this.attributes.has(name);
  }

  scopeOf(name: string) {
    return this.attributes.get(name)?.scope;
  }

  /** 허용되지 않는 값이면 `undefined`. */
  parse(name: string, value: unknown) {
    return this.attributes.get(name)?.parse(value);
  }

  /** 확장이 더한 삽입 요소의 값. 허용되지 않으면 `undefined`. */
  parseEmbed(name: string, value: unknown) {
    return this.embed(name)?.parse(value) ?? undefined;
  }

  embed(name: string): EmbedFormat | undefined {
    const format = this.formats.get(name);
    return format?.type === 'embed' ? format : undefined;
  }

  /**
   * 이 편집기에서 허용한 속성인지 본다. `formats` 옵션은 기본 서식만 고르며, 확장의
   * 서식은 확장을 넘긴 것으로 허용한 것이다.
   */
  isAllowed(name: string, allowed: ReadonlySet<string>) {
    if (this.formats.has(name)) return true;
    return allowed.has(IMAGE_ATTRIBUTES.includes(name) ? 'image' : name);
  }

  names(scope: AttributeSpec['scope']) {
    return [...this.attributes.keys()].filter(
      (name) => this.scopeOf(name) === scope,
    );
  }

  /** 확장이 더한 단락 서식의 이름. */
  get customBlocks() {
    return this.names('block').filter((name) => this.formats.has(name));
  }

  /** 글자 서식만 남긴다. */
  pickInline(attributes: Record<string, unknown>) {
    return Object.fromEntries(
      Object.entries(attributes).filter(
        ([name]) => this.scopeOf(name) === 'inline',
      ),
    );
  }

  /** 속성 키를 표 순서로 맞춰, 의미가 같은 문서가 같은 JSON이 되게 한다. */
  sort(attributes: Attributes): Attributes {
    const values = attributes as Record<string, unknown>;
    return Object.fromEntries(
      [...this.attributes.keys()]
        .filter((name) => values[name] !== undefined)
        .map((name) => [name, values[name]]),
    );
  }
}

const basic = new Schema([]);
const cache = new WeakMap<readonly DocumentExtension[], Schema>();

/** 같은 목록이면 다시 만들지 않는다. */
export function schemaOf(extensions: readonly DocumentExtension[] = []) {
  if (extensions.length === 0) return basic;
  const schema = cache.get(extensions) ?? new Schema(extensions);
  cache.set(extensions, schema);
  return schema;
}

/**
 * Whether the value can be used as an asset ID. Only characters that need no escaping in
 * a URL are allowed, so appending the ID to a path cannot point somewhere else. Image
 * URLs in existing Quill documents are rejected; turn them into assets first.
 */
export function isAssetId(value: unknown): value is string {
  return typeof value === 'string' && /^\w[\w.~-]{0,199}$/.test(value);
}
