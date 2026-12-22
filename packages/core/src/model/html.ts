import type {
  BlockFormat,
  FormatDefinition,
  InlineFormat,
} from './extension.js';

/** Attributes of an element. `style` uses CSS property names such as `text-align`. */
export interface ElementAttributes {
  class?: string;
  style?: Readonly<Record<string, string>>;
  [name: string]: string | Readonly<Record<string, string>> | undefined;
}

const ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export const escapeHTML = (text: string) =>
  text.replace(/[&<>"']/g, (char) => ENTITIES[char]);

const URL_ATTRIBUTES = [
  'href',
  'src',
  'data',
  'poster',
  'action',
  'formaction',
];

/** 브라우저가 URL에서 무시하는 글자를 빼고 본다. `java\nscript:` 같은 우회를 막는다. */
function isSafeUrl(value: string) {
  const url = value.replace(/[\u0000-\u0020\u007f-\u009f]/g, '').toLowerCase();
  if (/^data:image\/(?:png|jpeg|gif|webp|avif)[;,]/.test(url)) return true;
  return !/^(?:javascript|vbscript|data):/.test(url);
}

const isPlainStyle = ([name, value]: [string, string]) =>
  // `;`가 들어가면 다른 속성까지 정할 수 있다.
  /^(?:--)?[a-z][\w-]*$/i.test(name) && !/[;{}]/.test(value);

/**
 * 확장이 정한 속성을 확인한다. 이름은 확장이 정하므로 위험하면 던지고, 값에는 문서의
 * 내용이 섞이므로 위험하면 그 속성만 뺀다.
 */
export function checkAttributes({ style, ...rest }: ElementAttributes) {
  const attributes: [string, string][] = [];
  for (const [name, value] of Object.entries(rest)) {
    if (!/^[a-z][\w-]*$/i.test(name) || /^(?:on|srcdoc$)/i.test(name)) {
      throw new Error(`Attribute not allowed in an extension: ${name}`);
    }
    if (value === undefined) continue;
    const isUrl = URL_ATTRIBUTES.includes(name.toLowerCase());
    if (!isUrl || isSafeUrl(String(value))) {
      attributes.push([name.toLowerCase(), String(value)]);
    }
  }
  return {
    attributes,
    style: Object.entries(style ?? {}).filter(isPlainStyle),
  };
}

const VOID_TAGS = ['area', 'br', 'col', 'embed', 'hr', 'img', 'input', 'wbr'];

export function checkTag(tag: string) {
  if (!/^[a-z][a-z0-9-]*$/.test(tag) || /^(?:script|style)$/.test(tag)) {
    throw new Error(`Tag not allowed in an extension: ${tag}`);
  }
  return tag;
}

/** 확장이 정한 요소의 여는 태그에 들어갈 속성. 앞에 공백이 붙는다. */
export function attributesToHTML(input: ElementAttributes) {
  const { attributes, style } = checkAttributes(input);
  const css = style.map(([name, value]) => `${name}: ${value}`).join('; ');
  return [...attributes, ...(css ? [['style', css]] : [])]
    .map(([name, value]) => ` ${name}="${escapeHTML(value)}"`)
    .join('');
}

export function elementToHTML(
  tag: string,
  attributes: ElementAttributes,
  content: string,
) {
  const open = `<${checkTag(tag)}${attributesToHTML(attributes)}>`;
  return VOID_TAGS.includes(tag) ? open : `${open}${content}</${tag}>`;
}

// 확장 서식의 값을 요소에서 다시 읽을 수 있게 남기는 표시. 편집 화면과 출력 HTML이
// 같은 모양을 써서, 복사해 붙이거나 끌어 옮겨도 값이 유지된다.
export const classNameOf = (name: string) => `tt-format-${name}`;
export const dataNameOf = (name: string) => `data-tt-${name}`;

function parseJSON(text: string): { value: unknown } | null {
  try {
    return { value: JSON.parse(text) };
  } catch {
    return null;
  }
}

/**
 * 글자는 따옴표 없이 남겨 `[data-tt-align='center']`처럼 CSS에서 고르기 쉽게 한다.
 * `12`나 `true`처럼 다른 값으로 읽힐 글자에만 따옴표를 붙인다.
 */
const encode = (value: unknown) =>
  typeof value === 'string' && !parseJSON(value)
    ? value
    : JSON.stringify(value);

/** 표시로 남긴 값을 읽는다. 외부 HTML에서도 오므로 `parse()`를 거친다. */
export function readFormat(
  name: string,
  { parse }: FormatDefinition,
  element: HTMLElement,
): unknown {
  const text = element.getAttribute(dataNameOf(name));
  if (text === null) return undefined;
  const json = parseJSON(text);
  return parse(json ? json.value : text) ?? undefined;
}

/** 글자나 단락의 확장 서식이 요소에 붙이는 속성. */
export function formatAttributes(
  name: string,
  format: InlineFormat | BlockFormat,
  value: any,
): ElementAttributes {
  const attributes = format.attributes?.(value) ?? {};
  const names = [classNameOf(name), attributes.class];
  return {
    ...attributes,
    class: names.filter(Boolean).join(' '),
    [dataNameOf(name)]: encode(value),
  };
}

/** 삽입 요소의 값을 담는 바깥 요소. 안쪽에는 확장의 `render()`가 만든 요소가 들어간다. */
export const embedAttributes = (
  name: string,
  value: unknown,
): ElementAttributes => ({
  class: classNameOf(name),
  [dataNameOf(name)]: JSON.stringify(value),
});

/** 한 요소에 붙는 여러 서식의 속성을 합친다. */
export const mergeAttributes = (
  list: readonly ElementAttributes[],
): ElementAttributes =>
  list.reduce(
    (merged, item) => ({
      ...merged,
      ...item,
      class: [merged.class, item.class].filter(Boolean).join(' '),
      style: { ...merged.style, ...item.style },
    }),
    {},
  );
