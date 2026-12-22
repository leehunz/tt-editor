import { expect, test, type Page } from '@playwright/test';
import {
  cell,
  doc,
  fullDocument,
  mediaDocument,
  normalized,
} from '../fixtures/documents';
import {
  excel3x3,
  excelCell,
  googleSheets,
  inlineCode,
  vsCode,
  word,
} from '../fixtures/office';
import { execute, expectOps, getOps, openCore } from './helpers';

const body = '#a [contenteditable]';

const paste = (page: Page, data: Record<string, string>) =>
  page.evaluate((entries) => {
    const clipboardData = new DataTransfer();
    for (const [type, value] of Object.entries(entries)) {
      clipboardData.setData(type, value);
    }
    const event = new ClipboardEvent('paste', {
      bubbles: true,
      cancelable: true,
      clipboardData,
    });
    // Firefox는 생성자에 넘긴 clipboardData를 비운다.
    if (!event.clipboardData?.types.length) {
      Object.defineProperty(event, 'clipboardData', { value: clipboardData });
    }
    document.querySelector('#a [contenteditable]')!.dispatchEvent(event);
  }, data);

const copy = (page: Page) =>
  page.evaluate(() => {
    const data: Record<string, string> = {};
    const event = new ClipboardEvent('copy', {
      bubbles: true,
      cancelable: true,
    });
    Object.defineProperty(event, 'clipboardData', {
      value: { setData: (type: string, value: string) => (data[type] = value) },
    });
    document.querySelector('#a [contenteditable]')!.dispatchEvent(event);
    return data;
  });

test('금지 요소·속성·URL은 남지 않고 실행되지 않는다', async ({ page }) => {
  await openCore(page);
  await page.click(body);
  await page.evaluate(() => ((window as any).fired = []));
  const img = `<img src="data:," onerror="fired.push(1)">`;
  await paste(page, {
    'text/html': `
      <style>p { color: red }</style>
      <p onclick="fired.push(2)" style="color: red">본문<b>굵게</b></p>
      <p><a href="javascript:fired.push(3)">나쁜 링크</a></p>
      <p><a href="https://example.com" onmouseover="fired.push(4)">링크</a></p>
      <script>fired.push(5)</script>
      <iframe src="https://example.com">대체</iframe>
      <svg onload="fired.push(6)"><text>그림</text></svg>${img}`,
  });
  // Word 전용 정규화 경로도 같은 규칙을 지켜야 한다.
  await paste(page, {
    'text/html': `<html xmlns:w="urn:schemas-microsoft-com:office:word"><body>
      <p style="mso-list:l0 level1 lfo1">항목${img}</p></body></html>`,
  });
  await page.waitForTimeout(100);
  expect(await page.evaluate(() => (window as any).fired)).toEqual([]);
  await expectOps(page, [
    { insert: '본문' },
    { insert: '굵게', attributes: { bold: true } },
    { insert: '\n나쁜 링크\n' },
    { insert: '링크', attributes: { link: 'https://example.com' } },
    { insert: '항목' },
    { insert: '\n', attributes: { list: 'ordered' } },
    { insert: '\n' },
  ]);
  const dom = await page.locator(body).innerHTML();
  expect(dom).not.toMatch(/onclick|onerror|onmouseover|javascript:|<img|<svg/);
});

test('규격에 없는 제목 단계는 제목 3으로 남긴다', async ({ page }) => {
  await openCore(page);
  await page.click(body);
  await paste(page, { 'text/html': '<h5>깊은 제목</h5><p>본문</p>' });
  expect((await getOps(page)).slice(0, 2)).toEqual([
    { insert: '깊은 제목' },
    { insert: '\n', attributes: { header: 3 } },
  ]);
});

test('제한된 편집기에는 허용한 서식만 붙는다', async ({ page }) => {
  await openCore(page, { formats: ['bold'] });
  await page.click(body);
  await paste(page, {
    'text/html': '<h1>제목</h1><p><b>굵게</b><i>기울임</i></p>',
  });
  await expectOps(page, [
    { insert: '제목\n' },
    { insert: '굵게', attributes: { bold: true } },
    { insert: '기울임\n' },
  ]);
});

test('여러 줄 텍스트는 단락으로 붙는다', async ({ page }) => {
  await openCore(page);
  await page.click(body);
  await paste(page, { 'text/plain': '첫째\r\n둘째 <b>x</b>' });
  await expectOps(page, [{ insert: '첫째\n둘째 <b>x</b>\n' }]);
});

