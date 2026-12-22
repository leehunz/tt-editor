import { expect, test } from '@playwright/test';
import { doc, fullDocument } from '../fixtures/documents';
import { execute, expectOps, getOps, openCore, typeSlowly } from './helpers';

const body = '#a [contenteditable]';

test('입력, 굵게, 링크, 목록, 실행 취소', async ({ page }) => {
  await openCore(page);
  await page.click(body);
  await page.keyboard.type('안녕 ');
  await execute(page, 'bold');
  await typeSlowly(page, '세상');
  await expectOps(page, [
    { insert: '안녕 ' },
    { insert: '세상', attributes: { bold: true } },
    { insert: '\n' },
  ]);

  await page.keyboard.press('Shift+ArrowLeft');
  await page.keyboard.press('Shift+ArrowLeft');
  expect(await execute(page, 'link', 'https://example.com')).toBe(true);
  expect(await execute(page, 'list', 'bullet')).toBe(true);
  const formatted = [
    { insert: '안녕 ' },
    {
      insert: '세상',
      attributes: { bold: true, link: 'https://example.com' },
    },
    { insert: '\n', attributes: { list: 'bullet' } },
  ];
  await expectOps(page, formatted);

  while (await execute(page, 'undo'));
  await expectOps(page, [{ insert: '\n' }]);
  while (await execute(page, 'redo'));
  await expectOps(page, formatted);
});

test('불러온 문서는 그대로 저장되고 JSON 왕복 후에도 같다', async ({
  page,
}) => {
  await openCore(page, { document: fullDocument });
  expect(await page.evaluate(() => window.editor.getDocument())).toEqual(
    fullDocument,
  );
  const again = await page.evaluate(() => {
    const saved = JSON.parse(JSON.stringify(window.editor.getDocument()));
    const other = window.tt.createEditor(document.querySelector('#b')!, {
      document: saved,
    });
    return other.getDocument();
  });
  expect(again).toEqual(fullDocument);
  // 불러오기는 실행 취소 대상이 아니다.
  expect(await execute(page, 'undo')).toBe(false);
});

test('변경 이벤트의 delta를 이어 붙이면 현재 문서가 된다', async ({ page }) => {
  await openCore(page, { document: doc({ insert: '처음\n' }) });
  await page.click(body);
  await page.keyboard.type('abc');
  await page.keyboard.press('Enter');
  await page.keyboard.type('- 항목');
  await execute(page, 'undo');
  const result = await page.evaluate(() => {
    const text = (ops: any[]) => ops;
    return {
      revisions: window.changes.map((c) => c.revision),
      sources: [...new Set(window.changes.map((c) => c.source))],
      deltas: window.changes.map((c) => text(c.changeDelta.ops)),
      ops: window.editor.getDocument().ops,
      revision: window.editor.getRevision(),
    };
  });
  expect(result.sources).toEqual(['user']);
  expect(result.revisions).toEqual(result.revisions.map((_, i) => i + 1));
  expect(result.revision).toBe(result.revisions.length);
  const { default: Delta } = await import('quill-delta');
  const composed = result.deltas.reduce(
    (base, ops) => base.compose(new Delta(ops)),
    new Delta([{ insert: '처음\n' }]),
  );
  expect(composed.ops).toEqual(result.ops);
});

test('input 이벤트 안에서 읽어도 방금 입력한 글자가 들어 있다', async ({
  page,
}) => {
  await openCore(page);
  await page.evaluate(() => {
    const root = document.querySelector('#a [contenteditable]')!;
    root.addEventListener('input', () => {
      root.setAttribute('data-seen', window.editor.getText());
    });
  });
  await page.click(body);
  await page.keyboard.type('ab');
  await expect(page.locator(body)).toHaveAttribute('data-seen', 'ab');
});

test('스냅샷과 이벤트를 바꿔도 편집기에 영향이 없다', async ({ page }) => {
  await openCore(page, { document: fullDocument });
  await page.evaluate(() => {
    window.editor.on('change', (event) => {
      (event.changeDelta.ops as unknown[]).length = 0;
    });
    const snapshot = window.editor.getDocument();
    snapshot.ops[0].insert = '훼손';
    (snapshot.ops[1].attributes as any).header = 9;
    window.editor.focus();
    window.editor.execute('insertText', 'x');
    window.editor.execute('undo');
  });
  await expectOps(page, fullDocument.ops);
});

