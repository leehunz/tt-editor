import { expect, type Page, test } from '@playwright/test';
import { cell, doc, normalized } from '../fixtures/documents';
import { execute, expectOps, getOps, Ime, openCore } from './helpers';

test.skip(
  ({ browserName }) => browserName !== 'chromium',
  'CDP 조합은 Chromium에서만 가능하다',
);

const body = '#a [contenteditable]';

test('서식 경계에서 조합해도 중복·유실이 없다', async ({ page }) => {
  await openCore(page, {
    document: doc(
      { insert: '굵게', attributes: { bold: true } },
      { insert: '보통\n' },
    ),
  });
  await page.click(body);
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  const ime = await Ime.create(page);
  await ime.compose('ㅎ', '하', '한');
  await ime.commit('한');
  await ime.compose('ㄱ', '그', '글');
  await ime.commit('글');
  await expectOps(page, [
    { insert: '굵게한글', attributes: { bold: true } },
    { insert: '보통\n' },
  ]);
});

test('조합 확정마다 변경 이벤트는 한 번이고, 취소하면 없다', async ({
  page,
}) => {
  await openCore(page);
  await page.click(body);
  const ime = await Ime.create(page);
  await ime.compose('ㅎ', '하', '한');
  expect(await page.evaluate(() => window.changes.length)).toBe(0);
  await ime.commit('한');
  await expect.poll(() => page.evaluate(() => window.changes.length)).toBe(1);
  await ime.compose('ㄱ', '');
  await ime.commit('');
  await page.waitForTimeout(50);
  expect(await page.evaluate(() => window.changes.length)).toBe(1);
  await expectOps(page, [{ insert: '한\n' }]);
});

test('조합 중에는 안내 문구가 글자와 겹치지 않는다', async ({ page }) => {
  await openCore(page, { placeholder: '내용' });
  await page.click(body);
  const root = page.locator(body);
  await expect(root).toHaveClass(/ql-blank/);
  const ime = await Ime.create(page);
  await ime.compose('ㅎ');
  await expect(root).not.toHaveClass(/ql-blank/);
  await ime.compose('');
  await ime.commit('');
  await expect(root).toHaveClass(/ql-blank/);
});

test('조합 중 외부 교체는 미루고, 초안이 바뀌면 충돌로 알린다', async ({
  page,
}) => {
  await openCore(page, { document: doc({ insert: '본문\n' }) });
  await page.click(body);
  await page.keyboard.press('End');
  const ime = await Ime.create(page);
  await ime.compose('ㅎ', '하');
  const status = await page.evaluate(
    (server) => window.editor.setDocument(server).status,
    doc({ insert: '서버\n' }),
  );
  expect(status).toBe('deferred');
  await ime.compose('한');
  await ime.commit('한');
  await expect
    .poll(() => page.evaluate(() => window.conflicts))
    .toEqual([
      {
        document: doc({ insert: '서버\n' }),
        expectedRevision: 0,
        revision: 1,
      },
    ]);
  await expectOps(page, [{ insert: '본문한\n' }]);
});

test('조합 중 미룬 교체는 조합을 취소하면 적용한다', async ({ page }) => {
  await openCore(page, { document: doc({ insert: '본문\n' }) });
  await page.click(body);
  const ime = await Ime.create(page);
  await ime.compose('ㅎ', '하');
  await page.evaluate(
    (server) => window.editor.setDocument(server),
    doc({ insert: '서버\n' }),
  );
  await ime.compose('');
  await ime.commit('');
  await expectOps(page, [{ insert: '서버\n' }]);
  expect(await page.evaluate(() => window.conflicts)).toEqual([]);
});

test('조합 중 명령은 조합을 확정한 뒤 실행한다', async ({ page }) => {
  await openCore(page);
  await page.click(body);
  const ime = await Ime.create(page);
  await ime.compose('ㅎ', '하', '한');
  expect(await execute(page, 'list', 'bullet')).toBe(true);
  await expectOps(page, [
    { insert: '한' },
    { insert: '\n', attributes: { list: 'bullet' } },
  ]);
  // 이어서 입력하면 확정된 글자 뒤에 들어간다.
  await page.keyboard.type('a');
  expect((await getOps(page))[0]).toEqual({ insert: '한a' });
});

test('조합한 글자를 단계별로 실행 취소한다', async ({ page }) => {
  await openCore(page, { document: doc({ insert: '앞\n' }) });
  await page.click(body);
  await page.keyboard.press('End');
  const ime = await Ime.create(page);
  await ime.compose('ㅎ', '하', '한');
  await ime.commit('한');
  await expectOps(page, [{ insert: '앞한\n' }]);
  await execute(page, 'undo');
  await expectOps(page, [{ insert: '앞\n' }]);
  await execute(page, 'redo');
  await expectOps(page, [{ insert: '앞한\n' }]);
});

test.describe('표에서 조합', () => {
  const table = (...texts: string[]) =>
    normalized(
      { insert: '앞\n' },
      ...texts.flatMap((text, i) => cell(text, `r${i >> 1}`)),
      { insert: '끝\n' },
    );
  /** `from`번째 셀의 처음부터 `to`번째 셀의 처음까지 고른다. */
  const select = (page: Page, from: number, to = from) =>
    page.evaluate(
      ([a, b]) => {
        const cells = document.querySelectorAll('#a td');
        document.getSelection()!.setBaseAndExtent(cells[a], 0, cells[b], 0);
      },
      [from, to],
    );

  test('빈 셀에서 조합하고 곧바로 Tab과 Enter로 옮긴다', async ({ page }) => {
    await openCore(page, { document: table('', '', '', '') });
    await page.click(body);
    await select(page, 0);
    const ime = await Ime.create(page);
    await ime.compose('ㄱ', '가');
    await ime.commit('가');
    await page.keyboard.press('Tab');
    await ime.compose('ㄴ', '나');
    await ime.commit('나');
    await page.keyboard.press('Enter');
    await ime.compose('ㄷ', '다');
    await ime.commit('다');
    await expectOps(page, table('가', '나', '', '다').ops);
  });

  test('여러 셀을 고른 채 조합해도 셀의 경계가 남는다', async ({ page }) => {
    await openCore(page, { document: table('하나', '둘', '셋', '넷') });
    await page.click(body);
    await select(page, 0, 2);
    const ime = await Ime.create(page);
    await ime.compose('ㄱ', '가');
    await ime.commit('가');
    await expectOps(page, table('가', '', '셋', '넷').ops);
    await execute(page, 'undo');
    await expectOps(page, table('하나', '둘', '셋', '넷').ops);
  });
});
