import { expect, type Page, test } from '@playwright/test';
import { doc } from '../fixtures/documents';
import { expectOps, getOps, Ime, openCore, pasteFile } from './helpers';

const body = (page: Page) => page.locator('#a [contenteditable]');
const submits = (page: Page) => page.evaluate(() => window.submits);
const submitCount = (page: Page) => page.evaluate(() => window.submits.length);

/** 브라우저마다 다른 조합 확정 Enter의 이벤트 순서를 그대로 흉내 낸다. */
const dispatchEnter = (
  page: Page,
  ...events: {
    type: 'keydown' | 'keyup';
    key?: string;
    keyCode?: number;
    isComposing?: boolean;
  }[]
) =>
  body(page).evaluate(
    (root, list) =>
      list.map(({ type, ...init }) =>
        root.dispatchEvent(
          new KeyboardEvent(type, {
            key: 'Enter',
            code: 'Enter',
            bubbles: true,
            cancelable: true,
            ...init,
          }),
        ),
      ),
    events,
  );

test('Enter는 전송을 한 번 요청하고 본문은 그대로 둔다', async ({ page }) => {
  await openCore(page, { preset: 'chat' });
  await body(page).focus();
  await page.keyboard.type('안녕');
  await page.keyboard.press('Enter');
  await expect
    .poll(() => submits(page))
    .toEqual([
      {
        document: doc({ insert: '안녕\n' }),
        revision: await page.evaluate(() => window.editor.getRevision()),
        isEmpty: false,
      },
    ]);
  await expectOps(page, [{ insert: '안녕\n' }]);
});

test('Shift+Enter는 줄을 바꾸고 빈 목록 항목에서는 목록을 끝낸다', async ({
  page,
}) => {
  await openCore(page, { preset: 'chat' });
  await body(page).focus();
  await page.keyboard.type('- ');
  await page.keyboard.type('하나');
  await page.keyboard.press('Shift+Enter');
  await page.keyboard.press('Shift+Enter');
  await page.keyboard.type('끝');
  await expectOps(page, [
    { insert: '하나' },
    { insert: '\n', attributes: { list: 'bullet' } },
    { insert: '끝\n' },
  ]);
  expect(await submitCount(page)).toBe(0);
});

test('게시판에서는 Enter가 단락을 나누고 전송하지 않는다', async ({ page }) => {
  await openCore(page, { preset: 'board' });
  await body(page).focus();
  await page.keyboard.type('가');
  await page.keyboard.press('Enter');
  await page.keyboard.type('나');
  await expectOps(page, [{ insert: '가\n나\n' }]);
  expect(await submitCount(page)).toBe(0);
});

test('길게 눌러 반복된 Enter는 다시 보내지 않는다', async ({ page }) => {
  await openCore(page, { preset: 'chat', document: doc({ insert: '글\n' }) });
  await body(page).focus();
  await page.keyboard.down('Enter');
  await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  expect(await submitCount(page)).toBe(1);
  await expectOps(page, [{ insert: '글\n' }]);
});

test('비어 있어도 요청하고 비었다고 알린다', async ({ page }) => {
  await openCore(page, { preset: 'chat' });
  await body(page).focus();
  await page.keyboard.press('Enter');
  expect(await submits(page)).toMatchObject([{ isEmpty: true }]);
});