test.describe('setDocument', () => {
  test('source는 load이고 히스토리를 비운다', async ({ page }) => {
    await openCore(page);
    await page.click(body);
    await page.keyboard.type('초안');
    const result = await page.evaluate(() =>
      window.editor.setDocument({
        format: 'tt-delta',
        version: 1,
        ops: [{ insert: '서버\n' }],
      }),
    );
    expect(result.status).toBe('applied');
    expect(await page.evaluate(() => window.changes.at(-1)!.source)).toBe(
      'load',
    );
    expect(await execute(page, 'undo')).toBe(false);
    await expectOps(page, [{ insert: '서버\n' }]);
  });

  test('잘못된 문서는 거절하고 기존 문서를 보존한다', async ({ page }) => {
    await openCore(page, { document: fullDocument });
    const result = await page.evaluate(() =>
      window.editor.setDocument({
        format: 'tt-delta',
        version: 1,
        ops: [{ insert: '앞부분은 정상\n' }, { insert: { video: 'x' } }],
      } as never),
    );
    expect(result).toMatchObject({
      status: 'invalid',
      issues: [{ code: 'unsupported-embed', path: 'ops[1].insert' }],
    });
    await expectOps(page, fullDocument.ops);
    expect(await page.evaluate(() => window.changes)).toEqual([]);
  });

  test('초안이 바뀐 뒤에 온 서버 문서는 덮어쓰지 않는다', async ({ page }) => {
    await openCore(page);
    const base = await page.evaluate(() => window.editor.getRevision());
    await page.click(body);
    await page.keyboard.type('초안');
    await expectOps(page, [{ insert: '초안\n' }]);
    const result = await page.evaluate(
      (expectedRevision) =>
        window.editor.setDocument(window.tt.createEmptyDocument(), {
          expectedRevision,
        }),
      base,
    );
    expect(result).toEqual({
      status: 'conflict',
      revision: await page.evaluate(() => window.editor.getRevision()),
    });
    await expectOps(page, [{ insert: '초안\n' }]);
  });
});

test('열 수 없는 문서로는 편집기를 만들지 않고 원문을 돌려준다', async ({
  page,
}) => {
  await openCore(page);
  const result = await page.evaluate(() => {
    const original = { format: 'tt-delta', version: 99, ops: [] };
    const host = document.querySelector('#b')!;
    try {
      window.tt.createEditor(host as HTMLElement, {
        document: original as never,
      });
      return null;
    } catch (error) {
      const e = error as InstanceType<typeof window.tt.DocumentError>;
      return {
        kept: e.original === original,
        code: e.issues[0].code,
        html: host.innerHTML,
      };
    }
  });
  expect(result).toEqual({ kept: true, code: 'unknown-version', html: '' });
});

test('서식이 다른 두 인스턴스가 서로 영향을 주지 않는다', async ({ page }) => {
  await openCore(page, { document: fullDocument });
  const result = await page.evaluate((full) => {
    const chat = window.tt.createEditor(document.querySelector('#b')!, {
      formats: ['bold', 'link', 'list'],
    });
    let chatChanges = 0;
    chat.on('change', () => (chatChanges += 1));
    const opened = chat.setDocument(full);
    chat.focus();
    const header = chat.execute('header', 1);
    const bold = chat.execute('insertText', '채팅');
    return {
      opened: opened.status,
      header,
      bold,
      chatChanges,
      chat: chat.getText(),
      board: window.editor.getDocument(),
      boardChanges: window.changes.length,
    };
  }, fullDocument);
  expect(result).toEqual({
    opened: 'invalid',
    header: false,
    bold: true,
    chatChanges: 1,
    chat: '채팅',
    board: fullDocument,
    boardChanges: 0,
  });
});

