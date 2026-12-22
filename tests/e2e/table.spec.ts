import { expect, type Page, test } from '@playwright/test';
import { cell, normalized } from '../fixtures/documents';
import { execute, expectOps, getOps, openCore } from './helpers';

const body = (page: Page) => page.locator('#a [contenteditable]');
const button = (page: Page, name: string) =>
  page.locator('#a').getByRole('button', { name, exact: true });

/** 화면의 표를 글자의 2차원 배열로 읽는다. */
const grids = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLTableElement>('#a table')].map((table) =>
      [...table.rows].map((row) =>
        [...row.cells].map((td) => td.textContent ?? ''),
      ),
    ),
  );
const expectGrid = (page: Page, grid: string[][]) =>
  expect.poll(() => grids(page)).toEqual([grid]);

const cells = [
  ...cell('가', 'r1'),
  ...cell('나', 'r1'),
  ...cell('다', 'r2'),
  ...cell('라', 'r2'),
];
const twoByTwo = normalized({ insert: '앞\n' }, ...cells, { insert: '뒤\n' });

/** `from`번째 줄의 글자 위치에서 `to`번째 줄의 글자 위치까지 고른다. */
const select = (
  page: Page,
  from: [line: number, offset: number],
  to: [line: number, offset: number] = from,
) =>
  page.evaluate(
    ([a, b]) => {
      const root = document.querySelector<HTMLElement>('#a [contenteditable]')!;
      root.focus();
      const lines = root.querySelectorAll('p, td');
      const point = ([line, offset]: number[]) => {
        const text = lines[line].firstChild as Node;
        return (text instanceof Text ? [text, offset] : [lines[line], 0]) as [
          Node,
          number,
        ];
      };
      document.getSelection()!.setBaseAndExtent(...point(a), ...point(b));
    },
    [from, to],
  );

/** 저장하고 다시 열어도 같은지 확인한다. */
const expectReload = async (page: Page) => {
  const { before, after, issues } = await page.evaluate(() => {
    const saved = JSON.parse(JSON.stringify(window.editor.getDocument()));
    const result = window.editor.setDocument(saved);
    return {
      before: saved.ops,
      after: window.editor.getDocument().ops,
      issues: result.status,
    };
  });
  expect(issues).toBe('applied');
  expect(after).toEqual(before);
};

test('키보드만으로 표를 넣고 채운 뒤 저장하고 다시 연다', async ({ page }) => {
  await openCore(page, { preset: 'board' });
  await body(page).focus();
  await page.keyboard.type('앞');
  await page.keyboard.press('Alt+F10');
  for (let i = 0; i < 30; i += 1) {
    if (await button(page, '표').evaluate((b) => b === document.activeElement))
      break;
    await page.keyboard.press('ArrowRight');
  }
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: '표 넣기' });
  await expect(dialog.getByLabel('행')).toBeFocused();
  await page.keyboard.type('200');
  await page.keyboard.press('Enter');
  await expect(dialog.getByRole('alert')).toContainText('100');
  await dialog.getByLabel('행').fill('2');
  await dialog.getByLabel('열').fill('2');
  await page.keyboard.press('Enter');
  await expect(body(page)).toBeFocused();
  await expect(button(page, '표')).toHaveAttribute('aria-pressed', 'true');

  for (const text of ['가', '나', '다', '라']) {
    await page.keyboard.type(text);
    await page.keyboard.press('Tab');
  }
  // 마지막 셀에서 Tab을 누르면 행이 늘어난다.
  await page.keyboard.type('마');
  await expectGrid(page, [
    ['가', '나'],
    ['다', '라'],
    ['마', ''],
  ]);
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.type('+');
  await page.keyboard.press('Enter');
  await page.keyboard.type('바');
  // 마지막 행에서 Enter를 누르면 표 아래로 나간다.
  await page.keyboard.press('Enter');
  await page.keyboard.type('뒤');
  await expectGrid(page, [
    ['가', '나'],
    ['다', '라+'],
    ['마', '바'],
  ]);
  await expect(body(page).locator('p')).toHaveText(['앞', '뒤']);
  await expectReload(page);
});

test('행·열을 넣고 지우고, 한 번씩 실행 취소하고 다시 실행한다', async ({
  page,
}) => {
  await openCore(page, { document: twoByTwo });
  const original = [
    ['가', '나'],
    ['다', '라'],
  ];
  for (const [line, command, payload, expected] of [
    [2, 'insertRow', ['above'], [['', ''], ...original]],
    [2, 'insertRow', ['below'], [original[0], ['', ''], original[1]]],
    [4, 'insertRow', ['below'], [...original, ['', '']]],
    [2, 'insertColumn', ['before'], original.map(([a, b]) => [a, '', b])],
    [4, 'insertColumn', ['after'], original.map((row) => [...row, ''])],
    [1, 'deleteRow', [], [original[1]]],
    [3, 'deleteRow', [], [original[0]]],
    [1, 'deleteColumn', [], [['나'], ['라']]],
    [4, 'deleteColumn', [], [['가'], ['다']]],
  ] as const) {
    await select(page, [line, 0]);
    expect(await execute(page, command, ...payload)).toBe(true);
    expect(await grids(page)).toEqual([expected]);
    // 바꾼 뒤에도 커서가 표 안에 있어 이어서 고칠 수 있다.
    expect(
      await page.evaluate(() => window.editor.getActiveFormats().table),
    ).toBe(true);
    await execute(page, 'undo');
    await expectOps(page, twoByTwo.ops);
    await execute(page, 'redo');
    expect(await grids(page)).toEqual([expected]);
    await execute(page, 'undo');
    await expectOps(page, twoByTwo.ops);
  }
  await select(page, [1, 0]);
  await execute(page, 'deleteRow');
  await execute(page, 'deleteRow');
  await expectOps(page, [{ insert: '앞\n뒤\n' }]);
  await execute(page, 'undo');
  await execute(page, 'undo');
  await expectOps(page, twoByTwo.ops);
});

