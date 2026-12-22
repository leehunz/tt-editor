import { expect, test, type Page } from '@playwright/test';
import { pasteFile } from './helpers';

const textbox = (page: Page, name: string) =>
  page.getByRole('textbox', { name, exact: true });
const controls = (page: Page, code: string) =>
  page.evaluate(`window.controls.${code}`);

test.beforeEach(async ({ page }) => {
  await page.goto('/adapters.html');
  await page.locator('html[data-ready=true]').waitFor();
  // Strict Mode의 재마운트가 끝난 뒤에 시작한다. 이때 effect가 두 번 실행된다.
  await expect
    .poll(() => controls(page, 'log.reactRefInEffect.length'))
    .toBe(2);
  await expect(textbox(page, 'React')).toHaveText('리액트');
  await expect(textbox(page, 'Vue')).toHaveText('뷰');
});

test('React: 부모의 effect에서 ref를 쓸 수 있다', async ({ page }) => {
  expect(await controls(page, 'log.reactRefInEffect')).toEqual([true, true]);
  expect(await controls(page, 'reactEditor().getText()')).toBe('리액트');
});

test('Vue: v-model로 내보낸 값은 다시 적용하지 않는다', async ({ page }) => {
  await textbox(page, 'Vue').click();
  await page.keyboard.press('End');
  await page.keyboard.type('ab');
  await expect
    .poll(() => controls(page, 'model.value.ops'))
    .toEqual([{ insert: '뷰ab\n' }]);
  // 되돌아온 값을 다시 적용했다면 load가 섞이고 커서가 맨 앞으로 간다.
  expect(await controls(page, 'log.vueChanges')).toEqual(['user', 'user']);
  expect(await controls(page, 'log.vueUpdates')).toBe(2);
  await page.keyboard.type('c');
  await expect(textbox(page, 'Vue')).toHaveText('뷰abc');
});

test('Vue: 부모가 바꾼 값은 한 번 적용하고 되돌려 보내지 않는다', async ({
  page,
}) => {
  await controls(page, "setVue({ text: '교체' })");
  await expect(textbox(page, 'Vue')).toHaveText('교체');
  expect(await controls(page, 'log.vueChanges')).toEqual(['load']);
  expect(await controls(page, 'log.vueUpdates')).toBe(0);
});

test('Vue: 전송 뒤에 직접 비운 내용도 v-model에 전달한다', async ({ page }) => {
  await controls(page, "vueEditor().setDocument(window.controls.doc(''))");
  await expect
    .poll(() => controls(page, 'model.value.ops'))
    .toEqual([{ insert: '\n' }]);
});

test('React: 화면이 잠시 숨었다 돌아와도 쓰던 글이 남는다', async ({
  page,
}) => {
  await textbox(page, 'React').click();
  await page.keyboard.press('End');
  await page.keyboard.type('!');
  await expect(textbox(page, 'React')).toHaveText('리액트!');
  await controls(page, 'setReact({ suspended: true })');
  await expect(page.getByText('기다리는 중')).toBeVisible();
  await controls(page, 'setReact({ suspended: false })');
  await expect(textbox(page, 'React')).toBeVisible();
  await expect(textbox(page, 'React')).toHaveText('리액트!');
});

for (const [name, setter, own] of [
  ['React', 'setReact', '#react'],
  ['Vue', 'setVue', '#vue'],
]) {
  test(`${name}: 프리셋과 문구를 전달하고 onSubmit이 끝나기를 기다린다`, async ({
    page,
  }) => {
    const host = page.locator(own);
    const text = await textbox(page, name).innerText();
    // 다시 렌더링한 뒤에도 최신 콜백을 불러야 한다.
    await controls(page, `${setter}({ readOnly: true })`);
    await controls(page, `${setter}({ readOnly: false })`);
    // 프레임워크가 상태를 반영하기 전의 Enter는 읽기 전용이라 무시된다.
    await expect(textbox(page, name)).toHaveAttribute(
      'contenteditable',
      'true',
    );
    await textbox(page, name).press('Enter');
    const send = host.getByRole('button', { name: 'Go' });
    await expect(send).toHaveAttribute('aria-disabled', 'true');
    await textbox(page, name).press('Enter');
    expect(await controls(page, 'log.submits')).toEqual([
      `${name} false ${text}`,
    ]);
    await controls(page, 'finishSubmit()');
    await expect(send).toHaveAttribute('aria-disabled', 'false');
    await textbox(page, name).press('Enter');
    expect(await controls(page, 'log.submits.length')).toBe(2);
  });

  test(`${name}: 붙여넣은 파일을 호스트에 넘긴다`, async ({ page }) => {
    const text = await textbox(page, name).innerText();
    await textbox(page, name).evaluate(pasteFile, 'a.png');
    expect(await controls(page, 'log.files')).toEqual([`${text} a.png`]);
    await expect(textbox(page, name)).toHaveText(text);
  });

  test(`${name}: readOnly 변경과 언마운트`, async ({ page }) => {
    const box = textbox(page, name);
    const before = await box.elementHandle();
    await controls(page, `${setter}({ readOnly: true })`);
    await expect(box).toHaveAttribute('contenteditable', 'false');
    await expect(box).toHaveAttribute('aria-readonly', 'true');
    await controls(page, `${setter}({ readOnly: false })`);
    await expect(box).toHaveAttribute('contenteditable', 'true');
    expect(await before!.evaluate((el) => el.isConnected)).toBe(true);

    await controls(page, `${setter}({ shown: false })`);
    await expect(page.locator(`${own} *`)).toHaveCount(0);
    await controls(page, `${setter}({ shown: true })`);
    await expect(textbox(page, name)).toHaveCount(1);
  });
}
