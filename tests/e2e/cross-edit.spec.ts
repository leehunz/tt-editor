import { expect, test, type Page } from '@playwright/test';
import { fullDocument, mediaDocument } from '../fixtures/documents';
import { typeSlowly } from './helpers';

const stored = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('tt-editor-example')!));

const body = (page: Page) => page.getByRole('textbox', { name: '본문' });

async function open(page: Page, framework: string) {
  await page.goto(`/${framework.toLowerCase()}.html`);
  await expect(
    page.getByRole('heading', { name: framework, level: 1 }),
  ).toBeVisible();
  await body(page).click();
}

const save = (page: Page) =>
  page.getByRole('button', { name: '저장', exact: true }).click();

for (const order of [
  ['React', 'Vue', 'React'],
  ['Vue', 'React', 'Vue'],
]) {
  test(`${order.join(' → ')}로 이어서 편집해도 의도한 편집만 달라진다`, async ({
    page,
  }) => {
    const press = (name: string) =>
      page.getByRole('button', { name, exact: true }).click();

    await open(page, order[0]);
    await page.keyboard.type('안건 ');
    await press('굵게');
    await typeSlowly(page, '예산');
    await press('굵게');
    await page.keyboard.press('Enter');
    await page.keyboard.type('첫 항목');
    await press('글머리 목록');
    await expect(body(page)).toContainText('안건 예산');
    await expect(body(page)).toContainText('첫 항목');
    await save(page);
    const first = [
      { insert: '안건 ' },
      { insert: '예산', attributes: { bold: true } },
      { insert: '\n첫 항목' },
      { insert: '\n', attributes: { list: 'bullet' } },
    ];
    expect((await stored(page)).ops).toEqual(first);

    await open(page, order[1]);
    await expect(body(page)).toContainText('첫 항목');
    await page.keyboard.press('ControlOrMeta+End');
    await page.keyboard.press('Enter');
    await page.keyboard.type('둘째');
    await expect(body(page)).toContainText('둘째');
    for (let i = 0; i < 2; i += 1) {
      await page.keyboard.press('Shift+ArrowLeft');
    }
    await press('링크');
    await page.getByLabel('URL').fill('https://example.com');
    await press('적용');
    await save(page);
    const second = [
      ...first,
      { insert: '둘째', attributes: { link: 'https://example.com' } },
      { insert: '\n', attributes: { list: 'bullet' } },
    ];
    expect((await stored(page)).ops).toEqual(second);

    await open(page, order[2]);
    await expect(body(page)).toContainText('둘째');
    await save(page);
    expect((await stored(page)).ops).toEqual(second);
    await expect(page.getByRole('region', { name: '저장된 글' })).toHaveText(
      '안건 예산첫 항목둘째',
    );
  });
}

for (const [name, document] of [
  ['모든 서식', fullDocument],
  ['표와 이미지', mediaDocument],
] as const) {
  test(`${name}을 담은 문서가 두 어댑터를 거쳐도 그대로다`, async ({
    page,
  }) => {
    await page.goto('/index.html');
    await page.evaluate(
      (value) => localStorage.setItem('tt-editor-example', value),
      JSON.stringify(document),
    );
    const html: string[] = [];
    for (const framework of ['React', 'Vue', 'React']) {
      await open(page, framework);
      await save(page);
      expect(await stored(page)).toEqual(document);
      html.push(
        await page.getByRole('region', { name: '저장된 글' }).innerHTML(),
      );
    }
    expect(new Set(html).size).toBe(1);
  });
}

test('React에서 올린 이미지를 Vue에서 이어 편집한다', async ({ page }) => {
  await open(page, 'React');
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: '이미지', exact: true }).click();
  await (
    await chooser
  ).setFiles({
    name: '점.gif',
    mimeType: 'image/gif',
    buffer: Buffer.from(
      'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
      'base64',
    ),
  });
  await expect(body(page).locator('img[src^="data:image/gif"]')).toHaveCount(1);
  await save(page);
  const image = { insert: { image: expect.stringMatching(/^[\w-]{36}$/) } };
  expect((await stored(page)).ops).toEqual([image, { insert: '\n' }]);
  await expect(
    page.getByRole('region', { name: '저장된 글' }).locator('img'),
  ).toHaveAttribute('src', /^data:image\/gif/);

  await open(page, 'Vue');
  await expect(body(page).locator('img[src^="data:image/gif"]')).toHaveCount(1);
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.type('설명');
  await expect(body(page)).toHaveText('설명');
  await save(page);
  expect((await stored(page)).ops).toEqual([image, { insert: '설명\n' }]);
});

for (const framework of ['React', 'Vue']) {
  test(`${framework}: 입력 한 번에 변경 이벤트도 한 번이고 편집 DOM이 유지된다`, async ({
    page,
  }) => {
    // React 예제는 Strict Mode라서 마운트가 두 번 일어난다.
    await open(page, framework);
    await expect(page.locator('.tt-editor')).toHaveCount(1);
    const node = await body(page).elementHandle();
    await page.keyboard.type('a');
    await expect(page.locator('#changes')).toHaveText('1');
    await page.keyboard.type('b');
    await expect(page.locator('#changes')).toHaveText('2');
    // 변경마다 부모가 다시 렌더링되어도 같은 노드여야 한다.
    expect(await node!.evaluate((el) => el.isConnected)).toBe(true);
    await expect(body(page)).toHaveText('ab');
  });

  test(`${framework}: 열 수 없는 문서는 알리고 저장으로 덮어쓰지 않는다`, async ({
    page,
  }) => {
    const future = { format: 'tt-delta', version: 2, ops: [{ insert: 'x' }] };
    await page.goto('/index.html');
    await page.evaluate(
      (value) => localStorage.setItem('tt-editor-example', value),
      JSON.stringify(future),
    );
    await page.goto(`/${framework.toLowerCase()}.html`);
    await expect(page.getByRole('alert')).toContainText('unknown-version');
    await expect(body(page)).toHaveCount(0);
    await save(page);
    expect(await stored(page)).toEqual(future);
  });
}