test('표 메뉴를 키보드로 쓴다', async ({ page }) => {
  await openCore(page, { preset: 'board', document: twoByTwo });
  await select(page, [1, 1]);
  await button(page, '표').click();
  const menu = page.getByRole('menu', { name: '표' });
  await expect(menu.getByRole('menuitem').first()).toBeFocused();
  await expect(button(page, '표')).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(menu).toHaveCount(0);
  await expect(body(page)).toBeFocused();
  await expectGrid(page, [
    ['가', '나'],
    ['', ''],
    ['다', '라'],
  ]);
  await button(page, '표').click();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(button(page, '표')).toHaveAttribute('aria-expanded', 'false');
});

test.describe('셀의 경계는 지워지지 않는다', () => {
  test('셀 앞뒤와 표 바깥에서 Backspace와 Delete', async ({ page }) => {
    await openCore(page, { document: twoByTwo });
    const keys = [
      [2, 0, 'Backspace'],
      [2, 0, 'ControlOrMeta+Backspace'],
      [1, 1, 'Delete'],
      [4, 1, 'Delete'],
      [5, 0, 'Backspace'],
      [0, 1, 'Delete'],
    ] as const;
    for (const [line, offset, key] of keys) {
      await select(page, [line, offset]);
      await page.keyboard.press(key);
      await page.waitForTimeout(30);
      expect(await getOps(page)).toEqual(twoByTwo.ops);
    }
    // 표 아래 줄 맨 앞에서 Backspace를 누르면 마지막 셀로 간다.
    await select(page, [5, 0]);
    await page.keyboard.press('Backspace');
    await page.keyboard.type('+');
    await expect.poll(async () => (await grids(page))[0][1][1]).toBe('라+');
  });

  test('여러 셀을 골라 지우면 글만 지워진다', async ({ page }) => {
    for (const key of ['Backspace', 'Delete', 'x']) {
      await openCore(page, { document: twoByTwo });
      await select(page, [1, 0], [3, 1]);
      await page.keyboard.press(key);
      await expectGrid(page, [
        [key === 'x' ? 'x' : '', ''],
        ['', '라'],
      ]);
      await execute(page, 'undo');
      await expectOps(page, twoByTwo.ops);
    }
  });

  test('표에 걸친 선택은 바깥 글과 셀 안의 글만 지운다', async ({ page }) => {
    const before = { insert: '앞글\n중간\n' };
    const document = normalized(before, ...cells, { insert: '뒷글\n' });
    await openCore(page, { document });
    await select(page, [0, 1], [3, 1]);
    await page.keyboard.press('Backspace');
    const partial = normalized(
      { insert: '앞\n' },
      ...cell('', 'r1'),
      ...cell('', 'r1'),
      ...cells.slice(4),
      { insert: '뒷글\n' },
    );
    await expectOps(page, partial.ops);
    await execute(page, 'undo');
    await expectOps(page, document.ops);
    await select(page, [5, 0], [6, 1]);
    await page.keyboard.press('Backspace');
    const tail = [...cell('', 'r2'), { insert: '글\n' }];
    await expectOps(
      page,
      normalized(before, ...cells.slice(0, 6), ...tail).ops,
    );
    // 표를 통째로 포함한 선택은 표도 지운다.
    await execute(page, 'undo');
    await select(page, [0, 1], [6, 1]);
    await page.keyboard.press('Enter');
    await expectOps(page, [{ insert: '앞\n글\n' }]);
  });

  test('전체를 골라 지우면 빈 문서가 된다', async ({ page }) => {
    await openCore(page, { document: normalized(...cells) });
    await body(page).focus();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.press('Delete');
    await expectOps(page, [{ insert: '\n' }]);
    await expect(page.locator('#a table')).toHaveCount(0);
    await page.keyboard.type('a');
    await expectOps(page, [{ insert: 'a\n' }]);
  });

  test('브라우저가 셀을 직접 지워도 저장할 수 있는 표로 남는다', async ({
    page,
  }) => {
    await openCore(page, { document: twoByTwo });
    await page.evaluate(() => document.querySelector('#a td')!.remove());
    await expectGrid(page, [
      ['나', ''],
      ['다', '라'],
    ]);
    await expectReload(page);
    await expectGrid(page, [
      ['나', ''],
      ['다', '라'],
    ]);
  });
});

