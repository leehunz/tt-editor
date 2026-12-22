import { expect, type Page, test } from '@playwright/test';
import type * as TT from '@tt-editor/core';
import { doc, mediaDocument } from '../fixtures/documents';
import { execute, expectOps, getOps, openCore } from './helpers';

interface UploadCall {
  name: string;
  signal: AbortSignal;
  resolve(result: unknown): void;
  reject(error: Error): void;
}
declare global {
  interface Window {
    calls: UploadCall[];
    files: string[];
    make(...names: string[]): File[];
  }
}

const body = (page: Page) => page.locator('#a [contenteditable]');
const button = (page: Page, name: string) =>
  page.locator('#a').getByRole('button', { name, exact: true });
const uploads = (page: Page) =>
  page.getByRole('list', { name: '이미지 업로드' });

/** 테스트가 응답 시점을 정하는 업로드 함수로 편집기를 만든다. */
async function open(page: Page, options: TT.EditorOptions = {}) {
  await openCore(page);
  await page.evaluate((opts) => {
    window.editor.destroy();
    window.calls = [];
    window.files = [];
    window.changes = [];
    window.make = (...names) =>
      names.map((name) => {
        const isImage = name.endsWith('.png');
        const type = isImage ? 'image/png' : 'application/pdf';
        return new File(['x'], name, { type });
      });
    window.editor = window.tt.createEditor(document.querySelector('#a')!, {
      preset: 'board',
      upload: ({ name }, signal) =>
        new Promise((resolve, reject) => {
          window.calls.push({
            name,
            signal,
            resolve: resolve as UploadCall['resolve'],
            reject,
          });
        }),
      imageUrl: (id) => `/files/${id}`,
      ...opts,
    });
    window.editor.on('change', (event) => window.changes.push(event));
    window.editor.on('files', (files) =>
      window.files.push(...files.map((file) => file.name)),
    );
  }, options);
  // 존재하지 않는 자산 주소의 오류가 결과에 섞이지 않게 한다.
  await page.route('**/files/**', (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"/>',
    }),
  );
}

const start = (page: Page, ...names: string[]) =>
  page.evaluate(
    (list) => window.editor.uploadImages(window.make(...list)),
    names,
  );
const finish = (page: Page, index: number, assetId: unknown) =>
  page.evaluate(
    ([i, id]) => window.calls[i as number].resolve({ assetId: id }),
    [index, assetId],
  );
const fail = (page: Page, index: number, message: string) =>
  page.evaluate(
    ([i, text]) => window.calls[i as number].reject(new Error(String(text))),
    [index, message],
  );
const pending = (page: Page) =>
  page.evaluate(() =>
    window.editor.getUploads().map(({ name, status }) => `${name} ${status}`),
  );
const aborted = (page: Page) =>
  page.evaluate(() => window.calls.map(({ signal }) => signal.aborted));

/** 모든 변경 이벤트를 이어 붙이면 문서가 되어야 한다. */
const expectChangesMatch = async (page: Page, initial: unknown) => {
  const { default: Delta } = await import('quill-delta');
  const changes = await page.evaluate(() =>
    window.changes.map(({ changeDelta }) => changeDelta.ops),
  );
  const composed = changes.reduce(
    (result, ops) => result.compose(new Delta(ops as never)),
    new Delta(initial as never),
  );
  expect(composed.ops).toEqual(new Delta((await getOps(page)) as never).ops);
};

