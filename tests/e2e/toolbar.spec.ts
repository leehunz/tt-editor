import { expect, type Page, test } from '@playwright/test';
import { doc, fullDocument, normalized } from '../fixtures/documents';
import { execute, expectOps, Ime, openCore, typeSlowly } from './helpers';

const body = (page: Page) => page.locator('#a [contenteditable]');
const button = (page: Page, name: string) =>
  page.locator('#a').getByRole('button', { name, exact: true });
const dialog = (page: Page) => page.getByRole('dialog', { name: '링크' });

const select = (page: Page, start: number, end: number) =>
  page.evaluate(
    ([from, to]) => {
      // 한 단락짜리 문서에서 글자 위치로 선택한다.
      const root = document.querySelector<HTMLElement>('#a [contenteditable]')!;
      root.focus();
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      let offset = 0;
      while (walker.nextNode()) {
        const node = walker.currentNode as Text;
        const next = offset + node.length;
        if (from >= offset && from <= next) range.setStart(node, from - offset);
        if (to >= offset && to <= next) range.setEnd(node, to - offset);
        offset = next;
      }
      const selection = document.getSelection()!;
      selection.removeAllRanges();
      selection.addRange(range);
    },
    [start, end],
  );

const selectedText = (page: Page) =>
  page.evaluate(() => document.getSelection()!.toString());

const bold = { attributes: { bold: true } } as const;