test('빈 셀 앞의 줄을 지웠다가 되돌려도 셀에 커서를 둘 수 있다', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const document = normalized(
    { insert: '가\n' },
    ...cell('', 'r1'),
    ...cell('', 'r1'),
    { insert: '끝\n' },
  );
  await openCore(page, { document });
  await select(page, [0, 0], [1, 0]);
  await page.keyboard.press('Delete');
  await expect(body(page).locator('p')).toHaveText(['끝']);
  await execute(page, 'undo');
  await expectOps(page, document.ops);
  await expect(body(page).locator('td > br')).toHaveCount(2);
  await select(page, [1, 0]);
  await page.keyboard.type('나');
  await expectGrid(page, [['나', '']]);
  expect(errors).toEqual([]);
});

test('표가 맨 앞이면 위 화살표로 앞에 단락을 만든다', async ({ page }) => {
  const table = normalized(...cells);
  await openCore(page, { document: table });
  await select(page, [2, 0]);
  await page.keyboard.press('ArrowUp');
  await page.waitForTimeout(30);
  // 두 번째 행이 아니라 첫 행에서만 만든다.
  expect((await getOps(page)).length).toBe(table.ops.length);
  await select(page, [0, 0]);
  await page.keyboard.press('ArrowUp');
  await page.keyboard.type('앞');
  await expectOps(page, normalized({ insert: '앞\n' }, ...cells).ops);
});

test('칸을 눌러 크기를 고르고, 훑어보기만 하면 입력한 값이 남는다', async ({
  page,
}) => {
  await openCore(page, { preset: 'board' });
  await body(page).focus();
  await button(page, '표').click();
  const dialog = page.getByRole('dialog', { name: '표 넣기' });
  const rows = dialog.getByLabel('행');
  await rows.fill('12');
  const cells = dialog.locator('.tt-size-picker span');
  await cells.nth(13).hover();
  await expect(rows).toHaveValue('2');
  await dialog.getByRole('button', { name: '취소' }).hover();
  await expect(rows).toHaveValue('12');
  await cells.nth(13).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('#a tr')).toHaveCount(2);
  await expect(page.locator('#a td')).toHaveCount(8);
});

test('셀에서 단락 종류는 바꿀 수 없고 글자 서식은 쓸 수 있다', async ({
  page,
}) => {
  await openCore(page, { preset: 'board', document: twoByTwo });
  await select(page, [1, 0], [2, 1]);
  for (const name of ['문단 종류: 본문', '글머리 목록']) {
    await expect(button(page, name)).toHaveAttribute('aria-disabled', 'true');
  }
  expect(await execute(page, 'header', 1)).toBe(false);
  expect(await execute(page, 'header', null)).toBe(false);
  expect(await execute(page, 'blockquote')).toBe(false);
  expect(await execute(page, 'codeBlock')).toBe(false);
  expect(await execute(page, 'insertTable', 1, 1)).toBe(false);
  expect(await execute(page, 'bold')).toBe(true);
  await expect(page.locator('#a td strong')).toHaveText(['가', '나']);
  await execute(page, 'clearFormat');
  await expectOps(page, twoByTwo.ops);
});

test('셀에 넣은 여러 줄 글은 한 단락이 된다', async ({ page }) => {
  await openCore(page, { document: twoByTwo });
  await select(page, [1, 1]);
  await execute(page, 'insertText', '\n1\n2');
  expect((await grids(page))[0][0][0]).toBe('가 1 2');
  await expectReload(page);
});

test('붙어 있는 표와 한 셀짜리 행도 그대로 열린다', async ({ page }) => {
  const tables = normalized(
    ...cell('가', 'r1', 'a'),
    ...cell('나', 'r2', 'a'),
    ...cell('다', 'r1', 'b'),
    { insert: '\n' },
  );
  await openCore(page, { document: tables });
  expect(await grids(page)).toEqual([[['가'], ['나']], [['다']]]);
  await expectOps(page, tables.ops);
  // 표 사이에는 아래 화살표로 단락을 만든다.
  await page.evaluate(() => {
    const root = document.querySelector<HTMLElement>('#a [contenteditable]')!;
    root.focus();
    document.getSelection()!.collapse(root.querySelectorAll('td')[1], 1);
  });
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('#a table + p + table')).toHaveCount(1);
});

test('큰 표도 열고 고칠 수 있다', async ({ page }) => {
  const ops = Array.from({ length: 200 }, (_, r) =>
    Array.from({ length: 10 }, (_, c) => cell(`${r}-${c}`, `r${r}`)).flat(),
  ).flat();
  await openCore(page, { document: normalized(...ops) });
  expect((await grids(page))[0]).toHaveLength(200);
  await page.locator('#a td').nth(1000).click();
  expect(await execute(page, 'insertColumn', 'before')).toBe(true);
  expect(await execute(page, 'insertRow', 'above')).toBe(true);
  const [grid] = await grids(page);
  expect(grid).toHaveLength(201);
  expect(new Set(grid.map((row) => row.length))).toEqual(new Set([11]));
  await expectReload(page);
});
