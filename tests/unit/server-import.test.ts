// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { readFileSync, realpathSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { expect, test } from 'vitest';

// 워크스페이스 링크와 같은 표기의 경로에서 실행한다. Windows에서 드라이브 문자의
// 대소문자가 다르면 Node가 React를 두 번 불러온다.
const cwd = realpathSync('node_modules/@tt-editor/react');

/** Vite의 변환을 거치지 않고 실제 Node가 배포 파일을 읽을 수 있는지 본다. */
const run = (code: string) =>
  execFileSync(process.execPath, ['--input-type=module', '-e', code], {
    cwd,
    encoding: 'utf8',
  });

test.each(['core', 'core/model', 'core/render', 'react', 'vue'])(
  '@tt-editor/%s는 브라우저 없이 가져올 수 있다',
  (name) => {
    const output = run(`
      if (typeof document !== 'undefined') throw new Error('브라우저 환경');
      const m = await import('@tt-editor/${name}');
      console.log(Object.keys(m).length > 0);
    `);
    expect(output.trim()).toBe('true');
  },
);

test('model과 render는 편집 엔진을 불러오지 않는다', () => {
  const output = run(`
    import { registerHooks } from 'node:module';
    const loaded = [];
    registerHooks({ load(url, context, next) { loaded.push(url); return next(url, context); } });
    await import('@tt-editor/core/model');
    await import('@tt-editor/core/render');
    console.log(JSON.stringify(loaded));
  `);
  const loaded: string[] = JSON.parse(output);
  expect(loaded.length).toBeGreaterThan(0);
  expect(loaded.filter((url) => !/\/dist\/(model|render)\//.test(url))).toEqual(
    [],
  );
});

test('React 서버 렌더링은 빈 자리만 출력한다', () => {
  const html = run(`
    import { createElement } from 'react';
    import { renderToString } from 'react-dom/server';
    import { TTEditor } from '@tt-editor/react';
    console.log(renderToString(createElement(TTEditor, { className: 'x' })));
  `);
  expect(html.trim()).toBe('<div class="x"></div>');
});

test('Vue 서버 렌더링은 빈 자리만 출력한다', () => {
  const html = run(`
    import { createSSRApp } from 'vue';
    import { renderToString } from 'vue/server-renderer';
    import { TTEditor } from '@tt-editor/vue';
    console.log(await renderToString(createSSRApp(TTEditor, { class: 'x' })));
  `);
  expect(html.trim()).toBe('<div class="x"></div>');
});

test('공개 타입은 엔진 타입을 끌어오지 않는다', () => {
  const dist = 'packages/core/dist';
  const seen = new Set<string>();
  const visit = (file: string) => {
    if (seen.has(file)) return;
    seen.add(file);
    const source = readFileSync(file, 'utf8');
    for (const [, target] of source.matchAll(/(?:from |import\()'([^']+)'/g)) {
      // 외부 패키지를 참조하면 사용자 앱의 타입 설정에 따라 오류가 날 수 있다.
      expect(target).toMatch(/^\./);
      visit(join(dirname(file), target.replace(/\.js$/, '.d.ts')));
    }
  };
  ['index', 'model/index', 'render/index'].forEach((entry) =>
    visit(join(dist, `${entry}.d.ts`)),
  );
  expect(seen.size).toBeGreaterThan(5);
  expect([...seen].filter((file) => file.includes('engine'))).toEqual([]);
});

test('어댑터는 상대 프레임워크에 의존하지 않는다', () => {
  const manifest = (name: string) => {
    const pkg = JSON.parse(
      readFileSync(`packages/${name}/package.json`, 'utf8'),
    );
    return Object.keys({ ...pkg.dependencies, ...pkg.peerDependencies });
  };
  expect(manifest('react')).toEqual(['@tt-editor/core', 'react']);
  expect(manifest('vue')).toEqual(['@tt-editor/core', 'vue']);
  expect(manifest('core').some((d) => /react|vue/.test(d))).toBe(false);
});