test('100회 생성·해제 후 리스너가 남지 않고 이벤트는 한 번만 온다', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const active = new Set<string>();
    let id = 0;
    const ids = new WeakMap<object, number>();
    const key = (type: string, fn: any, options: any) => {
      if (!ids.has(fn)) ids.set(fn, (id += 1));
      const capture = typeof options === 'object' ? options?.capture : options;
      return `${type}:${ids.get(fn)}:${!!capture}`;
    };
    for (const target of [document, window]) {
      const add = target.addEventListener.bind(target) as any;
      const remove = target.removeEventListener.bind(target) as any;
      target.addEventListener = (type: string, fn: any, options: any) => {
        if (fn) active.add(key(type, fn, options));
        add(type, fn, options);
      };
      target.removeEventListener = (type: string, fn: any, options: any) => {
        if (fn) active.delete(key(type, fn, options));
        remove(type, fn, options);
      };
    }
    let observers = 0;
    for (const { prototype } of [MutationObserver, ResizeObserver] as any[]) {
      const { observe, disconnect } = prototype;
      const observing = new WeakSet();
      prototype.observe = function (...args: unknown[]) {
        if (!observing.has(this)) observers += 1;
        observing.add(this);
        return observe.apply(this, args);
      };
      prototype.disconnect = function () {
        if (observing.delete(this)) observers -= 1;
        return disconnect.call(this);
      };
    }
    (window as any).resources = () => ({ listeners: active.size, observers });
  });
  await openCore(page);
  const result = await page.evaluate(() => {
    window.editor.destroy();
    window.editor.destroy();
    const before = (window as any).resources();
    const host = document.querySelector<HTMLElement>('#a')!;
    let events = 0;
    for (let i = 0; i < 100; i += 1) {
      // 프리셋이 없는 경우와 두 프리셋을 번갈아 만든다.
      const preset = ([undefined, 'board', 'chat'] as const)[i % 3];
      const editor = window.tt.createEditor(host, { preset });
      editor.on('change', () => (events += 1));
      editor.destroy();
      editor.destroy();
    }
    const after = (window as any).resources();
    const html = host.innerHTML;
    window.editor = window.tt.createEditor(host);
    window.editor.on('change', () => (events += 1));
    window.editor.focus();
    window.editor.execute('insertText', '한 번');
    return { before, after, html, events };
  });
  expect(result.after).toEqual(result.before);
  expect(result.html).toBe('');
  expect(result.events).toBe(1);
});

test('해제한 뒤에도 마지막 문서는 읽을 수 있고 명령은 거절한다', async ({
  page,
}) => {
  await openCore(page, { document: fullDocument });
  const result = await page.evaluate(() => {
    window.editor.destroy();
    return {
      document: window.editor.getDocument(),
      execute: window.editor.execute('bold'),
      set: window.editor.setDocument(window.tt.createEmptyDocument()).status,
    };
  });
  expect(result).toEqual({
    document: fullDocument,
    execute: false,
    set: 'destroyed',
  });
});

test('읽기 전용에서는 입력과 명령이 모두 막힌다', async ({ page }) => {
  await openCore(page, { document: fullDocument, readOnly: true });
  await page.locator('#a .ql-editor').click();
  await page.keyboard.type('x');
  expect(await execute(page, 'bold')).toBe(false);
  await expectOps(page, fullDocument.ops);
  await page.evaluate(() => window.editor.setReadOnly(false));
  await page.locator('#a .ql-editor').click();
  await page.keyboard.type('x');
  expect(await getOps(page)).not.toEqual(fullDocument.ops);
});

