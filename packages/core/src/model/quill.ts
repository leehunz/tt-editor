import { isRecord } from './schema.js';

/** Quill의 속성 중 뜻은 같고 표기만 다른 것을 규격의 표기로 바꾼다. */
function convertAttributes(attributes: Record<string, unknown>) {
  const result = { ...attributes };
  // Quill 2는 언어를 고르지 않은 코드 블록을 'plain'으로 저장한다.
  if (result['code-block'] === 'plain') result['code-block'] = true;
  // Quill의 표에는 표 ID가 없고 이어진 행이 한 표다. 같은 ID를 주면 떨어져 있는
  // 표는 정규화하면서 나뉜다.
  if (typeof result.table === 'string') {
    result.table = { id: 'quill', row: result.table };
  }
  // 이미지 크기는 HTML 속성을 그대로 읽은 문자열이다.
  if (typeof result.width === 'string' && /^\d+$/.test(result.width)) {
    result.width = Number(result.width);
  }
  // 높이는 너비에 맞춰지므로 너비가 있을 때만 뺀다. 없으면 잃는 것으로 알린다.
  if (result.width !== undefined) delete result.height;
  return result;
}

/** 뜻을 잃지 않는 것만 바꾼다. 나머지는 정규화가 위치와 함께 알린다. */
export const convertQuillOps = (ops: readonly unknown[]) =>
  ops.map((op) =>
    isRecord(op) && isRecord(op.attributes)
      ? { ...op, attributes: convertAttributes(op.attributes) }
      : op,
  );
