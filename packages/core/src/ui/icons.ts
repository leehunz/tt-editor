// 24×24 선 아이콘의 path. 외부 아이콘을 쓰지 않고 이 프로젝트에서 직접 그렸다.
const PATHS = {
  bold: 'M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7a3.5 3.5 0 0 1 0 7H7z',
  italic: 'M10 5h7M7 19h7M14 5l-4 14',
  underline: 'M7 4v7a5 5 0 0 0 10 0V4M6 20h12',
  strike:
    'M16.5 7.6C16 6 14.3 5 12 5 9.4 5 7.5 6.3 7.5 8.2c0 1.6 1.2 2.6 3.2 3.3M4 12h16M15.3 14.3c.8.6 1.2 1.3 1.2 2.2 0 1.7-1.8 2.9-4.3 2.9-2.4 0-4.2-1-4.7-2.8',
  code: 'M8 7l-5 5 5 5M16 7l5 5-5 5',
  link: 'M10 14a4 4 0 0 0 6 .5l3-3a4 4 0 0 0-5.7-5.7L12 7M14 10a4 4 0 0 0-6-.5l-3 3a4 4 0 0 0 5.7 5.7L12 17',
  clearFormat: 'M6 5h12M12 5l-2 9M8 19h4M15 15l5 5M20 15l-5 5',
  bullet: 'M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01',
  ordered:
    'M10 6h11M10 12h11M10 18h11M4 4l1.5-1v6M3.5 14.5c.5-1.5 3-1.5 3 .2 0 1.3-3 2.3-3 4.3h3.2',
  outdent: 'M3 5h18M11 10h10M11 14h10M3 19h18M7 9l-3 3 3 3',
  indent: 'M3 5h18M11 10h10M11 14h10M3 19h18M4 9l3 3-3 3',
  image: 'M3 5h18v14H3zM3 16l5-5 5 5 3-3 5 5M15.5 9h.01',
  table: 'M3 5h18v14H3zM3 10h18M3 14.5h18M9 5v14M15 5v14',
  /** 펼침 버튼의 화살표. */
  block: 'M8 10l4 4 4-4',
  font: 'M8 10l4 4 4-4',
  undo: 'M8 5L4 9l4 4M4 9h10a5 5 0 0 1 0 10h-4',
  redo: 'M16 5l4 4-4 4M20 9H10a5 5 0 0 0 0 10h4',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  formatting:
    'M3 18L8 6l5 12M5 14h6M15.5 13.5c1-1.5 5-1.5 5 1V18M20.5 15c-6-.5-6 3.2-2.8 3.2 1.5 0 2.8-1 2.8-2',
  send: 'M4 12l16-8-6 16-3-7zM11 13l9-9',
} as const;

export type IconName = keyof typeof PATHS;

const SVG = 'http://www.w3.org/2000/svg';

/** `path`를 생략하면 `name`의 기본 아이콘을 그린다. */
export function createIcon(name: string, path?: string): Element {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', `tt-icon tt-icon-${name}`);
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const line = document.createElementNS(SVG, 'path');
  line.setAttribute('d', path ?? PATHS[name as IconName]);
  svg.append(line);
  return svg;
}