test('전체를 복사해 붙이면 같은 문서가 된다', async ({ page }) => {
  await openCore(page, { document: fullDocument });
  await page.click(body);
  await page.keyboard.press('ControlOrMeta+a');
  const data = await copy(page);
  expect(data['text/plain']).toContain('다음 회의는 금요일');
  expect(data['text/html']).toContain('<h2>회의 기록</h2>');
  await page.keyboard.press('Delete');
  await paste(page, data);
  await expectOps(page, fullDocument.ops);
});

test('한 줄 일부를 복사하면 단락 없이 글자 서식만 담긴다', async ({ page }) => {
  await openCore(page, {
    document: doc(
      { insert: '가' },
      { insert: '<나>', attributes: { bold: true } },
      { insert: '\n' },
    ),
  });
  await page.click(body);
  await page.keyboard.press('End');
  for (let i = 0; i < 3; i += 1) await page.keyboard.press('Shift+ArrowLeft');
  expect(await copy(page)).toEqual({
    'text/plain': '<나>',
    'text/html': '<strong>&lt;나&gt;</strong>',
  });
});

/** 화면의 표를 글자의 2차원 배열로 읽는다. */
const grids = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLTableElement>('#a table')].map((table) =>
      [...table.rows].map((row) =>
        [...row.cells].map((td) => td.textContent ?? ''),
      ),
    ),
  );

/** 붙인 결과가 저장할 수 있는 문서인지 확인하고, 실행 취소 한 번으로 되돌린다. */
const expectSavable = (page: Page) =>
  page.evaluate(() => {
    const before = window.editor.getDocument();
    const { status } = window.editor.setDocument(before);
    const after = window.editor.getDocument();
    return (
      status === 'applied' && JSON.stringify(before) === JSON.stringify(after)
    );
  });

const excelGrid = [
  ['항목', '1월', '2월'],
  ['인건  비', '1,200', ''],
  ['여러 줄', '옆 칸으로 넘친 글', ''],
];

