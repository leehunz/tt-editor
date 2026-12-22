import { defineConfig, devices } from '@playwright/test';

const port = 5304;

// 빌드한 사이트를 띄운다. `npm run test:site`로 실행한다.
export default defineConfig({
  outputDir: '../../test-results/site',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  use: { ...devices['Desktop Chrome'], baseURL: `http://localhost:${port}` },
  webServer: {
    command: `node ../node_modules/next/dist/bin/next start -p ${port}`,
    cwd: '../../site',
    url: `http://localhost:${port}`,
    reuseExistingServer: false,
  },
});
