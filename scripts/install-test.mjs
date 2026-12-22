// 배포할 묶음을 저장소 밖의 빈 폴더에 설치해 예제 앱을 빌드하고 브라우저로 확인한다.
// 저장소 안에서는 워크스페이스 링크 때문에 빠진 파일이나 의존성이 드러나지 않는다.
import { execFile, spawnSync } from 'node:child_process';
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const work = mkdtempSync(join(tmpdir(), 'tt-editor-install-'));
const env = {
  ...process.env,
  NEXT_TELEMETRY_DISABLED: '1',
  NUXT_TELEMETRY_DISABLED: '1',
};
const exec = promisify(execFile);

/** 셸 없이 실행하려고 npm을 직접 부르지 않고 npm이 알려 준 경로를 쓴다. */
const npm = process.env.npm_execpath;
if (!npm) throw new Error('npm run test:install로 실행하세요.');
const run = async (cwd, ...args) => {
  try {
    const options = { cwd, env, maxBuffer: 1 << 26 };
    return (await exec(process.execPath, args, options)).stdout;
  } catch (error) {
    console.error(error.stdout, error.stderr);
    throw new Error(`실패: ${basename(cwd)}에서 ${args.slice(1).join(' ')}`);
  }
};

const APPS = [
  {
    name: 'next',
    example: 'next-board',
    absent: ['vue', '@tt-editor/vue'],
    checks: [['build']],
    types: './check-types.mts',
  },
  {
    name: 'nuxt',
    example: 'nuxt-chat',
    absent: ['react', 'react-dom', '@tt-editor/react'],
    checks: [['typecheck'], ['build']],
  },
  {
    // 지원한다고 적은 가장 낮은 버전.
    name: 'oldest',
    example: 'cross-edit',
    absent: [],
    versions: {
      react: '18.0.0',
      'react-dom': '18.0.0',
      vue: '3.3.0',
      '@types/react': '18.0.0',
      '@types/react-dom': '18.0.0',
    },
    checks: [['build']],
  },
];

async function pack() {
  const packages = ['core', 'react', 'vue'];
  const output = await run(
    root,
    npm,
    'pack',
    '--json',
    '--pack-destination',
    work,
    ...packages.flatMap((name) => ['-w', `@tt-editor/${name}`]),
  );
  const packed = Object.values(JSON.parse(output));
  return Object.fromEntries(
    packed.map(({ name, filename, files }) => {
      const paths = files.map(({ path }) => path);
      const required = ['LICENSE', 'README.md', 'dist/index.js'];
      if (name === '@tt-editor/core') {
        required.push('THIRD_PARTY_NOTICES.md', 'dist/style.css');
      }
      const missing = required.filter((path) => !paths.includes(path));
      if (missing.length > 0) throw new Error(`${name}에 없음: ${missing}`);
      return [name, `file:${join(work, filename)}`];
    }),
  );
}

async function install(app, tarballs) {
  const cwd = join(work, app.name);
  cpSync(join(root, 'examples', app.example), cwd, {
    recursive: true,
    filter: (path) =>
      !['node_modules', 'dist', '.next', '.nuxt', '.output'].includes(
        basename(path),
      ),
  });
  const file = join(cwd, 'package.json');
  const manifest = JSON.parse(readFileSync(file, 'utf8'));
  for (const list of [manifest.dependencies, manifest.devDependencies]) {
    for (const name of Object.keys(list)) {
      list[name] = tarballs[name] ?? app.versions?.[name] ?? list[name];
    }
  }
  writeFileSync(file, JSON.stringify(manifest, null, 2));
  await run(cwd, npm, 'install', '--no-audit', '--no-fund');
  for (const name of app.absent) {
    if (existsSync(join(cwd, 'node_modules', name))) {
      throw new Error(`${app.name}에 필요 없는 ${name}이(가) 설치됐다.`);
    }
  }
  if (app.types) {
    copyFileSync(join(root, 'tests/install', app.types), join(cwd, app.types));
    // 번들러를 거치지 않는 Node.js 앱의 가장 엄격한 설정.
    await run(
      cwd,
      join(cwd, 'node_modules/typescript/bin/tsc'),
      ...['--ignoreConfig', '--noEmit', '--strict', '--module', 'nodenext'],
      ...['--types', 'node', '--jsx', 'react-jsx', app.types],
    );
    rmSync(join(cwd, app.types));
  }
  for (const check of app.checks) await run(cwd, npm, 'run', ...check);
  console.log(`${app.name}: 설치와 빌드 통과`);
}

let status = 1;
try {
  await run(root, join(root, 'scripts/build.mjs'));
  const tarballs = await pack();
  await Promise.all(APPS.map((app) => install(app, tarballs)));
  ({ status } = spawnSync(
    process.execPath,
    [
      join(root, 'node_modules/@playwright/test/cli.js'),
      ...['test', '-c', 'tests/install', ...process.argv.slice(2)],
    ],
    { cwd: root, stdio: 'inherit', env: { ...env, INSTALL_DIR: work } },
  ));
} finally {
  // 실패를 조사할 때는 KEEP=1로 폴더를 남긴다.
  if (process.env.KEEP) console.log(`설치한 폴더: ${work}`);
  else rmSync(work, { recursive: true, force: true, maxRetries: 5 });
}
process.exit(status ?? 1);