test('올리는 동안 이어 쓰고, 끝나면 자산 ID만 문서에 남는다', async ({
  page,
}) => {
  await open(page, { document: doc({ insert: '앞뒤\n' }) });
  await body(page).click();
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowRight');
  expect(await start(page, 'a.png')).toBe(true);
  const image = body(page).locator('img');
  await expect(image).toHaveAttribute('data-status', 'uploading');
  await expect(image).toHaveAttribute('src', /^blob:/);
  await expect(uploads(page)).toContainText('a.png');
  await page.keyboard.type('글');
  await page.keyboard.press('Home');
  await page.keyboard.type('맨');
  // 아직 자산이 아니므로 저장해도 임시 주소가 새지 않는다.
  await expectOps(page, [{ insert: '맨앞글뒤\n' }]);
  expect(await pending(page)).toEqual(['a.png uploading']);

  await finish(page, 0, 'asset-1');
  await expectOps(page, [
    { insert: '맨앞' },
    { insert: { image: 'asset-1' } },
    { insert: '글뒤\n' },
  ]);
  await expect(image).toHaveAttribute('src', '/files/asset-1');
  await expect(image).not.toHaveAttribute('data-status');
  expect(await pending(page)).toEqual([]);
  await expect(uploads(page)).toBeHidden();
  await expectChangesMatch(page, [{ insert: '앞뒤\n' }]);

  // 실행 취소하면 임시 상태로 돌아가지 않고, 다시 실행하면 자산으로 돌아온다.
  for (let i = 0; i < 5; i += 1) await execute(page, 'undo');
  await expectOps(page, [{ insert: '앞뒤\n' }]);
  for (let i = 0; i < 5; i += 1) await execute(page, 'redo');
  expect(JSON.stringify(await getOps(page))).toContain('"image":"asset-1"');
  expect(await page.evaluate(() => window.calls.length)).toBe(1);
  await expectChangesMatch(page, [{ insert: '앞뒤\n' }]);
});

test('올리는 중에 지운 이미지는 늦게 응답해도 돌아오지 않는다', async ({
  page,
}) => {
  await open(page);
  await body(page).click();
  await start(page, 'a.png');
  await expect(body(page).locator('img')).toHaveCount(1);
  await page.keyboard.press('Backspace');
  await expect(body(page).locator('img')).toHaveCount(0);
  expect(await aborted(page)).toEqual([true]);
  await finish(page, 0, 'late');
  await page.waitForTimeout(50);
  await expectOps(page, [{ insert: '\n' }]);
  expect(await pending(page)).toEqual([]);

  // 지우기를 취소하면 처음부터 다시 올린다. 앞의 응답은 쓰지 않는다.
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => pending(page)).toEqual(['a.png uploading']);
  await finish(page, 1, 'second');
  await expectOps(page, [{ insert: { image: 'second' } }, { insert: '\n' }]);
});

test('문서 맨 앞 이미지가 올라가도 변경 기록이 문서와 맞는다', async ({
  page,
}) => {
  const document = doc({ insert: '글\n끝\n' });
  await open(page, { document });
  await body(page).click();
  await page.keyboard.press('ControlOrMeta+Home');
  expect(await start(page, 'a.png')).toBe(true);
  await expect.poll(() => pending(page)).toEqual(['a.png uploading']);
  await finish(page, 0, 'asset-1');
  await expectOps(page, [
    { insert: { image: 'asset-1' } },
    { insert: '글\n끝\n' },
  ]);
  await expectChangesMatch(page, document.ops);
});

test('실패한 이미지만 다시 시도하거나 제거한다', async ({ page }) => {
  await open(page);
  await body(page).click();
  await start(page, 'a.png', 'b.png', 'c.png');
  await finish(page, 0, 'asset-a');
  await fail(page, 1, '용량이 큽니다.');
  await fail(page, 2, '끊겼습니다.');
  await expect
    .poll(() => pending(page))
    .toEqual(['b.png failed', 'c.png failed']);
  const rows = uploads(page).getByRole('listitem');
  await expect(rows).toHaveText([/b\.png.*용량이 큽니다/, /c\.png.*끊겼/]);
  await expect(body(page).locator('img[data-status=failed]')).toHaveCount(2);

  await button(page, '다시 시도: b.png').press('Enter');
  await expect(body(page)).toBeFocused();
  await expect(rows.first()).toContainText('업로드 중');
  await button(page, '제거: c.png').press('Enter');
  await finish(page, 3, 'asset-b');
  await expect(uploads(page)).toBeHidden();
  await expectOps(page, [
    { insert: { image: 'asset-a' } },
    { insert: { image: 'asset-b' } },
    { insert: '\n' },
  ]);
  expect(await page.evaluate(() => window.calls.map((c) => c.name))).toEqual([
    'a.png',
    'b.png',
    'c.png',
    'b.png',
  ]);
});