test('키보드만으로 도구 모음에서 서식을 켜고 끈다', async ({ page }) => {
  await openCore(page, { preset: 'board' });
  await body(page).focus();
  await page.keyboard.type('가 ');
  await page.keyboard.press('Alt+F10');
  await expect(button(page, '문단 종류: 본문')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(button(page, '굵게')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(body(page)).toBeFocused();
  await expect(button(page, '굵게')).toHaveAttribute('aria-pressed', 'true');
  await typeSlowly(page, '나');

  // 마지막에 쓴 버튼으로 돌아온다.
  await page.keyboard.press('Alt+F10');
  await expect(button(page, '굵게')).toBeFocused();
  await page.keyboard.press('Space');
  await expect(button(page, '굵게')).toHaveAttribute('aria-pressed', 'false');
  await typeSlowly(page, '다');
  await expectOps(page, [
    { insert: '가 ' },
    { insert: '나', ...bold },
    { insert: '다\n' },
  ]);

  await page.keyboard.press('Alt+F10');
  await page.keyboard.press('End');
  await expect(button(page, '들여쓰기')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(button(page, '실행 취소')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(body(page)).toBeFocused();
  await typeSlowly(page, '라');
  await expect(body(page)).toHaveText('가 나다라');
});

test('도구 모음은 Tab으로 한 번만 멈춘다', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'WebKit은 Tab으로 버튼에 멈추지 않는다');
  await openCore(page, { preset: 'board' });
  await page.locator('#outside').focus();
  await page.keyboard.press('Tab');
  await expect(button(page, '문단 종류: 본문')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(body(page)).toBeFocused();
});

test('단축키로 서식을 바꾸고 실행 취소한다', async ({ page }) => {
  await openCore(page, {
    preset: 'board',
    document: doc({ insert: '가나\n' }),
  });
  await select(page, 0, 2);
  for (const [key, name] of [
    ['b', 'bold'],
    ['i', 'italic'],
    ['u', 'underline'],
  ]) {
    await page.keyboard.press(`ControlOrMeta+${key}`);
    await expectOps(page, [
      { insert: '가나', attributes: { [name]: true } },
      { insert: '\n' },
    ]);
    await page.keyboard.press('ControlOrMeta+z');
    await expectOps(page, [{ insert: '가나\n' }]);
  }
  await page.keyboard.press('ControlOrMeta+Shift+z');
  await expectOps(page, [
    { insert: '가나', attributes: { underline: true } },
    { insert: '\n' },
  ]);
});

test('한글 자판에서도 단축키가 듣고, 쓰지 않는 서식은 막는다', async ({
  page,
}) => {
  await openCore(page, {
    preset: 'board',
    formats: ['bold'],
    document: doc({ insert: '가나\n' }),
  });
  await select(page, 0, 2);
  const press = (key: string, code: string) =>
    body(page).evaluate(
      (root, init) => {
        const mac = /Mac/.test(navigator.platform);
        return root.dispatchEvent(
          new KeyboardEvent('keydown', {
            ...init,
            ctrlKey: !mac,
            metaKey: mac,
            bubbles: true,
            cancelable: true,
          }),
        );
      },
      { key, code },
    );
  // dispatchEvent는 기본 동작을 막았으면 false를 돌려준다.
  expect(await press('ㅑ', 'KeyI')).toBe(false);
  await expectOps(page, [{ insert: '가나\n' }]);
  expect(await press('ㅠ', 'KeyB')).toBe(false);
  await expectOps(page, [{ insert: '가나', ...bold }, { insert: '\n' }]);
});

test('목록에서 문단 종류를 골라 바꾸고 본문으로 되돌린다', async ({ page }) => {
  await openCore(page, {
    preset: 'board',
    document: doc(
      { insert: '가나' },
      { insert: '\n', attributes: { list: 'bullet', indent: 1 } },
    ),
  });
  const block = page
    .locator('#a')
    .getByRole('button', { name: /^문단 종류: / });
  const option = (name: string) =>
    page.getByRole('menuitemradio', { name, exact: true });
  await select(page, 1, 1);
  for (const [name, attributes] of [
    ['제목 2', { header: 2 }],
    ['인용', { blockquote: true }],
    ['코드 블록', { 'code-block': true }],
  ] as const) {
    await block.click();
    await option(name).click();
    await expect(body(page)).toBeFocused();
    await expect(block).toHaveAccessibleName(`문단 종류: ${name}`);
    await expectOps(page, [{ insert: '가나' }, { insert: '\n', attributes }]);
  }

  // 키보드로 열면 지금 종류에서 시작한다.
  await page.keyboard.press('Alt+F10');
  await expect(block).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(option('코드 블록')).toBeFocused();
  await expect(option('코드 블록')).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Home');
  await page.keyboard.press('Enter');
  await expect(block).toHaveAccessibleName('문단 종류: 본문');
  await expectOps(page, [{ insert: '가나\n' }]);

  // 목록도 본문으로 되돌린다.
  await button(page, '번호 목록').click();
  await block.click();
  await option('본문').click();
  await expectOps(page, [{ insert: '가나\n' }]);
});

test('문단 종류에는 쓸 수 있는 것만 있다', async ({ page }) => {
  await openCore(page, { preset: 'board', formats: ['bold', 'blockquote'] });
  await button(page, '문단 종류: 본문').click();
  await expect(page.getByRole('menuitemradio')).toHaveText(['본문', '인용']);
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.editor.destroy());
  await openCore(page, { preset: 'board', formats: ['bold'] });
  await expect(button(page, '굵게')).toBeVisible();
  await expect(button(page, '문단 종류: 본문')).toHaveCount(0);
});

test('선택한 곳의 서식과 혼합 상태를 버튼에 나타낸다', async ({ page }) => {
  await openCore(page, {
    preset: 'board',
    document: doc(
      { insert: '굵게', ...bold },
      { insert: '보통' },
      { insert: '\n', attributes: { header: 1 } },
      { insert: '둘째\n' },
    ),
  });
  const pressed = async (states: Record<string, string>) => {
    for (const [name, state] of Object.entries(states)) {
      await expect(button(page, name)).toHaveAttribute('aria-pressed', state);
    }
  };
  await select(page, 0, 2);
  await pressed({ 굵게: 'true' });
  await expect(button(page, '문단 종류: 제목 1')).toBeVisible();
  await select(page, 1, 4);
  await pressed({ 굵게: 'mixed' });
  await expect(button(page, '문단 종류: 제목 1')).toBeVisible();
  await select(page, 2, 6);
  await pressed({ 굵게: 'false' });
  await expect(button(page, '문단 종류: 여러 종류')).toBeVisible();
  expect(await page.evaluate(() => window.editor.getActiveFormats())).toEqual({
    header: [1, null],
  });

  // 섞여 있으면 먼저 전체에 적용한다.
  await select(page, 0, 4);
  await button(page, '굵게').click();
  await pressed({ 굵게: 'true' });
  await expect(button(page, '들여쓰기')).toHaveAttribute(
    'aria-disabled',
    'true',
  );
});

test('빈 줄이 낀 선택에서도 서식을 켜고 끌 수 있다', async ({ page }) => {
  const document = doc(
    { insert: '가', ...bold },
    { insert: '\n\n' },
    { insert: '나', ...bold },
    { insert: '\n' },
  );
  await openCore(page, { preset: 'board', document });
  await body(page).focus();
  await page.keyboard.press('ControlOrMeta+a');
  await expect(button(page, '굵게')).toHaveAttribute('aria-pressed', 'true');
  await button(page, '굵게').click();
  await expectOps(page, [{ insert: '가\n\n나\n' }]);
});

test('실행 가능 여부를 물어도 포커스와 문서가 그대로다', async ({ page }) => {
  await openCore(page, { document: fullDocument });
  await page.locator('#outside').focus();
  const result = await page.evaluate(() => {
    const can = window.editor.canExecute.bind(window.editor);
    return [
      can('bold'),
      can('header', 1),
      can('link', 'https://example.com', '글'),
      can('link', 'javascript:x', '글'),
      can('undo'),
      can('clearFormat'),
      can('list', 'bullet'),
      can('indent'),
    ];
  });
  expect(result).toEqual([true, true, true, false, false, true, true, false]);
  await expect(page.locator('#outside')).toBeFocused();
  await expectOps(page, fullDocument.ops);
});

test('코드 블록 안에서는 글자 서식 버튼을 쓸 수 없다', async ({ page }) => {
  await openCore(page, {
    preset: 'board',
    document: doc(
      { insert: 'code' },
      { insert: '\n', attributes: { 'code-block': true } },
    ),
  });
  await body(page).focus();
  await expect(button(page, '문단 종류: 코드 블록')).toBeVisible();
  for (const name of ['굵게', '링크']) {
    await expect(button(page, name)).toHaveAttribute('aria-disabled', 'true');
  }
  expect(await execute(page, 'bold')).toBe(false);
});

test.describe('링크 대화상자', () => {
  test('키보드로 링크를 넣고, 고치고, 없앤다', async ({ page }) => {
    await openCore(page, {
      preset: 'board',
      document: doc({ insert: '앞 가운데 뒤\n' }),
    });
    await select(page, 2, 5);
    await page.keyboard.press('ControlOrMeta+k');
    await expect(page.getByLabel('URL')).toBeFocused();
    await expect(page.getByLabel('표시할 텍스트')).toHaveCount(0);
    await page.keyboard.type('example.com');
    await page.keyboard.press('Enter');
    await expect(dialog(page)).toHaveCount(0);
    await expect(body(page)).toBeFocused();
    await expect.poll(() => selectedText(page)).toBe('가운데');
    const linked = (link: string) => [
      { insert: '앞 ' },
      { insert: '가운데', attributes: { link } },
      { insert: ' 뒤\n' },
    ];
    await expectOps(page, linked('https://example.com'));

    // 커서만 링크 안에 있어도 링크 전체를 고친다.
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowLeft');
    await expect(button(page, '링크')).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('ControlOrMeta+k');
    await expect(page.getByLabel('URL')).toHaveValue('https://example.com');
    await page.keyboard.type('https://b.example');
    await page.keyboard.press('Enter');
    await expectOps(page, linked('https://b.example'));

    await page.keyboard.press('ControlOrMeta+k');
    await button(page, '링크 제거').press('Enter');
    await expectOps(page, [{ insert: '앞 가운데 뒤\n' }]);
    await expect(body(page)).toBeFocused();
  });

  test('취소하면 문서와 선택이 그대로다', async ({ page }) => {
    await openCore(page, {
      preset: 'board',
      document: doc({ insert: '앞 가운데 뒤\n' }),
    });
    for (const close of [
      () => page.keyboard.press('Escape'),
      () => button(page, '취소').click(),
    ]) {
      await select(page, 2, 5);
      await button(page, '링크').click();
      await page.keyboard.type('example.com');
      await close();
      await expect(dialog(page)).toHaveCount(0);
      await expect(body(page)).toBeFocused();
      expect(await selectedText(page)).toBe('가운데');
    }
    expect(await page.evaluate(() => window.changes)).toEqual([]);
  });

  test('선택이 없으면 표시할 글자를 받아 커서 자리에 넣는다', async ({
    page,
  }) => {
    await openCore(page, {
      preset: 'board',
      document: doc({ insert: '앞뒤\n' }),
    });
    await select(page, 1, 1);
    await page.keyboard.press('ControlOrMeta+k');
    await page.keyboard.type('example.com');
    await page.getByLabel('표시할 텍스트').fill('여기');
    await page.keyboard.press('Enter');
    await expectOps(page, [
      { insert: '앞' },
      { insert: '여기', attributes: { link: 'https://example.com' } },
      { insert: '뒤\n' },
    ]);
  });

  test('열 수 없는 주소는 닫지 않고 알린다', async ({ page }) => {
    await openCore(page, {
      preset: 'board',
      document: doc({ insert: '글\n' }),
    });
    await select(page, 0, 1);
    await page.keyboard.press('ControlOrMeta+k');
    await page.keyboard.type('javascript:alert(1)');
    await page.keyboard.press('Enter');
    await expect(dialog(page).getByRole('alert')).toContainText('URL');
    await expect(page.getByLabel('URL')).toBeFocused();
    await expectOps(page, [{ insert: '글\n' }]);
  });

  test('호스트의 form을 제출하거나 모달을 닫지 않는다', async ({ page }) => {
    await openCore(page, { document: doc({ insert: '글\n' }) });
    await page.evaluate(() => {
      window.editor.destroy();
      const host = document.querySelector<HTMLElement>('#a')!;
      const form = document.createElement('form');
      host.replaceWith(form);
      form.append(host);
      const seen: string[] = ((window as any).seen = []);
      form.addEventListener('submit', (event) => {
        event.preventDefault();
        seen.push('submit');
      });
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') seen.push('escape');
      });
      window.editor = window.tt.createEditor(host, { preset: 'board' });
    });
    await body(page).focus();
    await button(page, '굵게').click();
    await page.keyboard.press('ControlOrMeta+k');
    await page.keyboard.type('example.com');
    await page.keyboard.press('Enter');
    await expect(body(page)).toHaveText('example.com');
    await page.keyboard.press('ControlOrMeta+k');
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toHaveCount(0);
    expect(await page.evaluate(() => (window as any).seen)).toEqual([]);
  });
});

