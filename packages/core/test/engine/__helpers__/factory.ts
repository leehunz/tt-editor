import { Registry } from 'parchment';
import type { Attributor } from 'parchment';

import Block from '../../../src/engine/blots/block.js';
import Break from '../../../src/engine/blots/break.js';
import Cursor from '../../../src/engine/blots/cursor.js';
import Scroll from '../../../src/engine/blots/scroll.js';
import TextBlot from '../../../src/engine/blots/text.js';
import ListItem, { ListContainer } from '../../../src/engine/formats/list.js';
import Inline from '../../../src/engine/blots/inline.js';
import Emitter from '../../../src/engine/core/emitter.js';
import { normalizeHTML } from './utils.js';

export const createRegistry = (formats: unknown[] = []) => {
  const registry = new Registry();

  formats.forEach((format) => {
    registry.register(format as Attributor);
  });
  registry.register(Block);
  registry.register(Break);
  registry.register(Cursor);
  registry.register(Inline);
  registry.register(Scroll);
  registry.register(TextBlot);
  registry.register(ListContainer);
  registry.register(ListItem);

  return registry;
};

export const createScroll = (
  html: string | { html: string },
  registry = createRegistry(),
  container = document.body,
) => {
  const emitter = new Emitter();
  const root = container.appendChild(document.createElement('div'));
  root.innerHTML = normalizeHTML(html);
  const scroll = new Scroll(registry, root, {
    emitter,
  });
  return scroll;
};
