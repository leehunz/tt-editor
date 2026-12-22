const ALLOWED_PROTOCOL = /^(?:https?:\/\/|mailto:|tel:|sms:)[^\s]/i;
// 브라우저는 URL 안의 탭·줄바꿈을 무시하므로 `java\nscript:` 같은 우회를 막는다.
const CONTROL_CHARACTER = /[\u0000-\u001f\u007f-\u009f]/;

/**
 * Returns the trimmed URL if it is safe to save and render as a link, or `null`.
 * Relative URLs are rejected because documents can be opened in other services.
 */
export function sanitizeUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const url = value.trim();
  if (CONTROL_CHARACTER.test(url) || !ALLOWED_PROTOCOL.test(url)) return null;
  return url;
}