test.describe('한글 조합을 확정하는 Enter', () => {
  for (const [name, events] of [
    [
      '조합 표시가 있는 Enter 한 번',
      [{ type: 'keydown', isComposing: true, keyCode: 229 }],
    ],
    [
      'key가 Process로 오는 Enter',
      [{ type: 'keydown', key: 'Process', isComposing: true, keyCode: 229 }],
    ],
    [
      '조합이 끝난 뒤 keyCode 229로 오는 Enter (Safari)',
      [{ type: 'keydown', keyCode: 229 }],
    ],
    [
      '한 번 눌러 조합용과 일반 Enter가 이어서 오는 경우',
      [
        { type: 'keydown', isComposing: true, keyCode: 229 },
        { type: 'keydown', keyCode: 13 },
      ],
    ],
  ] as const) {
    test(`${name}: 보내지 않고, 뗀 뒤의 Enter에 한 번 보낸다`, async ({
      page,
    }) => {
      await openCore(page, {
        preset: 'chat',
        document: doc({ insert: '글\n' }),
      });
      await body(page).focus();
      const results = await dispatchEnter(
        page,
        ...events.map((event) => ({ ...event })),
      );
      // 첫 이벤트를 막으면 조합이 확정되지 않고, 나머지를 두면 줄이 바뀐다.
      expect(results).toEqual(events.map((_, i) => i === 0));
      await dispatchEnter(page, { type: 'keyup' });
      expect(await submitCount(page)).toBe(0);
      await expectOps(page, [{ insert: '글\n' }]);

      await dispatchEnter(
        page,
        { type: 'keydown', keyCode: 13 },
        { type: 'keyup' },
      );
      expect(await submitCount(page)).toBe(1);
      await expectOps(page, [{ insert: '글\n' }]);
    });
  }

  test('실제 조합을 거쳐도 확정한 글자까지 한 번만 보낸다', async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'CDP 조합은 Chromium에서만 가능하다');
    await openCore(page, { preset: 'chat' });
    await body(page).focus();
    const ime = await Ime.create(page);
    await ime.compose('ㅎ', '하', '한');
    await dispatchEnter(page, {
      type: 'keydown',
      isComposing: true,
      keyCode: 229,
    });
    await ime.commit('한');
    await dispatchEnter(
      page,
      { type: 'keydown', keyCode: 13 },
      { type: 'keyup' },
    );
    await expectOps(page, [{ insert: '한\n' }]);
    expect(await submitCount(page)).toBe(0);

    await page.keyboard.press('Enter');
    expect(await submits(page)).toMatchObject([
      { document: { ops: [{ insert: '한\n' }] } },
    ]);
    // 이어서 조합해도 앞 글자와 섞이지 않는다.
    await ime.compose('ㄱ', '그', '글');
    await ime.commit('글');
    await expectOps(page, [{ insert: '한글\n' }]);
  });

  test('조합 중 전송 버튼을 누르면 마지막 글자까지 보낸다', async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'CDP 조합은 Chromium에서만 가능하다');
    await openCore(page, { preset: 'chat' });
    await body(page).focus();
    const ime = await Ime.create(page);
    await ime.compose('ㅎ', '하', '한');
    await page.getByRole('button', { name: '보내기' }).click();
    await expect.poll(() => submitCount(page)).toBe(1);
    expect(await submits(page)).toMatchObject([
      { document: { ops: [{ insert: '한\n' }] } },
    ]);
    await expect(body(page)).toBeFocused();
  });
});

test('처리가 끝날 때까지 다시 요청하지 않고, 실패는 숨기지 않는다', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await openCore(page, { preset: 'chat', document: doc({ insert: '글\n' }) });
  await page.evaluate(() => {
    window.editor.on(
      'submit',
      () =>
        new Promise((_, reject) => {
          (window as any).fail = () => reject(new Error('네트워크'));
        }),
    );
  });
  const send = page.getByRole('button', { name: '보내기' });
  await body(page).focus();
  await page.keyboard.press('Enter');
  await expect(send).toHaveAttribute('aria-disabled', 'true');
  await page.keyboard.press('Enter');
  // Playwright의 click()은 aria-disabled 버튼이 풀리기를 기다린다.
  await send.dispatchEvent('click');
  expect(await submitCount(page)).toBe(1);

  await page.evaluate(() => (window as any).fail());
  await expect(send).toHaveAttribute('aria-disabled', 'false');
  await expect.poll(() => errors.join()).toContain('네트워크');
  expect(await getOps(page)).toEqual([{ insert: '글\n' }]);
  await page.keyboard.press('Enter');
  expect(await submitCount(page)).toBe(2);
});

test('도구 모음은 접혀 있고 버튼이나 Alt+F10으로 연다', async ({ page }) => {
  await openCore(page, { preset: 'chat' });
  const toolbar = page.getByRole('toolbar', { name: '도구 모음' });
  const toggle = page.getByRole('button', { name: '서식', exact: true });
  await expect(toolbar).toBeHidden();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await toggle.click();
  await expect(toolbar).toBeVisible();
  // 채팅에서 쓰지 않는 서식은 없다.
  await expect(page.getByRole('button', { name: '문단 종류' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '이미지' })).toHaveCount(0);
  await toggle.click();
  await expect(toolbar).toBeHidden();

  await body(page).focus();
  await page.keyboard.press('Alt+F10');
  await expect(page.getByRole('button', { name: '굵게' })).toBeFocused();
});

