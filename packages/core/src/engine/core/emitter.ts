import { EventEmitter } from 'eventemitter3';
import logger from './logger.js';

const debug = logger('quill:events');

// TT-P01/P02: the document listeners are owned by each emitter instead of being
// installed once at import time, so the module can be loaded on a server and
// every listener can be removed in destroy().

class Emitter extends EventEmitter<string> {
  static events = {
    EDITOR_CHANGE: 'editor-change',
    SCROLL_BEFORE_UPDATE: 'scroll-before-update',
    SCROLL_BLOT_MOUNT: 'scroll-blot-mount',
    SCROLL_BLOT_UNMOUNT: 'scroll-blot-unmount',
    SCROLL_OPTIMIZE: 'scroll-optimize',
    SCROLL_UPDATE: 'scroll-update',
    SCROLL_EMBED_UPDATE: 'scroll-embed-update',
    SELECTION_CHANGE: 'selection-change',
    TEXT_CHANGE: 'text-change',
    COMPOSITION_BEFORE_START: 'composition-before-start',
    COMPOSITION_START: 'composition-start',
    COMPOSITION_BEFORE_END: 'composition-before-end',
    COMPOSITION_END: 'composition-end',
  } as const;

  static sources = {
    API: 'api',
    SILENT: 'silent',
    USER: 'user',
  } as const;

  protected domListeners: Record<string, { node: Node; handler: Function }[]>;
  /** Events are ignored while this element is detached, as upstream does. */
  container?: HTMLElement;

  constructor() {
    super();
    this.domListeners = {};
    this.on('error', debug.error);
  }

  emit(...args: unknown[]): boolean {
    debug.log.call(debug, ...args);
    // @ts-expect-error
    return super.emit(...args);
  }

  handleDOM = (event: Event) => {
    if (this.container && !this.container.isConnected) return;
    (this.domListeners[event.type] || []).forEach(({ node, handler }) => {
      if (event.target === node || node.contains(event.target as Node)) {
        handler(event);
      }
    });
  };

  listenDOM(eventName: string, node: Node, handler: EventListener) {
    if (!this.domListeners[eventName]) {
      this.domListeners[eventName] = [];
      document.addEventListener(eventName, this.handleDOM);
    }
    this.domListeners[eventName].push({ node, handler });
  }

  destroy() {
    Object.keys(this.domListeners).forEach((eventName) => {
      document.removeEventListener(eventName, this.handleDOM);
    });
    this.domListeners = {};
    this.removeAllListeners();
  }
}

export type EmitterSource =
  (typeof Emitter.sources)[keyof typeof Emitter.sources];

export default Emitter;
