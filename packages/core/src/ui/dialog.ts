import { EnterGuard } from '../core/enter.js';
import { createId } from './dom.js';
import type { UiHost } from './ui.js';

export interface Dialog {
  element: HTMLDialogElement;
  addText(text: string): HTMLElement;
  /** 직접 만든 요소를 넣는다. */
  add(...elements: HTMLElement[]): void;
  addField(label: string, value: string): HTMLInputElement;
  /** `input`의 값이 잘못됐다고 알리고 그 칸으로 돌아간다. */
  showError(input: HTMLInputElement, message: string): void;
  /** 버튼을 넣는다. `isPrimary`인 버튼은 입력란의 Enter로도 누를 수 있다. */
  addAction(label: string, run: () => void, isPrimary?: boolean): void;
  open(focus?: HTMLInputElement): void;
  /** 열기 직전의 선택으로 돌아간 뒤 `action`을 실행한다. */
  close(action?: () => void): void;
}

/**
 * 대화상자의 공통 동작. 열 때마다 새로 만들고 닫으면 지운다. 닫는 방법과 관계없이
 * 열기 직전의 선택으로 돌아간다.
 */
export function createDialog(
  { container, saveSelection }: UiHost,
  label: string,
  onClose?: () => void,
): Dialog {
  const restoreSelection = saveSelection();
  const element = document.createElement('dialog');
  element.className = 'tt-dialog';
  const title = document.createElement('h2');
  title.id = createId('title');
  title.className = 'tt-dialog-title';
  title.textContent = label;
  element.setAttribute('aria-labelledby', title.id);
  const error = document.createElement('p');
  error.id = createId('error');
  error.className = 'tt-error';
  error.setAttribute('role', 'alert');
  const actions = document.createElement('div');
  actions.className = 'tt-dialog-actions';
  element.append(title, error, actions);

  let isOpen = true;
  let submit = () => {};
  const dialog: Dialog = {
    element,
    addText(text) {
      const paragraph = document.createElement('p');
      paragraph.id = createId('text');
      paragraph.textContent = text;
      error.before(paragraph);
      return paragraph;
    },
    add: (...elements) => error.before(...elements),
    addField(name, value) {
      const field = document.createElement('div');
      field.className = 'tt-field';
      const label = document.createElement('label');
      label.htmlFor = createId('field');
      label.textContent = name;
      const input = document.createElement('input');
      input.id = label.htmlFor;
      input.type = 'text';
      input.autocomplete = 'off';
      input.value = value;
      field.append(label, input);
      error.before(field);
      return input;
    },
    showError(input, message) {
      element.querySelectorAll('[aria-invalid]').forEach((other) => {
        other.removeAttribute('aria-invalid');
      });
      input.after(error);
      error.textContent = message;
      input.setAttribute('aria-invalid', 'true');
      input.setAttribute('aria-describedby', error.id);
      input.focus();
    },
    addAction(name, run, isPrimary = false) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = name;
      button.addEventListener('click', run);
      if (isPrimary) {
        button.className = 'tt-primary';
        submit = run;
      }
      actions.append(button);
    },
    open(focus) {
      container.append(element);
      element.showModal();
      focus?.select();
    },
    close(action) {
      if (!isOpen) return;
      isOpen = false;
      element.close();
      element.remove();
      restoreSelection();
      action?.();
      onClose?.();
    },
  };

  const enter = new EnterGuard(element);
  element.addEventListener('keydown', (event) => {
    // 호스트의 단축키나 모달이 대화상자 안의 키에 반응하지 않게 한다.
    event.stopPropagation();
    if (!(event.target instanceof HTMLInputElement)) return;
    const kind = enter.read(event);
    if (!kind || kind === 'commit') return;
    event.preventDefault(); // 호스트의 form이 제출되지 않게 한다.
    if (kind === 'enter') submit();
  });
  element.addEventListener('cancel', (event) => {
    event.preventDefault();
    dialog.close();
  });
  // 브라우저가 `cancel` 없이 닫는 경우가 있다.
  element.addEventListener('close', () => dialog.close());
  return dialog;
}
