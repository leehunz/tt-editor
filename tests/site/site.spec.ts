import { type Browser, expect, test } from '@playwright/test';

test.beforeEach(async ({ context }) => {
  // 외부 웹폰트의 응답에 결과가 달라지지 않게 한다.
  await context.route(/googleapis|jsdelivr/, (route) => route.abort());
});

const HOMES = [
  {
    path: '/en',
    lang: 'en',
    title: 'Try editing this post',
    tabs: { chat: 'Chat', saved: 'Saved result' },
    message: 'Message',
    messages: 'Messages',
  },
  {
    path: '/ko',
    lang: 'ko',
    title: '글을 쓰면서 둘러보세요',
    tabs: { chat: '채팅', saved: '저장 결과' },
    message: '메시지 입력',
    messages: '메시지',
  },
];

for (const home of HOMES) {
  test(`데모에서 쓴 글이 저장 결과에 보인다 (${home.lang})`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(home.path);
    await expect(page.locator('html')).toHaveAttribute('lang', home.lang);
    await page
      .locator('#board [contenteditable]')
      .getByText(home.title)
      .click();
    await page.keyboard.press('End');
    await page.keyboard.type('!!');
    await page.getByRole('tab', { name: home.tabs.saved }).click();
    await expect(page.locator('#saved h1')).toHaveText(`${home.title}!!`);
    await expect(page.locator('#saved .json')).toContainText(`${home.title}!!`);
    expect(errors).toEqual([]);
  });

  test(`데모 채팅은 Enter로 보내고 입력란을 비운다 (${home.lang})`, async ({
    page,
  }) => {
    await page.goto(home.path);
    await page.getByRole('tab', { name: home.tabs.chat }).click();
    const body = page.getByRole('textbox', { name: home.message, exact: true });
    await body.click();
    await page.keyboard.type('hello');
    await expect(body).toHaveText('hello');
    await page.keyboard.press('Enter');
    const list = page.getByRole('list', { name: home.messages, exact: true });
    await expect(list.locator('> li').last()).toHaveText('hello');
    await expect(body).toHaveText('');
  });
}

test.describe('언어', () => {
  const visit = async (browser: Browser, locale: string) =>
    (await browser.newContext({ locale })).newPage();

  for (const [locale, home] of [
    ['ko-KR', '/ko'],
    ['en-US', '/en'],
    ['ja-JP', '/en'],
  ]) {
    test(`${locale} 브라우저는 ${home}로 간다`, async ({ browser }) => {
      const page = await visit(browser, locale);
      await page.goto('/');
      await expect(page).toHaveURL(home);
    });
  }

  test('언어가 있는 주소는 브라우저의 언어와 상관없이 그대로 연다', async ({
    browser,
  }) => {
    const page = await visit(browser, 'ko-KR');
    await page.goto('/en/docs/images');
    await expect(page).toHaveURL('/en/docs/images');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  });

  test('직접 고른 언어를 기억한다', async ({ browser }) => {
    const page = await visit(browser, 'ko-KR');
    await page.goto('/ko/docs/images');
    await page.getByRole('link', { name: 'English' }).click();
    await expect(page).toHaveURL('/en/docs/images');
    await page.goto('/');
    await expect(page).toHaveURL('/en');
    await page.getByRole('link', { name: '한국어' }).click();
    await expect(page).toHaveURL('/ko');
    await page.goto('/');
    await expect(page).toHaveURL('/ko');
  });
});

for (const [system, label, other] of [
  ['light', '밝은', 'rgb(15, 17, 23)'],
  ['dark', '어두운', 'rgb(255, 255, 255)'],
] as const) {
  test(`${label} 화면에서 색을 바꾸면 페이지와 편집기에 남는다`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: system });
    await page.goto('/ko');
    const body = page.locator('body');
    const toolbar = page.locator('#board .tt-toolbar');
    const toggle = page.getByRole('button', { name: '다크 모드' });
    const color = (target: typeof body) =>
      target.evaluate((element) => getComputedStyle(element).backgroundColor);
    const [pageColor, toolbarColor] = [await color(body), await color(toolbar)];

    await toggle.click();
    await expect(body).toHaveCSS('background-color', other);
    expect(await color(toolbar)).not.toBe(toolbarColor);
    await page.reload();
    await expect(body).toHaveCSS('background-color', other);
    await toggle.click();
    await expect(body).toHaveCSS('background-color', pageColor);
    expect(await color(toolbar)).toBe(toolbarColor);
  });
}

test('내부 링크와 제목 앵커가 모두 있다', async ({ request }) => {
  const pages = new Map<string, Set<string>>();
  const links: { from: string; to: string; hash: string }[] = [];
  const broken: string[] = [];
  const queue = ['/en', '/ko'];
  while (queue.length > 0) {
    const path = queue.pop()!;
    if (pages.has(path)) continue;
    const response = await request.get(path);
    const html = await response.text();
    pages.set(
      path,
      new Set([...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1])),
    );
    if (!response.ok()) broken.push(`${path} ${response.status()}`);
    for (const [, href] of html.matchAll(/<a [^>]*?href="([^"]+)"/g)) {
      const url = new URL(href, `http://site${path}`);
      if (url.host !== 'site') continue;
      const hash = decodeURIComponent(url.hash.slice(1));
      links.push({ from: path, to: url.pathname, hash });
      queue.push(url.pathname);
    }
  }
  for (const { from, to, hash } of links) {
    if (hash && !pages.get(to)!.has(hash))
      broken.push(`${from} → ${to}#${hash}`);
  }
  expect(broken).toEqual([]);
  // 언어마다 홈과 문서가 하나도 빠지지 않고 이어져 있다.
  const korean = [...pages.keys()].filter((path) => /^\/ko(\/|$)/.test(path));
  expect(korean.length).toBeGreaterThan(10);
  expect(pages.size).toBe(korean.length * 2);
});