test('좁은 화면에서는 덜 쓰는 도구부터 더보기로 옮긴다', async ({ page }) => {
  await openCore(page, { preset: 'board' });
  await expect(button(page, '더보기')).toBeHidden();
  await page.setViewportSize({ width: 360, height: 600 });
  const more = button(page, '더보기');
  await expect(more).toHaveAttribute('aria-expanded', 'false');
  await expect(button(page, '굵게')).toBeVisible();
  await expect(button(page, '문단 종류: 본문')).toBeVisible();
  await expect(button(page, '글머리 목록')).toBeHidden();

  await body(page).focus();
  await page.keyboard.press('Alt+F10');
  await page.keyboard.press('End');
  await expect(more).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(more).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('End');
  await expect(button(page, '들여쓰기')).toBeFocused();
  await button(page, '글머리 목록').focus();
  await page.keyboard.press('Enter');
  await expectOps(page, [{ insert: '\n', attributes: { list: 'bullet' } }]);
  // 화면 밖으로 넘치지 않는다.
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);

  await page.setViewportSize({ width: 1000, height: 600 });
  await expect(more).toBeHidden();
  await expect(button(page, '글머리 목록')).toBeVisible();
});

test('게시판 도구 모음은 긴 글을 스크롤해도 위에 남는다', async ({ page }) => {
  await openCore(page, {
    preset: 'board',
    document: doc({ insert: '줄\n'.repeat(200) }),
  });
  await page.mouse.wheel(0, 2000);
  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBeGreaterThan(500);
  await expect(button(page, '굵게')).toBeInViewport();
});

