import type { TTEditor } from '../core/editor-types.js';
import type { ToolbarItem, ToolbarName } from '../core/extension.js';
import type { FontOption, FormatName } from '../model/types.js';
import { createDialog } from './dialog.js';
import { createIconButton, setDisabled } from './dom.js';
import { openLinkDialog } from './link-dialog.js';
import type { Messages } from './messages.js';
import type { PresetName } from './preset.js';
import { createToolbar } from './toolbar.js';
import { createUploadList } from './uploads.js';

/** UI가 편집기에 기대는 것 전부. 편집 엔진은 직접 다루지 않는다. */
export interface UiHost {
  editor: TTEditor;
  /** 대화상자를 넣을 곳. 테마 변수와 글꼴을 물려받는다. */
  container: HTMLElement;
  messages: Messages;
  /** 고를 수 있는 글꼴. 비어 있으면 목록을 만들지 않는다. */
  fonts: readonly FontOption[];
  /** 확장이 더한 도구. */
  items: readonly ToolbarItem[];
  /** 도구 모음의 배치. 없으면 기본 배치 뒤에 확장의 도구를 놓는다. */
  layout?: readonly (readonly ToolbarName[])[];
  isAllowed(format: FormatName): boolean;
  /** 이미지를 올릴 방법이 있다. */
  canUpload: boolean;
  isSubmitting(): boolean;
  /** 조합 중이면 글자를 확정한 뒤에 실행한다. */
  afterComposition(run: () => void): void;
  /** 지금 선택을 기억하고, 본문으로 포커스와 선택을 되돌리는 함수를 돌려준다. */
  saveSelection(): () => void;
}

export interface EditorUi {
  openLink?: () => void;
  /** 일부를 잃는 표를 붙여넣어도 되는지 묻는다. */
  confirmLoss(): Promise<boolean>;
  focusToolbar(): void;
  setReadOnly(readOnly: boolean): void;
  update(): void;
  destroy(): void;
}

/** 프리셋에 맞는 도구 모음과 버튼을 본문(`body`) 둘레에 만든다. */
export function createUi(
  preset: PresetName,
  body: HTMLElement,
  host: UiHost,
): EditorUi {
  const { container, editor, messages } = host;
  const toolbar = createToolbar(host);
  container.dataset.preset = preset;
  container.prepend(toolbar.element);
  const uploads = createUploadList(host);
  container.append(uploads.element);

  let showToolbar = () => {};
  let send: HTMLButtonElement | undefined;
  if (preset === 'chat') {
    // 채팅은 입력 공간이 우선이라 도구 모음을 접어 두고 버튼으로 연다.
    const formatting = createIconButton('formatting', messages.formatting);
    const setOpen = (isOpen: boolean) => {
      toolbar.element.hidden = !isOpen;
      formatting.setAttribute('aria-expanded', String(isOpen));
    };
    showToolbar = () => setOpen(true);
    setOpen(false);
    formatting.addEventListener('click', () =>
      setOpen(!!toolbar.element.hidden),
    );

    send = createIconButton('send', messages.send);
    send.classList.add('tt-send');
    send.addEventListener('click', () => editor.submit());

    const composer = document.createElement('div');
    composer.className = 'tt-composer';
    body.before(composer);
    composer.append(formatting, body, send);
  }

  return {
    openLink: host.isAllowed('link')
      ? () =>
          host.afterComposition(() => {
            if (editor.canExecute('link', 'https://example.com', 'a')) {
              openLinkDialog(host);
            }
          })
      : undefined,
    confirmLoss: () =>
      new Promise((resolve) => {
        let isConfirmed = false;
        const dialog = createDialog(host, messages.pasteLoss, () =>
          resolve(isConfirmed),
        );
        const detail = dialog.addText(messages.pasteLossDetail);
        dialog.element.setAttribute('aria-describedby', detail.id);
        dialog.addAction(messages.cancel, () => dialog.close());
        dialog.addAction(
          messages.paste,
          () => {
            isConfirmed = true;
            dialog.close();
          },
          true,
        );
        dialog.open();
      }),
    focusToolbar() {
      showToolbar();
      toolbar.focus();
    },
    setReadOnly(readOnly) {
      container.classList.toggle('tt-read-only', readOnly);
    },
    update() {
      toolbar.update();
      uploads.update();
      if (send) setDisabled(send, host.isSubmitting());
    },
    destroy: () => toolbar.destroy(),
  };
}