test.describe('Office', () => {
  test('Excel 3×3 범위를 붙이고, 행을 지우고, 취소하고 다시 실행한다', async ({
    page,
  }) => {
    await openCore(page, { document: doc({ insert: '앞뒤\n' }) });
    await page.click(body);
    await page.keyboard.press('Home');
    await page.keyboard.press('ArrowRight');
    await paste(page, { 'text/html': excel3x3, 'text/plain': 'x' });
    expect(await grids(page)).toEqual([excelGrid]);
    // 앞뒤 글이 셀에 섞이지 않는다.
    await expect(page.locator(`${body} > p`)).toHaveText(['앞', '뒤']);
    await page.locator('#a td').nth(3).click();
    expect(await execute(page, 'deleteRow')).toBe(true);
    const removed = [excelGrid[0], excelGrid[2]];
    expect(await grids(page)).toEqual([removed]);
    await execute(page, 'undo');
    expect(await grids(page)).toEqual([excelGrid]);
    await execute(page, 'undo');
    await expectOps(page, [{ insert: '앞뒤\n' }]);
    await execute(page, 'redo');
    expect(await grids(page)).toEqual([excelGrid]);
    await execute(page, 'redo');
    expect(await grids(page)).toEqual([removed]);
    expect(await expectSavable(page)).toBe(true);
  });

  test('Excel에서 복사한 셀 하나는 글자로 붙는다', async ({ page }) => {
    await openCore(page);
    await page.click(body);
    await paste(page, { 'text/html': excelCell });
    await expectOps(page, [{ insert: '셀 하나\n' }]);
  });

  test('같은 표를 이어서 두 번 붙여도 섞이지 않는다', async ({ page }) => {
    await openCore(page);
    await page.click(body);
    await paste(page, { 'text/html': excel3x3 });
    await paste(page, { 'text/html': excel3x3 });
    expect(await grids(page)).toEqual([excelGrid, excelGrid]);
    expect(await expectSavable(page)).toBe(true);
  });

  test('셀 안에 붙이면 그 칸부터 채우고 모자란 행과 열을 늘린다', async ({
    page,
  }) => {
    const document = normalized(
      ...cell('가', 'r1'),
      ...cell('나', 'r1'),
      ...cell('다', 'r2'),
      ...cell('라', 'r2'),
    );
    await openCore(page, { document });
    await page.locator('#a td').nth(3).click();
    await paste(page, { 'text/html': excel3x3 });
    expect(await grids(page)).toEqual([
      [
        ['가', '나', '', ''],
        ['다', ...excelGrid[0]],
        ['', ...excelGrid[1]],
        ['', ...excelGrid[2]],
      ],
    ]);
    await execute(page, 'undo');
    await expectOps(page, document.ops);
    // 표가 아닌 여러 줄은 한 단락으로 합친다.
    await page.locator('#a td').nth(0).click();
    await page.keyboard.press('End');
    await paste(page, { 'text/html': '<h1>제목</h1><p><b>본문</b></p>' });
    expect((await grids(page))[0][0][0]).toBe('가제목 본문');
    expect(await expectSavable(page)).toBe(true);
  });

  test('Word의 제목, 서식, 목록, 표를 보존한다', async ({ page }) => {
    await openCore(page);
    await page.click(body);
    await paste(page, { 'text/html': word });
    const ops = await getOps(page);
    const table = ops.flatMap(({ attributes }) => attributes?.table ?? []);
    const row = (index: number) => ({ attributes: { table: table[index] } });
    expect(ops).toEqual([
      { insert: '주간 보고' },
      { insert: '\n', attributes: { header: 1 } },
      { insert: '굵게', attributes: { bold: true } },
      { insert: ', ' },
      { insert: '기울임', attributes: { italic: true } },
      { insert: ', ' },
      { insert: '밑줄', attributes: { underline: true } },
      { insert: '과 빨간 글자\n\n첫 항목' },
      { insert: '\n', attributes: { list: 'bullet' } },
      { insert: '하위 항목' },
      { insert: '\n', attributes: { list: 'ordered', indent: 1 } },
      { insert: '담당', attributes: { bold: true } },
      { insert: '\n', ...row(0) },
      { insert: '내용' },
      { insert: '\n', ...row(0) },
      { insert: '\n', ...row(2) },
      { insert: '첫 단락 둘째 단락' },
      { insert: '\n', ...row(2) },
      { insert: '표 아래\n' },
    ]);
  });

  test('Google Sheets와 머리글 셀의 굵기를 보존한다', async ({ page }) => {
    await openCore(page);
    await page.click(body);
    await paste(page, { 'text/html': googleSheets });
    expect(await grids(page)).toEqual([
      [
        ['이름', '수량'],
        ['연필', '3'],
      ],
    ]);
    await expect(page.locator('#a td strong')).toHaveText(['이름']);
    await openCore(page);
    await page.click(body);
    await paste(page, {
      'text/html':
        '<table><caption>표 1</caption><thead><tr><th>가<th>나</thead><tr><td>다</table>',
    });
    expect(await grids(page)).toEqual([
      [
        ['가', '나'],
        ['다', ''],
      ],
    ]);
    await expect(page.locator('#a td strong')).toHaveText(['가', '나']);
    await expect(page.locator(`${body} > p`).first()).toHaveText('표 1');
  });

  test('VS Code의 코드는 들여쓰기를 지킨 코드 블록이 된다', async ({
    page,
  }) => {
    await openCore(page);
    await page.click(body);
    await paste(page, { 'text/html': vsCode });
    const { text, html } = await page.evaluate(() => ({
      text: window.editor.getText(),
      html: window.editor.getHTML(),
    }));
    expect(text).toContain('if (a < b) {\n\n    return "x";\n}');
    expect(html).toContain('<pre><code>if (a &lt; b) {\n\n    return');
    await page.evaluate(() =>
      window.editor.setDocument(window.tt.createEmptyDocument()),
    );
    await paste(page, { 'text/html': inlineCode });
    await expectOps(page, [
      { insert: 'npm install foo' },
      { insert: '\n', attributes: { 'code-block': true } },
      { insert: '\n' },
    ]);
  });
});

const merged = `<table>
  <tr><td colspan="2">가로</td><td rowspan="2">세로</td></tr>
  <tr><td>1</td><td>2<table><tr><td>안쪽</td><td>표</td></tr></table></td></tr>
</table>`;

test('병합된 표는 손실을 알리고 동의한 뒤에만 붙인다', async ({ page }) => {
  await openCore(page, { preset: 'board', document: doc({ insert: '글\n' }) });
  await page.click(body);
  await page.keyboard.press('End');
  const dialog = page.getByRole('dialog', { name: '표 붙여넣기' });
  await paste(page, { 'text/html': merged });
  await expect(dialog).toContainText('병합');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expectOps(page, [{ insert: '글\n' }]);

  await paste(page, { 'text/html': merged });
  await dialog.getByRole('button', { name: '붙여넣기' }).click();
  await expect
    .poll(() => grids(page))
    .toEqual([
      [
        ['가로', '', '세로'],
        ['1', '2 안쪽 표', ''],
      ],
    ]);
  await expect(page.locator(body)).toBeFocused();
  // 묻는 사이에 더 짧은 문서로 바뀌어도 표 모양 그대로 들어간다.
  await paste(page, { 'text/html': merged });
  await page.evaluate(
    (next) => window.editor.setDocument(next),
    doc({ insert: '짧\n' }),
  );
  await dialog.getByRole('button', { name: '붙여넣기' }).click();
  await expect.poll(async () => (await grids(page))[0]?.length).toBe(2);
  await expect(page.locator(body).locator('p').first()).toHaveText('짧');

  // 병합이 없는 표는 묻지 않는다. Excel의 넘친 글도 병합이 아니다.
  await paste(page, { 'text/html': excel3x3 });
  await expect(dialog).toHaveCount(0);
});

