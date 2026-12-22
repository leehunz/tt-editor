import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import {
  createEmptyDocument,
  fromQuillDelta,
  parseDocument,
  sanitizeUrl,
  toQuillDelta,
} from '@tt-editor/core/model';
import { renderHTML } from '@tt-editor/core/render';
import { cell, doc, fullDocument, mediaDocument } from '../fixtures/documents';

const readJson = (name: string) =>
  JSON.parse(
    readFileSync(new URL(`../fixtures/${name}`, import.meta.url), 'utf8'),
  );
const quillOps: { insert: unknown; attributes?: object }[] =
  readJson('quill-2.0.3.json');

const codes = (input: unknown, options = {}) => {
  const result = parseDocument(input, options);
  return result.ok ? [] : result.issues.map((i) => `${i.code} ${i.path}`);
};
const raw = (...ops: unknown[]) => ({ format: 'tt-delta', version: 1, ops });

test('버전 1로 저장한 글은 이후의 SDK에서도 같은 문서와 화면이 된다', () => {
  // 이미 저장된 글을 대신하므로 공개한 뒤에는 이 파일을 고치지 않는다. 결과가
  // 달라져야 한다면 문서 버전을 올리고 변환 함수를 추가한다.
  const { document, html } = readJson('document-v1.json');
  expect(parseDocument(document)).toEqual({ ok: true, document });
  expect(renderHTML(document, { imageUrl: (id) => `/files/${id}` })).toBe(html);
});

describe('정상 문서', () => {
  test.each([fullDocument, mediaDocument])(
    '정규형 문서는 JSON 왕복 뒤에도 그대로다',
    (document) => {
      const input = JSON.parse(JSON.stringify(document));
      expect(parseDocument(input)).toEqual({ ok: true, document });
    },
  );

  test('빈 문서는 줄바꿈 하나다', () => {
    expect(createEmptyDocument().ops).toEqual([{ insert: '\n' }]);
    expect(parseDocument(raw())).toEqual({
      ok: true,
      document: createEmptyDocument(),
    });
  });

  test('의미가 같은 표현은 같은 JSON이 된다', () => {
    const variants = [
      raw(
        { insert: 'a', attributes: { italic: true, bold: true } },
        { insert: 'b', attributes: { bold: true, italic: true } },
        { insert: '\n' },
      ),
      raw({
        insert: 'ab',
        attributes: { bold: true, italic: true, link: null },
      }),
      raw({ insert: 'ab\r\n', attributes: { bold: true, italic: true } }),
    ];
    const results = variants.map((v) => JSON.stringify(parseDocument(v)));
    expect(new Set(results).size).toBe(1);
  });

  test('글자와 함께 붙은 단락 속성은 줄바꿈으로 옮긴다', () => {
    expect(
      parseDocument(raw({ insert: '제목\n', attributes: { header: 1 } })),
    ).toEqual({
      ok: true,
      document: doc(
        { insert: '제목' },
        { insert: '\n', attributes: { header: 1 } },
      ),
    });
  });

  test('입력을 바꾸지 않는다', () => {
    const input = raw({ insert: 'a', attributes: { bold: true } });
    const before = structuredClone(input);
    parseDocument(input);
    expect(input).toEqual(before);
  });
});

