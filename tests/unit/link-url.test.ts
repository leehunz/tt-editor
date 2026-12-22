import { expect, test } from 'vitest';
import { completeUrl } from '../../packages/core/src/ui/link-url';

test.each([
  ['https://example.com/a?b=1', 'https://example.com/a?b=1'],
  ['  example.com ', 'https://example.com'],
  ['example.com:8080/x', 'https://example.com:8080/x'],
  ['localhost:3000', 'https://localhost:3000'],
  ['한글.kr/글', 'https://한글.kr/글'],
  ['me@example.com', 'mailto:me@example.com'],
  ['tel:010-1234-5678', 'tel:010-1234-5678'],
])('%s → %s', (input, expected) => {
  expect(completeUrl(input)).toBe(expected);
});

test.each([
  '',
  'nope',
  'example.',
  'javascript:alert(1)',
  'java\nscript:alert(1)',
  'javascript:1',
  'data:text/html,x',
  '두 단어.com',
])('%j는 거절한다', (input) => {
  expect(completeUrl(input)).toBeNull();
});
