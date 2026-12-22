import { store } from '../../../lib/store';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const image = store.images.get((await params).id);
  if (!image) return new Response(null, { status: 404 });
  return new Response(image.data, {
    headers: {
      'content-type': image.type,
      'x-content-type-options': 'nosniff',
    },
  });
}