test('주소나 토큰을 자산 ID로 돌려주면 실패로 처리한다', async ({ page }) => {
  await open(page);
  await body(page).click();
  await start(page, 'a.png');
  await finish(page, 0, 'https://example.com/a.png?token=1');
  await expect.poll(() => pending(page)).toEqual(['a.png failed']);
  await expectOps(page, [{ insert: '\n' }]);
});

test('문서를 바꾸거나 해제하면 올리기를 멈춘다', async ({ page }) => {
  await open(page);
  await body(page).click();
  await start(page, 'a.png');
  const revision = await page.evaluate(() => window.editor.getRevision());
  // 올리는 중인 초안을 서버의 문서로 덮어쓰지 않는다.
  const status = (expectedRevision: number) =>
    page.evaluate(
      (value) =>
        window.editor.setDocument(window.tt.createEmptyDocument(), {
          expectedRevision: value,
        }).status,
      expectedRevision,
    );
  expect(await status(revision - 1)).toBe('conflict');
  expect(await status(revision)).toBe('applied');
  expect(await aborted(page)).toEqual([true]);
  await body(page).click();
  await start(page, 'b.png');
  await page.evaluate(() => window.editor.destroy());
  expect(await aborted(page)).toEqual([true, true]);
  await finish(page, 1, 'late');
  await expect(page.locator('#a *')).toHaveCount(0);
});

test('파일 선택 창에서 이미지를 넣고 대체 텍스트와 너비를 고친다', async ({
  page,
}) => {
  await open(page);
  await body(page).click();
  const chooser = page.waitForEvent('filechooser');
  await button(page, '이미지').click();
  await (
    await chooser
  ).setFiles({
    name: '현황.png',
    mimeType: 'image/png',
    buffer: Buffer.from('x'),
  });
  await expect.poll(() => pending(page)).toEqual(['현황.png uploading']);
  await finish(page, 0, 'asset-1');
  await expect(page.locator('#a input[type=file]')).toHaveCount(0);

  await body(page).locator('img').click();
  await expect(button(page, '이미지')).toHaveAttribute('aria-pressed', 'true');
  await button(page, '이미지').click();
  const dialog = page.getByRole('dialog', { name: '이미지' });
  await expect(dialog.getByLabel('대체 텍스트')).toBeFocused();
  await page.keyboard.type('월별 현황');
  await dialog.getByLabel('너비(px)').fill('0');
  await page.keyboard.press('Enter');
  await expect(dialog.getByRole('alert')).toContainText('10000');
  await dialog.getByLabel('너비(px)').fill('120');
  await page.keyboard.press('Enter');
  await expect(dialog).toHaveCount(0);
  const attributes = { alt: '월별 현황', width: 120 };
  await expectOps(page, [
    { insert: { image: 'asset-1' }, attributes },
    { insert: '\n' },
  ]);
  await expect(body(page).locator('img')).toHaveJSProperty('width', 120);

  // 이미지가 선택된 채로 남아 이어서 고칠 수 있다.
  await button(page, '이미지').click();
  await dialog.getByLabel('대체 텍스트').fill('');
  await dialog.getByLabel('너비(px)').fill('');
  await dialog.getByRole('button', { name: '적용' }).click();
  await expectOps(page, [{ insert: { image: 'asset-1' } }, { insert: '\n' }]);
  await execute(page, 'undo');
  await expect(body(page).locator('img')).toHaveAttribute('width', '120');
});

