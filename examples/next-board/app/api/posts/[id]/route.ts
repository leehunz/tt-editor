import { parseDocument } from '@tt-editor/core/model';
import { MAX_LENGTH } from '../../../../lib/options';
import { readPost, store } from '../../../../lib/store';

// 실제 서비스는 로그인과 글의 수정 권한을 여기서 먼저 확인한다.
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const body = await request.json().catch(() => null);
  if (typeof body?.title !== 'string' || !Number.isInteger(body.baseRevision)) {
    return new Response('잘못된 요청입니다.', { status: 400 });
  }
  // 브라우저에서 온 문서는 믿지 않는다.
  const parsed = parseDocument(body.document, { maxLength: MAX_LENGTH });
  if (!parsed.ok) return Response.json(parsed.issues, { status: 400 });
  const usesUnknownImage = parsed.document.ops.some(
    ({ insert }) =>
      typeof insert !== 'string' && !store.images.has(insert.image),
  );
  // 다른 사람의 비공개 파일을 자산 ID만 적어 넣을 수 없게 권한도 함께 확인한다.
  if (usesUnknownImage) {
    return new Response('쓸 수 없는 이미지가 있습니다.', { status: 400 });
  }
  const current = readPost(id);
  if (current.revision !== body.baseRevision) {
    return Response.json(current, { status: 409 });
  }
  const revision = current.revision + 1;
  store.posts.set(id, {
    title: body.title.slice(0, 200),
    document: parsed.document,
    revision,
  });
  return Response.json({ revision });
}
