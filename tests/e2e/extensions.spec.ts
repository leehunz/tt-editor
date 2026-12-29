import { expect, type Page, test } from '@playwright/test';
import type { EditorOptions } from '@tt-editor/core';
import {
  execute,
  expectOps,
  getOps,
  Ime,
  openCore,
  typeSlowly,
} from './helpers';

const person = { id: 'u1', name: '김하나' };

/** 확장은 함수가 들어 있어 page.evaluate로 넘길 수 없으므로 페이지에서 붙인다. */
async function open(page: Page, options: EditorOptions = {}) {
  await openCore(page);
  await page.evaluate((opts) => {
    window.editor.destroy();
    window.editor = window.tt.createEditor(document.querySelector('#a')!, {
      ...opts,
      extensions: window.extensions,
    });
    window.changes = [];
    window.editor.on('change', (event) => window.changes.push(event));
    window.editor.on('submit', (event) => window.submits.push(event));
  }, options);
  await page.locator('#a [contenteditable=true]').click();
}

const doc = (...ops: object[]) =>
  ({ format: 'tt-delta', version: 1, ops }) as EditorOptions['document'];

const paste = (page: Page, html: string) =>
  page.locator('#a [contenteditable=true]').evaluate((root, value) => {
    const event = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'clipboardData', {
      value: {
        files: [],
        getData: (type: string) => (type === 'text/html' ? value : ''),
      },
    });
    root.dispatchEvent(event);
  }, html);

const select = (page: Page, index: number, length: number) =>
  page.evaluate((range) => window.editor.setSelection(range), {
    index,
    length,
  });

test('명령으로 서식을 켜고 바꾸고 끄며 실행 취소한다', async ({ page }) => {
  await open(page, { document: doc({ insert: '가나다\n' }) });
  await select(page, 0, 2);
  expect(await execute(page, 'highlight', 'yellow')).toBe(true);
  expect(await execute(page, 'highlight', 'pink')).toBe(true);
  expect(await execute(page, 'align', 'center')).toBe(true);
  // 허용하지 않는 값은 아무것도 바꾸지 않는다.
  expect(await execute(page, 'highlight', 'red')).toBe(false);
  const ops = [
    { insert: '가나', attributes: { highlight: 'pink' } },
    { insert: '다' },
    { insert: '\n', attributes: { align: 'center' } },
  ];
  await expectOps(page, ops);
  // 엔진은 1초 안의 변경을 한 번에 되돌린다.
  await execute(page, 'undo');
  await expectOps(page, [{ insert: '가나다\n' }]);
  await execute(page, 'redo');
  await expectOps(page, ops);
  // 앞의 색이 남지 않고, 편집 화면에도 같은 모양이 붙는다.
  await expect(page.locator('#a mark')).toHaveClass(
    'tt-format-highlight hl-pink',
  );
  await expect(page.locator('#a [data-tt-align]')).toHaveCSS(
    'text-align',
    'center',
  );
  expect(await page.evaluate(() => window.editor.getActiveFormats())).toEqual({
    highlight: 'pink',
    align: 'center',
  });

  await select(page, 0, 3);
  await execute(page, 'clearFormat');
  await expectOps(page, [{ insert: '가나다\n' }]);
});

test('단락 서식은 줄을 나누거나 제목으로 바꿔도 남고 코드 블록에서는 빠진다', async ({
  page,
}) => {
  await open(page);
  await execute(page, 'align', 'right');
  await typeSlowly(page, 'ab');
  await page.keyboard.press('Enter');
  await typeSlowly(page, 'cd');
  await execute(page, 'header', 2);
  await expectOps(page, [
    { insert: 'ab' },
    { insert: '\n', attributes: { align: 'right' } },
    { insert: 'cd' },
    { insert: '\n', attributes: { header: 2, align: 'right' } },
  ]);
  await execute(page, 'codeBlock');
  await expectOps(page, [
    { insert: 'ab' },
    { insert: '\n', attributes: { align: 'right' } },
    { insert: 'cd' },
    { insert: '\n', attributes: { 'code-block': true } },
  ]);
  expect(await execute(page, 'align', 'center')).toBe(false);
  expect(await execute(page, 'mention', person)).toBe(false);
});

