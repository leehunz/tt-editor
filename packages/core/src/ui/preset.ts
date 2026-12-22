import { FORMAT_NAMES } from '../model/schema.js';
import type { FormatName } from '../model/types.js';

export type PresetName = 'board' | 'chat';

/** 프리셋이 따로 정하지 않은 경우의 서식. `formats` 옵션으로 바꿀 수 있다. */
export const PRESET_FORMATS: Record<PresetName, readonly FormatName[]> = {
  board: FORMAT_NAMES,
  chat: [
    'bold',
    'italic',
    'underline',
    'strike',
    'code',
    'link',
    'list',
    'indent',
  ],
};
