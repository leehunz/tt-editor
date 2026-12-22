import { type CDPSession, expect, type Page } from '@playwright/test';
import type * as TT from '@tt-editor/core';
import type { extensions } from '../../examples/cross-edit/src/extensions';

declare global {
  interface Window {
    tt: typeof TT;
    extensions: typeof extensions;
    editor: TT.TTEditor;
    changes: TT.ChangeEvent[];
    conflicts: TT.ConflictEvent[];
    submits: TT.SubmitRequestEvent[];
  }
}

/** core.html의 #a에 편집기를 만들고 이벤트를 window에 모은다. */
export async function openCore(page: Page, options: TT.EditorOptions = {}) {
  await page.goto('/core.html');
  await page.locator('html[data-ready=true]').waitFor();
  await page.evaluate((opts) => {
    window.changes = [];
    window.conflicts = [];
    window.submits = [];
    window.editor = window.tt.createEditor(document.querySelector('#a')!, opts);
    window.editor.on('change', (event) => window.changes.push(event));
    window.editor.on('conflict', (event) => window.conflicts.push(event));
    window.editor.on('submit', (event) => window.submits.push(event));
  }, options);
}

export const getOps = (page: Page) =>
  page.evaluate(() => window.editor.getDocument().ops);

/**
 * 문서가 `ops`가 될 때까지 기다린다. WebKit은 키 입력이 페이지에 반영되기 전에
 * Playwright의 입력 호출이 끝나므로 한 번만 읽으면 마지막 글자가 빠져 보인다.
 */
export const expectOps = (page: Page, ops: unknown) =>
  expect.poll(() => getOps(page)).toEqual(ops);

/**
 * 서식을 켠 직후의 입력에 쓴다. 원본에서 물려받은 제한으로, 키 이벤트 없는 입력이
 * 2ms 미만 간격으로 이어지면 WebKit·Firefox에서 글자가 어긋난다(docs/engine.md).
 * 사람의 입력에서는 나올 수 없는 간격이라 현실적인 간격을 둔다.
 */
export const typeSlowly = (page: Page, text: string) =>
  page.keyboard.type(text, { delay: 20 });

/** `locator.evaluate()`에 넘긴다. 클립보드에 파일을 넣는 표준 방법이 없어 이벤트를 만든다. */
export function pasteFile(element: Element, name: string) {
  const type = name.endsWith('.png') ? 'image/png' : 'application/pdf';
  const event = new Event('paste', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'clipboardData', {
    value: { files: [new File(['x'], name, { type })], getData: () => '' },
  });
  element.dispatchEvent(event);
}

export const execute = (page: Page, command: string, ...payload: unknown[]) =>
  page.evaluate(
    ([name, args]) =>
      (window.editor.execute as (...a: unknown[]) => boolean)(name, ...args),
    [command, payload] as const,
  );

/**
 * Chromium의 CDP로 조합을 흉내 낸다. 브라우저의 조합 경로는 실제로 타지만 운영체제
 * IME는 거치지 않으므로, 실제 IME 검수를 대신하지 않는다(docs/testing.md).
 */
export class Ime {
  private constructor(private cdp: CDPSession) {}

  static async create(page: Page) {
    return new Ime(await page.context().newCDPSession(page));
  }

  async compose(...steps: string[]) {
    for (const text of steps) {
      await this.cdp.send('Input.imeSetComposition', {
        text,
        selectionStart: text.length,
        selectionEnd: text.length,
      });
    }
  }

  async commit(text: string) {
    await this.cdp.send('Input.insertText', { text });
  }
}
