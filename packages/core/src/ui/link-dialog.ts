import { createDialog } from './dialog.js';
import { completeUrl } from './link-url.js';
import type { UiHost } from './ui.js';

export function openLinkDialog(host: UiHost) {
  const { editor, messages } = host;
  const { link } = editor.getActiveFormats();
  // 선택도 링크도 없으면 표시할 글자를 함께 받는다.
  const needsText = !editor.canExecute('link', 'https://example.com');

  const dialog = createDialog(host, messages.link);
  const url = dialog.addField(
    messages.linkUrl,
    typeof link === 'string' ? link : '',
  );
  url.inputMode = 'url';
  url.spellcheck = false;
  const text = needsText ? dialog.addField(messages.linkText, '') : null;

  if (link) {
    dialog.addAction(messages.removeLink, () =>
      dialog.close(() => editor.execute('link', null)),
    );
  }
  dialog.addAction(messages.cancel, () => dialog.close());
  const apply = () => {
    const value = completeUrl(url.value);
    if (!value) {
      dialog.showError(url, messages.linkInvalid);
      return;
    }
    dialog.close(() => {
      if (text) editor.execute('link', value, text.value.trim() || url.value);
      else editor.execute('link', value);
    });
  };
  dialog.addAction(messages.apply, apply, true);
  dialog.open(url);
}
