import { Attributor, Scope } from 'parchment';
import type Engine from '../engine/core.js';
import { isFontId } from '../model/schema.js';
import type { FontOption } from '../model/types.js';

const lists = new WeakMap<object, readonly FontOption[]>();

/** 이 편집기에서 고를 수 있는 글꼴. */
export const fontsOf = (engine: Engine) => lists.get(engine.scroll) ?? [];

const variableOf = (id: string) => `--tt-font-${id}`;

/**
 * 글자에는 글꼴 ID만 붙이고 실제 글꼴은 CSS 변수로 찾는다. 이 등록부는 모든 편집기가
 * 함께 쓰므로 편집기마다 다른 목록을 여기서 알 수 없다. 목록에 없는 ID는 변수가 없어
 * 둘레의 글꼴을 물려받는다.
 */
class FontAttributor extends Attributor {
  override add(node: HTMLElement, value: string) {
    node.style.fontFamily = `var(${variableOf(value)})`;
    return super.add(node, value);
  }

  override remove(node: HTMLElement) {
    node.style.removeProperty('font-family');
    if (!node.getAttribute('style')) node.removeAttribute('style');
    super.remove(node);
  }
}

// 다른 사이트의 속성과 겹치면 붙여넣을 때 글꼴 ID로 잘못 읽으므로 tt를 붙인다.
export const Font = new FontAttributor('font', 'data-tt-font', {
  scope: Scope.INLINE,
});

/** 잘못된 ID로 만든 문서는 다시 열 수 없으므로 편집기를 만들기 전에 막는다. */
export function checkFonts(fonts: readonly FontOption[]) {
  for (const { id } of fonts) {
    if (isFontId(id)) continue;
    throw new Error(
      `A font ID may have up to 64 letters, digits, "_" or "-": ${id}`,
    );
  }
}

export function setFonts(engine: Engine, fonts: readonly FontOption[]) {
  lists.set(engine.scroll, fonts);
  for (const { id, family } of fonts) {
    engine.container.style.setProperty(variableOf(id), family);
  }
}
