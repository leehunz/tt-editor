import { commonFonts, parseDocument } from '@tt-editor/core/model';
import { expect, test } from 'vitest';

test('미리 구성한 글꼴은 ID가 겹치지 않고 문서에 저장할 수 있다', () => {
  const ids = commonFonts.map(({ id }) => id);
  expect(new Set(ids).size).toBe(ids.length);
  const ops = ids.map((font) => ({ insert: font, attributes: { font } }));
  const document = {
    format: 'tt-delta',
    version: 1,
    ops: [...ops, { insert: '\n' }],
  };
  expect(parseDocument(document)).toMatchObject({ ok: true, document });
});
