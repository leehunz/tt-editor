import { join } from 'node:path';
import { defineConfig, devices } from '@playwright/test';

// scripts/install-test.mjs가 설치하고 빌드한 앱을 띄운다. 직접 실행하지 않는다.
const directory = process.env.INSTALL_DIR;
if (!directory) throw new Error('npm run test:install로 실행하세요.');

const ports = { next: 5301, nuxt: 5302, oldest: 5303 };
const url = (name: keyof typeof ports) => `http://127.0.0.1:${ports[name]}`;
const server = (name: keyof typeof ports, script: string, args = '') => ({
  command: `node ${script} ${args}`,
  cwd: join(directory, name),
  env: { PORT: String(ports[name]), HOST: '127.0.0.1' },
  url: name === 'oldest' ? `${url(name)}/adapters.html` : url(name),
  reuseExistingServer: false,
});
const browsers = {
  chromium: devices['Desktop Chrome'],
  firefox: devices['Desktop Firefox'],
  webkit: devices['Desktop Safari'],
};

export default defineConfig({
  outputDir: '../../test-results/install',
  fullyParallel: true,
  reporter: 'list',
  projects: [
    ...(['next', 'nuxt'] as const).flatMap((name) =>
      Object.entries(browsers).map(([browser, device]) => ({
        name: `${name}-${browser}`,
        testMatch: `${name}.spec.ts`,
        use: { ...device, baseURL: url(name) },
      })),
    ),
    {
      name: 'oldest',
      testDir: '../e2e',
      testMatch: ['adapters.spec.ts', 'cross-edit.spec.ts'],
      use: { ...browsers.chromium, baseURL: url('oldest') },
    },
  ],
  webServer: [
    server('next', 'node_modules/next/dist/bin/next', 'start -H 127.0.0.1'),
    server('nuxt', '.output/server/index.mjs'),
    server(
      'oldest',
      'node_modules/vite/bin/vite.js',
      // Strict Mode의 재마운트는 개발 모드에서만 일어난다.
      `--host 127.0.0.1 --port ${ports.oldest} --strictPort`,
    ),
  ],
});
