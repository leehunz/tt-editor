import { createEmptyDocument, type TTDocument } from '@tt-editor/core/model';

export interface Post {
  title: string;
  document: TTDocument;
  /** 저장할 때마다 1씩 커진다. 편집기의 revision과는 별개다. */
  revision: number;
}

interface Store {
  posts: Map<string, Post>;
  images: Map<string, { type: string; data: Uint8Array<ArrayBuffer> }>;
}

// 데이터베이스를 대신한다. Next.js는 페이지와 API를 따로 묶으므로 모듈 변수로는
// 함께 쓸 수 없다.
const shared = globalThis as typeof globalThis & { ttStore?: Store };
export const store = (shared.ttStore ??= {
  posts: new Map(),
  images: new Map(),
});

export const readPost = (id: string): Post =>
  store.posts.get(id) ?? {
    title: '',
    document: createEmptyDocument(),
    revision: 0,
  };
