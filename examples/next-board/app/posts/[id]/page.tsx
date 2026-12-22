import { renderHTML } from '@tt-editor/core/render';
import Link from 'next/link';
import { fonts, imageUrl } from '../../../lib/options';
import { readPost } from '../../../lib/store';

/** 열람 화면. 편집기를 브라우저로 보내지 않고 서버에서 HTML을 만든다. */
export default async function PostPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { title, document } = readPost(id);
  // 저장할 때 검증했어도 renderHTML은 다시 확인하고 허용된 태그만 만든다.
  const html = renderHTML(document, { fonts, imageUrl });
  return (
    <>
      <h1>{title || '제목 없음'}</h1>
      <article className="post" dangerouslySetInnerHTML={{ __html: html }} />
      {/* 편집 화면은 늘 서버의 최신 글로 열어야 하므로 미리 받아 두지 않는다. */}
      <a href={`/posts/${id}/edit`}>수정</a> <Link href="/">처음으로</Link>
    </>
  );
}