test('삽입 요소를 넣고 앞뒤에서 이어 쓰고 지운다', async ({ page }) => {
  await open(page);
  await typeSlowly(page, 'a');
  expect(await execute(page, 'mention', person)).toBe(true);
  await typeSlowly(page, 'b');
  await expectOps(page, [
    { insert: 'a' },
    { insert: { mention: person } },
    { insert: 'b\n' },
  ]);
  await expect(page.locator('#a .mention')).toHaveText('@김하나');
  expect(await page.evaluate(() => window.editor.getText())).toBe('a@김하나b');
  // 삽입 요소가 있는 줄은 코드 블록으로 바꾸지 않는다.
  expect(await execute(page, 'codeBlock')).toBe(false);
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Backspace');
  await expectOps(page, [{ insert: 'a\n' }]);
});

test('출력한 HTML을 붙여넣으면 서식이 돌아오고, 외부 HTML은 확장이 읽는다', async ({
  page,
}) => {
  const document = doc(
    { insert: '가', attributes: { highlight: 'pink' } },
    { insert: { mention: person }, attributes: { bold: true } },
    { insert: '\n', attributes: { align: 'center' } },
    { insert: '나\n' },
  );
  await open(page, { document });
  const html = await page.evaluate(() => window.editor.getHTML());
  await page.evaluate(() =>
    window.editor.setDocument(window.tt.createEmptyDocument()),
  );
  await paste(page, html);
  await expectOps(page, document!.ops);

  await page.evaluate(() =>
    window.editor.setDocument(window.tt.createEmptyDocument()),
  );
  await paste(
    page,
    `<p style="text-align:right">가<mark>나</mark></p>
     <p><span class="tt-format-mention" data-tt-mention='{"id":1}'>@몰라</span></p>`,
  );
  await expectOps(page, [
    { insert: '가' },
    { insert: '나', attributes: { highlight: 'yellow' } },
    { insert: '\n', attributes: { align: 'right' } },
    { insert: '@몰라\n' },
  ]);
});

test('확장의 도구, 메뉴, 단축키를 쓴다', async ({ page }) => {
  await open(page, {
    preset: 'board',
    locale: 'en',
    document: doc({ insert: 'ab\n' }),
  });
  await select(page, 0, 1);
  const button = page.getByRole('button', { name: 'Highlight' });
  await expect(button).toHaveAttribute('aria-pressed', 'false');
  await button.click();
  await page.getByRole('menuitemradio', { name: 'pink' }).click();
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  await select(page, 0, 2);
  await expect(button).toHaveAttribute('aria-pressed', 'mixed');
  // 한글 자판이면 key가 'ㅗ'로 온다.
  await page.locator('#a [contenteditable=true]').evaluate((root) => {
    const isMac = /Mac/.test(navigator.platform);
    const event = new KeyboardEvent('keydown', {
      key: 'ㅗ',
      code: 'KeyH',
      shiftKey: true,
      ctrlKey: !isMac,
      metaKey: isMac,
      bubbles: true,
      cancelable: true,
    });
    root.dispatchEvent(event);
  });
  await expectOps(page, [
    { insert: 'ab', attributes: { highlight: 'yellow' } },
    { insert: '\n' },
  ]);
});

