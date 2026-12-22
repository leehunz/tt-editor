import type { FontOption } from '@tt-editor/core/model';

// 편집 화면과 열람 화면이 함께 쓰는 설정. 서버에서도 읽으므로 편집기를 불러오지 않는다.

export const fonts: FontOption[] = [
  {
    id: 'malgun-gothic',
    label: '맑은 고딕',
    family: '"Malgun Gothic", "Apple SD Gothic Neo", sans-serif',
  },
  { id: 'batang', label: '바탕', family: 'Batang, AppleMyungjo, serif' },
];

export const imageUrl = (assetId: string) => `/files/${assetId}`;

export const MAX_LENGTH = 50_000;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
