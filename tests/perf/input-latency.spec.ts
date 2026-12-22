import { expect, test } from '@playwright/test';
import { doc } from '../fixtures/documents';
import { openCore } from '../e2e/helpers';

/**
 * 한글 5만 자 문서에서 beforeinput부터 다음 화면 반영까지의 시간.
 * 기준은 p95 50ms이고, 원본 수치와 장비는 docs/testing.md에 있다.
 */
for (const paragraphs of [1, 200]) {
  test(`한글 ${paragraphs * 250}자 문서의 입력 지연`, async ({
    page,
    browserName,
  }) => {
    const paragraph = '회의에서 정한 내용을 정리하고 다음 일정을 공유합니다. '
      .repeat(9)
      .slice(0, 249);
    await openCore(page, {
      // 입력마다 버튼 상태를 갱신하는 비용까지 잰다.
      preset: 'board',
      document: doc({ insert: `${paragraph}\n`.repeat(paragraphs) }),
    });
    await page.evaluate((middleIndex) => {
      // 원본을 쟀을 때와 같은 폭으로 맞춘다. 폭이 좁으면 문서가 길어져
      // 편집기와 무관한 그리기 비용이 달라진다.
      document.body.style.maxWidth = 'none';
      const samples: number[] = ((window as any).samples = []);
      const root = document.querySelector('#a [contenteditable]')!;
      const middle = root.children[middleIndex];
      getSelection()!.collapse(middle.firstChild, 100);
      root.addEventListener(
        'beforeinput',
        () => {
          const start = performance.now();
          // rAF 다음 작업까지 재어 스타일·레이아웃 비용을 포함한다.
          requestAnimationFrame(() => {
            const channel = new MessageChannel();
            channel.port1.onmessage = () =>
              samples.push(performance.now() - start);
            channel.port2.postMessage(null);
          });
        },
        true,
      );
    }, paragraphs >> 1);
    await page.locator('#a [contenteditable]').focus();
    for (let i = 0; i < 100; i += 1) {
      await page.keyboard.type('가');
      await page.waitForFunction(
        (n) => (window as any).samples.length >= n,
        i + 1,
      );
    }
    const samples: number[] = await page.evaluate(() =>
      (window as any).samples.sort((a: number, b: number) => a - b),
    );
    const at = (p: number) => Number(samples[Math.floor(99 * p)].toFixed(1));
    console.log(
      `${browserName} ${paragraphs * 250}자: p50 ${at(0.5)}ms, p95 ${at(0.95)}ms, max ${at(1)}ms`,
    );
    // Windows용 Playwright WebKit은 짧은 문서도 44ms가 걸려 한 프레임만 늦어도 기준을
    // 넘는다. Safari를 대표하지 않으므로 기록만 하고 판정은 실기기에서 한다.
    if (browserName !== 'webkit') expect(at(0.95)).toBeLessThan(50);
  });
}