test('도구 모음의 배치를 정한다', async ({ page }) => {
  await open(page, {
    preset: 'board',
    locale: 'en',
    formats: ['bold', 'link'],
    toolbar: [['highlight', 'bold', 'italic'], ['undo']],
  });
  // 쓰지 않는 서식의 버튼은 배치에 있어도 만들지 않는다.
  const buttons = page.locator('#a .tt-group button');
  await expect(buttons).toHaveCount(3);
  expect(
    await buttons.evaluateAll((all) =>
      all.map((button) => button.getAttribute('aria-label')),
    ),
  ).toEqual(['Highlight', 'Bold', 'Undo']);

  const message = await page.evaluate(() => {
    const host = document.createElement('div');
    host.textContent = '원래 내용';
    try {
      window.tt.createEditor(host, { preset: 'board', toolbar: [['oops']] });
    } catch (error) {
      // 만들다 만 화면을 남기지 않고, 고친 뒤 다시 만들 수 있다.
      const text = host.textContent;
      window.tt.createEditor(host).destroy();
      return `${(error as Error).message} / ${text}`;
    }
    return '';
  });
  expect(message).toBe('Unknown toolbar item: oops / 원래 내용');
});

test('@로 사람을 골라 넣고, 편집기를 없애면 확장도 정리된다', async ({
  page,
}) => {
  await open(page, { preset: 'chat' });
  await typeSlowly(page, 'a @');
  const popup = page.locator('.mention-popup');
  await expect(popup).toHaveText('김하나');
  await page.keyboard.press('Enter');
  await expect(popup).toBeHidden();
  await typeSlowly(page, 'b');
  await expectOps(page, [
    { insert: 'a ' },
    { insert: { mention: person } },
    { insert: ' b\n' },
  ]);
  // 확장이 처리한 Enter로는 전송하지 않고, 처리하지 않은 Enter로는 전송한다.
  expect(await page.evaluate(() => window.submits.length)).toBe(0);
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => window.submits.length)).toBe(1);
  await execute(page, 'undo');
  await page.evaluate(() => window.editor.destroy());
  await expect(popup).toHaveCount(0);
});

test('applyDelta는 올바른 문서가 될 때만 한 번에 적용한다', async ({
  page,
}) => {
  await open(page, { document: doc({ insert: '가나다\n' }) });
  const apply = (...ops: object[]) =>
    page.evaluate(
      (list) => window.editor.applyDelta({ ops: list as never[] }),
      ops,
    );
  expect(await apply({ retain: 1, attributes: { color: 'red' } })).toBe(false);
  expect(await apply({ retain: 9 }, { insert: '끝' })).toBe(false);
  expect(
    await apply({ insert: 'x' }, { insert: '\n', attributes: { indent: 1 } }),
  ).toBe(false);
  await expectOps(page, [{ insert: '가나다\n' }]);
  expect(await page.evaluate(() => window.changes)).toEqual([]);

  expect(
    await apply(
      { retain: 1, attributes: { bold: true } },
      { delete: 1 },
      { insert: '라\n' },
    ),
  ).toBe(true);
  await expectOps(page, [
    { insert: '가', attributes: { bold: true } },
    { insert: '라\n다\n' },
  ]);
  await execute(page, 'undo');
  await expectOps(page, [{ insert: '가나다\n' }]);
});

test('위치는 올리는 중인 이미지를 빼고 센다', async ({ page }) => {
  await openCore(page);
  await page.evaluate(() => {
    window.editor.destroy();
    window.editor = window.tt.createEditor(document.querySelector('#a')!, {
      document: {
        format: 'tt-delta',
        version: 1,
        ops: [{ insert: '가나다\n' }],
      },
      upload: () => new Promise(() => {}),
    });
    window.editor.setSelection({ index: 1, length: 0 });
    window.editor.uploadImages([
      new File([''], 'a.png', { type: 'image/png' }),
    ]);
  });
  await expect(page.locator('#a img')).toHaveCount(1);
  const result = await page.evaluate(() => {
    const { editor } = window;
    const caret = editor.getSelection();
    editor.setSelection({ index: 2, length: 1 });
    const selected = document.getSelection()!.toString();
    editor.applyDelta({ ops: [{ retain: 2 }, { insert: 'X' }] });
    const contents = editor.getContents({ index: 1, length: 2 });
    const bounds = editor.getBounds({ index: 2, length: 1 })!;
    const box = document.querySelector('#a p')!.getBoundingClientRect();
    return {
      caret,
      selected,
      contents,
      isInside: bounds.left > box.left && bounds.bottom <= box.bottom + 1,
    };
  });
  expect(result).toEqual({
    caret: { index: 1, length: 0 },
    selected: '다',
    contents: [{ insert: '나X' }],
    isInside: true,
  });
  await expectOps(page, [{ insert: '가나X다\n' }]);
  await expect(page.locator('#a img')).toHaveCount(1);
});