for (const [name, attributes] of [
  ['목록', { list: 'bullet' }],
  ['코드 블록', { 'code-block': true }],
  ['표', { table: { id: 't', row: 'r1' } }],
] as const) {
  test(`${name}에서도 Esc 다음 Tab으로 편집기를 벗어난다`, async ({
    page,
    browserName,
  }) => {
    test.skip(
      browserName === 'webkit',
      'WebKit은 Tab으로 버튼에 멈추지 않는다',
    );
    const source = normalized({ insert: '글' }, { insert: '\n', attributes });
    await openCore(page, { document: source });
    await page.evaluate(() => {
      const after = document.createElement('button');
      after.id = 'after';
      document.querySelector('#a')!.after(after);
    });
    await body(page).focus();
    await page.keyboard.press('Escape');
    await page.keyboard.press('Tab');
    await expect(page.locator('#after')).toBeFocused();
    await expectOps(page, source.ops);

    await body(page).focus();
    await page.keyboard.press('Tab');
    await expect(body(page)).toBeFocused();
  });
}

test('본문에 편집기 사용법이 설명으로 연결된다', async ({ page }) => {
  await openCore(page, { preset: 'board', ariaLabel: '본문' });
  await expect(body(page)).toHaveAccessibleDescription(/Alt\+F10.*Esc/);
});

test('영어 화면과 바꾼 문구를 쓴다', async ({ page }) => {
  await openCore(page, {
    preset: 'board',
    locale: 'en',
    messages: { bold: 'Strong' },
  });
  await expect(button(page, 'Italic')).toBeVisible();
  await expect(button(page, 'Strong')).toBeVisible();
  expect(await page.locator('#a').innerText()).not.toMatch(/[가-힣]/);
  const labels = await page
    .locator('#a [aria-label]')
    .evaluateAll((all) => all.map((el) => el.getAttribute('aria-label')));
  expect(labels.join()).not.toMatch(/[가-힣]/);
});

