import { readPost } from '../../../../lib/store';
import { PostEditor } from './post-editor';

export default async function EditPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <PostEditor id={id} post={readPost(id)} />;
}
