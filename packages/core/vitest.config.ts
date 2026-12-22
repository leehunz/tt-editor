import { fileURLToPath } from 'node:url';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

// 원본 Quill의 단위 테스트를 포크한 엔진에 실행한다. test/engine/README.md 참고.
const path = (relative: string) =>
  fileURLToPath(new URL(relative, import.meta.url));

export default defineConfig({
  root: path('.'),
  resolve: { alias: { '@fixtures': path('./test/engine/fixtures') } },
  test: {
    include: ['test/engine/**/*.spec.ts'],
    setupFiles: [
      path('./test/engine/__helpers__/expect.ts'),
      path('./test/engine/__helpers__/cleanup.ts'),
    ],
    browser: {
      enabled: true,
      headless: true,
      screenshotFailures: false,
      provider: playwright(),
      instances: [
        { browser: 'chromium' },
        { browser: 'firefox' },
        { browser: 'webkit' },
      ],
    },
  },
});
