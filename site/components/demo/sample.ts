import type { Attributes, InsertOp, TTDocument } from '@tt-editor/core/model';

export const doc = (ops: InsertOp[]): TTDocument => ({
  format: 'tt-delta',
  version: 1,
  ops,
});

export const line = (text: string, attributes?: Attributes): InsertOp[] => [
  ...(text ? [{ insert: text }] : []),
  { insert: '\n', ...(attributes && { attributes }) },
];

/** 이어진 글자들로 된 단락. `[글자, 서식]`을 섞어 쓴다. */
export const rich = (
  ...parts: (string | [string, Attributes])[]
): InsertOp[] => [
  ...parts.map((part) =>
    typeof part === 'string'
      ? { insert: part }
      : { insert: part[0], attributes: part[1] },
  ),
  { insert: '\n' },
];

export const row = (id: string, ...cells: string[]) =>
  cells.flatMap((text) => line(text, { table: { id: 'keys', row: id } }));

export interface Sample {
  post: TTDocument;
  messages: { isMine: boolean; document: TTDocument }[];
}
