import type { FormatName, TTDocument } from '@tt-editor/core/model';

export interface Message {
  id: number;
  document: TTDocument;
  /** 첨부 파일의 이름. */
  files: string[];
}

/** 채팅에서 쓸 서식. 편집기와 서버가 같은 목록을 써야 받은 글을 거절하지 않는다. */
export const CHAT_FORMATS: FormatName[] = [
  'bold',
  'italic',
  'strike',
  'code',
  'link',
  'list',
  'indent',
];
