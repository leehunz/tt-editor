import {
  createEmptyDocument,
  DocumentError,
  parseDocument,
  type TTDocument,
} from '@tt-editor/core/model';

const KEY = 'tt-editor-example';

/** 서버를 대신하는 저장소. 실제 서버처럼 저장하기 전에 문서를 다시 검증한다. */
export function save(document: TTDocument) {
  const result = parseDocument(document);
  if (!result.ok) throw new DocumentError(result.issues, result.original);
  localStorage.setItem(KEY, JSON.stringify(result.document));
}

const ASSET_KEY = `${KEY}-asset-`;
const MAX_IMAGE_BYTES = 1024 * 1024;

/** 이미지 저장소를 대신한다. 실제 서버도 종류와 크기를 확인하고 영구 ID를 발급한다. */
export async function uploadImage(file: File, signal: AbortSignal) {
  if (file.size > MAX_IMAGE_BYTES) {
    throw new Error('1MB보다 작은 이미지를 고르세요.');
  }
  const url = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('파일을 읽지 못했습니다.'));
    reader.readAsDataURL(file);
  });
  signal.throwIfAborted();
  const assetId = crypto.randomUUID();
  localStorage.setItem(ASSET_KEY + assetId, url);
  return { assetId };
}

/** 실제 서비스라면 `/files/${assetId}` 같은 주소다. */
export const imageUrl = (assetId: string) =>
  localStorage.getItem(ASSET_KEY + assetId);

/** 편집기가 직접 검증하므로 읽은 값을 그대로 넘긴다. */
export function load(): TTDocument {
  const saved = localStorage.getItem(KEY);
  return saved ? JSON.parse(saved) : createEmptyDocument();
}
