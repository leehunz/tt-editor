// Windows에서 드라이브 문자가 소문자(d:\)인 터미널이면 vitest가 자신을 두 번
// 불러와 "current suite" 오류가 난다. 실제 경로로 바꾼 뒤 실행한다.
import { spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = realpathSync.native(
  join(dirname(fileURLToPath(import.meta.url)), '..'),
);
const { status } = spawnSync(
  process.execPath,
  [join(root, 'node_modules/vitest/vitest.mjs'), ...process.argv.slice(2)],
  { cwd: root, stdio: 'inherit' },
);
process.exit(status ?? 1);
