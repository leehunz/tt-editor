import type { FontOption } from './types.js';

// 글꼴이 없는 기기와, 영문 글꼴에 없는 한글을 비슷한 모양으로 보여 줄 글꼴.
const SANS =
  '"Pretendard Variable", Pretendard, "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';
const SERIF = '"Noto Serif KR", Batang, AppleMyungjo, serif';
// Windows의 monospace는 한글을 비트맵 글꼴로 그리므로 그 앞에 다른 글꼴을 둔다.
const MONO = 'Consolas, Menlo, "Malgun Gothic", monospace';

type Entry = [id: string, label: string, family: string];

const group = (name: string, entries: Entry[]): FontOption[] =>
  entries.map(([id, label, family]) => ({ id, label, family, group: name }));

/**
 * Popular fonts for Windows, macOS and the web. Pass the list, or part of it, as `fonts`.
 * Web font files are not loaded for you; until the page loads them, a similar font is
 * shown.
 */
// `id`는 문서에 저장되므로 공개한 뒤에는 바꾸거나 빼지 않는다.
export const commonFonts: readonly FontOption[] = [
  ...group('한글 웹폰트', [
    ['pretendard', 'Pretendard', SANS],
    ['noto-sans-kr', 'Noto Sans KR', `"Noto Sans KR", ${SANS}`],
    ['noto-serif-kr', 'Noto Serif KR', SERIF],
    ['ibm-plex-sans-kr', 'IBM Plex Sans KR', `"IBM Plex Sans KR", ${SANS}`],
    ['nanum-gothic', '나눔고딕', `"Nanum Gothic", NanumGothic, ${SANS}`],
    ['nanum-myeongjo', '나눔명조', `"Nanum Myeongjo", NanumMyeongjo, ${SERIF}`],
    ['gowun-dodum', '고운돋움', `"Gowun Dodum", ${SANS}`],
    ['gowun-batang', '고운바탕', `"Gowun Batang", ${SERIF}`],
    ['black-han-sans', '검은고딕', `"Black Han Sans", ${SANS}`],
    ['do-hyeon', '도현', `"Do Hyeon", ${SANS}`],
    ['jua', '주아', `Jua, ${SANS}`],
    ['nanum-pen', '나눔손글씨 펜', `"Nanum Pen Script", ${SANS}`],
  ]),
  ...group('영문 웹폰트', [
    ['inter', 'Inter', `Inter, ${SANS}`],
    ['roboto', 'Roboto', `Roboto, ${SANS}`],
    ['open-sans', 'Open Sans', `"Open Sans", ${SANS}`],
    ['lato', 'Lato', `Lato, ${SANS}`],
    ['montserrat', 'Montserrat', `Montserrat, ${SANS}`],
    ['poppins', 'Poppins', `Poppins, ${SANS}`],
    ['merriweather', 'Merriweather', `Merriweather, ${SERIF}`],
    ['playfair-display', 'Playfair Display', `"Playfair Display", ${SERIF}`],
    ['jetbrains-mono', 'JetBrains Mono', `"JetBrains Mono", ${MONO}`],
  ]),
  ...group('Windows', [
    ['malgun-gothic', '맑은 고딕', `"Malgun Gothic", ${SANS}`],
    ['gulim', '굴림', `Gulim, ${SANS}`],
    ['dotum', '돋움', `Dotum, ${SANS}`],
    ['batang', '바탕', 'Batang, AppleMyungjo, "Noto Serif KR", serif'],
    ['gungsuh', '궁서', 'Gungsuh, GungSeo, "Noto Serif KR", serif'],
    ['segoe-ui', 'Segoe UI', `"Segoe UI", ${SANS}`],
    ['calibri', 'Calibri', `Calibri, Carlito, ${SANS}`],
    ['cambria', 'Cambria', `Cambria, Caladea, ${SERIF}`],
    ['consolas', 'Consolas', MONO],
  ]),
  ...group('Mac', [
    [
      'apple-sd-gothic-neo',
      'Apple SD 산돌고딕 Neo',
      `"Apple SD Gothic Neo", ${SANS}`,
    ],
    ['apple-myungjo', 'AppleMyungjo', `AppleMyungjo, ${SERIF}`],
    [
      'helvetica-neue',
      'Helvetica Neue',
      `"Helvetica Neue", Helvetica, Arial, ${SANS}`,
    ],
    ['avenir-next', 'Avenir Next', `"Avenir Next", Avenir, ${SANS}`],
    ['menlo', 'Menlo', `Menlo, ${MONO}`],
  ]),
  ...group('Windows와 Mac', [
    ['arial', 'Arial', `Arial, Helvetica, ${SANS}`],
    ['verdana', 'Verdana', `Verdana, ${SANS}`],
    ['tahoma', 'Tahoma', `Tahoma, ${SANS}`],
    ['trebuchet-ms', 'Trebuchet MS', `"Trebuchet MS", ${SANS}`],
    ['times-new-roman', 'Times New Roman', `"Times New Roman", ${SERIF}`],
    ['georgia', 'Georgia', `Georgia, ${SERIF}`],
    ['courier-new', 'Courier New', `"Courier New", ${MONO}`],
    ['comic-sans-ms', 'Comic Sans MS', `"Comic Sans MS", ${SANS}`],
    ['impact', 'Impact', `Impact, ${SANS}`],
  ]),
];
