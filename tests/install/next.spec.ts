import { randomUUID } from 'node:crypto';
import { expect, type Page, test } from '@playwright/test';

const body = (page: Page) => page.getByRole('textbox', { name: '본문' });
const status = (page: Page) => page.getByRole('status').last();
const save = (page: Page) =>
  page.getByRole('button', { name: '저장', exact: true }).click();
const article = (page: Page) => page.locator('article');

/** 테스트마다 다른 글을 써서 서버의 상태를 나누지 않는다. */
async function open(page: Page, id = randomUUID()) {
  // 편집기는 편집 화면이 브라우저에서 켜진 뒤에 만들어진다.
  await page.goto(`/posts/${id}/edit`);
  await expect(body(page)).toBeVisible();
  return id;
}

test('제목에서 본문으로 옮겨 쓰고, 저장하고, 열람하고, 다시 고친다', async ({
  page,
  browserName,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  const id = await open(page);
  await page.getByRole('textbox', { name: '제목' }).fill('회의');
  if (browserName === 'webkit') await body(page).click();
  else {
    // 도구 모음을 한 번 지나 본문으로 간다.
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await expect(body(page)).toBeFocused();
  }
  await page.keyboard.type('안건');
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
  await expect(body(page).locator('img[src^="/files/"]')).toHaveCount(1);
  await save(page);
  await expect(status(page)).toHaveText('저장했습니다.');

  // 자바스크립트 없이 받은 HTML에 본문이 들어 있어야 서버에서 출력한 것이다.
  const html = await (await page.request.get(`/posts/${id}`)).text();
  expect(html).toContain('<p>안건<img src="/files/');
  await page.goto(`/posts/${id}`);
  await expect(article(page)).toHaveText('안건');
  await page.getByRole('link', { name: '수정' }).click();
  await expect(body(page)).toHaveText('안건');
  expect(errors).toEqual([]);
});

test('열람 화면은 편집 엔진을 내려받지 않는다', async ({ page }) => {
  const id = await open(page);
  const scripts: string[] = [];
  page.on('response', async (response) => {
    if (response.request().resourceType() !== 'script') return;
    scripts.push(await response.text().catch(() => ''));
  });
  await page.goto(`/posts/${id}`, { waitUntil: 'networkidle' });
  expect(scripts.length).toBeGreaterThan(0);
  expect(scripts.some((code) => code.includes('ql-editor'))).toBe(false);
});

test('오프라인에서 저장하지 못한 글은 새로 고쳐도 남는다', async ({
  page,
  context,
}) => {
  const id = await open(page);
  await body(page).click();
  await page.keyboard.type('중요한 글');
  await context.setOffline(true);
  await save(page);
  await expect(status(page)).toContainText('저장하지 못했습니다');
  await expect(body(page)).toHaveText('중요한 글');
  await context.setOffline(false);
  await page.reload();
  await expect(status(page)).toContainText('초안을 불러왔습니다');
  await expect(body(page)).toHaveText('중요한 글');
  await save(page);
  await expect(status(page)).toHaveText('저장했습니다.');
  await page.goto(`/posts/${id}`);
  await expect(article(page)).toHaveText('중요한 글');
});

test('늦게 온 저장 응답이 이어 쓴 글을 덮거나 저장됨으로 만들지 않는다', async ({
  page,
}) => {
  const id = await open(page);
  let release = () => {};
  const isHeld = new Promise<void>((resolve) => (release = resolve));
  let requests = 0;
  await page.route('**/api/posts/**', async (route) => {
    requests += 1;
    const response = await route.fetch();
    if (requests === 1) await isHeld;
    await route.fulfill({ response });
  });
  await body(page).click();
  await page.keyboard.type('첫째');
  await save(page);
  await expect(status(page)).toHaveText('저장하는 중');
  await body(page).click();
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.type(' 둘째');
  release();
  await expect(status(page)).toContainText('저장하지 않은 변경');
  await expect(body(page)).toHaveText('첫째 둘째');
  await save(page);
  await expect(status(page)).toHaveText('저장했습니다.');
  expect(requests).toBe(2);
  await page.goto(`/posts/${id}`);
  await expect(article(page)).toHaveText('첫째 둘째');
});

for (const [choice, expected] of [
  ['내 글로 저장', '둘째 탭'],
  ['서버의 글 불러오기', '첫째 탭'],
]) {
  test(`다른 탭이 먼저 저장했으면 알리고 고르게 한다: ${choice}`, async ({
    page,
    context,
  }) => {
    const id = await open(page);
    const other = await context.newPage();
    await open(other, id);
    await body(page).click();
    await page.keyboard.type('첫째 탭');
    await save(page);
    await expect(status(page)).toHaveText('저장했습니다.');

    await body(other).click();
    await other.keyboard.type('둘째 탭');
    await save(other);
    await expect(status(other)).toContainText('다른 곳에서');
    await expect(body(other)).toHaveText('둘째 탭');
    await page.goto(`/posts/${id}`);
    await expect(article(page)).toHaveText('첫째 탭');

    await other.getByRole('button', { name: choice }).click();
    await expect(body(other)).toHaveText(expected);
    await expect(other.getByRole('button', { name: choice })).toHaveCount(0);
    await expect(status(other)).toHaveText(/^(저장했습니다\.)?$/);
    await page.reload();
    await expect(article(page)).toHaveText(expected);
  });
}

test('서버는 규격 밖의 글과 모르는 이미지를 거절한다', async ({ request }) => {
  const put = (ops: unknown[], version = 1) =>
    request.put(`/api/posts/${randomUUID()}`, {
      data: {
        title: '',
        baseRevision: 0,
        document: { format: 'tt-delta', version, ops },
      },
    });
  const link = { link: 'javascript:alert(1)' };
  expect((await put([{ insert: '글\n' }])).status()).toBe(200);
  expect((await put([{ insert: '글\n' }], 2)).status()).toBe(400);
  expect((await put([{ insert: 'x', attributes: link }])).status()).toBe(400);
  expect(
    (await put([{ insert: { image: 'other' } }, { insert: '\n' }])).status(),
  ).toBe(400);
  const svg = await request.post('/api/images', { data: '<svg/>' });
  expect(svg.status()).toBe(415);
});
