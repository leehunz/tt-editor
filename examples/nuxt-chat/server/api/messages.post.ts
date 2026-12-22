import { parseDocument } from '@tt-editor/core/model';
import { renderText } from '@tt-editor/core/render';
import { CHAT_FORMATS } from '#shared/chat';

// 실제 서비스는 로그인과 대화방의 권한을 여기서 먼저 확인한다.
export default defineEventHandler(async (event) => {
  const form = await readFormData(event);
  let input: unknown;
  try {
    input = JSON.parse(String(form.get('document')));
  } catch {
    throw createError({ statusCode: 400, statusMessage: 'Invalid JSON' });
  }
  // 브라우저에서 온 문서는 믿지 않는다. 채팅에 없는 서식도 여기서 거절한다.
  const parsed = parseDocument(input, {
    formats: CHAT_FORMATS,
    maxLength: 4000,
  });
  if (!parsed.ok) {
    throw createError({ statusCode: 400, data: parsed.issues });
  }
  // 이 예제는 이름만 남긴다. 실제 서비스는 종류와 크기를 확인하고 저장한다.
  const files = form
    .getAll('files')
    .flatMap((file) => (file instanceof File ? [file.name] : []));
  if (renderText(parsed.document).trim() === '' && files.length === 0) {
    throw createError({ statusCode: 400, statusMessage: 'Empty message' });
  }
  return addMessage(String(getQuery(event).room), {
    document: parsed.document,
    files,
  });
});
