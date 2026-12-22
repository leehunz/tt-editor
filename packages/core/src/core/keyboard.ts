import { EnterGuard } from './enter.js';
import type { CommandName } from './command-types.js';

export const isApple = () => /Mac|iP(hone|ad|od)/.test(navigator.platform);

/** 단축키의 글자. 도구 모음의 안내와 실제 동작이 어긋나지 않게 여기서만 정한다. */
export const SHORTCUTS = {
  bold: 'B',
  italic: 'I',
  underline: 'U',
  link: 'K',
  undo: 'Z',
} as const satisfies Partial<Record<CommandName, string>>;

type ShortcutAction = keyof typeof SHORTCUTS | 'redo';

export interface KeyboardActions {
  run(action: Exclude<ShortcutAction, 'link'>): void;
  /** 도구 모음이 없는 편집기에는 없다. */
  openLink?: () => void;
  focusToolbar?: () => void;
  /** 있으면 Enter가 줄을 바꾸는 대신 이 함수를 부른다. */
  submit?: () => void;
  /** 확장이 키를 처리했으면 `true`. 조합 중에는 부르지 않는다. */
  extension(event: KeyboardEvent): boolean;
}

/** 한글 자판이면 `key`가 'ㅠ'처럼 오므로 자판의 물리적 위치로 읽는다. */
function letter(event: KeyboardEvent) {
  if (/^[a-z]$/i.test(event.key)) return event.key.toUpperCase();
  return /^Key([A-Z])$/.exec(event.code)?.[1];
}

/** `Mod+Shift+H` 같은 단축키인지 확인하는 함수를 만든다. */
export function matchShortcut(shortcut: string) {
  const parts = shortcut.split('+').map((part) => part.trim().toLowerCase());
  const key = parts.pop();
  if (!key || parts.some((part) => !['mod', 'shift', 'alt'].includes(part))) {
    throw new Error(`Invalid shortcut: ${shortcut}`);
  }
  return (event: KeyboardEvent) => {
    const apple = isApple();
    const [mod, other] = apple
      ? [event.metaKey, event.ctrlKey]
      : [event.ctrlKey, event.metaKey];
    const digit = /^Digit(\d)$/.exec(event.code)?.[1];
    const pressed = letter(event) ?? digit ?? event.key;
    return (
      mod === parts.includes('mod') &&
      !other &&
      event.shiftKey === parts.includes('shift') &&
      event.altKey === parts.includes('alt') &&
      pressed.toLowerCase() === key
    );
  };
}

function shortcut(event: KeyboardEvent): ShortcutAction | null {
  const apple = isApple();
  const isModified = apple
    ? event.metaKey && !event.ctrlKey
    : event.ctrlKey && !event.metaKey;
  // Ctrl+Alt는 AltGr로 글자를 입력하는 자판과 겹친다.
  if (!isModified || event.altKey) return null;
  const key = letter(event);
  if (event.shiftKey) return key === 'Z' ? 'redo' : null;
  if (key === 'Y' && !apple) return 'redo';
  const names = Object.keys(SHORTCUTS) as (keyof typeof SHORTCUTS)[];
  return names.find((name) => SHORTCUTS[name] === key) ?? null;
}

/**
 * 본문의 단축키를 한곳에서 처리한다. 엔진보다 먼저 받도록 `body`의 캡처 단계에서
 * 듣고, 처리한 키는 `preventDefault()`로 엔진과 브라우저가 다시 처리하지 않게 한다.
 */
export function listenKeyboard(body: HTMLElement, actions: KeyboardActions) {
  const enter = new EnterGuard(body);
  let leavesOnTab = false;

  const handle = (event: KeyboardEvent) => {
    const canLeave = leavesOnTab;
    if (event.key !== 'Shift') leavesOnTab = false;

    const enterKind = enter.read(event);
    const isComposing = event.isComposing || event.keyCode === 229;
    if (!isComposing && enterKind !== 'ignore' && actions.extension(event)) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (enterKind) {
      if (!actions.submit || event.shiftKey) return;
      if (enterKind === 'commit') return;
      event.preventDefault();
      if (enterKind === 'enter') actions.submit();
      return;
    }

    if (event.key === 'Escape' && !event.isComposing) {
      // 목록, 표, 코드 블록에서는 Tab을 안에서 쓰므로 Esc를 먼저 눌러 벗어나게 한다.
      leavesOnTab = true;
      return;
    }
    if (event.key === 'Tab' && canLeave) {
      event.stopPropagation();
      return;
    }
    if (event.key === 'F10' && event.altKey && actions.focusToolbar) {
      event.preventDefault();
      actions.focusToolbar();
      return;
    }

    const action = shortcut(event);
    if (!action || (action === 'link' && !actions.openLink)) return;
    // 쓰지 않는 서식이라도 브라우저가 편집 DOM을 직접 바꾸지 못하게 막는다.
    event.preventDefault();
    if (action === 'link') actions.openLink?.();
    else actions.run(action);
  };

  body.addEventListener('keydown', handle, true);
}
