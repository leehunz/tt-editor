import { defineConfig, devices } from '@playwright/test';

const port = 5291;

export default defineConfig({
  testDir: process.env.PERF ? 'tests/perf' : 'tests/e2e',
  // 성능은 다른 테스트와 겹치면 값이 흔들리므로 하나씩 잰다.
  workers: process.env.PERF ? 1 : undefined,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  use: { baseURL: `http://127.0.0.1:${port}` },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
  webServer: {
    command: `npx vite --host 127.0.0.1 --port ${port} --strictPort`,
    cwd: 'examples/cross-edit',
    url: `http://127.0.0.1:${port}/core.html`,
    reuseExistingServer: !process.env.CI,
  },
});
