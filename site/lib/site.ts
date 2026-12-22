export const LANGUAGES = ['en', 'ko'] as const;
export type Language = (typeof LANGUAGES)[number];

export const GITHUB = 'https://github.com/leehunz/tt-editor';

/** 모든 페이지는 언어로 시작하는 주소를 가진다. */
export const pathOf = (language: Language, path = '') => `/${language}${path}`;

const TEXT = {
  en: {
    title: 'TT Editor',
    tagline: 'One editor for posts and chat',
    description:
      'An open source rich text editor SDK for posts and chat, with React and Vue components, tables, image uploads and a portable JSON document format.',
    docs: 'Docs',
    dark: 'Dark mode',
    skip: 'Skip to content',
    contents: 'Documentation',
    language: '한국어',
    previous: 'Previous',
    next: 'Next',
    edit: 'Edit this page on GitHub',
    license: 'BSD-3-Clause license',
  },
  ko: {
    title: 'TT Editor',
    tagline: '한글이 끊기지 않는 에디터',
    description:
      '게시판과 채팅에 넣는 오픈소스 에디터 SDK. React와 Vue 컴포넌트, 표, 이미지 업로드를 지원하고 어디서나 열 수 있는 JSON으로 저장합니다.',
    docs: '문서',
    dark: '다크 모드',
    skip: '본문으로 건너뛰기',
    contents: '문서 목록',
    language: 'English',
    previous: '이전',
    next: '다음',
    edit: 'GitHub에서 이 문서 수정하기',
    license: 'BSD-3-Clause 라이선스',
  },
};

export const textOf = (language: Language) => TEXT[language];
