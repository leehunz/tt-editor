import { expect, test } from 'vitest';
import {
  type DocumentExtension,
  fromQuillDelta,
  type FormatDefinition,
  type InsertOp,
  parseDocument,
} from '@tt-editor/core/model';
import { renderHTML, renderText } from '@tt-editor/core/render';
import { extensions } from '../../examples/cross-edit/src/extensions';
import { doc } from '../fixtures/documents';

const person = { id: 'u1', name: '김<하나>' };
const document_ = doc(
  { insert: '중요', attributes: { bold: true, highlight: 'yellow' } },
  { insert: ' ' },
  { insert: { mention: person }, attributes: { bold: true } },
  { insert: '\n', attributes: { align: 'center' } },
  { insert: '제목' },
  { insert: '\n', attributes: { header: 1, align: 'right' } },
);

const parse = (...ops: InsertOp[]) =>
  parseDocument(doc(...ops), { extensions });
const codes = (...ops: InsertOp[]) => {
  const result = parse(...ops);
  return result.ok ? [] : result.issues.map(({ code }) => code);
};

test('확장의 서식이 있는 문서를 검증하고 출력한다', () => {
  const parsed = parse(...document_.ops);
  expect(parsed).toMatchObject({ ok: true, document: document_ });
  expect(renderHTML(document_, { extensions })).toBe(
    [
      '<p class="tt-format-align" data-tt-align="center" style="text-align: center">',
      '<strong><mark class="tt-format-highlight hl-yellow" data-tt-highlight="yellow">중요</mark></strong> ',
      '<strong><span class="tt-format-mention" data-tt-mention="{&quot;id&quot;:&quot;u1&quot;,&quot;name&quot;:&quot;김&lt;하나&gt;&quot;}">',
      '<span class="mention" data-user="u1">@김&lt;하나&gt;</span></span></strong></p>',
      '<h1 class="tt-format-align" data-tt-align="right" style="text-align: right">제목</h1>',
    ].join(''),
  );
  expect(renderText(document_, { extensions })).toBe('중요 @김<하나>\n제목');
});

test('확장 없이는 확장의 서식을 조용히 버리지 않는다', () => {
  const parsed = parseDocument(document_);
  expect(!parsed.ok && parsed.issues.map(({ code }) => code)).toEqual([
    'unsupported-attribute',
    'unsupported-embed',
    'unsupported-attribute',
    'unsupported-attribute',
  ]);
  expect(() => renderHTML(document_)).toThrow('Unsupported document');
});

test('허용하지 않는 값과 자리를 거절한다', () => {
  const text = (attributes: object): InsertOp => ({ insert: '가', attributes });
  expect(codes(text({ highlight: 'red' }), { insert: '\n' })).toEqual([
    'unsupported-value',
  ]);
  expect(codes({ insert: { mention: { id: 1 } } }, { insert: '\n' })).toEqual([
    'unsupported-embed',
  ]);
  // 단락 서식은 줄바꿈에만, 이미지 속성은 이미지에만 붙는다.
  expect(codes(text({ align: 'center' }), { insert: '\n' })).toEqual([
    'conflicting-attributes',
  ]);
  expect(
    codes({ insert: { mention: person }, attributes: { alt: '가' } }),
  ).toEqual(['conflicting-attributes']);
  // 코드 블록에는 글자만 있다.
  expect(
    codes(
      { insert: '가', attributes: { highlight: 'pink' } },
      { insert: { mention: person } },
      { insert: '\n', attributes: { 'code-block': true, align: 'center' } },
    ),
  ).toEqual(Array(3).fill('conflicting-attributes'));
});