test('이벤트 처리 함수의 오류는 다른 처리 함수를 막지 않는다', async ({
  page,
}) => {
  await open(page);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.evaluate(() => {
    window.changes = [];
    window.editor.on('change', () => {
      throw new Error('호스트 오류');
    });
    window.editor.on('change', (event) => window.changes.push(event));
  });
  await execute(page, 'insertText', '가');
  await expectOps(page, [{ insert: '가\n' }]);
  expect(await page.evaluate(() => window.changes.length)).toBe(2);
  expect(errors).toEqual(['호스트 오류']);
});

test('조합 중에 적용한 변경은 확정된 글자만큼 밀린다', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'CDP로만 조합을 흉내 낼 수 있다');
  await open(page, { document: doc({ insert: '가나\n' }) });
  await select(page, 1, 0);
  const ime = await Ime.create(page);
  await ime.compose('ㄷ', '다');
  expect(
    await page.evaluate(() =>
      window.editor.applyDelta({ ops: [{ retain: 2 }, { insert: 'X' }] }),
    ),
  ).toBe(true);
  await expectOps(page, [{ insert: '가다나X\n' }]);
  expect(await getOps(page)).toHaveLength(1);
});

test('올리는 중인 이미지 옆을 지우거나 바꿔 써도 이미지가 남는다', async ({
  page,
}) => {
  await openCore(page);
  await page.evaluate(() => {
    window.editor.destroy();
    window.editor = window.tt.createEditor(document.querySelector('#a')!, {
      document: { format: 'tt-delta', version: 1, ops: [{ insert: '가나\n' }] },
      upload: () => new Promise(() => {}),
    });
    window.editor.setSelection({ index: 0, length: 0 });
    window.editor.uploadImages([
      new File([''], 'a.png', { type: 'image/png' }),
    ]);
  });
  const image = page.locator('#a img');
  await expect(image).toHaveCount(1);
  await page.evaluate(() =>
    window.editor.applyDelta({ ops: [{ delete: 1 }, { insert: 'X' }] }),
  );
  await expectOps(page, [{ insert: 'X나\n' }]);
  await expect(image).toHaveCount(1);
  await select(page, 0, 1);
  await execute(page, 'insertText', 'Y');
  await expectOps(page, [{ insert: 'Y나\n' }]);
  await expect(image).toHaveCount(1);
});

test('코드 블록에서 시작한 선택에는 삽입 요소를 넣지 않는다', async ({
  page,
}) => {
  const document = doc(
    { insert: 'abc' },
    { insert: '\n', attributes: { 'code-block': true } },
    { insert: 'def\n' },
  );
  await open(page, { document });
  await select(page, 1, 4);
  expect(await execute(page, 'mention', person)).toBe(false);
  expect(await execute(page, 'insertImage', 'a')).toBe(false);
  await expectOps(page, document!.ops);
});

test('조합 중에는 조합을 시작한 자리를 알려 준다', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'CDP로만 조합을 흉내 낼 수 있다');
  await open(page, { document: doc({ insert: '가나\n' }) });
  await select(page, 1, 0);
  const ime = await Ime.create(page);
  await ime.compose('ㄷ', '다');
  const { selection, contents } = await page.evaluate(() => {
    const selection = window.editor.getSelection();
    window.editor.applyDelta({
      ops: [{ retain: selection.index }, { insert: 'X' }],
    });
    return {
      selection,
      contents: window.editor.getContents({ index: 0, length: 9 }),
    };
  });
  expect(selection).toEqual({ index: 1, length: 0 });
  expect(contents).toEqual([{ insert: '가나\n' }]);
  await expectOps(page, [{ insert: '가다X나\n' }]);
});