describe('이미지', () => {
  test('URL, 경로, 토큰이 든 값은 자산 ID가 아니다', () => {
    for (const image of [
      'https://example.com/a.png',
      'data:image/png;base64,AAAA',
      '/files/1',
      '../secret',
      '..',
      'a/../b',
      'a?token=1',
      '',
      'a'.repeat(201),
      1,
      { upload: 1 },
    ]) {
      expect(codes(raw({ insert: { image } }))).toEqual([
        'unsupported-embed ops[0].insert',
      ]);
    }
    expect(
      codes(raw({ insert: { image: '0b9f-1.png' } }, { insert: '\n' })),
    ).toEqual([]);
  });

  test('이미지에 붙은 글자 서식은 링크만 남기고, 빈 대체 텍스트는 뺀다', () => {
    const attributes = { bold: true, link: 'https://a.b', alt: '' };
    expect(parseDocument(raw({ insert: { image: 'a' }, attributes }))).toEqual({
      ok: true,
      document: doc(
        { insert: { image: 'a' }, attributes: { link: 'https://a.b' } },
        { insert: '\n' },
      ),
    });
  });

  test.each([
    [{ width: 0 }, 'unsupported-value ops[0].attributes.width'],
    [{ width: 1.5 }, 'unsupported-value ops[0].attributes.width'],
    [{ width: '300' }, 'unsupported-value ops[0].attributes.width'],
    [{ alt: 'a'.repeat(1001) }, 'unsupported-value ops[0].attributes.alt'],
    [{ header: 1 }, 'conflicting-attributes ops[0].attributes'],
  ])('허용하지 않는 속성 %j', (attributes, expected) => {
    expect(codes(raw({ insert: { image: 'a' }, attributes }))).toEqual([
      expected,
    ]);
  });

  test('글자의 대체 텍스트와 코드 블록 안 이미지는 거절한다', () => {
    expect(codes(raw({ insert: 'a', attributes: { alt: 'x' } }))).toEqual([
      'conflicting-attributes ops[0].attributes',
    ]);
    expect(
      codes(
        raw(
          { insert: { image: 'a' } },
          { insert: '\n', attributes: { 'code-block': true } },
        ),
      ),
    ).toEqual(['conflicting-attributes ops[0].insert']);
  });

  test('image를 허용하지 않으면 이미지와 그 속성을 거절한다', () => {
    const image = { insert: { image: 'a' }, attributes: { width: 1 } };
    expect(codes(raw(image), { formats: ['bold'] })).toEqual([
      'unsupported-embed ops[0].insert',
    ]);
    expect(codes(raw(image), { formats: ['image'] })).toEqual([]);
  });
});

describe('표', () => {
  const parsed = (...ops: unknown[]) => {
    const result = parseDocument(raw(...ops));
    if (!result.ok) throw new Error(JSON.stringify(result.issues));
    return result.document.ops;
  };

  test('표로 끝나는 문서에는 빈 단락을 붙인다', () => {
    expect(parsed(...cell('가', 'r1'))).toEqual([
      ...cell('가', 'r1'),
      { insert: '\n' },
    ]);
  });

  test('행마다 셀 수가 다르면 거절한다', () => {
    const ops = [...cell('가', 'r1'), ...cell('나', 'r1'), ...cell('다', 'r2')];
    expect(codes(raw(...ops, { insert: '\n' }))).toEqual([
      'uneven-table ops[1].attributes.table',
    ]);
    // 손실을 허용하면 글은 남고 표만 풀린다.
    expect(fromQuillDelta(ops, { lossy: true })).toMatchObject({
      ok: true,
      document: doc({ insert: '가\n나\n다\n\n' }),
    });
  });

  test('떨어진 표나 행이 같은 ID를 쓰면 뒤쪽을 바꾼다', () => {
    const ops = parsed(
      ...cell('가', 'r1'),
      ...cell('나', 'r2'),
      ...cell('다', 'r1'),
      { insert: '사이\n' },
      ...cell('라', 'r1'),
      { insert: '\n' },
    );
    const values = ops.flatMap(({ attributes }) => attributes?.table ?? []);
    expect(values.slice(0, 2)).toEqual([
      { id: 't', row: 'r1' },
      { id: 't', row: 'r2' },
    ]);
    expect(values[2]).toEqual({ id: 't', row: 'r3' });
    expect(values[3].id).not.toBe('t');
  });

  test.each([
    ['Quill의 행 ID', 'row-1', 'unsupported-value'],
    ['빠진 값', { id: 't' }, 'unsupported-value'],
    ['남는 값', { id: 't', row: 'r', x: 1 }, 'unsupported-value'],
    ['따옴표', { id: 't"', row: 'r' }, 'unsupported-value'],
  ])('허용하지 않는 값: %s', (_name, table, code) => {
    expect(codes(raw({ insert: '\n', attributes: { table } }))).toEqual([
      `${code} ops[0].attributes.table`,
    ]);
  });
});

