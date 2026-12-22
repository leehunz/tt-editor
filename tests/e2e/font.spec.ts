import { expect, type Page, test } from '@playwright/test';
import type * as TT from '@tt-editor/core';
import { cell, doc, normalized } from '../fixtures/documents';
import { execute, expectOps, Ime, openCore, typeSlowly } from './helpers';

const fonts: TT.FontOption[] = [
  { id: 'serif-kr', label: '명조', family: '"Test Serif", serif' },
  { id: 'mono', label: '고정폭', family: 'monospace' },
];
const serif = { attributes: { font: 'serif-kr' } };

const body = (page: Page) => page.locator('#a [contenteditable]');
/** 버튼 이름에는 지금 글꼴이 붙는다. */
const picker = (page: Page) =>
  page.locator('#a').getByRole('button', { name: /^글꼴: / });
const option = (page: Page, name: string) =>
  page.getByRole('menuitemradio', { name, exact: true });
const familyOf = (page: Page, text: string) =>
  body(page)
    .getByText(text, { exact: true })
    .evaluate((element) => getComputedStyle(element).fontFamily);

/** 첫 줄의 글자를 고른다. */
const select = (page: Page, start: number, end: number) =>
  page.evaluate(
    ([from, to]) => {
      const root = document.querySelector<HTMLElement>('#a [contenteditable]')!;
      root.focus();
      const text = root.firstElementChild!.firstChild!;
      document.getSelection()!.setBaseAndExtent(text, from, text, to);
    },
    [start, end],
  );

test('목록에서 글꼴을 골라 바꾸고 기본으로 되돌린다', async ({ page }) => {
  const document = doc({ insert: '앞 가운데 뒤\n' });
  await openCore(page, { preset: 'board', fonts, document });
  await select(page, 2, 5);
  await expect(picker(page)).toHaveAccessibleName('글꼴: 기본 글꼴');
  await picker(page).click();
  await expect(page.getByRole('menuitemradio')).toHaveText([
    '기본 글꼴',
    '명조',
    '고정폭',
  ]);
  await expect(option(page, '기본 글꼴')).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await option(page, '명조').click();
  await expectOps(page, [
    { insert: '앞 ' },
    { insert: '가운데', ...serif },
    { insert: ' 뒤\n' },
  ]);
  await expect(body(page)).toBeFocused();
  await expect(picker(page)).toHaveAccessibleName('글꼴: 명조');
  expect(await familyOf(page, '가운데')).toContain('Test Serif');

  // 키보드만으로 바꾼다. 메뉴는 지금 글꼴에서 시작한다.
  await picker(page).focus();
  await page.keyboard.press('Enter');
  await expect(option(page, '명조')).toBeFocused();
  await page.keyboard.press('Home');
  await page.keyboard.press('Enter');
  await expectOps(page, document.ops);
  await expect(page.getByRole('menu')).toHaveCount(0);
  await execute(page, 'font', 'serif-kr');
  await expect(picker(page)).toHaveAccessibleName('글꼴: 명조');

  await page.keyboard.press('ControlOrMeta+a');
  await expect(picker(page)).toHaveAccessibleName('글꼴: 여러 글꼴');
  await execute(page, 'clearFormat');
  await expectOps(page, document.ops);
});

test('묶음 이름이 있으면 제목으로 나눠 보여 준다', async ({ page }) => {
  const grouped = [
    { ...fonts[0], group: '한글' },
    { ...fonts[1], group: '기타' },
  ];
  await openCore(page, { preset: 'board', fonts: grouped });
  await picker(page).click();
  const group = page.getByRole('group', { name: '한글' });
  await expect(group.getByRole('menuitemradio')).toHaveText(['명조']);
  // 제목은 건너뛰고 묶음을 넘나든다.
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(option(page, '고정폭')).toBeFocused();
});

