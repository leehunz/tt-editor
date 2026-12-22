/** `commonFonts`의 웹폰트. 모두 자유롭게 쓸 수 있게 공개된 글꼴이다. */
const STYLESHEET = `https://fonts.googleapis.com/css2?${[
  'Noto+Sans+KR:wght@400;700',
  'Noto+Serif+KR:wght@400;700',
  'IBM+Plex+Sans+KR:wght@400;700',
  'Nanum+Gothic:wght@400;700',
  'Nanum+Myeongjo:wght@400;700',
  'Gowun+Dodum',
  'Gowun+Batang:wght@400;700',
  'Black+Han+Sans',
  'Do+Hyeon',
  'Jua',
  'Nanum+Pen+Script',
  'Inter:ital,wght@0,400;0,700;1,400;1,700',
  'Roboto:ital,wght@0,400;0,700;1,400;1,700',
  'Open+Sans:ital,wght@0,400;0,700;1,400;1,700',
  'Lato:ital,wght@0,400;0,700;1,400;1,700',
  'Montserrat:ital,wght@0,400;0,700;1,400;1,700',
  'Poppins:ital,wght@0,400;0,700;1,400;1,700',
  'Merriweather:ital,wght@0,400;0,700;1,400;1,700',
  'Playfair+Display:ital,wght@0,400;0,700;1,400;1,700',
  'JetBrains+Mono:ital,wght@0,400;0,700;1,400;1,700',
]
  .map((family) => `family=${family}`)
  .join('&')}&display=swap`;

/**
 * 화면을 먼저 그린 뒤 글꼴 규칙을 불러온다. 글꼴 파일은 그 글꼴로 된 글자가 화면에
 * 나올 때 브라우저가 필요한 조각만 받는다.
 */
export function loadWebFonts() {
  if (document.querySelector(`link[href="${STYLESHEET}"]`)) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = STYLESHEET;
  document.head.append(link);
}
