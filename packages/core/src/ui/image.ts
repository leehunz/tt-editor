import { MAX_ALT_LENGTH } from '../model/schema.js';
import { createDialog } from './dialog.js';
import type { UiHost } from './ui.js';

/** 파일 선택 창을 열어 고른 이미지를 커서 위치에 올린다. */
function pickImages({ container, editor }: UiHost) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*';
  input.multiple = true;
  input.hidden = true;
  // 고르거나 취소하면 지운다. 문서에 없는 입력란은 iOS에서 이벤트를 받지 못한다.
  input.addEventListener('change', () => {
    editor.uploadImages([...(input.files ?? [])]);
    input.remove();
  });
  input.addEventListener('cancel', () => input.remove());
  container.append(input);
  input.click();
}

function openImageDialog(host: UiHost, alt: string, width: number | null) {
  const { editor, messages } = host;
  const dialog = createDialog(host, messages.image);
  const altInput = dialog.addField(messages.imageAlt, alt);
  altInput.maxLength = MAX_ALT_LENGTH;
  const widthInput = dialog.addField(messages.imageWidth, String(width ?? ''));
  widthInput.inputMode = 'numeric';
  const hint = dialog.addText(messages.imageWidthHint);
  widthInput.setAttribute('aria-describedby', hint.id);

  dialog.addAction(messages.cancel, () => dialog.close());
  const apply = () => {
    const value = widthInput.value.trim();
    const properties = {
      alt: altInput.value.trim(),
      width: value === '' ? null : Number(value),
    };
    if (!editor.canExecute('updateImage', properties)) {
      dialog.showError(widthInput, messages.imageWidthInvalid);
      return;
    }
    dialog.close(() => editor.execute('updateImage', properties));
  };
  dialog.addAction(messages.apply, apply, true);
  dialog.open(altInput);
}

/** 이미지를 골랐으면 속성을 고치고, 아니면 새 이미지를 넣는다. */
export function editOrPickImage(host: UiHost) {
  const { image } = host.editor.getActiveFormats();
  if (image) openImageDialog(host, image.alt, image.width);
  else pickImages(host);
}