test('표의 셀과 목록에도 단락 서식을 쓴다', () => {
  const html = renderHTML(
    doc(
      { insert: '가' },
      {
        insert: '\n',
        attributes: { table: { id: 't', row: 'r' }, align: 'center' },
      },
      { insert: '나' },
      { insert: '\n', attributes: { list: 'bullet', align: 'right' } },
    ),
    { extensions },
  );
  expect(html).toMatch(/<td class="tt-format-align"[^>]*center">가<\/td>/);
  expect(html).toMatch(/<li class="tt-format-align"[^>]*right">나<\/li>/);
});

test('Quill Delta를 가져올 때도 확장의 서식을 읽는다', () => {
  const delta = [
    { insert: '가' },
    { insert: '\n', attributes: { align: 'center' } },
  ];
  expect(fromQuillDelta(delta, { extensions })).toMatchObject({ ok: true });
  expect(fromQuillDelta(delta)).toMatchObject({ ok: false });
});

const inline = (options: Partial<FormatDefinition> = {}): FormatDefinition =>
  ({
    type: 'inline',
    parse: (v: unknown) => v,
    ...options,
  }) as FormatDefinition;
const using = (...formats: Record<string, FormatDefinition>[]) =>
  formats.map<DocumentExtension>((item) => ({ formats: item }));

test.each([
  ['Bold', 'lowercase'],
  ['bold', 'in use'],
  ['image', 'in use'],
  ['text', 'in use'],
  ['class', 'in use'],
])('서식 이름으로 %s는 쓸 수 없다', (name, message) => {
  const list = using({ [name]: inline() });
  expect(() => parseDocument(doc(), { extensions: list })).toThrow(message);
});

test('두 확장이 같은 서식을 정의하면 알린다', () => {
  const list = using({ a: inline() }, { a: inline() });
  expect(() => parseDocument(doc(), { extensions: list })).toThrow('twice');
});

test('문서의 값으로 스크립트를 실행하거나 속성을 벗어날 수 없다', () => {
  const list = using({
    color: inline({
      attributes: (value: string) => ({
        title: value,
        style: { color: value, 'margin-top': '1px' },
      }),
    }),
    frame: {
      type: 'embed',
      parse: (value) => value,
      render: (src: string) => ({ tag: 'iframe', attributes: { src } }),
    },
    file: {
      type: 'embed',
      parse: (value) => value,
      render: (data: string) => ({ tag: 'object', attributes: { data } }),
    },
  });
  const render = (...ops: InsertOp[]) =>
    renderHTML(doc(...ops, { insert: '\n' }), { extensions: list });
  const attributes = { color: 'red;background:url(x)"><script>' };
  const html = render({ insert: '가', attributes } as InsertOp);
  expect(html).not.toContain('<script');
  expect(html).toContain('style="margin-top: 1px"');
  for (const src of [
    'javascript:alert(1)',
    'java\nscript:alert(1)',
    ' JavaScript:alert(1)',
    'data:text/html,<script>',
  ]) {
    expect(render({ insert: { frame: src } })).toContain('<iframe></iframe>');
    expect(render({ insert: { file: src } })).toContain('<object></object>');
  }
  expect(render({ insert: { frame: 'https://a.b/?c&d' } })).toContain(
    '<iframe src="https://a.b/?c&amp;d"></iframe>',
  );
});

test('확장이 위험한 요소나 속성을 만들면 알린다', () => {
  const render = (format: Partial<FormatDefinition>) => () =>
    renderHTML(
      doc({ insert: '가', attributes: { x: true } } as InsertOp, {
        insert: '\n',
      }),
      { extensions: using({ x: inline(format) }) },
    );
  expect(render({ tag: 'script' })).toThrow('script');
  expect(render({ attributes: () => ({ onclick: 'a()' }) })).toThrow('onclick');
  expect(render({ attributes: () => ({ srcdoc: '<p>' }) })).toThrow('srcdoc');
});

test('돌려준 문서를 고쳐도 입력이 바뀌지 않는다', () => {
  const list = using({
    box: { type: 'embed', parse: (v) => v, render: () => ({ tag: 'b' }) },
  });
  const input = { insert: { box: { a: 1 } } };
  const result = parseDocument(doc(input, { insert: '\n' }), {
    extensions: list,
  });
  if (!result.ok) throw new Error(JSON.stringify(result.issues));
  (result.document.ops[0].insert as typeof input.insert).box.a = 2;
  expect(input.insert.box.a).toBe(1);
});