test('배치용 표는 풀고, 표를 쓸 수 없으면 행마다 한 줄로 붙인다', async ({
  page,
}) => {
  await openCore(page);
  await page.click(body);
  await paste(page, {
    'text/html':
      '<table><tr><td><h1>제목</h1><p>본문</p><table><tr><td>가<td>나</table></table>',
  });
  expect(await grids(page)).toEqual([[['가', '나']]]);
  await expect(page.locator('#a h1')).toHaveText('제목');

  await openCore(page, { preset: 'chat' });
  await page.click(body);
  await paste(page, { 'text/html': excel3x3 });
  await expect
    .poll(() => page.evaluate(() => window.editor.getText()))
    .toBe('항목 1월 2월\n인건  비 1,200\n여러 줄 옆 칸으로 넘친 글');
});

test('지나치게 큰 표를 붙여도 멈추지 않고 글로 남긴다', async ({ page }) => {
  await openCore(page);
  await page.click(body);
  const row = '<tr><td colspan="1000">가</td></tr>';
  await paste(page, { 'text/html': `<table>${row.repeat(200)}</table>` });
  expect(await grids(page)).toEqual([]);
  await expect(page.locator(`${body} > p`)).toHaveCount(200);
});

test('표를 복사해 붙이면 같은 내용의 새 표가 된다', async ({ page }) => {
  await openCore(page, { document: mediaDocument });
  await page.click(body);
  await page.keyboard.press('ControlOrMeta+a');
  const data = await copy(page);
  expect(data['text/plain']).toContain('가\t나\n');
  await page.keyboard.press('Delete');
  await paste(page, data);
  const ids = (await getOps(page)).flatMap(
    ({ attributes }) => attributes?.table?.id ?? [],
  );
  expect(ids).not.toContain('t');
  expect(new Set(ids).size).toBe(1);
  expect((await grids(page))[0][0]).toEqual(['가', '나']);
  await expect(page.locator('#a td strong')).toHaveText('가');

  // 셀 일부만 복사해도 직사각형이 된다.
  await page.evaluate(() => {
    const cells = document.querySelectorAll('#a td');
    const selection = document.getSelection()!;
    selection.setBaseAndExtent(cells[1], 0, cells[2], 0);
  });
  const partial = await copy(page);
  expect(partial['text/html']).toMatch(
    /<table><tbody><tr><td><br><\/td><td>나<\/td><\/tr><\/tbody><\/table>/,
  );
});

test('이미지는 이 서비스의 자산일 때만 붙는다', async ({ page }) => {
  const open = (prefix: string) =>
    page.evaluate((base) => {
      window.editor.destroy();
      window.editor = window.tt.createEditor(document.querySelector('#a')!, {
        imageUrl: (id) => `${base}${id}?signed=${Math.random()}`,
      });
    }, prefix);
  await openCore(page);
  await open('/files/');
  await execute(page, 'insertImage', 'asset-1', { alt: '그림', width: 30 });
  await page.click(body);
  await page.keyboard.press('ControlOrMeta+a');
  const data = await copy(page);
  expect(data['text/html']).toMatch(/src="http:\/\/[^"]+\/files\/asset-1/);
  await paste(page, data);
  await expectOps(page, [
    {
      insert: { image: 'asset-1' },
      attributes: { alt: '그림', width: 30 },
    },
    { insert: '\n' },
  ]);

  // 다른 서비스에서는 같은 ID가 다른 이미지를 가리킨다.
  await open('/other/');
  await page.click(body);
  await paste(page, data);
  await paste(page, {
    'text/html':
      '<p>글<img src="https://a.b/x.png"><img data-upload="1"><img data-asset-id="asset-1"></p>',
  });
  const text = (await getOps(page)).map(({ insert }) => insert);
  expect(text.every((insert) => typeof insert === 'string')).toBe(true);
});
