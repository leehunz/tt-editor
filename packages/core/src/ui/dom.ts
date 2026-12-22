import { createIcon } from './icons.js';

export function createButton(className: string, label: string) {
  const button = document.createElement('button');
  button.type = 'button'; // 호스트의 form 안에 있어도 제출되지 않게 한다.
  button.className = className;
  button.setAttribute('aria-label', label);
  return button;
}

export function createIconButton(icon: string, label: string, path?: string) {
  const button = createButton('tt-button', label);
  button.title = label;
  button.append(createIcon(icon, path));
  // 버튼을 눌러도 본문의 포커스와 선택이 풀리지 않게 한다.
  button.addEventListener('mousedown', (event) => event.preventDefault());
  return button;
}

/** 펼침 버튼에 지금 값을 보여 준다. 이름에도 넣어 스크린 리더가 함께 읽게 한다. */
export function setSelectValue(
  button: HTMLElement,
  label: string,
  value: string,
) {
  button.querySelector('.tt-select-value')!.textContent = value;
  button.setAttribute('aria-label', `${label}: ${value}`);
}

let lastId = 0;
/** 한 페이지에 편집기가 여럿이어도 겹치지 않는 id. */
export const createId = (name: string) => `tt-${name}-${(lastId += 1)}`;

/** 비활성 버튼도 화살표로 지나갈 수 있어야 해서 `disabled` 대신 쓴다. */
export function setDisabled(button: HTMLElement, isDisabled: boolean) {
  button.setAttribute('aria-disabled', String(isDisabled));
}

export const isDisabled = (button: HTMLElement) =>
  button.getAttribute('aria-disabled') === 'true';
