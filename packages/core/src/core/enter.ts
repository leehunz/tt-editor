const isEnter = (event: KeyboardEvent) =>
  // 조합 중에는 `key`가 'Process'로 오는 브라우저가 있다.
  event.key === 'Enter' ||
  event.code === 'Enter' ||
  event.code === 'NumpadEnter';

/**
 * 글자 조합을 확정하는 Enter를 가려낸다. 브라우저마다 순서가 다르다.
 *
 * - 조합 중 표시(`isComposing`)가 켜진 채 한 번 온다.
 * - Safari는 조합을 끝낸 뒤에 보내서 표시가 꺼져 있고 `keyCode`만 229다.
 * - 한 번 눌러도 조합용과 일반 Enter로 두 번 오는 환경이 있다. 두 번째를 막지 않으면
 *   확정하자마자 전송된다.
 */
export class EnterGuard {
  private isCommitting = false;

  constructor(target: HTMLElement) {
    const release = () => (this.isCommitting = false);
    target.addEventListener('keyup', (event) => isEnter(event) && release());
    target.addEventListener('focusout', release);
  }

  /**
   * - `enter`: 일반 Enter
   * - `commit`: 조합을 확정하는 중. 기본 동작을 막으면 안 된다.
   * - `ignore`: 확정한 누름의 나머지이거나 길게 눌러 반복된 것. 막아야 한다.
   */
  read(event: KeyboardEvent): 'enter' | 'commit' | 'ignore' | null {
    if (!isEnter(event)) {
      this.isCommitting = false;
      return null;
    }
    if (event.isComposing || event.keyCode === 229) {
      this.isCommitting = true;
      return 'commit';
    }
    if (this.isCommitting || event.repeat) {
      this.isCommitting = false;
      return 'ignore';
    }
    return 'enter';
  }
}