test.describe('명령', () => {
  test('안전하지 않은 링크와 범위 밖의 값은 거절한다', async ({ page }) => {
    await openCore(page, { document: doc({ insert: '글\n' }) });
    await page.click(body);
    await page.keyboard.press('ControlOrMeta+a');
    expect(await execute(page, 'link', 'javascript:alert(1)')).toBe(false);
    expect(await execute(page, 'header', 4)).toBe(false);
    expect(await execute(page, 'list', 'checked')).toBe(false);
    expect(await execute(page, 'indent')).toBe(false);
    await expectOps(page, [{ insert: '글\n' }]);
  });

  test('커서만 있으면 링크 전체를 고치거나 없앤다', async ({ page }) => {
    const link = 'https://example.com';
    await openCore(page, {
      document: doc(
        { insert: '가나', attributes: { link } },
        { insert: '다라', attributes: { bold: true, link } },
        { insert: ' 밖\n' },
      ),
    });
    await page.click(body);
    await page.keyboard.press('Home');
    await page.keyboard.press('ArrowRight');
    expect(await execute(page, 'link', 'https://example.org')).toBe(true);
    expect((await getOps(page))[1].attributes).toEqual({
      bold: true,
      link: 'https://example.org',
    });
    expect(await execute(page, 'link', null)).toBe(true);
    await expectOps(page, [
      { insert: '가나' },
      { insert: '다라', attributes: { bold: true } },
      { insert: ' 밖\n' },
    ]);
    expect(await execute(page, 'link', link)).toBe(false);
  });

  test('목록에서 다른 단락으로 바꾸면 들여쓰기도 사라진다', async ({
    page,
  }) => {
    await openCore(page);
    await page.click(body);
    await page.keyboard.type('- 항목');
    await page.keyboard.press('Home');
    await page.keyboard.press('Tab');
    await expectOps(page, [
      { insert: '항목' },
      { insert: '\n', attributes: { list: 'bullet', indent: 1 } },
    ]);
    await execute(page, 'header', 1);
    await expectOps(page, [
      { insert: '항목' },
      { insert: '\n', attributes: { header: 1 } },
    ]);
  });
});

for (const [name, attributes] of [
  ['일반 단락', undefined],
  ['인용', { blockquote: true }],
] as const) {
  test(`${name}에서 목록 줄 맨 앞까지 골라 지우면 첫 줄의 종류가 남는다`, async ({
    page,
  }) => {
    // 규격 밖의 서식이 남으면 문서로 내보낼 때 빼면서 콘솔에 알린다.
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    const end = (text: string) =>
      attributes
        ? [{ insert: text }, { insert: '\n', attributes }]
        : [{ insert: `${text}\n` }];
    await openCore(page, {
      document: doc(
        ...end('첫째'),
        { insert: '가운데\n하위' },
        { insert: '\n', attributes: { list: 'bullet', indent: 1 } },
      ),
    });
    await page.click(body);
    await page.evaluate((selector) => {
      const root = document.querySelector(selector)!;
      document
        .getSelection()!
        .setBaseAndExtent(
          root.firstElementChild!.firstChild!,
          1,
          root.querySelector('li')!.firstChild!,
          0,
        );
    }, body);
    await page.keyboard.press('Delete');
    await expectOps(page, end('첫하위'));
    expect(errors).toEqual([]);
  });
}

test('목록 줄 맨 앞으로 이동해 입력해도 글자가 사라지지 않는다', async ({
  page,
}) => {
  // 원본 Quill 2.0.3은 Firefox에서 이 입력을 잃어버린다(docs/engine.md).
  await openCore(page, {
    document: doc(
      { insert: '항목' },
      { insert: '\n', attributes: { list: 'bullet' } },
    ),
  });
  await page.click(body);
  await page.keyboard.press('End');
  await page.keyboard.press('Home');
  await page.keyboard.type('start ');
  await expectOps(page, [
    { insert: 'start 항목' },
    { insert: '\n', attributes: { list: 'bullet' } },
  ]);
});

test('빈 줄의 끝에 놓인 커서를 다음 줄로 읽지 않는다', async ({ page }) => {
  const list = { insert: '\n', attributes: { list: 'bullet' } } as const;
  const document = doc({ insert: 'a\n\nb' }, list);
  await openCore(page, { document });
  const selection = await page.evaluate(() => {
    const root = window.document.querySelector<HTMLElement>(
      '#a [contenteditable]',
    )!;
    root.focus();
    // `<br>`의 뒤. 브라우저나 확장 프로그램이 커서를 여기에 둘 수 있다.
    getSelection()!.collapse(root.children[1], 1);
    return window.editor.getSelection();
  });
  expect(selection).toEqual({ index: 2, length: 0 });
  await page.keyboard.press('Tab');
  expect(await getOps(page)).toEqual(document.ops);
});