test('고르기만 하고 이어서 쓰면 그 글꼴로 들어간다', async ({ page }) => {
  await openCore(page, { preset: 'board', fonts });
  await body(page).click();
  await picker(page).click();
  await option(page, '명조').click();
  await typeSlowly(page, 'ab');
  await expectOps(page, [{ insert: 'ab', ...serif }, { insert: '\n' }]);
});

test('조합 중에 글꼴을 골라도 글자가 남는다', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'CDP 조합은 Chromium에서만 가능하다');
  await openCore(page, { preset: 'board', fonts });
  await body(page).click();
  const ime = await Ime.create(page);
  await ime.compose('ㅎ', '한');
  await picker(page).click();
  await option(page, '명조').click();
  await ime.compose('ㄱ', '글');
  await ime.commit('글');
  await expectOps(page, [
    { insert: '한' },
    { insert: '글', ...serif },
    { insert: '\n' },
  ]);
});

test('여러 셀의 글꼴을 한 번에 바꾼다', async ({ page }) => {
  const table = (attributes: object) =>
    normalized(
      { insert: '가', ...attributes },
      ...cell('', 'r1'),
      { insert: '나', ...attributes },
      ...cell('', 'r1'),
      { insert: '\n' },
    );
  await openCore(page, { fonts, document: table({}) });
  await body(page).focus();
  await page.keyboard.press('ControlOrMeta+a');
  expect(await execute(page, 'font', 'serif-kr')).toBe(true);
  await expectOps(page, table(serif).ops);
});

test('글꼴을 주지 않으면 목록이 없고 저장된 글꼴은 지켜진다', async ({
  page,
}) => {
  const document = doc({ insert: '글', ...serif }, { insert: '\n' });
  await openCore(page, { preset: 'board', document });
  await expect(picker(page)).toHaveCount(0);
  await expectOps(page, document.ops);
  expect(await familyOf(page, '글')).toBe(
    await body(page).evaluate((root) => getComputedStyle(root).fontFamily),
  );
  expect(await execute(page, 'font', 'serif-kr')).toBe(false);
  // 지정된 글꼴을 없애는 일은 목록이 없어도 할 수 있다.
  await select(page, 0, 0);
  await page.keyboard.press('ControlOrMeta+a');
  expect(await execute(page, 'font', null)).toBe(true);
  await expectOps(page, [{ insert: '글\n' }]);
});

test('채팅은 formats에 글꼴을 더했을 때만 목록이 생긴다', async ({ page }) => {
  await openCore(page, { preset: 'chat', fonts });
  await expect(page.locator('#a .tt-select')).toHaveCount(0);
  await openCore(page, { preset: 'chat', fonts, formats: ['font'] });
  await expect(page.locator('#a .tt-select')).toHaveCount(1);
});

test('목록에 없는 글꼴과 잘못된 ID는 쓰지 않는다', async ({ page }) => {
  await openCore(page, { fonts });
  expect(await execute(page, 'font', 'unknown')).toBe(false);
  const message = await page.evaluate(() => {
    try {
      window.tt.createEditor(document.querySelector('#b')!, {
        fonts: [{ id: '맑은 고딕', label: '맑은 고딕', family: 'serif' }],
      });
      return '';
    } catch (error) {
      return (error as Error).message;
    }
  });
  expect(message).toContain('맑은 고딕');
  await expect(page.locator('#b *')).toHaveCount(0);
});

test('붙여넣은 글은 편집기의 글꼴 ID만 남긴다', async ({ page }) => {
  await openCore(page, { preset: 'board', fonts });
  await body(page).click();
  await body(page).evaluate((root) => {
    const html = `<p><span data-tt-font="serif-kr" style="font-family: 'Test Serif'">가</span
><span data-font="icon">나</span><span style="font-family: monospace">다</span></p>`;
    const event = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'clipboardData', {
      value: {
        files: [],
        getData: (type: string) => (type === 'text/html' ? html : ''),
      },
    });
    root.dispatchEvent(event);
  });
  await expectOps(page, [{ insert: '가', ...serif }, { insert: '나다\n' }]);
});