test('확장의 정리 함수가 실패해도 편집기는 정리되고 마지막 문서를 읽을 수 있다', async ({
  page,
}) => {
  await openCore(page);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const result = await page.evaluate(() => {
    const host = document.querySelector('#a')! as HTMLElement;
    window.editor.destroy();
    const editor = window.tt.createEditor(host, {
      preset: 'board',
      extensions: [
        {
          setup: () => () => {
            throw new Error('정리 실패');
          },
          toolbar: [
            { name: 'empty', label: 'Empty', icon: '', menu: () => [] },
          ],
        },
      ],
    });
    // 항목이 없는 메뉴도 오류 없이 열린다.
    host.querySelector<HTMLElement>('[aria-label=Empty]')!.click();
    editor.execute('insertText', '가');
    editor.execute('insertImage', 'asset');
    editor.destroy();
    const ops = editor.getDocument().ops;
    const left = host.childElementCount;
    window.tt.createEditor(host).destroy();
    return { ops, left };
  });
  expect(result).toEqual({
    ops: [{ insert: '가' }, { insert: { image: 'asset' } }, { insert: '\n' }],
    left: 0,
  });
  await expect.poll(() => errors).toEqual(['정리 실패']);
});

test('엔진이 읽는 이름의 서식도 확장의 규칙으로 붙여넣는다', async ({
  page,
}) => {
  await openCore(page);
  await page.evaluate(() => {
    window.editor.destroy();
    window.editor = window.tt.createEditor(document.querySelector('#a')!, {
      extensions: [
        {
          formats: {
            color: {
              type: 'inline',
              parse: (value) => (value === 'red' ? value : null),
              attributes: (value) => ({ style: { color: value } }),
              fromElement: (element) =>
                element.style.color === 'rgb(255, 0, 0)' && 'red',
            },
          },
        },
      ],
    });
  });
  await page.locator('#a [contenteditable=true]').click();
  await paste(
    page,
    '<p>가<span style="color:#ff0000">나<b style="color:blue">다</b></span></p>',
  );
  await expectOps(page, [
    { insert: '가' },
    { insert: '나', attributes: { color: 'red' } },
    { insert: '다', attributes: { bold: true, color: 'red' } },
    { insert: '\n' },
  ]);
});

test('표의 셀에 붙은 확장 서식도 복사해 붙인다', async ({ page }) => {
  const table = { id: 't', row: 'r' };
  const document = doc(
    { insert: '가' },
    { insert: '\n', attributes: { table, align: 'center' } },
    { insert: '나' },
    { insert: '\n', attributes: { table } },
    { insert: '\n' },
  );
  await open(page, { document });
  // 표의 일부만 읽어도 표라는 것을 알 수 있다.
  expect(
    await page.evaluate(() =>
      window.editor.getContents({ index: 0, length: 2 }),
    ),
  ).toEqual(document!.ops.slice(0, 2));
  const html = await page.evaluate(() => window.editor.getHTML());
  await page.evaluate(() =>
    window.editor.setDocument(window.tt.createEmptyDocument()),
  );
  await paste(page, html);
  await expect
    .poll(async () => (await getOps(page))[1]?.attributes)
    .toMatchObject({ align: 'center' });
});

