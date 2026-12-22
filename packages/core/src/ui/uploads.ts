import type { PendingUpload } from '../core/image-types.js';
import type { UiHost } from './ui.js';

interface Row {
  element: HTMLElement;
  status: HTMLElement;
  retry: HTMLButtonElement;
}

/**
 * 올리는 중이거나 실패한 이미지의 목록. 본문 안에 버튼을 두면 글과 함께 선택되고
 * 지워지므로 본문 아래에 따로 보여 준다.
 */
export function createUploadList({ editor, messages }: UiHost) {
  const element = document.createElement('ul');
  element.className = 'tt-uploads';
  element.setAttribute('aria-label', messages.uploads);
  element.hidden = true;
  const rows = new Map<number, Row>();

  const createRow = ({ id, name }: PendingUpload): Row => {
    const row = document.createElement('li');
    const label = document.createElement('span');
    label.className = 'tt-upload-name';
    label.textContent = name;
    const status = document.createElement('span');
    status.className = 'tt-upload-status';
    status.setAttribute('role', 'status');
    const createAction = (text: string, run: () => void) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = text;
      // 여러 개가 실패해도 어느 이미지의 버튼인지 알 수 있게 한다.
      button.setAttribute('aria-label', `${text}: ${name}`);
      button.addEventListener('click', () => {
        run();
        editor.focus();
      });
      return button;
    };
    const retry = createAction(messages.retry, () => editor.retryUpload(id));
    const remove = createAction(messages.remove, () => editor.removeUpload(id));
    row.append(label, status, retry, remove);
    element.append(row);
    return { element: row, status, retry };
  };

  return {
    element,
    update() {
      const uploads = editor.getUploads();
      element.hidden = uploads.length === 0;
      for (const [id, row] of rows) {
        if (uploads.some((upload) => upload.id === id)) continue;
        if (row.element.contains(document.activeElement)) editor.focus();
        row.element.remove();
        rows.delete(id);
      }
      for (const upload of uploads) {
        const row = rows.get(upload.id) ?? createRow(upload);
        rows.set(upload.id, row);
        const isFailed = upload.status === 'failed';
        const text = isFailed
          ? `${messages.uploadFailed} ${upload.error ?? ''}`.trim()
          : messages.uploading;
        // 같은 글을 다시 넣으면 스크린 리더가 되풀이해 읽는다.
        if (row.status.textContent !== text) row.status.textContent = text;
        row.element.dataset.status = upload.status;
        row.status.classList.toggle('tt-error', isFailed);
        row.retry.hidden = !isFailed;
      }
    },
  };
}