/** 파일을 붙여넣거나 끌어다 놓는다. */
const drop = (page: Page, type: 'paste' | 'drop', ...names: string[]) =>
  page.evaluate(
    ([kind, list]) => {
      const root = document.querySelector('#a [contenteditable]')!;
      const data = {
        files: window.make(...list),
        getData: () => '',
        types: ['Files'],
      };
      const { left, top } = root.getBoundingClientRect();
      const event = new MouseEvent(kind, {
        bubbles: true,
        cancelable: true,
        clientX: left + 20,
        clientY: top + 20,
      });
      const name = kind === 'paste' ? 'clipboardData' : 'dataTransfer';
      Object.defineProperty(event, name, { value: data });
      return root.dispatchEvent(event);
    },
    [type, names] as const,
  );

test('게시판에 붙인 이미지는 본문에, 다른 파일은 호스트에 전달한다', async ({
  page,
}) => {
  await open(page, { document: doc({ insert: '가나다\n' }) });
  for (const type of ['paste', 'drop'] as const) {
    await body(page).click();
    // 막지 않으면 브라우저가 파일을 열어 쓰던 글을 잃는다.
    expect(await drop(page, type, `${type}.png`, `${type}.pdf`)).toBe(false);
  }
  await expect
    .poll(() => pending(page))
    .toEqual(['paste.png uploading', 'drop.png uploading']);
  expect(await page.evaluate(() => window.files)).toEqual([
    'paste.pdf',
    'drop.pdf',
  ]);
});

test('채팅과 올릴 방법이 없는 편집기는 이미지도 호스트에 전달한다', async ({
  page,
}) => {
  for (const options of [{ preset: 'chat' }, { upload: undefined }] as const) {
    await open(page, options);
    await body(page).click();
    await drop(page, 'paste', 'a.png');
    expect(await page.evaluate(() => window.files)).toEqual(['a.png']);
    expect(await start(page, 'b.png')).toBe(false);
    await expectOps(page, [{ insert: '\n' }]);
  }
  await expect(button(page, '이미지')).toHaveAttribute('aria-disabled', 'true');
});

test('읽기 전용에는 파일을 놓을 수 없다', async ({ page }) => {
  await open(page, { readOnly: true });
  await drop(page, 'drop', 'a.png', 'b.pdf');
  expect(await page.evaluate(() => window.files)).toEqual([]);
  expect(await pending(page)).toEqual([]);
});

test('이미지가 있는 줄은 코드 블록이 되지 않고, 서식을 지워도 남는다', async ({
  page,
}) => {
  await open(page, { document: mediaDocument });
  await expectOps(page, mediaDocument.ops);
  await body(page).locator('img').first().click();
  expect(await execute(page, 'codeBlock')).toBe(false);
  // 선택 없이 커서만 있어도 마찬가지다.
  await page.keyboard.press('ArrowLeft');
  expect(await execute(page, 'codeBlock')).toBe(false);
  expect(await execute(page, 'clearFormat')).toBe(true);
  await expectOps(page, mediaDocument.ops);
  expect(await execute(page, 'insertImage', 'https://a.b/c.png')).toBe(false);
  expect(await execute(page, 'insertImage', 'new', { alt: '새' })).toBe(true);
  expect(JSON.stringify((await getOps(page)).slice(0, 2))).toContain('"new"');
  expect(await page.evaluate(() => window.editor.getHTML())).toContain(
    'src="/files/new" alt="새"',
  );
});

test('커서 옆 이미지의 속성이 글자로 번지지 않는다', async ({ page }) => {
  const document = doc(
    { insert: { image: 'a' }, attributes: { alt: '그림', width: 10 } },
    { insert: '\n' },
  );
  await open(page, { document });
  await body(page).focus();
  await page.keyboard.press('End');
  await execute(page, 'insertText', '가');
  await page.keyboard.type('나');
  await expectOps(page, [document.ops[0], { insert: '가나\n' }]);
  await page.keyboard.press('Home');
  await page.keyboard.type('앞');
  await expectOps(page, [
    { insert: '앞' },
    document.ops[0],
    { insert: '가나\n' },
  ]);
});