describe('거절할 때는 원문·위치·사유를 돌려준다', () => {
  test('원문은 같은 참조로 보존한다', () => {
    const input = raw({ insert: { video: 'x' } });
    const result = parseDocument(input);
    expect(result).toMatchObject({ ok: false });
    if (!result.ok) expect(result.original).toBe(input);
  });

  test.each([
    ['문서가 아님', null, 'invalid-structure format'],
    ['새 버전', { ...raw(), version: 2 }, 'unknown-version version'],
    ['ops 누락', { format: 'tt-delta', version: 1 }, 'invalid-structure ops'],
    ['알 수 없는 필드', { ...raw(), title: 'x' }, 'unknown-field title'],
    ['retain', raw({ retain: 1 }), 'invalid-structure ops[0]'],
    ['delete', raw({ insert: 'a', delete: 1 }), 'invalid-structure ops[0]'],
    ['문자열 아님', raw({ insert: 3 }), 'invalid-structure ops[0].insert'],
    [
      'Embed',
      raw({ insert: '\n' }, { insert: { formula: 'x' } }),
      'unsupported-embed ops[1].insert',
    ],
    [
      '서식',
      raw({ insert: 'a', attributes: { color: 'red' } }),
      'unsupported-attribute ops[0].attributes.color',
    ],
    [
      '객체 원형의 키',
      raw({ insert: 'a', attributes: { constructor: true } }),
      'unsupported-attribute ops[0].attributes.constructor',
    ],
    [
      '값',
      raw({ insert: '\n', attributes: { header: 4 } }),
      'unsupported-value ops[0].attributes.header',
    ],
    [
      '글꼴 ID가 아닌 CSS 값',
      raw({ insert: 'a', attributes: { font: 'Arial, serif' } }),
      'unsupported-value ops[0].attributes.font',
    ],
    [
      '단락 종류 충돌',
      raw({ insert: '\n', attributes: { header: 1, list: 'bullet' } }),
      'conflicting-attributes ops[0].attributes',
    ],
    [
      '목록 아닌 들여쓰기',
      raw({ insert: '\n', attributes: { indent: 1 } }),
      'conflicting-attributes ops[0].attributes.indent',
    ],
    [
      '줄바꿈 없는 단락 속성',
      raw({ insert: 'a', attributes: { header: 1 } }, { insert: '\n' }),
      'conflicting-attributes ops[0].attributes',
    ],
    [
      '코드 블록 안 서식',
      raw(
        { insert: 'a', attributes: { bold: true } },
        { insert: '\n', attributes: { 'code-block': true } },
      ),
      'conflicting-attributes ops[0].attributes',
    ],
  ])('%s', (_name, input, expected) => {
    expect(codes(input)).toEqual([expected]);
  });

  test('제한된 편집기의 서식 범위를 벗어난 문서', () => {
    expect(codes(fullDocument, { formats: ['bold', 'link'] })).toContain(
      'unsupported-attribute ops[1].attributes.header',
    );
  });

  test('길이 제한', () => {
    expect(codes(doc({ insert: '12345\n' }), { maxLength: 6 })).toEqual([]);
    expect(codes(doc({ insert: '12345\n' }), { maxLength: 5 })).toEqual([
      'too-long ops',
    ]);
  });

  test('오류가 아주 많아도 목록은 제한된다', () => {
    const ops = Array.from({ length: 5000 }, () => ({ insert: 1 }));
    expect(codes(raw(...ops))).toHaveLength(100);
  });
});

