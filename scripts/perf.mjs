// 입력 지연 측정. 환경 변수 지정 방식이 셸마다 달라 스크립트로 감싼다.
import { spawnSync } from 'node:child_process';

const { status } = spawnSync(
  process.execPath,
  ['node_modules/@playwright/test/cli.js', 'test', ...process.argv.slice(2)],
  { stdio: 'inherit', env: { ...process.env, PERF: '1' } },
);
process.exit(status ?? 1);
