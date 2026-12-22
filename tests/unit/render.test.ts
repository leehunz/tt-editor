import { expect, test } from 'vitest';
import { DocumentError } from '@tt-editor/core/model';
import { renderHTML, renderText } from '@tt-editor/core/render';
import { cell, doc, fullDocument, mediaDocument } from '../fixtures/documents';

test('전체 서식 문서', () => {
  expect(renderHTML(fullDocument)).toBe(
    [
      '<h2>회의 기록</h2>',
      '<p>다음 회의는 <strong>금요일</strong>이고 <em><s>취소</s></em>될 수 있습니다. ',
      '<a href="https://example.com/a?b=1&amp;c=2" target="_blank" rel="noopener noreferrer">자료 <strong>링크</strong></a></p>',
      '<ol><li>첫째<ul><li>하위</li></ul></li><li>둘째 <code>code()</code></li></ol>',
      '<blockquote><p>인용</p></blockquote>',
      '<pre><code>if (a &lt; b) {\n  return &quot;&lt;b&gt;&quot;;</code></pre>',
      '<p><u>밑줄</u><strong><span data-tt-font="myeongjo">명조</span></strong></p><p><br></p><p>끝</p>',
    ].join(''),
  );
});

test('표와 이미지', () => {
  const imageUrl = (assetId: string) =>
    assetId === 'asset-1' ? `/files/${assetId}?a="&b` : null;
  expect(renderHTML(mediaDocument, { imageUrl })).toBe(
    [
      '<p>앞 <img src="/files/asset-1?a=&quot;&amp;b" alt="현황" width="320" data-asset-id="asset-1"> 뒤</p>',
      '<table><tbody><tr><td><strong>가</strong></td><td>나</td></tr>',
      '<tr><td><a href="https://a.b" target="_blank" rel="noopener noreferrer">',
      '<img alt="" data-asset-id="asset-2"></a></td><td><br></td></tr></tbody></table>',
      '<p>끝</p>',
    ].join(''),
  );
  expect(renderText(mediaDocument)).toBe('앞 현황 뒤\n가\t나\n\t\n끝');
  // 주소를 만들 방법이 없으면 이미지를 조용히 빼지 않는다.
  expect(() => renderHTML(mediaDocument)).toThrow('imageUrl');
});

test('글꼴은 목록에 있을 때만 style로 넣고 속성을 벗어날 수 없다', () => {
  const document = doc(
    { insert: '가', attributes: { font: 'a' } },
    { insert: '나', attributes: { font: 'b' } },
    { insert: '\n' },
  );
  const fonts = [{ id: 'a', family: '"Noto Serif KR", serif' }];
  expect(renderHTML(document, { fonts })).toBe(
    '<p><span data-tt-font="a" style="font-family: &quot;Noto Serif KR&quot;, serif">가</span>' +
      '<span data-tt-font="b">나</span></p>',
  );
});

test('붙어 있는 두 표는 따로 출력한다', () => {
  const html = renderHTML(
    doc(...cell('가', 'r1', 'a'), ...cell('나', 'r1', 'b'), { insert: '\n' }),
  );
  expect(html.match(/<table>/g)).toHaveLength(2);
});

test('대체 텍스트로 속성을 벗어날 수 없다', () => {
  const html = renderHTML(
    doc(
      { insert: { image: 'a' }, attributes: { alt: '"><script>x' } },
      { insert: '\n' },
    ),
    { imageUrl: () => 'x' },
  );
  expect(html).toContain('alt="&quot;&gt;&lt;script&gt;x"');
});

test('일반 텍스트', () => {
  expect(renderText(doc({ insert: '가\n' }, { insert: '나\n' }))).toBe(
    '가\n나',
  );
  expect(renderText(doc({ insert: '\n' }))).toBe('');
});

test('본문의 HTML은 글자로만 나온다', () => {
  const html = renderHTML(doc({ insert: '<img src=x onerror=alert(1)>&\n' }));
  expect(html).toBe('<p>&lt;img src=x onerror=alert(1)&gt;&amp;</p>');
});

test('링크 속성을 벗어나는 값은 이스케이프한다', () => {
  // CVE-2025-15056의 공개된 입력을 링크 경로에 적용한 회귀 검사.
  const link = 'https://example.com" onmouseover="alert(1)';
  const html = renderHTML(
    doc({ insert: 'x', attributes: { link } }, { insert: '\n' }),
  );
  expect(html).toContain(
    'href="https://example.com&quot; onmouseover=&quot;alert(1)"',
  );
});

test('해석할 수 없는 문서는 일부만 출력하지 않고 오류로 알린다', () => {
  for (const op of [
    { insert: { video: 'https://example.com" onmouseover="alert(1)' } },
    { insert: { formula: '</span><img src=x onerror=alert(1)>' } },
    { insert: 'x', attributes: { link: 'javascript:alert(1)' } },
    { insert: 'x', attributes: { onclick: 'alert(1)' } },
  ]) {
    expect(() => renderHTML(doc(op as never, { insert: '\n' }))).toThrow(
      DocumentError,
    );
  }
});

test('접히는 공백만 보존 공백으로 바꾼다', () => {
  expect(renderHTML(doc({ insert: ' a  b c \n' }))).toBe(
    '<p>&nbsp;a &nbsp;b c&nbsp;</p>',
  );
  expect(
    renderHTML(
      doc(
        { insert: 'a ' },
        { insert: ' b', attributes: { bold: true } },
        {
          insert: '\n',
        },
      ),
    ),
  ).toBe('<p>a <strong>&nbsp;b</strong></p>');
});

test('목록 종류가 바뀌거나 단계를 건너뛰어도 올바르게 닫힌다', () => {
  const item = (text: string, list: 'bullet' | 'ordered', indent?: number) => [
    { insert: text },
    { insert: '\n', attributes: indent ? { list, indent } : { list } },
  ];
  const html = renderHTML(
    doc(
      ...item('a', 'bullet', 3),
      ...item('b', 'bullet', 5),
      ...item('c', 'ordered', 1),
      ...item('d', 'ordered'),
      { insert: '\n' },
      ...item('e', 'ordered'),
    ),
  );
  expect(html).toBe(
    '<ul><li>a<ul><li>b</li></ul><ol><li>c</li></ol></li></ul>' +
      '<ol><li>d</li></ol><p><br></p><ol><li>e</li></ol>',
  );
});
