import { sanitizeUrl } from '../model/url.js';

/**
 * 사람이 입력한 주소를 저장할 수 있는 URL로 맞춘다. `example.com`에는 `https://`를,
 * 이메일에는 `mailto:`를 붙이고, 열 수 없는 값이면 `null`을 돌려준다.
 */
export function completeUrl(input: string): string | null {
  const value = input.trim();
  const url = sanitizeUrl(value);
  if (url) return url;
  if (/^[^\s@/:]+@[^\s@/:]+\.[^\s@/:]+$/.test(value)) return `mailto:${value}`;
  // `javascript:` 같은 다른 프로토콜은 거절하되 `example.com:8080`은 주소로 본다.
  if (/\s/.test(value) || /^[a-z][a-z0-9+.-]*:(?!\d)/i.test(value)) return null;
  try {
    const { hostname } = new URL(`https://${value}`);
    const isHost = hostname === 'localhost' || /[^.]\.[^.]/.test(hostname);
    return isHost ? `https://${value}` : null;
  } catch {
    return null;
  }
}