test('정한 높이까지 늘어난 뒤 안에서 스크롤하고 커서가 보인다', async ({
  page,
}) => {
  await openCore(page, { preset: 'chat' });
  await page.addStyleTag({ content: ':root { --tt-chat-max-height: 100px }' });
  const height = () => body(page).evaluate((el) => el.clientHeight);
  const initial = await height();
  await body(page).focus();
  await page.keyboard.press('Shift+Enter');
  expect(await height()).toBeGreaterThan(initial);
  for (let i = 0; i < 10; i += 1) await page.keyboard.press('Shift+Enter');
  await page.keyboard.type('끝');
  expect(await height()).toBeLessThanOrEqual(100);
  await expect
    .poll(() =>
      body(page).evaluate(
        (el) => el.scrollHeight - el.clientHeight - el.scrollTop,
      ),
    )
    .toBeLessThan(10);
});

test.describe('채팅 예제', () => {
  const input = (page: Page) =>
    page.getByRole('textbox', { name: '메시지 입력' });
  const messages = (page: Page) =>
    page.getByRole('list', { name: '메시지' }).locator('> li');

  test('성공하면 비우고 이어서 쓸 수 있다', async ({ page }) => {
    await page.goto('/chat.html');
    await input(page).click();
    await page.keyboard.type('첫째');
    await page.keyboard.press('Enter');
    await expect(messages(page)).toHaveText(['첫째']);
    await expect(input(page)).toHaveText('');
    await expect(input(page)).toBeFocused();
    await page.keyboard.type('둘째');
    await page.getByRole('button', { name: '보내기' }).click();
    await expect(messages(page)).toHaveText(['첫째', '둘째']);
  });

  test('실패하면 쓴 내용이 남아 다시 보낼 수 있다', async ({ page }) => {
    await page.goto('/chat.html');
    await page.getByLabel('전송 실패 흉내 내기').check();
    await input(page).click();
    await page.keyboard.type('중요한 글');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('alert')).toContainText('전송하지 못했습니다');
    await expect(input(page)).toHaveText('중요한 글');
    await expect(messages(page)).toHaveCount(0);
    await page.getByLabel('전송 실패 흉내 내기').uncheck();
    await input(page).press('Enter');
    await expect(messages(page)).toHaveText(['중요한 글']);
    await expect(input(page)).toHaveText('');
  });

  test('보내는 사이에 이어 쓴 글은 지우지 않는다', async ({ page }) => {
    await page.goto('/chat.html');
    await input(page).click();
    await page.keyboard.type('가');
    await page.keyboard.press('Enter');
    await page.keyboard.type('나');
    await expect(messages(page)).toHaveText(['가']);
    await expect(input(page)).toHaveText('가나');
  });
  test('첨부는 실패하면 남고, 보내면 함께 나간 뒤 비워진다', async ({
    page,
  }) => {
    const files = page.getByRole('list', { name: '첨부' }).locator('> li');
    await page.goto('/chat.html');
    for (const name of ['a.png', 'b.pdf', 'c.pdf']) {
      await input(page).evaluate(pasteFile, name);
    }
    await page.getByRole('button', { name: 'c.pdf 빼기' }).click();
    await expect(files).toHaveText([/a\.png/, /b\.pdf/]);
    await page.getByLabel('전송 실패 흉내 내기').check();
    await input(page).press('Enter');
    await expect(page.getByRole('alert')).toContainText('전송하지 못했습니다');
    await expect(files).toHaveCount(2);
    await page.getByLabel('전송 실패 흉내 내기').uncheck();
    // 본문이 비어 있어도 첨부가 있으면 보낸다.
    await input(page).press('Enter');
    await expect(messages(page)).toHaveText(['첨부: a.png, b.pdf']);
    await expect(files).toHaveCount(0);
  });
});