describe('Quill Delta', () => {
  test('지원 범위는 왕복해도 같다', () => {
    const delta = toQuillDelta(fullDocument);
    expect(fromQuillDelta(delta)).toEqual({
      ok: true,
      document: fullDocument,
      issues: [],
    });
    expect(fromQuillDelta(delta.ops)).toMatchObject({ ok: true });
  });

  const legacy = {
    ops: [
      { insert: '빨강', attributes: { color: '#f00', bold: true } },
      { insert: { image: 'https://example.com/a.png' } },
      { insert: '칸' },
      { insert: '\n', attributes: { table: 'row-1' } },
    ],
  };

  test('지원하지 않는 내용이 있으면 원문을 돌려준다', () => {
    const result = fromQuillDelta(legacy);
    expect(result).toMatchObject({
      ok: false,
      issues: [
        { path: 'ops[0].attributes.color' },
        { code: 'unsupported-embed', path: 'ops[1].insert' },
      ],
    });
    if (!result.ok) expect(result.original).toBe(legacy);
  });

  test('손실을 허용하면 버린 항목을 함께 알려 준다', () => {
    const result = fromQuillDelta(legacy, { lossy: true });
    expect(result).toMatchObject({
      ok: true,
      document: doc(
        { insert: '빨강', attributes: { bold: true } },
        ...cell('칸', 'row-1', 'quill'),
        { insert: '\n' },
      ),
    });
    if (result.ok) expect(result.issues).toHaveLength(2);
  });

  // 실제 quill@2.0.3에서 표와 붙여넣기까지 거친 getContents()의 결과.
  test('Quill 2.0.3이 저장한 표기를 뜻이 같으면 손실 없이 바꾼다', () => {
    const ops = quillOps.map((op) =>
      typeof op.insert === 'string' ? op : { ...op, insert: { image: 'a-1' } },
    );
    const result = fromQuillDelta({ ops }, { lossy: true });
    if (!result.ok) throw new Error('가져오지 못했다');
    // 규격에 없는 것만 위치와 함께 알린다.
    expect(result.issues.map(({ path }) => path)).toEqual([
      'ops[2].attributes.header',
      'ops[4].attributes.code-block',
      'ops[7].attributes.color',
      'ops[9].attributes.list',
      'ops[13].attributes.align',
    ]);
    expect(result.document.ops[0]).toEqual({
      insert: { image: 'a-1' },
      attributes: { alt: '현황', width: 320 },
    });
    expect(result.document.ops).toContainEqual({
      insert: '\n',
      attributes: { 'code-block': true },
    });
    expect(renderHTML(result.document, { imageUrl: () => 'x' })).toContain(
      '<tr><td>끝</td><td><br></td></tr><tr><td><br></td><td><br></td></tr>',
    );
  });

  test('너비 없이 높이만 있는 이미지는 크기를 잃는다고 알린다', () => {
    const result = fromQuillDelta([
      { insert: { image: 'a' }, attributes: { height: '20' } },
      { insert: '\n' },
    ]);
    expect(result).toMatchObject({
      ok: false,
      issues: [{ path: 'ops[0].attributes.height' }],
    });
  });
});

test.each([
  ['https://example.com/한글?q=1', true],
  ['HTTP://example.com', true],
  ['mailto:a@example.com', true],
  ['tel:+8210', true],
  ['javascript:alert(1)', false],
  [' java\nscript:alert(1)', false],
  ['https://exa\tmple.com', false],
  ['data:text/html,x', false],
  ['//example.com', false],
  ['/relative', false],
  ['https:', false],
  ['', false],
  [null, false],
])('URL %j → %s', (url, allowed) => {
  expect(sanitizeUrl(url) !== null).toBe(allowed);
});

test('무작위 입력: 정규화는 한 번이면 충분하고 손실 가져오기 결과는 항상 유효하다', () => {
  // 재현할 수 있도록 고정 시드를 쓴다.
  let seed = 20261222;
  const random = (n: number) => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return Math.floor((seed / 2147483648) * n);
  };
  const pick = <T>(items: T[]) => items[random(items.length)];
  const texts = ['a', '가나', '\n', 'x\ny', '\n\n', '', 'b\n', '\r\n', ' '];
  const attributes: [string, unknown[]][] = [
    ['bold', [true, false, null, 'yes']],
    ['link', ['https://a.b', 'javascript:x']],
    ['header', [1, 3, 9, '2']],
    ['list', ['bullet', 'ordered', 'checked']],
    ['indent', [1, 8, 9]],
    ['blockquote', [true]],
    ['code-block', [true, 'js']],
    ['color', ['red']],
    ['font', ['serif', 'x; color: red']],
    ['alt', ['', '그림']],
    ['width', [10, 0]],
    [
      'table',
      ['t1', 't2'].flatMap((id) =>
        ['r1', 'r2'].map((row) => ({ id, row }) as unknown),
      ),
    ],
  ];
  const embeds = [{ image: 'asset' }, { image: 'https://a.b' }, { video: 'x' }];
  for (let round = 0; round < 3000; round += 1) {
    const ops = Array.from({ length: random(8) }, () => ({
      insert: random(8) === 0 ? pick(embeds) : pick(texts),
      attributes: Object.fromEntries(
        Array.from({ length: random(4) }, () => {
          const [name, values] = pick(attributes);
          return [name, pick(values)];
        }),
      ),
    }));
    const lossy = fromQuillDelta(ops, { lossy: true });
    if (!lossy.ok) throw new Error('손실 가져오기는 실패하지 않아야 한다');
    expect(parseDocument(lossy.document)).toEqual({
      ok: true,
      document: lossy.document,
    });
    const strict = fromQuillDelta(ops);
    expect(strict.ok).toBe(lossy.issues.length === 0);
  }
});