test('폭이 바뀌어 줄 수가 달라져도 페이지에 오류를 내지 않는다', async ({
  page,
}) => {
  // 호스트의 오류 수집기는 window.onerror로 오는 것을 모두 기록한다.
  await openCore(page, { preset: 'board' });
  await page.evaluate(() => {
    const errors: string[] = ((window as any).errors = []);
    window.addEventListener('error', (event) => errors.push(event.message));
  });
  const more = button(page, '더보기');
  for (const width of [320, 1000, 320, 480]) {
    await page.setViewportSize({ width, height: 600 });
    if (width === 1000) {
      await expect(more).toBeHidden();
    } else if ((await more.getAttribute('aria-expanded')) !== 'true') {
      await more.click();
    }
  }
  await page.setViewportSize({ width: 1000, height: 600 });
  await expect(more).toBeHidden();
  expect(await page.evaluate(() => (window as any).errors)).toEqual([]);
});

test('읽기 전용이면 도구 모음을 숨긴다', async ({ page }) => {
  await openCore(page, { preset: 'chat', readOnly: true });
  await expect(page.locator('#a').getByRole('button')).toHaveCount(0);
  await page.evaluate(() => window.editor.setReadOnly(false));
  await expect(button(page, '보내기')).toBeVisible();
});

test('조합 중 도구 모음과 링크 대화상자를 쓰면 글자를 확정한 뒤 적용한다', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'CDP 조합은 Chromium에서만 가능하다');
  await openCore(page, { preset: 'board' });
  await body(page).focus();
  const ime = await Ime.create(page);
  await ime.compose('ㅎ', '하', '한');
  await button(page, '글머리 목록').click();
  await expectOps(page, [
    { insert: '한' },
    { insert: '\n', attributes: { list: 'bullet' } },
  ]);
  await ime.compose('ㄱ', '그', '글');
  await page.keyboard.press('ControlOrMeta+k');
  await expect(page.getByLabel('URL')).toBeFocused();
  await page.keyboard.type('example.com');
  await page.keyboard.press('Enter');
  await expectOps(page, [
    { insert: '한글' },
    { insert: 'example.com', attributes: { link: 'https://example.com' } },
    { insert: '\n', attributes: { list: 'bullet' } },
  ]);
});

test('본문에 커서가 있으면 테두리가 네 변에서 끊기지 않는다', async ({
  page,
}, testInfo) => {
  await openCore(page, { preset: 'board' });
  // 호스트가 테두리를 주지 않고 본문만 스크롤하는 배치. 글이 아래쪽 끝까지 지나간다.
  await page.addStyleTag({
    content: `
      #a .tt-editor {
        --tt-accent: rgb(255, 0, 0);
        --tt-padding: 0;
        border: 0; border-radius: 0; box-sizing: border-box;
        display: flex; flex-direction: column;
        position: fixed; inset: 10px auto auto 10px; width: 300px; height: 200px;
      }
      #a .tt-body { min-height: 0; overflow-y: auto; }
      #a .ql-editor > p { background: silver; height: 400px; position: relative; }
    `,
  });
  // 폭이 줄면 넘치는 버튼을 다음 프레임에 접는다. 접기 전에는 버튼이 테두리 위에 있다.
  await expect(button(page, '더보기')).toBeVisible();
  await body(page).focus();
  const png = await page.screenshot({
    clip: { x: 10, y: 10, width: 300, height: 200 },
  });
  await testInfo.attach('테두리', { body: png, contentType: 'image/png' });
  const broken = await page.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const { naturalWidth: width, naturalHeight: height } = image;
    const canvas = Object.assign(document.createElement('canvas'), {
      width,
      height,
    });
    const context = canvas.getContext('2d')!;
    context.drawImage(image, 0, 0);
    const isRing = (x: number, y: number) => {
      const [red, green, blue] = context.getImageData(x, y, 1, 1).data;
      return red > 200 && green < 60 && blue < 60;
    };
    // 끊긴 곳의 위치를 돌려준다.
    const gaps = (length: number, at: (i: number) => [number, number]) =>
      Array.from({ length }, (_, i) => i).filter((i) => !isRing(...at(i)));
    return {
      top: gaps(width, (x) => [x, 0]),
      bottom: gaps(width, (x) => [x, height - 1]),
      left: gaps(height, (y) => [0, y]),
      right: gaps(height, (y) => [width - 1, y]),
    };
  }, png.toString('base64'));
  expect(broken).toEqual({ top: [], bottom: [], left: [], right: [] });
});