test('코드 블록에 여러 줄을 쓰고 들여쓰고 빠져나온다', async ({ page }) => {
  const code = { 'code-block': true };
  await openCore(page);
  await page.click(body);
  await execute(page, 'codeBlock');
  await page.keyboard.type('if (a) {');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await page.keyboard.type('# b');
  await expectOps(page, [
    { insert: 'if (a) {' },
    { insert: '\n', attributes: code },
    { insert: '  # b' },
    { insert: '\n', attributes: code },
  ]);
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('End');
  // 끝에서 빈 줄을 두 번 만들면 코드 블록이 끝난다.
  for (let i = 0; i < 3; i += 1) await page.keyboard.press('Enter');
  await page.keyboard.type('밖');
  await expectOps(page, [
    { insert: 'if (a) {' },
    { insert: '\n', attributes: code },
    { insert: '# b' },
    { insert: '\n', attributes: code },
    { insert: '밖\n' },
  ]);
});

test('일반 단락의 Tab은 편집기 밖으로 이동한다', async ({
  page,
  browserName,
}) => {
  test.skip(browserName === 'webkit', 'WebKit은 기본값이 버튼 Tab 이동 안 함');
  await openCore(page, { document: doc({ insert: '글\n' }) });
  await page.click(body);
  await page.keyboard.press('Shift+Tab');
  await expect(page.locator('#outside')).toBeFocused();
  await expectOps(page, [{ insert: '글\n' }]);
});

test('무작위 조작 뒤에도 문서는 항상 규격 안에 있다', async ({ page }) => {
  await openCore(page, { document: fullDocument });
  const result = await page.evaluate(() => {
    const errors: unknown[] = [];
    console.error = (...args) => errors.push(args);
    let seed = 7;
    const random = (n: number) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return Math.floor((seed / 2147483648) * n);
    };
    const actions: [string, ...unknown[]][] = [
      ['bold'],
      ['italic'],
      ['underline'],
      ['strike'],
      ['code'],
      ['link', 'https://example.com'],
      ['link', null],
      ['header', 1],
      ['header', null],
      ['list', 'bullet'],
      ['list', 'ordered'],
      ['list', null],
      ['blockquote'],
      ['codeBlock'],
      ['indent'],
      ['indent'],
      ['outdent'],
      ['clearFormat'],
      ['insertText', '가'],
      ['insertText', 'a\nb'],
      ['insertText', '\n'],
      ['undo'],
      ['redo'],
    ];
    const root = document.querySelector('#a [contenteditable]')!;
    const press = (key: string) =>
      root.dispatchEvent(
        new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
      );
    const failures: unknown[] = [];
    for (let i = 0; i < 1500 && failures.length === 0; i += 1) {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      const nodes: Node[] = [];
      while (walker.nextNode()) nodes.push(walker.currentNode);
      if (nodes.length > 0) {
        const points = [
          nodes[random(nodes.length)],
          nodes[random(nodes.length)],
        ].map((node) => [node, random(node.textContent!.length + 1)] as const);
        if (random(2)) points[1] = points[0];
        document
          .getSelection()!
          .setBaseAndExtent(
            points[0][0],
            points[0][1],
            points[1][0],
            points[1][1],
          );
      }
      const step = random(5);
      const action = actions[random(actions.length)];
      if (step === 0) press(['Backspace', 'Delete', 'Enter', 'Tab'][random(4)]);
      else (window.editor.execute as any)(...action);
      const current = window.editor.getDocument();
      const parsed = window.tt.parseDocument(current);
      if (!parsed.ok || errors.length > 0) {
        failures.push({ i, step, action, parsed, errors: String(errors) });
      }
      // 저장했다가 다시 열어도 같은 문서여야 한다.
      if (i % 50 === 0) {
        const host = document.createElement('div');
        document.body.append(host);
        const copy = window.tt.createEditor(host, { document: current });
        if (JSON.stringify(copy.getDocument()) !== JSON.stringify(current)) {
          failures.push({ i, current, reopened: copy.getDocument() });
        }
        copy.destroy();
        host.remove();
      }
    }
    return failures;
  });
  expect(result).toEqual([]);
});
