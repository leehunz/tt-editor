import type Delta from 'quill-delta';
import type Engine from '../engine/core.js';
import type { Range } from '../engine/core/selection.js';

interface StepOptions {
  /** 적용한 뒤의 선택. */
  select: [index: number, length?: number];
  /** 먼저 지울 범위. `delta`는 지운 뒤를 기준으로 한다. */
  replace?: Range;
}

/**
 * 한 번의 실행 취소로 되돌아가는 변경. 엔진은 1초 안의 변경을 한 묶음으로 기록하므로,
 * 표나 이미지처럼 큰 변경은 앞뒤의 입력과 끊어 준다.
 */
export function applyStep(
  engine: Engine,
  delta: Delta,
  { select: [index, length = 0], replace }: StepOptions,
) {
  engine.focus({ preventScroll: true });
  engine.history.cutoff();
  if (replace && replace.length > 0) engine.keyboard.deleteRange(replace);
  engine.updateContents(delta, 'user');
  engine.history.cutoff();
  engine.setSelection(index, length, 'silent');
  engine.scrollSelectionIntoView();
}
