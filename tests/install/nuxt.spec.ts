import { randomUUID } from 'node:crypto';
import { expect, type Page, test } from '@playwright/test';
import { pasteFile } from '../e2e/helpers';

const input = (page: Page) =>
  page.getByRole('textbox', { name: '메시지 입력' });
const messages = (page: Page) =>
  page.getByRole('list', { name: '메시지' }).locator('> li');

async function open(page: Page) {
  const url = `/?room=${randomUUID()}`;
  await page.goto(url);
  await expect(input(page)).toBeVisible();
  return url;
}

test('보낸 글을 서버가 출력하고 브라우저가 이어받는다', async ({ page }) => {
  const warnings: string[] = [];
  page.on('pageerror', (error) => warnings.push(error.message));
  page.on('console', (message) => {
    if (['error', 'warning'].includes(message.type())) {
      warnings.push(message.text());
    }
  });
  const url = await open(page);
  await input(page).click();
  await page.keyboard.type('첫째');
  await page.keyboard.press('Shift+Enter');
  await page.keyboard.type('둘째');
  await page.keyboard.press('Enter');
  await expect(messages(page)).toHaveText(['첫째둘째']);
  await expect(input(page)).toHaveText('');

  const html = await (await page.request.get(url)).text();
  expect(html).toContain('<p>첫째</p><p>둘째</p>');
  await page.reload();
  await expect(input(page)).toBeVisible();
  await expect(messages(page)).toHaveText(['첫째둘째']);
  expect(warnings).toEqual([]);
});

test('보내지 못하면 본문과 첨부가 남고 다시 보낼 수 있다', async ({
  page,
  context,
}) => {
  await open(page);
  await input(page).click();
  await page.keyboard.type('글');
  await input(page).evaluate(pasteFile, 'a.pdf');
  await expect(page.getByRole('list', { name: '첨부' })).toContainText('a.pdf');
  await context.setOffline(true);
  await input(page).press('Enter');
  await expect(page.getByRole('alert')).toContainText('보내지 못했습니다');
  await expect(input(page)).toHaveText('글');
  await expect(messages(page)).toHaveCount(0);
  await context.setOffline(false);
  await input(page).press('Enter');
  await expect(messages(page)).toHaveText(['글첨부: a.pdf']);
  await expect(page.getByRole('list', { name: '첨부' })).toHaveCount(0);
});

test('서버는 채팅에 없는 서식을 거절한다', async ({ request }) => {
  const post = (ops: unknown[]) =>
    request.post(`/api/messages?room=${randomUUID()}`, {
      multipart: {
        document: JSON.stringify({ format: 'tt-delta', version: 1, ops }),
      },
    });
  const header = { header: 1 };
  expect((await post([{ insert: '글\n' }])).status()).toBe(200);
  expect((await post([{ insert: '글\n', attributes: header }])).status()).toBe(
    400,
  );
  expect((await post([{ insert: '\n' }])).status()).toBe(400);
});
