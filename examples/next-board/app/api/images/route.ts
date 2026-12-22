import { MAX_IMAGE_BYTES } from '../../../lib/options';
import { store } from '../../../lib/store';

/** 파일의 첫 바이트. 이름이나 브라우저가 보낸 종류는 믿지 않는다. SVG는 받지 않는다. */
const SIGNATURES: [type: string, bytes: number[]][] = [
  ['image/png', [0x89, 0x50, 0x4e, 0x47]],
  ['image/jpeg', [0xff, 0xd8, 0xff]],
  ['image/gif', [0x47, 0x49, 0x46, 0x38]],
];

export async function POST(request: Request) {
  const tooLarge = () =>
    new Response('5MB보다 작은 이미지를 고르세요.', { status: 413 });
  // 큰 요청은 읽기 전에 거절하되, 헤더는 틀릴 수 있으므로 읽은 크기도 본다.
  if (Number(request.headers.get('content-length')) > MAX_IMAGE_BYTES) {
    return tooLarge();
  }
  const data = new Uint8Array(await request.arrayBuffer());
  if (data.length > MAX_IMAGE_BYTES) return tooLarge();
  const type = SIGNATURES.find(([, bytes]) =>
    bytes.every((byte, i) => data[i] === byte),
  )?.[0];
  if (!type) {
    return new Response('PNG, JPEG, GIF만 올릴 수 있습니다.', { status: 415 });
  }
  const assetId = crypto.randomUUID();
  store.images.set(assetId, { type, data });
  return Response.json({ assetId });
}