test.describe('삽입 요소에 붙여 조합', () => {
  test.skip(
    ({ browserName }) => browserName !== 'chromium',
    'CDP로만 조합을 흉내 낼 수 있다',
  );

  const embed = { insert: { mention: person } };

  /** 삽입 요소의 앞(0)이나 뒤(1)를 감싸는 보이지 않는 글자에 커서를 놓는다. */
  const putCaret = (page: Page, side: 0 | 1) =>
    page.locator('#a .tt-format-mention').evaluate((element, at) => {
      const guard = at === 0 ? element.firstChild! : element.lastChild!;
      document.getSelection()!.collapse(guard, at);
    }, side);

  /** 실제 입력기처럼 음절마다 조합을 확정하고 바로 다음 음절을 시작한다. */
  const compose = async (page: Page, ...syllables: string[][]) => {
    const ime = await Ime.create(page);
    for (const steps of syllables) {
      await ime.compose(...steps);
      await ime.commit(steps.at(-1)!);
    }
  };
  const HAN = ['ㅎ', '하', '한'];
  const GEUL = ['ㄱ', '그', '글'];

  test('바로 뒤에서 이어 조합해도 순서가 남는다', async ({ page }) => {
    await open(page, {
      document: doc({ insert: '가' }, embed, { insert: '\n' }),
    });
    await putCaret(page, 1);
    await compose(page, HAN, GEUL);
    await expectOps(page, [{ insert: '가' }, embed, { insert: '한글\n' }]);
    expect(await page.evaluate(() => window.editor.getSelection())).toEqual({
      index: 4,
      length: 0,
    });
  });

  test('바로 뒤에서 확정하고 Enter를 누르면 글자가 앞줄에 남는다', async ({
    page,
  }) => {
    await open(page, { document: doc(embed, { insert: '\n' }) });
    await putCaret(page, 1);
    await compose(page, HAN);
    await page.keyboard.press('Enter');
    await compose(page, GEUL);
    await expectOps(page, [embed, { insert: '한\n글\n' }]);
  });

  test('줄 맨 앞의 삽입 요소 앞에서 이어 조합해도 순서가 남는다', async ({
    page,
  }) => {
    await open(page, { document: doc(embed, { insert: '\n' }) });
    await putCaret(page, 0);
    await compose(page, HAN, GEUL);
    await expectOps(page, [{ insert: '한글' }, embed, { insert: '\n' }]);
    expect(await page.evaluate(() => window.editor.getSelection())).toEqual({
      index: 2,
      length: 0,
    });
  });

  test('이어진 두 삽입 요소 사이에서 조합해도 순서가 남는다', async ({
    page,
  }) => {
    await open(page, { document: doc(embed, embed, { insert: '\n' }) });
    await page
      .locator('#a .tt-format-mention')
      .first()
      .evaluate((element) => {
        document.getSelection()!.collapse(element.lastChild!, 1);
      });
    await compose(page, HAN, GEUL);
    await expectOps(page, [embed, { insert: '한글' }, embed, { insert: '\n' }]);
  });

  for (const [side, name] of [
    [0, '앞'],
    [1, '뒤'],
  ] as const) {
    test(`바로 ${name}에서 조합을 취소하고 다시 조합해도 자리가 남는다`, async ({
      page,
    }) => {
      await open(page, { document: doc(embed, { insert: '\n' }) });
      await putCaret(page, side);
      const ime = await Ime.create(page);
      await ime.compose('ㄱ', '');
      await ime.commit('');
      await compose(page, HAN, GEUL);
      await expectOps(
        page,
        side === 0
          ? [{ insert: '한글' }, embed, { insert: '\n' }]
          : [embed, { insert: '한글\n' }],
      );
    });
  }

  test('서식이 켜진 삽입 요소 뒤에서 조합하고 되돌린다', async ({ page }) => {
    const bold = { ...embed, attributes: { bold: true } };
    await open(page, { document: doc(bold, { insert: '\n' }) });
    await putCaret(page, 1);
    await compose(page, HAN, GEUL);
    await expectOps(page, [
      bold,
      { insert: '한글', attributes: { bold: true } },
      { insert: '\n' },
    ]);
    await execute(page, 'undo');
    await expectOps(page, [bold, { insert: '\n' }]);
  });
});
