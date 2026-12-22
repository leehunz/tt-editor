// 배포할 세 패키지를 dist로 빌드한다. 번들하지 않고 tsc 출력(ESM + d.ts)을 그대로 쓴다.
import { execFileSync } from 'node:child_process';
import { copyFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const packages = ['core', 'react', 'vue'].map((name) =>
  join(root, 'packages', name),
);
const typescript = createRequire(import.meta.url).resolve(
  'typescript/package.json',
);
const tsc = join(dirname(typescript), 'bin', 'tsc');

for (const dir of packages) {
  // 지운 소스의 출력이 배포에 섞이지 않게 매번 새로 만든다.
  rmSync(join(dir, 'dist'), { recursive: true, force: true });
}
// 어댑터는 코어의 dist 타입을 참조하므로 순서대로 빌드한다.
for (const dir of packages) {
  execFileSync(process.execPath, [tsc, '-b', dir], { stdio: 'inherit' });
  copyFileSync(join(root, 'LICENSE'), join(dir, 'LICENSE'));
}
copyFileSync(
  join(packages[0], 'src/style.css'),
  join(packages[0], 'dist/style.css'),
);
