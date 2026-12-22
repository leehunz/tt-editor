import { Attributor, type Registry, Scope } from 'parchment';
import Embed from '../engine/blots/embed.js';
import Inline from '../engine/blots/inline.js';
import type Engine from '../engine/core.js';
import type {
  BlockFormat,
  EmbedFormat,
  InlineFormat,
} from '../model/extension.js';
import {
  checkAttributes,
  checkTag,
  classNameOf,
  dataNameOf,
  type ElementAttributes,
  embedAttributes,
  formatAttributes,
  readFormat,
} from '../model/html.js';
import { type Schema, schemaOf } from '../model/schema.js';

const schemas = new WeakMap<object, Schema>();

/** 이 편집기가 쓰는 서식 표. */
export const schemaFor = (engine: Engine) =>
  schemas.get(engine.scroll) ?? schemaOf();

export const setSchema = (engine: Engine, schema: Schema) =>
  schemas.set(engine.scroll, schema);

function addAttributes(node: HTMLElement, input: ElementAttributes) {
  const { attributes, style } = checkAttributes(input);
  for (const [name, value] of attributes) {
    if (name === 'class') {
      node.classList.add(...value.split(/\s+/).filter(Boolean));
    } else {
      node.setAttribute(name, value);
    }
  }
  for (const [name, value] of style) node.style.setProperty(name, value);
}

/** 같은 요소에 다른 서식도 붙어 있을 수 있으므로 넣었던 것만 뺀다. */
function removeAttributes(node: HTMLElement, input: ElementAttributes) {
  const { attributes, style } = checkAttributes(input);
  for (const [name, value] of attributes) {
    if (name === 'class') {
      node.classList.remove(...value.split(/\s+/).filter(Boolean));
      if (!node.className) node.removeAttribute('class');
    } else {
      node.removeAttribute(name);
    }
  }
  for (const [name] of style) node.style.removeProperty(name);
  if (!node.getAttribute('style')) node.removeAttribute('style');
}

function createInline(name: string, format: InlineFormat) {
  const attributesOf = (value: unknown) =>
    formatAttributes(name, format, value);

  return class CustomInline extends Inline {
    static override blotName = name;
    static override className = classNameOf(name);
    static override tagName = checkTag(format.tag ?? 'span');

    static override create(value: unknown) {
      const node = super.create(value);
      addAttributes(node, attributesOf(value));
      return node;
    }

    static override formats(node: HTMLElement) {
      return readFormat(name, format, node);
    }

    override format(key: string, value: unknown) {
      if (key !== name || !value) {
        super.format(key, value);
        return;
      }
      const current = readFormat(name, format, this.domNode);
      if (current != null) {
        removeAttributes(this.domNode, attributesOf(current));
      }
      addAttributes(this.domNode, attributesOf(value));
    }
  };
}

/** 단락 종류와 함께 쓸 수 있도록 단락 요소에 속성만 붙인다. */
class CustomBlock extends Attributor {
  constructor(
    private name: string,
    private format: BlockFormat,
  ) {
    super(name, dataNameOf(name), { scope: Scope.BLOCK });
  }

  override add(node: HTMLElement, value: unknown) {
    this.remove(node);
    addAttributes(node, formatAttributes(this.name, this.format, value));
    return true;
  }

  override remove(node: HTMLElement) {
    const value = this.value(node);
    if (value) {
      removeAttributes(node, formatAttributes(this.name, this.format, value));
    }
    super.remove(node);
  }

  override value(node: HTMLElement) {
    return readFormat(this.name, this.format, node) ?? '';
  }
}

function createEmbed(name: string, format: EmbedFormat) {
  return class CustomEmbed extends Embed {
    static override blotName = name;
    static override className = classNameOf(name);
    static override tagName = 'span';

    static override create(value: unknown) {
      const node = super.create(value) as HTMLElement;
      addAttributes(node, embedAttributes(name, value));
      const { tag, attributes = {}, text } = format.render(value);
      const content = document.createElement(checkTag(tag));
      addAttributes(content, attributes);
      if (text) content.textContent = text;
      node.append(content);
      return node;
    }

    static override value(node: HTMLElement) {
      return readFormat(name, format, node);
    }
  };
}

/**
 * 확장의 서식을 이 편집기의 등록부에만 넣는다. 한 페이지의 편집기마다 확장이 달라도
 * 서로 섞이지 않는다.
 */
export function registerFormats(registry: Registry, schema: Schema) {
  for (const [name, format] of schema.formats) {
    if (format.type === 'inline') {
      registry.register(createInline(name, format));
    } else if (format.type === 'block') {
      registry.register(new CustomBlock(name, format));
    } else {
      registry.register(createEmbed(name, format));
    }
  }
}
