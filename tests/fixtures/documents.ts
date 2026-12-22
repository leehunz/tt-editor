import {
  type InsertOp,
  parseDocument,
  type TTDocument,
} from '@tt-editor/core/model';

export const doc = (...ops: InsertOp[]): TTDocument => ({
  format: 'tt-delta',
  version: 1,
  ops,
});

/** 버전 1의 글자와 단락 서식을 모두 담은 정규형 문서. 어댑터와 출력기가 함께 쓴다. */
export const fullDocument = doc(
  { insert: '회의 기록' },
  { insert: '\n', attributes: { header: 2 } },
  { insert: '다음 회의는 ' },
  { insert: '금요일', attributes: { bold: true } },
  { insert: '이고 ' },
  { insert: '취소', attributes: { italic: true, strike: true } },
  { insert: '될 수 있습니다. ' },
  { insert: '자료 ', attributes: { link: 'https://example.com/a?b=1&c=2' } },
  {
    insert: '링크',
    attributes: { bold: true, link: 'https://example.com/a?b=1&c=2' },
  },
  { insert: '\n첫째' },
  { insert: '\n', attributes: { list: 'ordered' } },
  { insert: '하위' },
  { insert: '\n', attributes: { list: 'bullet', indent: 1 } },
  { insert: '둘째 ' },
  { insert: 'code()', attributes: { code: true } },
  { insert: '\n', attributes: { list: 'ordered' } },
  { insert: '인용' },
  { insert: '\n', attributes: { blockquote: true } },
  { insert: 'if (a < b) {' },
  { insert: '\n', attributes: { 'code-block': true } },
  { insert: '  return "<b>";' },
  { insert: '\n', attributes: { 'code-block': true } },
  { insert: '밑줄', attributes: { underline: true } },
  { insert: '명조', attributes: { bold: true, font: 'myeongjo' } },
  { insert: '\n\n끝\n' },
);

/** 셀 하나를 만든다. */
export const cell = (text: string, row: string, id = 't'): InsertOp[] => [
  ...(text ? [{ insert: text }] : []),
  { insert: '\n', attributes: { table: { id, row } } },
];

/** 편집기가 돌려줄 정규형. 셀과 앞 단락의 글자가 한 op로 합쳐지는 것을 맞춘다. */
export function normalized(...ops: InsertOp[]): TTDocument {
  const result = parseDocument(doc(...ops));
  if (!result.ok) throw new Error(JSON.stringify(result.issues));
  return result.document;
}

/** 표와 이미지를 담은 정규형 문서. */
export const mediaDocument = normalized(
  { insert: '앞 ' },
  { insert: { image: 'asset-1' }, attributes: { alt: '현황', width: 320 } },
  { insert: ' 뒤\n' },
  { insert: '가', attributes: { bold: true } },
  { insert: '\n', attributes: { table: { id: 't', row: 'r1' } } },
  ...cell('나', 'r1'),
  { insert: { image: 'asset-2' }, attributes: { link: 'https://a.b' } },
  { insert: '\n\n', attributes: { table: { id: 't', row: 'r2' } } },
  { insert: '끝\n' },
);
